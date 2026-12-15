import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Minus,
  Package,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  DESCONTOS_CM,
  calcularComissaoCent,
  calcularPedido,
  descCmValido,
  fmtCent,
  fmtMM,
  fmtMts3,
  formatarMedidaInput,
  parseMedidaInput,
  type DescontoCm,
} from '../lib/calculo.ts';
import {
  consultarCnpjBrasilApi,
  formatarCNPJ,
  soDigitos,
} from '../lib/cnpj.ts';
import {
  analisarListaRapidaMateriais,
  buscarMateriaisSugestoes,
  normalizarTextoBusca,
} from '../lib/lancamentoRapido.ts';
import {
  MATERIAIS_COMUNS_CATALOGO,
  descontoPadraoPorTipo,
} from '../lib/materiaisComuns.ts';
import { ChapaTrincaCanvas } from '../components/ChapaTrincaCanvas.tsx';
import { PreviewModeloModal } from '../components/PreviewModeloModal.tsx';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import {
  atualizarPedido,
  carregarPedido,
  criarCliente,
  criarPedido,
  listarClientes,
  listarEstoque,
  listarMateriais,
  numerarPendentes,
} from '../services/firestoreService.ts';
import {
  lerPreferenciaModeloRomaneio,
  normalizarModeloRomaneio,
  salvarPreferenciaModeloRomaneio,
} from '../lib/modeloRomaneio.ts';
import {
  ACABAMENTOS_MATERIAL,
  DOCS_FINANCEIRO,
  MATERIAL_TIPOS,
  MODELOS_ROMANEIO,
  formatarNomeMaterial,
  formatarNomeProprio,
  normalizarAcabamentoMaterial,
  normalizarTipoMaterial,
  type Carregamento,
  type Cliente,
  type Empresa,
  type LoteEstoque,
  type Material,
  type ModeloRomaneio,
  type Pedido,
  type PedidoClienteSnapshot,
  type PedidoFinanceiroParcela,
  type PedidoItem,
  type Usuario,
} from '../types/models.ts';

function hojeISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function agoraHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

function somarDiasISO(dataISO: string, dias: number): string {
  const parts = dataISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dataISO;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + (Math.round(Number(dias)) || 0));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface ItemForm extends PedidoItem {
  idLocal: string;
  qtdTexto: string;
  larguraTexto: string;
  alturaTexto: string;
  espTexto: string;
  precoM2Texto: string;
  mostrarBloco?: boolean;
  sugestoesRapidas?: Material[];
}

function fmtDecimalInput(n: number | undefined): string {
  if (n === undefined || Number.isNaN(n)) return '';
  return String(n).replace('.', ',');
}

function parseDecimalInput(s: string): number {
  const limpo = s.trim().replace(',', '.');
  if (!limpo) return 0;
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function limparTextoDecimal(s: string): string {
  return s.replace(/[^0-9.,]/g, '');
}

function limparTextoInteiro(s: string): string {
  return s.replace(/\D/g, '');
}

function moverCursorParaDireita(el: HTMLInputElement) {
  const aplicar = () => {
    if (typeof document !== 'undefined' && document.activeElement !== el) {
      return;
    }
    const pos = el.value.length;
    try {
      el.setSelectionRange(pos, pos);
    } catch {
      // ignora inputs sem suporte a selectionRange
    }
    el.scrollLeft = el.scrollWidth;
  };
  aplicar();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(aplicar);
  }
  setTimeout(aplicar, 0);
  setTimeout(aplicar, 50);
}

interface ParcelaForm {
  idLocal: string;
  doc: string;
  numero: string;
  dias: number;
  diasTexto: string;
  vencimento: string;
  valorReais: string;
}

type ExtraChave = 'desconto' | 'ipi' | 'seguro' | 'frete' | 'outros';
type ExtraModo = 'R$' | '%';

const CLIENTE_VAZIO: PedidoClienteSnapshot = {
  nome: '',
  cnpj: '',
  ie: '',
  endereco: '',
  cidade: '',
  uf: '',
  cep: '',
  fone: '',
  contato: '',
  contato2: '',
  email: '',
};

function novoItemVazio(): ItemForm {
  return {
    idLocal: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    qtd: 1,
    qtdTexto: '1',
    material: '',
    tipo: 'Granito',
    acabamento: 'Polido',
    esp: 2,
    largura: 3.0,
    altura: 2.0,
    descCm: 4,
    precoM2: 0,
    loteId: '',
    bloco: '',
    nft: '',
    larguraTexto: '3,00',
    alturaTexto: '2,00',
    espTexto: '2',
    precoM2Texto: '',
    mostrarBloco: false,
    apontarTrinca: false,
    trincaDesenho: '',
    trincaObs: '',
  };
}

function itemDeLote(lote: LoteEstoque): ItemForm {
  return {
    ...novoItemVazio(),
    loteId: lote.id,
    bloco: lote.bloco,
    nft: lote.nft || '',
    mostrarBloco: true,
    material: formatarNomeMaterial(lote.material),
    tipo: normalizarTipoMaterial(lote.tipo),
    acabamento: normalizarAcabamentoMaterial(lote.acabamento),
    esp: lote.esp,
    espTexto: fmtDecimalInput(lote.esp),
    largura: lote.largura,
    larguraTexto: formatarMedidaInput(lote.largura),
    altura: lote.altura,
    alturaTexto: formatarMedidaInput(lote.altura),
    descCm: lote.descCm,
  };
}

export function PedidoFormScreen({
  empresaId,
  empresa,
  usuario,
  pedidoInicial,
  loteInicial,
  carregamentoInicial,
  modoEdicao,
  onSalvo,
  onCancelar,
}: {
  empresaId: string;
  empresa?: Empresa | null;
  usuario: Usuario;
  pedidoInicial?: Pedido | null;
  loteInicial?: LoteEstoque | null;
  carregamentoInicial?: Carregamento | null;
  modoEdicao?: boolean;
  onSalvo: (pedido: Pedido) => void;
  onCancelar?: () => void;
}) {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [materiais, setMateriais] = useState<Material[]>(() =>
    MATERIAIS_COMUNS_CATALOGO.map((m, idx) => ({
      id: `universal-${idx}`,
      ...m,
    }))
  );
  const [estoque, setEstoque] = useState<LoteEstoque[]>([]);

  const [emissao, setEmissao] = useState(
    pedidoInicial?.emissao || hojeISO()
  );
  const [saida, setSaida] = useState(
    pedidoInicial?.saida || carregamentoInicial?.data || hojeISO()
  );
  const [hora, setHora] = useState(
    pedidoInicial?.hora || carregamentoInicial?.hora || agoraHHMM()
  );
  const [blocoCabecalho, setBlocoCabecalho] = useState(
    pedidoInicial?.bloco ||
      loteInicial?.bloco ||
      carregamentoInicial?.bloco ||
      ''
  );
  const [nftCabecalho, setNftCabecalho] = useState(
    pedidoInicial?.nft || loteInicial?.nft || carregamentoInicial?.nft || ''
  );
  const [modeloRomaneio, setModeloRomaneio] = useState<ModeloRomaneio>(() =>
    pedidoInicial?.modeloRomaneio
      ? normalizarModeloRomaneio(pedidoInicial.modeloRomaneio)
      : lerPreferenciaModeloRomaneio(empresa)
  );
  const [mostrarPreviewModelo, setMostrarPreviewModelo] = useState(false);

  const [buscaCliente, setBuscaCliente] = useState(
    pedidoInicial?.cliente?.nome || carregamentoInicial?.clienteNome || ''
  );
  const [mostrarSugestoesCliente, setMostrarSugestoesCliente] =
    useState(false);
  const [cliente, setCliente] = useState<PedidoClienteSnapshot>(() => {
    if (pedidoInicial?.cliente) return pedidoInicial.cliente;
    if (carregamentoInicial?.clienteNome) {
      return {
        ...CLIENTE_VAZIO,
        id: carregamentoInicial.clienteId,
        nome: carregamentoInicial.clienteNome,
      };
    }
    return CLIENTE_VAZIO;
  });

  const [itens, setItens] = useState<ItemForm[]>(() => {
    if (pedidoInicial?.itens?.length) {
      return pedidoInicial.itens.map((it, idx) => ({
        ...it,
        qtdTexto: String(Math.max(1, Math.round(Number(it.qtd) || 1))),
        tipo: normalizarTipoMaterial(it.tipo),
        acabamento: normalizarAcabamentoMaterial(it.acabamento),
        loteId: it.loteId || '',
        bloco: it.bloco || '',
        nft: it.nft || '',
        larguraTexto: formatarMedidaInput(it.largura),
        alturaTexto: formatarMedidaInput(it.altura),
        espTexto: fmtDecimalInput(it.esp),
        precoM2Texto: it.precoM2 > 0 ? fmtDecimalInput(it.precoM2) : '',
        mostrarBloco: Boolean(it.loteId || it.bloco || it.nft),
        apontarTrinca: Boolean(it.apontarTrinca),
        trincaDesenho: it.trincaDesenho || '',
        trincaObs: it.trincaObs || '',
        idLocal: `init-${idx}`,
      }));
    }
    if (loteInicial) {
      return [itemDeLote(loteInicial)];
    }
    if (carregamentoInicial) {
      const qtdCarr = carregamentoInicial.qtdChapas || 1;
      return [
        {
          ...novoItemVazio(),
          qtd: qtdCarr,
          qtdTexto: String(qtdCarr),
          material: formatarNomeMaterial(carregamentoInicial.material),
          bloco: carregamentoInicial.bloco || '',
          nft: carregamentoInicial.nft || '',
          mostrarBloco: Boolean(
            carregamentoInicial.bloco || carregamentoInicial.nft
          ),
        },
      ];
    }
    return [novoItemVazio()];
  });

  const [extrasReais, setExtrasReais] = useState<Record<ExtraChave, string>>({
    desconto: pedidoInicial ? (pedidoInicial.extras.desconto / 100).toFixed(2).replace('.', ',') : '0',
    ipi: pedidoInicial ? (pedidoInicial.extras.ipi / 100).toFixed(2).replace('.', ',') : '0',
    seguro: pedidoInicial ? (pedidoInicial.extras.seguro / 100).toFixed(2).replace('.', ',') : '0',
    frete: pedidoInicial ? (pedidoInicial.extras.frete / 100).toFixed(2).replace('.', ',') : '0',
    outros: pedidoInicial ? (pedidoInicial.extras.outros / 100).toFixed(2).replace('.', ',') : '0',
  });
  const [extrasModo, setExtrasModo] = useState<Record<ExtraChave, ExtraModo>>({
    desconto: 'R$',
    ipi: 'R$',
    seguro: 'R$',
    frete: 'R$',
    outros: 'R$',
  });

  const [parcelas, setParcelas] = useState<ParcelaForm[]>(() => {
    if (pedidoInicial?.financeiro?.length) {
      return pedidoInicial.financeiro.map((p, idx) => ({
        idLocal: `fin-${idx}`,
        doc: p.doc,
        numero: p.numero,
        dias: p.dias,
        diasTexto: String(p.dias),
        vencimento: p.vencimento,
        valorReais: (p.valorCent / 100).toFixed(2).replace('.', ','),
      }));
    }
    return [];
  });

  const [pixChave, setPixChave] = useState(
    pedidoInicial ? pedidoInicial.pixChave || '' : empresa?.pixChave || ''
  );
  const [pixNome, setPixNome] = useState(
    pedidoInicial ? pedidoInicial.pixNome || '' : empresa?.pixNome || ''
  );
  const [motorista, setMotorista] = useState(
    pedidoInicial?.motorista || carregamentoInicial?.motorista || ''
  );
  const [placa, setPlaca] = useState(
    pedidoInicial?.placa || carregamentoInicial?.placa || ''
  );
  const [obs, setObs] = useState(
    pedidoInicial?.obs || carregamentoInicial?.observacao || ''
  );
  const [comissaoPct, setComissaoPct] = useState<string>(
    String(
      pedidoInicial?.comissaoPct !== undefined
        ? pedidoInicial.comissaoPct
        : usuario.comissaoPct ?? 0
    )
  );

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [erroCnpj, setErroCnpj] = useState('');
  const [avisoConferenciaCnpj, setAvisoConferenciaCnpj] = useState('');
  const [mostrarDetalhesCliente, setMostrarDetalhesCliente] = useState(false);
  const [textoRapido, setTextoRapido] = useState('');
  const [avisoRapido, setAvisoRapido] = useState('');
  const [itemDropdownAberto, setItemDropdownAberto] = useState<string | null>(
    null
  );
  const formRef = useRef<HTMLFormElement | null>(null);
  const itensFimRef = useRef<HTMLDivElement | null>(null);
  const buscaClienteRef = useRef<HTMLInputElement | null>(null);
  const ultimoCnpjBuscadoRef = useRef<string>(
    soDigitos(pedidoInicial?.cliente?.cnpj || '')
  );

  useEffect(() => {
    void (async () => {
      try {
        const [listaCli, listaMat, listaEst] = await Promise.all([
          listarClientes(empresaId),
          listarMateriais(empresaId),
          listarEstoque(empresaId).catch(() => [] as LoteEstoque[]),
        ]);
        const nomesEmpresa = new Set(
          listaMat.map((m) => normalizarTextoBusca(m.nome))
        );
        const faltantesUniversais: Material[] = MATERIAIS_COMUNS_CATALOGO.filter(
          (m) => !nomesEmpresa.has(normalizarTextoBusca(m.nome))
        ).map((m, idx) => ({ id: `universal-${idx}`, ...m }));
        const materiaisCombinados = [...listaMat, ...faltantesUniversais].sort(
          (a, b) => a.nome.localeCompare(b.nome)
        );

        setClientes(listaCli);
        setMateriais(materiaisCombinados);
        setEstoque(listaEst);

        if (carregamentoInicial && !pedidoInicial) {
          const cliMatch = listaCli.find(
            (c) =>
              (carregamentoInicial.clienteId &&
                c.id === carregamentoInicial.clienteId) ||
              c.nome.toLowerCase() ===
                carregamentoInicial.clienteNome.toLowerCase()
          );
          if (cliMatch) {
            setCliente({
              id: cliMatch.id,
              nome: cliMatch.nome,
              cnpj: cliMatch.cnpj,
              ie: cliMatch.ie,
              endereco: cliMatch.endereco,
              cidade: cliMatch.cidade,
              uf: cliMatch.uf,
              cep: cliMatch.cep,
              fone: cliMatch.fone,
              contato: cliMatch.contato,
              contato2: cliMatch.contato2 || '',
              email: cliMatch.email,
            });
            setBuscaCliente(cliMatch.nome);
            setMostrarDetalhesCliente(false);
            ultimoCnpjBuscadoRef.current = soDigitos(cliMatch.cnpj || '');
          }

          const matMatch = materiaisCombinados.find(
            (m) =>
              formatarNomeMaterial(m.nome).toLowerCase() ===
              formatarNomeMaterial(carregamentoInicial.material).toLowerCase()
          );
          if (matMatch) {
            const precoMatch = Number(matMatch.precoM2) || 0;
            setItens((prev) =>
              prev.map((it, idx) =>
                idx === 0
                  ? {
                      ...it,
                      tipo: normalizarTipoMaterial(matMatch.tipo),
                      precoM2: precoMatch,
                      precoM2Texto:
                        precoMatch > 0 ? fmtDecimalInput(precoMatch) : '',
                      descCm: matMatch.descPadraoCm,
                    }
                  : it
              )
            );
          }
        }
      } catch {
        // em modo offline sem cache prévio segue com listas vazias
      }
    })();
  }, [empresaId, carregamentoInicial, pedidoInicial]);

  const sugestoesCliente = useMemo(() => {
    const termo = buscaCliente.trim().toLowerCase();
    const digitos = soDigitos(termo);
    if (!termo) return clientes.slice(0, 8);
    return clientes
      .filter((c) => {
        const matchNome = c.nome.toLowerCase().includes(termo);
        const matchCnpj =
          digitos.length > 0 && soDigitos(c.cnpj || '').includes(digitos);
        return matchNome || matchCnpj;
      })
      .slice(0, 8);
  }, [clientes, buscaCliente]);

  const selecionarCliente = (c: Cliente) => {
    setCliente({
      id: c.id,
      nome: c.nome,
      cnpj: c.cnpj,
      ie: c.ie,
      endereco: c.endereco,
      cidade: c.cidade,
      uf: c.uf,
      cep: c.cep,
      fone: c.fone,
      contato: c.contato,
      contato2: c.contato2 || '',
      email: c.email,
    });
    ultimoCnpjBuscadoRef.current = soDigitos(c.cnpj || '');
    setErroCnpj('');
    setAvisoConferenciaCnpj('');
    setBuscaCliente(c.nome);
    setMostrarSugestoesCliente(false);
    setMostrarDetalhesCliente(false);
  };

  const executarBuscaCnpjCliente = async (cnpjTexto: string) => {
    const digitos = soDigitos(cnpjTexto);
    if (digitos.length !== 14) {
      setErroCnpj('Informe um CNPJ válido com 14 dígitos.');
      return;
    }

    setErroCnpj('');
    setAvisoConferenciaCnpj('');
    ultimoCnpjBuscadoRef.current = digitos;

    const jaCadastrado = clientes.find((c) => soDigitos(c.cnpj || '') === digitos);
    if (jaCadastrado) {
      selecionarCliente(jaCadastrado);
      setAvisoConferenciaCnpj(
        'Cliente já cadastrado na empresa — dados preenchidos automaticamente. Confira se os dados continuam atualizados.'
      );
      return;
    }

    setBuscandoCnpj(true);
    try {
      const dados = await consultarCnpjBrasilApi(digitos);
      const nomePreenchido = dados.razaoSocial || dados.nomeFantasia;
      setCliente((prev) => ({
        ...prev,
        id: undefined,
        cnpj: dados.cnpj,
        nome: nomePreenchido || prev.nome,
        endereco: dados.endereco || prev.endereco,
        cidade: dados.cidade || prev.cidade,
        uf: dados.uf || prev.uf,
        cep: dados.cep || prev.cep,
        fone: dados.fone || prev.fone,
        email: dados.email || prev.email,
      }));
      if (nomePreenchido) {
        setBuscaCliente(nomePreenchido);
      }
      setMostrarSugestoesCliente(false);
      setAvisoConferenciaCnpj(
        'Atenção: os dados do cliente foram preenchidos automaticamente pelo CNPJ. Confira razão social, endereço, telefone, e-mail e Inscrição Estadual (IE) antes de salvar o pedido.'
      );
    } catch (err) {
      setErroCnpj(
        err instanceof Error
          ? `${err.message} Preencha os dados do cliente manualmente para cadastrar.`
          : 'Não foi possível consultar o CNPJ. Preencha os dados manualmente para cadastrar.'
      );
    } finally {
      setBuscandoCnpj(false);
    }
  };

  const handleBuscaClienteChange = (valor: string) => {
    setBuscaCliente(valor);
    setErroCnpj('');
    setMostrarSugestoesCliente(true);

    const somenteCnpjChars = /^[0-9.\-/\s]*$/.test(valor);
    const digitos = soDigitos(valor);

    if (somenteCnpjChars && digitos.length > 0) {
      setCliente((prev) => ({
        ...prev,
        id: undefined,
        cnpj: digitos.slice(0, 14),
      }));
      if (digitos.length === 14 && ultimoCnpjBuscadoRef.current !== digitos) {
        void executarBuscaCnpjCliente(digitos);
      }
      return;
    }

    setCliente((prev) => ({
      ...prev,
      id: undefined,
      nome: valor,
    }));
  };

  const handleCnpjClienteChange = (valor: string) => {
    const digitos = soDigitos(valor).slice(0, 14);
    setCliente((prev) => ({
      ...prev,
      cnpj: digitos,
    }));
    setErroCnpj('');
    if (digitos.length === 14 && ultimoCnpjBuscadoRef.current !== digitos) {
      void executarBuscaCnpjCliente(digitos);
    }
  };

  const subtotalItensCent = useMemo(
    () => calcularPedido(itens).subtotal,
    [itens]
  );

  const extrasCent = useMemo(() => {
    const calc = (k: ExtraChave) => {
      const val = parseDecimalInput(extrasReais[k]);
      if (extrasModo[k] === '%') {
        return Math.round((subtotalItensCent * val) / 100);
      }
      return Math.round(val * 100);
    };
    return {
      desconto: calc('desconto'),
      ipi: calc('ipi'),
      seguro: calc('seguro'),
      frete: calc('frete'),
      outros: calc('outros'),
    };
  }, [extrasReais, extrasModo, subtotalItensCent]);

  const alternarModoExtra = (k: ExtraChave, novoModo: ExtraModo) => {
    if (extrasModo[k] === novoModo) return;
    const valorAtual = parseDecimalInput(extrasReais[k]);
    let novoTexto = extrasReais[k];
    if (valorAtual > 0 && subtotalItensCent > 0) {
      if (novoModo === '%') {
        const centAtual = Math.round(valorAtual * 100);
        const pct = (centAtual / subtotalItensCent) * 100;
        novoTexto = pct.toFixed(2).replace('.', ',');
      } else {
        const centAtual = Math.round((subtotalItensCent * valorAtual) / 100);
        novoTexto = (centAtual / 100).toFixed(2).replace('.', ',');
      }
    }
    setExtrasModo((prev) => ({ ...prev, [k]: novoModo }));
    setExtrasReais((prev) => ({ ...prev, [k]: novoTexto }));
  };

  const totais = useMemo(
    () => calcularPedido(itens, extrasCent),
    [itens, extrasCent]
  );

  const pctNum = useMemo(() => {
    const n = Number(String(comissaoPct).replace(',', '.'));
    return Number.isNaN(n) ? 0 : n;
  }, [comissaoPct]);

  const comissaoCent = useMemo(
    () => calcularComissaoCent(totais.total, pctNum),
    [totais.total, pctNum]
  );

  const somaParcelasCent = useMemo(
    () =>
      parcelas.reduce(
        (acc, p) =>
          acc +
          Math.round((Number(String(p.valorReais).replace(',', '.')) || 0) * 100),
        0
      ),
    [parcelas]
  );

  const diferencaFinanceiroCent = totais.total - somaParcelasCent;

  const atualizarItem = (
    idx: number,
    patch: Partial<ItemForm>
  ) => {
    setItens((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, ...patch } : it))
    );
  };

  const selecionarMaterialObjetoNoItem = (idx: number, mat: Material) => {
    setItens((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const precoAuto =
          it.precoM2 > 0
            ? it.precoM2
            : Number(mat.precoM2) > 0
            ? Number(mat.precoM2)
            : 0;
        return {
          ...it,
          material: formatarNomeMaterial(mat.nome),
          tipo: normalizarTipoMaterial(mat.tipo),
          descCm: mat.descPadraoCm,
          precoM2: precoAuto,
          precoM2Texto:
            it.precoM2 > 0
              ? it.precoM2Texto
              : precoAuto > 0
              ? fmtDecimalInput(precoAuto)
              : '',
          sugestoesRapidas: undefined,
        };
      })
    );
  };

  const selecionarMaterialNoItem = (idx: number, nomeDigitado: string) => {
    const limpoNorm = normalizarTextoBusca(nomeDigitado);
    const encontrado = materiais.find(
      (m) => normalizarTextoBusca(m.nome) === limpoNorm
    );
    if (encontrado) {
      selecionarMaterialObjetoNoItem(idx, encontrado);
    } else {
      atualizarItem(idx, {
        material: nomeDigitado,
        sugestoesRapidas: undefined,
      });
    }
  };

  const itemEstaEmBranco = (it: ItemForm) =>
    !it.material.trim() &&
    it.qtd === 1 &&
    !it.loteId &&
    !it.bloco &&
    !it.nft &&
    !it.precoM2;

  const adicionarItemAoFinal = () => {
    setItens((prev) => [...prev, novoItemVazio()]);
    setTimeout(() => {
      itensFimRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const adicionarMaterialRapidoChip = (mat: Material) => {
    const precoAuto = Number(mat.precoM2) > 0 ? Number(mat.precoM2) : 0;
    const novo: ItemForm = {
      ...novoItemVazio(),
      material: formatarNomeMaterial(mat.nome),
      tipo: normalizarTipoMaterial(mat.tipo),
      descCm: mat.descPadraoCm,
      precoM2: precoAuto,
      precoM2Texto: precoAuto > 0 ? fmtDecimalInput(precoAuto) : '',
    };
    setItens((prev) => {
      if (prev.length === 1 && itemEstaEmBranco(prev[0])) {
        return [novo];
      }
      return [...prev, novo];
    });
    setAvisoRapido(`${novo.material} adicionado.`);
  };

  const aplicarListaRapida = () => {
    const analisados = analisarListaRapidaMateriais(textoRapido, materiais);
    if (analisados.length === 0) {
      setAvisoRapido(
        'Digite os materiais separados por vírgula. Ex.: 01 verde, 03 preto, 05 verde guatemala'
      );
      return;
    }

    const novosItens: ItemForm[] = analisados.map((r) => {
      const mat = r.materialMatch;
      const precoAuto =
        mat && Number(mat.precoM2) > 0 ? Number(mat.precoM2) : 0;
      return {
        ...novoItemVazio(),
        qtd: r.qtd,
        qtdTexto: String(r.qtd),
        material: r.materialNome,
        tipo: mat ? normalizarTipoMaterial(mat.tipo) : 'Granito',
        descCm: mat ? mat.descPadraoCm : 4,
        precoM2: precoAuto,
        precoM2Texto: precoAuto > 0 ? fmtDecimalInput(precoAuto) : '',
        sugestoesRapidas: r.sugestoes.length > 1 ? r.sugestoes : undefined,
      };
    });

    setItens((prev) => {
      if (prev.length === 1 && itemEstaEmBranco(prev[0])) {
        return novosItens;
      }
      return [...prev, ...novosItens];
    });

    const pendentesEscolha = novosItens.some(
      (i) => i.sugestoesRapidas && i.sugestoesRapidas.length > 1
    );
    setTextoRapido('');
    setAvisoRapido(
      pendentesEscolha
        ? `${novosItens.length} material(is) adicionado(s). Toque nas sugestões abaixo dos itens ambíguos para confirmar o material exato.`
        : `${novosItens.length} material(is) adicionado(s) ao romaneio.`
    );
  };

  const qtdOriginalPorLote = useMemo(() => {
    const map = new Map<string, number>();
    if (modoEdicao && pedidoInicial && pedidoInicial.status !== 'cancelado') {
      for (const it of pedidoInicial.itens) {
        if (it.loteId && it.qtd > 0) {
          map.set(it.loteId, (map.get(it.loteId) || 0) + Math.round(it.qtd));
        }
      }
    }
    return map;
  }, [modoEdicao, pedidoInicial]);

  const selecionarLoteNoItem = (idx: number, loteId: string) => {
    if (!loteId) {
      atualizarItem(idx, { loteId: '', bloco: '', nft: '' });
      return;
    }
    const lote = estoque.find((l) => l.id === loteId);
    if (!lote) return;
    atualizarItem(idx, {
      loteId: lote.id,
      bloco: lote.bloco,
      nft: lote.nft || '',
      material: formatarNomeMaterial(lote.material),
      tipo: normalizarTipoMaterial(lote.tipo),
      acabamento: normalizarAcabamentoMaterial(lote.acabamento),
      largura: lote.largura,
      larguraTexto: formatarMedidaInput(lote.largura),
      altura: lote.altura,
      alturaTexto: formatarMedidaInput(lote.altura),
      descCm: lote.descCm,
      esp: lote.esp,
      espTexto: fmtDecimalInput(lote.esp),
    });
    if (!blocoCabecalho.trim()) {
      setBlocoCabecalho(lote.bloco);
    }
    if (!nftCabecalho.trim() && lote.nft) {
      setNftCabecalho(lote.nft);
    }
  };

  const digitarNumeroBlocoNoItem = (idx: number, numeroDigitado: string) => {
    const chave = numeroDigitado.trim().toLowerCase();
    if (!chave) {
      atualizarItem(idx, { bloco: '', loteId: '', nft: '' });
      return;
    }

    const candidatos = estoque.filter(
      (l) => l.bloco.trim().toLowerCase() === chave
    );
    const lote =
      candidatos.find((l) => l.qtdDisponivel > 0) || candidatos[0];

    if (lote) {
      atualizarItem(idx, {
        loteId: lote.id,
        bloco: lote.bloco,
        nft: lote.nft || '',
        material: formatarNomeMaterial(lote.material),
        tipo: normalizarTipoMaterial(lote.tipo),
        acabamento: normalizarAcabamentoMaterial(lote.acabamento),
        largura: lote.largura,
        larguraTexto: formatarMedidaInput(lote.largura),
        altura: lote.altura,
        alturaTexto: formatarMedidaInput(lote.altura),
        descCm: lote.descCm,
        esp: lote.esp,
        espTexto: fmtDecimalInput(lote.esp),
      });
      if (!blocoCabecalho.trim()) {
        setBlocoCabecalho(lote.bloco);
      }
      if (!nftCabecalho.trim() && lote.nft) {
        setNftCabecalho(lote.nft);
      }
    } else {
      atualizarItem(idx, { bloco: numeroDigitado, loteId: '' });
    }
  };

  const adicionarParcela = () => {
    const restante = Math.max(0, totais.total - somaParcelasCent);
    const diasPadrao = parcelas.length === 0 ? 0 : parcelas.length * 30;
    setParcelas((prev) => [
      ...prev,
      {
        idLocal: `fin-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        doc: DOCS_FINANCEIRO[0],
        numero: '',
        dias: diasPadrao,
        diasTexto: String(diasPadrao),
        vencimento: somarDiasISO(emissao, diasPadrao),
        valorReais: (restante / 100).toFixed(2).replace('.', ','),
      },
    ]);
  };

  const atualizarParcela = (idx: number, patch: Partial<ParcelaForm>) => {
    setParcelas((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, ...patch } : p))
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');

    if (!cliente.nome.trim()) {
      setErro('Selecione ou informe o nome do cliente.');
      return;
    }

    if (itens.length === 0) {
      setErro('Adicione pelo menos um item ao pedido.');
      return;
    }

    for (let i = 0; i < itens.length; i++) {
      const it = itens[i];
      if (!it.material.trim()) {
        setErro(`Informe o material do item ${i + 1}.`);
        return;
      }
      if (!Number.isInteger(Number(it.qtd)) || Number(it.qtd) <= 0) {
        setErro(`A quantidade do item ${i + 1} deve ser um número inteiro maior que zero.`);
        return;
      }
      if (Number(it.largura) <= 0 || Number(it.altura) <= 0) {
        setErro(`Largura e altura do item ${i + 1} devem ser maiores que zero.`);
        return;
      }
      if (!descCmValido(it.descCm)) {
        setErro(`O desconto em cm do item ${i + 1} deve ser 0, 3, 4 ou 5.`);
        return;
      }
    }

    if (Number.isNaN(pctNum) || pctNum < 0 || pctNum > 100) {
      setErro('A comissão (%) deve estar entre 0 e 100.');
      return;
    }

    const usoPorLote = new Map<string, number>();
    for (const it of itens) {
      if (it.loteId) {
        usoPorLote.set(
          it.loteId,
          (usoPorLote.get(it.loteId) || 0) + Math.round(Number(it.qtd) || 0)
        );
      }
    }
    for (const [loteId, qtdUsada] of usoPorLote.entries()) {
      const lote = estoque.find((l) => l.id === loteId);
      if (!lote) continue;
      const disponivelEfetivo =
        lote.qtdDisponivel + (qtdOriginalPorLote.get(loteId) || 0);
      if (qtdUsada > disponivelEfetivo) {
        setErro(
          `Saldo insuficiente no bloco ${lote.bloco} (${lote.material}): disponível ${disponivelEfetivo} chapa(s), solicitado ${qtdUsada}.`
        );
        return;
      }
    }

    const itensLimpos: PedidoItem[] = itens.map((it) => {
      const base: PedidoItem = {
        qtd: Math.round(Number(it.qtd)),
        material: formatarNomeMaterial(it.material),
        tipo: it.tipo.trim() || 'Granito',
        acabamento: normalizarAcabamentoMaterial(it.acabamento),
        esp: Number(it.esp) > 0 ? Number(it.esp) : 2,
        largura: Number(it.largura),
        altura: Number(it.altura),
        descCm: Number(it.descCm) as DescontoCm,
        precoM2: Number(it.precoM2) || 0,
      };
      if (it.loteId) {
        base.loteId = it.loteId;
      }
      if (it.bloco?.trim()) {
        base.bloco = it.bloco.trim();
      }
      if (it.nft?.trim()) {
        base.nft = it.nft.trim();
      }
      if (it.apontarTrinca) {
        base.apontarTrinca = true;
        if (it.trincaDesenho) {
          base.trincaDesenho = it.trincaDesenho;
        }
        if (it.trincaObs?.trim()) {
          base.trincaObs = it.trincaObs.trim();
        }
      }
      return base;
    });

    const financeiroLimpo: PedidoFinanceiroParcela[] = parcelas.map((p) => ({
      doc: p.doc,
      numero: p.numero.trim(),
      dias: Math.round(Number(p.dias) || 0),
      vencimento: p.vencimento,
      valorCent: Math.round(
        (Number(String(p.valorReais).replace(',', '.')) || 0) * 100
      ),
    }));

    const totaisPayload = {
      qtd: totais.qtd,
      m2BrutoCent: totais.m2BrutoCent,
      m2LiqCent: totais.m2LiqCent,
      subtotal: totais.subtotal,
      total: totais.total,
    };

    setSalvando(true);
    try {
      const cnpjLimpo = soDigitos(cliente.cnpj);
      const nomeLimpo = formatarNomeProprio(cliente.nome);
      let clienteSnapshot: PedidoClienteSnapshot = {
        ...cliente,
        nome: nomeLimpo,
        cnpj: cnpjLimpo,
        ie: cliente.ie.trim(),
        endereco: formatarNomeProprio(cliente.endereco),
        cidade: formatarNomeProprio(cliente.cidade),
        uf: cliente.uf.trim().toUpperCase(),
        cep: cliente.cep.trim(),
        fone: cliente.fone.trim(),
        contato: formatarNomeProprio(cliente.contato),
        contato2: formatarNomeProprio(cliente.contato2),
        email: cliente.email.trim().toLowerCase(),
      };

      if (!clienteSnapshot.id) {
        const jaExiste = clientes.find(
          (c) =>
            (cnpjLimpo.length >= 11 && soDigitos(c.cnpj || '') === cnpjLimpo) ||
            c.nome.trim().toLowerCase() === nomeLimpo.toLowerCase()
        );
        if (jaExiste) {
          clienteSnapshot = { ...clienteSnapshot, id: jaExiste.id };
        } else {
          try {
            const novoCliPayload: Omit<Cliente, 'id'> = {
              nome: clienteSnapshot.nome,
              cnpj: clienteSnapshot.cnpj,
              ie: clienteSnapshot.ie,
              endereco: clienteSnapshot.endereco,
              cidade: clienteSnapshot.cidade,
              uf: clienteSnapshot.uf,
              cep: clienteSnapshot.cep,
              fone: clienteSnapshot.fone,
              contato: clienteSnapshot.contato,
              contato2: clienteSnapshot.contato2 || '',
              email: clienteSnapshot.email,
            };
            const novoId = await criarCliente(empresaId, novoCliPayload);
            clienteSnapshot = { ...clienteSnapshot, id: novoId };
            setClientes((prev) => [...prev, { id: novoId, ...novoCliPayload }]);
          } catch {
            // Se offline ou sem permissão momentânea, o pedido ainda é salvo com o snapshot
          }
        }
      }

      const pixChaveLimpa = pixChave.trim();
      const pixNomeLimpo = formatarNomeProprio(pixNome);
      const motoristaLimpo = formatarNomeProprio(motorista);
      const blocoCabLimpo = blocoCabecalho.trim();
      const nftCabLimpo = nftCabecalho.trim();

      void salvarPreferenciaModeloRomaneio(
        empresaId,
        modeloRomaneio,
        usuario.perfil === 'dono'
      );

      if (modoEdicao && pedidoInicial) {
        await atualizarPedido(
          empresaId,
          pedidoInicial.id,
          {
            emissao,
            saida,
            hora,
            bloco: blocoCabLimpo,
            nft: nftCabLimpo,
            cliente: clienteSnapshot,
            itens: itensLimpos,
            extras: extrasCent,
            financeiro: financeiroLimpo,
            pixChave: pixChaveLimpa,
            pixNome: pixNomeLimpo,
            motorista: motoristaLimpo,
            placa: placa.trim().toUpperCase(),
            obs: obs.trim(),
            totais: totaisPayload,
            comissaoPct: pctNum,
            comissaoCent,
            modeloRomaneio,
          },
          pedidoInicial.itens
        );
        if (pedidoInicial.numero === null) {
          await numerarPendentes(empresaId, usuario.perfil, usuario.uid);
        }
        const atualizado = await carregarPedido(empresaId, pedidoInicial.id);
        onSalvo(
          atualizado || {
            ...pedidoInicial,
            emissao,
            saida,
            hora,
            bloco: blocoCabLimpo,
            nft: nftCabLimpo,
            cliente: clienteSnapshot,
            itens: itensLimpos,
            extras: extrasCent,
            financeiro: financeiroLimpo,
            pixChave: pixChaveLimpa,
            pixNome: pixNomeLimpo,
            motorista: motoristaLimpo,
            placa: placa.trim().toUpperCase(),
            obs: obs.trim(),
            totais: totaisPayload,
            comissaoPct: pctNum,
            comissaoCent,
            modeloRomaneio,
          }
        );
      } else {
        const novo = await criarPedido(empresaId, {
          numero: null,
          vendedorUid: usuario.uid,
          vendedorNome: usuario.nome,
          emissao,
          saida,
          hora,
          bloco: blocoCabLimpo,
          nft: nftCabLimpo,
          cliente: clienteSnapshot,
          itens: itensLimpos,
          extras: extrasCent,
          financeiro: financeiroLimpo,
          pixChave: pixChaveLimpa,
          pixNome: pixNomeLimpo,
          motorista: motoristaLimpo,
          placa: placa.trim().toUpperCase(),
          obs: obs.trim(),
          totais: totaisPayload,
          comissaoPct: pctNum,
          comissaoCent,
          modeloRomaneio,
          status: 'emitido',
          criadoEm: new Date().toISOString(),
        });

        await numerarPendentes(empresaId, usuario.perfil, usuario.uid);
        const recarregado =
          typeof navigator === 'undefined' || navigator.onLine
            ? await carregarPedido(empresaId, novo.id).catch(() => null)
            : null;
        onSalvo(recarregado || novo);
      }
    } catch (err) {
      setErro(formatarErroFirestore(err, 'Não foi possível salvar o pedido.'));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5 pb-24 sm:space-y-6 sm:pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {modoEdicao
              ? `Editar Pedido ${
                  pedidoInicial?.numero != null
                    ? `nº ${String(pedidoInicial.numero).padStart(4, '0')}`
                    : '(aguardando nº)'
                }`
              : 'Novo Pedido'}
          </h1>
          <p className="text-sm text-slate-500">
            Vendedor: {pedidoInicial?.vendedorNome || usuario.nome}
          </p>
        </div>
        {onCancelar && (
          <button
            type="button"
            onClick={onCancelar}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Voltar
          </button>
        )}
      </div>

      {/* Cabeçalho datas, bloco e NFT */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <h2 className="mb-3 text-base font-semibold text-slate-900">
          Cabeçalho
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-12">
          <label className="col-span-1 sm:col-span-3">
            <span className="block text-xs font-medium text-slate-700">
              Emissão
            </span>
            <input
              type="date"
              required
              value={emissao}
              onChange={(e) => setEmissao(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
          <label className="col-span-1 sm:col-span-3">
            <span className="block text-xs font-medium text-slate-700">
              Saída
            </span>
            <input
              type="date"
              value={saida}
              onChange={(e) => setSaida(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
          <label className="col-span-1 sm:col-span-2">
            <span className="block text-xs font-medium text-slate-700">
              Hora
            </span>
            <input
              type="time"
              value={hora}
              onChange={(e) => setHora(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
          <label className="col-span-1 sm:col-span-2">
            <span className="block text-xs font-medium text-slate-700">
              Bloco
            </span>
            <input
              type="text"
              maxLength={40}
              value={blocoCabecalho}
              onChange={(e) => setBlocoCabecalho(e.target.value)}
              placeholder="Ex.: 526"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
          <label className="col-span-2 sm:col-span-2">
            <span className="block text-xs font-medium text-slate-700">
              NFT
            </span>
            <input
              type="text"
              maxLength={40}
              value={nftCabecalho}
              onChange={(e) => setNftCabecalho(e.target.value)}
              placeholder="Ex.: 1042"
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Modelo do romaneio (PDF)
            </span>
            <span className="block text-[11px] text-slate-500">
              Sua última escolha fica salva como padrão nos próximos pedidos.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
              {MODELOS_ROMANEIO.map((m) => {
                const ativo = modeloRomaneio === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setModeloRomaneio(m.id);
                      void salvarPreferenciaModeloRomaneio(
                        empresaId,
                        m.id,
                        usuario.perfil === 'dono'
                      );
                    }}
                    className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      ativo
                        ? 'bg-[#1E7B4A] text-white shadow-sm'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setMostrarPreviewModelo(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1E7B4A] hover:text-[#1E7B4A] whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5" />
              Pré-visualizar
            </button>
          </div>
        </div>
      </section>

      {/* Cliente */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <h2 className="mb-3 text-base font-semibold text-slate-900">Cliente</h2>
        <div className="relative">
          <label className="block text-xs font-medium text-slate-700">
            Buscar ou cadastrar cliente (nome ou CNPJ) *
          </label>
          <input
            ref={buscaClienteRef}
            type="text"
            autoCapitalize="words"
            value={buscaCliente}
            onFocus={() => setMostrarSugestoesCliente(true)}
            onBlur={() => {
              setTimeout(() => setMostrarSugestoesCliente(false), 180);
              setBuscaCliente((v) =>
                /^[0-9.\-/\s]*$/.test(v) ? v : formatarNomeProprio(v)
              );
              setCliente((prev) => ({
                ...prev,
                nome: formatarNomeProprio(prev.nome),
              }));
            }}
            onChange={(e) => handleBuscaClienteChange(e.target.value)}
            placeholder="Digite o nome ou CNPJ..."
            className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
          />

          {buscandoCnpj && (
            <p className="mt-1.5 text-xs font-medium text-[#1E7B4A]">
              Consultando dados do CNPJ...
            </p>
          )}

          {mostrarSugestoesCliente &&
            (sugestoesCliente.length > 0 ||
              soDigitos(buscaCliente).length === 14) && (
              <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                {sugestoesCliente.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onMouseDown={() => selecionarCliente(c)}
                      className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-emerald-50"
                    >
                      <span className="font-medium text-slate-900">
                        {c.nome}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {c.cnpj ? formatarCNPJ(c.cnpj) : ''}
                      </span>
                    </button>
                  </li>
                ))}
                {soDigitos(buscaCliente).length === 14 &&
                  sugestoesCliente.length === 0 && (
                    <li>
                      <button
                        type="button"
                        onMouseDown={() =>
                          void executarBuscaCnpjCliente(buscaCliente)
                        }
                        className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-medium text-[#1E7B4A] hover:bg-emerald-50"
                      >
                        <span>
                          Puxar dados do CNPJ{' '}
                          {formatarCNPJ(soDigitos(buscaCliente))}
                        </span>
                      </button>
                    </li>
                  )}
              </ul>
            )}
        </div>

        {cliente.nome.trim() && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
            <span className="min-w-0 truncate text-sm font-semibold text-slate-900">
              {cliente.nome}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMostrarDetalhesCliente((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                {mostrarDetalhesCliente ? (
                  <>
                    Ocultar
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Dados
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCliente(CLIENTE_VAZIO);
                  setBuscaCliente('');
                  setErroCnpj('');
                  setAvisoConferenciaCnpj('');
                  setMostrarDetalhesCliente(false);
                  ultimoCnpjBuscadoRef.current = '';
                  setTimeout(() => buscaClienteRef.current?.focus(), 0);
                }}
                className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Trocar
              </button>
            </div>
          </div>
        )}

        {erroCnpj && (
          <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {erroCnpj}
          </p>
        )}
        {avisoConferenciaCnpj && (
          <p
            role="status"
            className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs sm:text-sm font-medium text-amber-950"
          >
            {avisoConferenciaCnpj}
          </p>
        )}

        {mostrarDetalhesCliente && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-600">
                CNPJ / CPF
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={cliente.cnpj ? formatarCNPJ(cliente.cnpj) : ''}
                onChange={(e) => handleCnpjClienteChange(e.target.value)}
                placeholder="00.000.000/0000-00"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-600">
                Insc. Estadual (IE)
              </span>
              <input
                type="text"
                value={cliente.ie}
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, ie: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-600">
                Fone / Fax
              </span>
              <input
                type="tel"
                value={cliente.fone}
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, fone: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-600">
                Endereço
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={cliente.endereco}
                onBlur={() =>
                  setCliente((prev) => ({
                    ...prev,
                    endereco: formatarNomeProprio(prev.endereco),
                  }))
                }
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, endereco: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-600">
                Cidade
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={cliente.cidade}
                onBlur={() =>
                  setCliente((prev) => ({
                    ...prev,
                    cidade: formatarNomeProprio(prev.cidade),
                  }))
                }
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, cidade: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-1">
              <span className="block text-xs font-medium text-slate-600">
                UF
              </span>
              <input
                type="text"
                maxLength={2}
                value={cliente.uf}
                onChange={(e) =>
                  setCliente((prev) => ({
                    ...prev,
                    uf: e.target.value.toUpperCase(),
                  }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base sm:text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-2">
              <span className="block text-xs font-medium text-slate-600">
                CEP
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={cliente.cep}
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, cep: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-600">
                Contato I
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={cliente.contato}
                onBlur={() =>
                  setCliente((prev) => ({
                    ...prev,
                    contato: formatarNomeProprio(prev.contato),
                  }))
                }
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, contato: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-600">
                Contato II
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={cliente.contato2 || ''}
                onBlur={() =>
                  setCliente((prev) => ({
                    ...prev,
                    contato2: formatarNomeProprio(prev.contato2),
                  }))
                }
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, contato2: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-600">
                E-mail
              </span>
              <input
                type="email"
                value={cliente.email}
                onChange={(e) =>
                  setCliente((prev) => ({ ...prev, email: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
          </div>
        )}
      </section>

      {/* Itens */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Chapas / Itens ({itens.length})
            </h2>
            <p className="text-xs text-slate-500">
              Lance vários materiais de uma vez ou toque no campo de material
              para escolher da lista.
            </p>
          </div>
          <button
            type="button"
            onClick={adicionarItemAoFinal}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E7B4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17633b] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Adicionar item
          </button>
        </div>

        {/* Lançamento rápido em lote (ideal no celular) */}
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 sm:p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-950">
            <Zap className="h-4 w-4 text-[#1E7B4A]" />
            Lançamento rápido (vários materiais de uma vez)
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={textoRapido}
              onChange={(e) => {
                setTextoRapido(e.target.value);
                if (avisoRapido) setAvisoRapido('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  aplicarListaRapida();
                }
              }}
              placeholder="Ex.: 01 verde, 03 preto, 05 verde guatemala"
              className="h-11 flex-1 rounded-lg border border-emerald-300 bg-white px-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E7B4A] focus:outline-none"
            />
            <button
              type="button"
              onClick={aplicarListaRapida}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17633b] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Adicionar lista
            </button>
          </div>

          {materiais.length > 0 && (
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="shrink-0 text-[11px] font-medium text-emerald-900">
                Toque rápido:
              </span>
              {materiais.slice(0, 12).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => adicionarMaterialRapidoChip(m)}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-emerald-100 active:bg-emerald-200"
                >
                  <Plus className="h-3 w-3 text-[#1E7B4A]" />
                  {m.nome}
                </button>
              ))}
            </div>
          )}

          {avisoRapido && (
            <p className="mt-2 text-xs font-medium text-emerald-900">
              {avisoRapido}
            </p>
          )}
        </div>

        <datalist id="blocos-estoque-datalist">
          {estoque
            .filter((l) => l.qtdDisponivel > 0)
            .map((l) => (
              <option key={l.id} value={l.bloco}>
                {l.material} · {l.qtdDisponivel} ch. ·{' '}
                {fmtDecimalInput(l.largura)}×{fmtDecimalInput(l.altura)} m
              </option>
            ))}
        </datalist>

        <div className="space-y-3 sm:space-y-4">
          {itens.map((it, idx) => {
            const calcLinha = totais.linhas[idx];
            const loteVinculado = it.loteId
              ? estoque.find((l) => l.id === it.loteId)
              : undefined;
            const disponivelEfetivo = loteVinculado
              ? loteVinculado.qtdDisponivel +
                (qtdOriginalPorLote.get(loteVinculado.id) || 0)
              : 0;
            const totalNoPedidoDesseLote = it.loteId
              ? itens
                  .filter((x) => x.loteId === it.loteId)
                  .reduce((s, x) => s + (Math.round(Number(x.qtd)) || 0), 0)
              : 0;
            const restanteAposPedido =
              disponivelEfetivo - totalNoPedidoDesseLote;

            const sugestoesDropdown = buscarMateriaisSugestoes(
              it.material,
              materiais,
              12
            );
            const blocoVisivel = Boolean(
              it.mostrarBloco || it.loteId || it.bloco || it.nft
            );
            const temaVerdeAlternado = idx % 2 === 0;
            const cardCorClasses = temaVerdeAlternado
              ? 'border-emerald-200 border-l-4 border-l-[#1E7B4A] bg-emerald-50/75'
              : 'border-teal-300 border-l-4 border-l-teal-700 bg-teal-50/80';
            const divisorCorClasses = temaVerdeAlternado
              ? 'border-emerald-200/80'
              : 'border-teal-200/80';
            const badgeCorClasses = temaVerdeAlternado
              ? 'bg-[#1E7B4A] text-white'
              : 'bg-teal-700 text-white';
            const totalCorClasses = temaVerdeAlternado
              ? 'text-[#1E7B4A]'
              : 'text-teal-800';
            const blocoBadgeCorClasses = temaVerdeAlternado
              ? 'bg-emerald-100 text-emerald-900'
              : 'bg-teal-100 text-teal-900';

            return (
              <div
                key={it.idLocal}
                className={`rounded-xl border p-3 sm:p-4 transition-colors ${cardCorClasses}`}
              >
                {/* Cabeçalho compacto do item */}
                <div
                  className={`mb-2.5 flex items-center justify-between gap-2 border-b pb-2 ${divisorCorClasses}`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`inline-flex h-6 min-w-[26px] items-center justify-center rounded-md px-1.5 font-mono text-xs font-bold ${badgeCorClasses}`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {it.material.trim() || 'Novo material'}
                    </span>
                    {it.bloco && (
                      <span
                        className={`hidden rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium sm:inline ${blocoBadgeCorClasses}`}
                      >
                        Bloco {it.bloco}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      className={`font-mono text-xs font-bold tabular-nums sm:text-sm ${totalCorClasses}`}
                    >
                      {fmtMts3(calcLinha.qtd, calcLinha.liqL, calcLinha.liqH)} m² · R${' '}
                      {fmtCent(calcLinha.totalCent)}
                    </span>
                    {itens.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setItens((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Remover item"
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-red-200 bg-white px-2 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="sr-only sm:not-sr-only sm:ml-1">
                          Remover
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 1. Quantidade e Material */}
                <div className="grid grid-cols-12 gap-2.5 sm:gap-3">
                  <div className="col-span-5 sm:col-span-3">
                    <span className="block text-xs font-medium text-slate-700">
                      Quantidade
                    </span>
                    <div className="mt-1 flex items-center">
                      <button
                        type="button"
                        aria-label="Diminuir quantidade"
                        onClick={() => {
                          const novaQtd = Math.max(
                            1,
                            (Math.round(Number(it.qtd)) || 1) - 1
                          );
                          atualizarItem(idx, {
                            qtd: novaQtd,
                            qtdTexto: String(novaQtd),
                          });
                        }}
                        className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-l-lg border border-r-0 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={it.qtdTexto}
                        onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                        onChange={(e) => {
                          const texto = limparTextoInteiro(e.target.value);
                          const n = texto ? Math.max(1, Number(texto)) : 0;
                          atualizarItem(idx, {
                            qtdTexto: texto,
                            qtd: n,
                          });
                        }}
                        onBlur={() => {
                          const n = Math.max(1, Math.round(Number(it.qtdTexto)) || 1);
                          atualizarItem(idx, {
                            qtd: n,
                            qtdTexto: String(n),
                          });
                        }}
                        className="h-11 w-full min-w-0 border border-slate-300 bg-white px-1 text-right font-mono text-base sm:text-sm font-semibold tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Aumentar quantidade"
                        onClick={() => {
                          const novaQtd =
                            (Math.round(Number(it.qtd)) || 0) + 1;
                          atualizarItem(idx, {
                            qtd: novaQtd,
                            qtdTexto: String(novaQtd),
                          });
                        }}
                        className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-r-lg border border-l-0 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="relative col-span-7 sm:col-span-9">
                    <label className="block text-xs font-medium text-slate-700">
                      Material *
                    </label>
                    <input
                      type="text"
                      autoComplete="off"
                      value={it.material}
                      onFocus={() => setItemDropdownAberto(it.idLocal)}
                      onBlur={() =>
                        setTimeout(() => {
                          setItemDropdownAberto((cur) =>
                            cur === it.idLocal ? null : cur
                          );
                          atualizarItem(idx, {
                            material: formatarNomeMaterial(it.material),
                          });
                        }, 180)
                      }
                      onChange={(e) => {
                        selecionarMaterialNoItem(idx, e.target.value);
                        setItemDropdownAberto(it.idLocal);
                      }}
                      placeholder="Toque para escolher ou digite..."
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                    />

                    {itemDropdownAberto === it.idLocal &&
                      sugestoesDropdown.length > 0 && (
                        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                          {sugestoesDropdown.map((m) => (
                            <li key={m.id}>
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  selecionarMaterialObjetoNoItem(idx, m);
                                  setItemDropdownAberto(null);
                                }}
                                className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-emerald-50 active:bg-emerald-100"
                              >
                                <span className="font-medium text-slate-900">
                                  {m.nome}
                                </span>
                                <span className="shrink-0 text-xs text-slate-500">
                                  {m.tipo} ·{' '}
                                  {m.descPadraoCm === 0
                                    ? 'sem desc.'
                                    : `${m.descPadraoCm} cm`}
                                  {Number(m.precoM2) > 0
                                    ? ` · R$ ${fmtDecimalInput(m.precoM2)}`
                                    : ''}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                  </div>

                  {it.sugestoesRapidas && it.sugestoesRapidas.length > 1 && (
                    <div className="col-span-12 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
                      <span className="text-[11px] font-medium text-amber-900">
                        Qual material?
                      </span>
                      {it.sugestoesRapidas.map((sug) => (
                        <button
                          key={sug.id}
                          type="button"
                          onClick={() => selecionarMaterialObjetoNoItem(idx, sug)}
                          className="min-h-[32px] rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-amber-100"
                        >
                          {sug.nome}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Tipo, ESP e Acabamento */}
                <div className="mt-2.5 grid grid-cols-12 gap-2.5 sm:gap-3">
                  <label className="col-span-5 sm:col-span-4">
                    <span className="block text-xs font-medium text-slate-700">
                      Tipo
                    </span>
                    <select
                      value={it.tipo || 'Granito'}
                      onChange={(e) => {
                        const novoTipo = normalizarTipoMaterial(e.target.value);
                        atualizarItem(idx, {
                          tipo: novoTipo,
                          descCm: descontoPadraoPorTipo(novoTipo),
                        });
                      }}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                    >
                      {MATERIAL_TIPOS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                      {it.tipo &&
                        !(MATERIAL_TIPOS as readonly string[]).includes(
                          it.tipo
                        ) && <option value={it.tipo}>{it.tipo}</option>}
                    </select>
                  </label>

                  <label className="col-span-3 sm:col-span-4">
                    <span className="block text-xs font-medium text-slate-700">
                      ESP (cm)
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={it.espTexto}
                      placeholder="2"
                      onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                      onChange={(e) => {
                        const texto = limparTextoDecimal(e.target.value);
                        atualizarItem(idx, {
                          espTexto: texto,
                          esp: parseDecimalInput(texto),
                        });
                      }}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                    />
                  </label>

                  <label className="col-span-4 sm:col-span-4">
                    <span className="block text-xs font-medium text-slate-700">
                      Acabamento
                    </span>
                    <select
                      value={it.acabamento || 'Polido'}
                      onChange={(e) =>
                        atualizarItem(idx, { acabamento: e.target.value })
                      }
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                    >
                      {ACABAMENTOS_MATERIAL.map((acab) => (
                        <option key={acab} value={acab}>
                          {acab}
                        </option>
                      ))}
                      {it.acabamento &&
                        !(
                          ACABAMENTOS_MATERIAL as readonly string[]
                        ).includes(it.acabamento) && (
                          <option value={it.acabamento}>
                            {it.acabamento}
                          </option>
                        )}
                    </select>
                  </label>
                </div>

                {/* 3. Comp. bruto x Altura bruta e Desconto */}
                <div className="mt-2.5 grid grid-cols-12 gap-2.5 sm:gap-3">
                  <label className="col-span-4">
                    <span className="block text-xs font-medium text-slate-700">
                      Comp. bruto (m)
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={it.larguraTexto}
                      placeholder="3,00"
                      onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                      onBlur={() => {
                        const medida = parseMedidaInput(it.larguraTexto);
                        atualizarItem(idx, {
                          largura: medida,
                          larguraTexto: formatarMedidaInput(medida),
                        });
                      }}
                      onChange={(e) => {
                        const texto = limparTextoDecimal(e.target.value);
                        atualizarItem(idx, {
                          larguraTexto: texto,
                          largura: parseMedidaInput(texto),
                        });
                      }}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                    />
                  </label>

                  <label className="col-span-4">
                    <span className="block text-xs font-medium text-slate-700">
                      Altura bruta (m)
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={it.alturaTexto}
                      placeholder="2,00"
                      onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                      onBlur={() => {
                        const medida = parseMedidaInput(it.alturaTexto);
                        atualizarItem(idx, {
                          altura: medida,
                          alturaTexto: formatarMedidaInput(medida),
                        });
                      }}
                      onChange={(e) => {
                        const texto = limparTextoDecimal(e.target.value);
                        atualizarItem(idx, {
                          alturaTexto: texto,
                          altura: parseMedidaInput(texto),
                        });
                      }}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                    />
                  </label>

                  <label className="col-span-4">
                    <span className="block text-xs font-medium text-slate-700">
                      Desconto
                    </span>
                    <select
                      value={it.descCm}
                      onChange={(e) =>
                        atualizarItem(idx, {
                          descCm: Number(e.target.value) as DescontoCm,
                        })
                      }
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                    >
                      {DESCONTOS_CM.map((d) => (
                        <option key={d} value={d}>
                          {d === 0 ? '0 cm' : `${d} cm`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* 4. Resultado da medida líquida e Preço/m² */}
                <div className="mt-2.5 grid grid-cols-12 gap-2.5 sm:gap-3">
                  <div className="col-span-7 sm:col-span-8">
                    <span className="block text-xs font-medium text-slate-700">
                      Medida líquida
                    </span>
                    <div
                      className={`mt-1 flex h-11 items-center justify-between gap-2 rounded-lg border bg-white px-3 font-mono text-xs sm:text-sm font-semibold text-slate-900 tabular-nums ${
                        temaVerdeAlternado
                          ? 'border-emerald-300'
                          : 'border-teal-300'
                      }`}
                    >
                      <span>
                        {fmtMM(calcLinha.liqL)} × {fmtMM(calcLinha.liqH)}
                      </span>
                      <span className={totalCorClasses}>
                        {fmtMts3(calcLinha.qtd, calcLinha.liqL, calcLinha.liqH)} m²
                      </span>
                    </div>
                  </div>

                  <label className="col-span-5 sm:col-span-4">
                    <span className="block text-xs font-medium text-slate-700">
                      Preço/m² (R$)
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={it.precoM2Texto}
                      placeholder="0,00"
                      onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                      onChange={(e) => {
                        const texto = limparTextoDecimal(e.target.value);
                        atualizarItem(idx, {
                          precoM2Texto: texto,
                          precoM2: parseDecimalInput(texto),
                        });
                      }}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                    />
                  </label>
                </div>

                {/* Opções extras compactas: Bloco e Trinca */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      atualizarItem(idx, { mostrarBloco: !blocoVisivel })
                    }
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      it.loteId || it.bloco || it.nft
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Package className="h-3.5 w-3.5" />
                    {it.bloco ? `Bloco ${it.bloco}` : 'Bloco'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (it.apontarTrinca) {
                        atualizarItem(idx, {
                          apontarTrinca: false,
                          trincaDesenho: '',
                          trincaObs: '',
                        });
                      } else {
                        atualizarItem(idx, { apontarTrinca: true });
                      }
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      it.apontarTrinca
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {it.apontarTrinca ? 'Trinca marcada' : 'Apontar trinca'}
                  </button>
                </div>

                {/* Painel minimalista: Bloco / NFT */}
                {blocoVisivel && (
                  <div className="mt-3 grid grid-cols-12 gap-2.5 rounded-lg border border-slate-200 bg-white p-3">
                    <label className="col-span-6 sm:col-span-3">
                      <span className="block text-xs font-medium text-slate-700">
                        Nº do Bloco
                      </span>
                      <input
                        type="text"
                        list="blocos-estoque-datalist"
                        value={it.bloco || ''}
                        onChange={(e) =>
                          digitarNumeroBlocoNoItem(idx, e.target.value)
                        }
                        placeholder="Ex.: 526"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                      />
                    </label>

                    <label className="col-span-6 sm:col-span-3">
                      <span className="block text-xs font-medium text-slate-700">
                        NFT
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={it.nft || ''}
                        onChange={(e) =>
                          atualizarItem(idx, { nft: e.target.value })
                        }
                        placeholder="Ex.: 1042"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                      />
                    </label>

                    <label className="col-span-12 sm:col-span-6">
                      <span className="block text-xs font-medium text-slate-700">
                        Estoque
                      </span>
                      <select
                        value={it.loteId || ''}
                        onChange={(e) =>
                          selecionarLoteNoItem(idx, e.target.value)
                        }
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                      >
                        <option value="">Manual</option>
                        {estoque
                          .filter(
                            (l) => l.qtdDisponivel > 0 || l.id === it.loteId
                          )
                          .map((l) => {
                            const disp =
                              l.qtdDisponivel +
                              (qtdOriginalPorLote.get(l.id) || 0);
                            return (
                              <option key={l.id} value={l.id}>
                                Bloco {l.bloco} · {l.material} ({disp} ch.)
                              </option>
                            );
                          })}
                      </select>
                    </label>

                    {loteVinculado && (
                      <p
                        className={`col-span-12 text-xs font-medium ${
                          restanteAposPedido < 0
                            ? 'text-red-700'
                            : 'text-[#1E7B4A]'
                        }`}
                      >
                        {restanteAposPedido < 0
                          ? `Saldo insuficiente no bloco ${loteVinculado.bloco}: ${disponivelEfetivo} ch. disponível(is).`
                          : `Saldo após salvar: ${restanteAposPedido} ch.`}
                      </p>
                    )}
                  </div>
                )}

                {/* Painel expansível: Aponte a trinca */}
                {it.apontarTrinca && (
                  <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                    <ChapaTrincaCanvas
                      largura={it.largura}
                      altura={it.altura}
                      valor={it.trincaDesenho}
                      onChange={(dataUrl) =>
                        atualizarItem(idx, { trincaDesenho: dataUrl })
                      }
                    />
                    <label className="block">
                      <span className="block text-xs font-medium text-slate-700">
                        Observação da trinca / fissura (opcional)
                      </span>
                      <input
                        type="text"
                        value={it.trincaObs || ''}
                        onChange={(e) =>
                          atualizarItem(idx, { trincaObs: e.target.value })
                        }
                        placeholder="Ex.: Trinca leve no canto superior direito (aprox. 15 cm)"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div ref={itensFimRef} className="mt-4">
          <button
            type="button"
            onClick={adicionarItemAoFinal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 px-4 py-2.5 text-sm font-semibold text-[#1E7B4A] hover:bg-emerald-50 active:bg-emerald-100"
          >
            <Plus className="h-4 w-4" />
            Adicionar outro material / item
          </button>
        </div>
      </section>

      {/* Valores Extras do Cliente e Resumo */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-7 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Valores Extras do Pedido (Cliente)
            </h2>
            <p className="text-xs text-slate-500">
              Valores cobrados ou abatidos diretamente no total do pedido do
              cliente.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ['desconto', 'Desconto'],
                ['ipi', 'IPI'],
                ['seguro', 'Seguro'],
                ['frete', 'Frete'],
                ['outros', 'Outros'],
              ] as const
            ).map(([k, label]) => {
              const modo = extrasModo[k];
              return (
                <div key={k}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-medium text-slate-700">
                      {label}
                    </span>
                    <div className="inline-flex rounded-md border border-slate-300 bg-slate-100 p-0.5">
                      {(['R$', '%'] as const).map((opcao) => (
                        <button
                          key={opcao}
                          type="button"
                          onClick={() => alternarModoExtra(k, opcao)}
                          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                            modo === opcao
                              ? 'bg-[#1E7B4A] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opcao}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="relative mt-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={extrasReais[k]}
                      onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                      onChange={(e) =>
                        setExtrasReais((prev) => ({
                          ...prev,
                          [k]: limparTextoDecimal(e.target.value),
                        }))
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 pr-9 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono text-xs text-slate-400">
                      {modo}
                    </span>
                  </div>
                  {modo === '%' && (
                    <span className="mt-1 block text-right font-mono text-[11px] font-medium text-[#1E7B4A] tabular-nums">
                      = R$ {fmtCent(extrasCent[k])}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6 lg:col-span-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Resumo ao Vivo
          </h2>
          <table className="w-full border-collapse text-sm">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-2 text-slate-600">Quantidade de chapas</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {String(totais.qtd).padStart(3, '0')}
                </td>
              </tr>
              <tr>
                <td className="py-2 text-slate-600">m² bruto</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {fmtCent(totais.m2BrutoCent)} m²
                </td>
              </tr>
              <tr>
                <td className="py-2 text-slate-600">m² líquido</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  {fmtCent(totais.m2LiqCent)} m²
                </td>
              </tr>
              <tr>
                <td className="py-2 text-slate-600">Subtotal itens</td>
                <td className="py-2 text-right font-mono tabular-nums">
                  R$ {fmtCent(totais.subtotal)}
                </td>
              </tr>
              <tr>
                <td className="py-2 font-semibold text-slate-900">Total</td>
                <td className="py-2 text-right font-mono text-base font-bold text-[#1E7B4A] tabular-nums">
                  R$ {fmtCent(totais.total)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      {/* Comissão do Vendedor (separada dos valores pagos pelo cliente) */}
      <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Comissão do Vendedor (Controle Interno)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Campo exclusivo para controle interno de comissão. Não altera o
              total cobrado do cliente e nunca aparece no PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <label className="w-36">
              <span className="block text-xs font-medium text-slate-700">
                Comissão (%)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={comissaoPct}
                onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                onChange={(e) => setComissaoPct(limparTextoDecimal(e.target.value))}
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <div className="min-w-[160px] rounded-lg border border-slate-200 bg-white px-3.5 py-2">
              <span className="block text-[11px] font-medium text-slate-500">
                Valor da comissão ({pctNum}%)
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                R$ {fmtCent(comissaoCent)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Financeiro */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Financeiro / Parcelas
            </h2>
            <p className="text-xs text-slate-500">
              Soma das parcelas: R$ {fmtCent(somaParcelasCent)} de R${' '}
              {fmtCent(totais.total)}
            </p>
          </div>
          <button
            type="button"
            onClick={adicionarParcela}
            className="min-h-[40px] rounded-lg border border-[#1E7B4A] bg-white px-4 py-2 text-xs font-semibold text-[#1E7B4A] hover:bg-emerald-50"
          >
            Adicionar parcela
          </button>
        </div>

        {parcelas.length > 0 && diferencaFinanceiroCent !== 0 && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            Atenção: a soma das parcelas (R$ {fmtCent(somaParcelasCent)}) difere
            do total do pedido (R$ {fmtCent(totais.total)}) em R${' '}
            {fmtCent(Math.abs(diferencaFinanceiroCent))}.
          </p>
        )}

        {parcelas.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhuma parcela adicionada. Clique em Adicionar parcela se desejar
            detalhar a cobrança no romaneio.
          </p>
        ) : (
          <div className="space-y-3">
            {parcelas.map((p, idx) => (
              <div
                key={p.idLocal}
                className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12 sm:items-end"
              >
                <label className="sm:col-span-3">
                  <span className="block text-xs font-medium text-slate-700">
                    Doc
                  </span>
                  <select
                    value={p.doc}
                    onChange={(e) =>
                      atualizarParcela(idx, { doc: e.target.value })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                  >
                    {DOCS_FINANCEIRO.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-700">
                    Dias
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={p.diasTexto}
                    onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                    onChange={(e) => {
                      const texto = limparTextoInteiro(e.target.value);
                      const d = texto ? Number(texto) : 0;
                      atualizarParcela(idx, {
                        diasTexto: texto,
                        dias: d,
                        vencimento: somarDiasISO(emissao, d),
                      });
                    }}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                  />
                </label>

                <label className="sm:col-span-3">
                  <span className="block text-xs font-medium text-slate-700">
                    Vencimento
                  </span>
                  <input
                    type="date"
                    value={p.vencimento}
                    onChange={(e) =>
                      atualizarParcela(idx, { vencimento: e.target.value })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                  />
                </label>

                <label className="sm:col-span-3">
                  <span className="block text-xs font-medium text-slate-700">
                    Valor (R$)
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={p.valorReais}
                    onFocus={(e) => moverCursorParaDireita(e.currentTarget)}
                    onChange={(e) =>
                      atualizarParcela(idx, {
                        valorReais: limparTextoDecimal(e.target.value),
                      })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                  />
                </label>

                <div className="col-span-2 flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() =>
                      setParcelas((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="min-h-[38px] text-xs font-medium text-red-700 hover:underline"
                  >
                    Remover
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 border-t border-slate-200 pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Dados para pagamento via PIX (opcional)
              </h3>
              <p className="text-xs text-slate-500">
                Informe a chave PIX e o nome do favorecido para o cliente efetuar
                o pagamento.
              </p>
            </div>
            {(empresa?.pixChave || empresa?.pixNome) && (
              <button
                type="button"
                onClick={() => {
                  if (empresa?.pixChave) setPixChave(empresa.pixChave);
                  if (empresa?.pixNome) setPixNome(empresa.pixNome);
                }}
                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Usar PIX da empresa
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Chave PIX
              </span>
              <input
                type="text"
                value={pixChave}
                onChange={(e) => setPixChave(e.target.value)}
                placeholder="CNPJ, telefone, e-mail ou chave aleatória"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Nome do titular / favorecido do PIX
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={pixNome}
                onBlur={() => setPixNome((v) => formatarNomeProprio(v))}
                onChange={(e) => setPixNome(e.target.value)}
                placeholder="Ex.: Marmoraria Exemplo Ltda"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Transporte e Observações */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <h2 className="mb-3 text-base font-semibold text-slate-900">
          Transporte e Observações
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <label className="sm:col-span-6">
            <span className="block text-xs font-medium text-slate-700">
              Motorista
            </span>
            <input
              type="text"
              autoCapitalize="words"
              value={motorista}
              onBlur={() => setMotorista((v) => formatarNomeProprio(v))}
              onChange={(e) => setMotorista(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
          <label className="sm:col-span-6">
            <span className="block text-xs font-medium text-slate-700">
              Placa
            </span>
            <input
              type="text"
              value={placa}
              onChange={(e) => setPlaca(e.target.value.toUpperCase())}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
          <label className="sm:col-span-12">
            <span className="block text-xs font-medium text-slate-700">
              Observações
            </span>
            <textarea
              rows={3}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </label>
        </div>
      </section>

      {erro && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {erro}
        </p>
      )}

      <div className="flex justify-end gap-3">
        {onCancelar && (
          <button
            type="button"
            onClick={onCancelar}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={salvando}
          className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
        >
          {salvando
            ? 'Salvando pedido...'
            : modoEdicao
            ? 'Salvar alterações do pedido'
            : 'Salvar pedido'}
        </button>
      </div>

      {/* Barra fixa de resumo no rodapé (somente celular) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 py-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-slate-500 font-mono tabular-nums">
              {String(totais.qtd).padStart(2, '0')} ch. ·{' '}
              {fmtCent(totais.m2LiqCent)} m²
            </div>
            <div className="font-mono text-sm font-bold text-[#1E7B4A] tabular-nums">
              R$ {fmtCent(totais.total)}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={adicionarItemAoFinal}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#1E7B4A] bg-white px-3 py-2 text-xs font-semibold text-[#1E7B4A] active:bg-emerald-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Item
            </button>
            <button
              type="button"
              disabled={salvando}
              onClick={() => formRef.current?.requestSubmit()}
              className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white active:bg-[#17633b] disabled:opacity-60"
            >
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
      <PreviewModeloModal
        aberto={mostrarPreviewModelo}
        modeloInicial={modeloRomaneio}
        empresa={empresa ?? null}
        pedido={{
          numero: pedidoInicial?.numero ?? null,
          vendedorNome: pedidoInicial?.vendedorNome || usuario.nome,
          emissao,
          saida,
          hora,
          bloco: blocoCabecalho,
          nft: nftCabecalho,
          cliente,
          itens: itens
            .filter((it) => it.material.trim())
            .map((it) => ({
              qtd: it.qtd,
              material: it.material,
              tipo: it.tipo,
              acabamento: it.acabamento,
              esp: it.esp,
              largura: it.largura,
              altura: it.altura,
              descCm: it.descCm,
              precoM2: it.precoM2,
              bloco: it.bloco,
              nft: it.nft,
            })),
          obs,
          pixChave,
          pixNome,
          motorista,
          placa,
        }}
        onSelecionarModelo={(m) => {
          setModeloRomaneio(m);
          void salvarPreferenciaModeloRomaneio(
            empresaId,
            m,
            usuario.perfil === 'dono'
          );
        }}
        onFechar={() => setMostrarPreviewModelo(false)}
      />
    </form>
  );
}
