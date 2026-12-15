import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Camera, Film } from 'lucide-react';
import { EstoqueMidiaGaleria } from '../components/EstoqueMidiaGaleria.tsx';
import {
  DESCONTOS_CM,
  calcularItem,
  fmtCent,
  fmtMM,
  formatarMedidaInput,
  parseMedidaInput,
  type DescontoCm,
} from '../lib/calculo.ts';
import { normalizarTextoBusca } from '../lib/lancamentoRapido.ts';
import {
  MATERIAIS_COMUNS_CATALOGO,
  descontoPadraoPorTipo,
} from '../lib/materiaisComuns.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import {
  adicionarChapasAoLote,
  atualizarLoteEstoque,
  criarLoteEstoque,
  excluirLoteEstoque,
  excluirMidiaEstoque,
  listarEstoque,
  listarMateriais,
  listarMidiasEstoque,
} from '../services/firestoreService.ts';
import {
  ACABAMENTOS_MATERIAL,
  MATERIAL_TIPOS,
  formatarNomeMaterial,
  normalizarAcabamentoMaterial,
  normalizarTipoMaterial,
  type LoteEstoque,
  type Material,
  type MaterialTipo,
  type MidiaEstoque,
  type PerfilUsuario,
} from '../types/models.ts';

function hojeISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getDate()).padStart(2, '0')}`;
}

function fmtDataBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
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

type FiltroEstoque = 'todos' | 'disponiveis' | 'baixo' | 'esgotados';

type AbaEstoque = 'blocos' | 'midias';

export function EstoqueScreen({
  empresaId,
  perfil,
  usuarioUid,
  onUsarBlocoNoPedido,
}: {
  empresaId: string;
  perfil: PerfilUsuario;
  usuarioUid: string;
  onUsarBlocoNoPedido?: (lote: LoteEstoque) => void;
}) {
  const podeGerenciar = perfil === 'dono';

  const [aba, setAba] = useState<AbaEstoque>('blocos');
  const [blocoFiltroMidia, setBlocoFiltroMidia] = useState<string>('todos');
  const [abrirAdicionarMidia, setAbrirAdicionarMidia] = useState(false);

  const [lotes, setLotes] = useState<LoteEstoque[]>([]);
  const [materiais, setMateriais] = useState<Material[]>([]);
  const [midias, setMidias] = useState<MidiaEstoque[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroEstoque>('todos');

  // Formulário de entrada / edição
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [bloco, setBloco] = useState('');
  const [nft, setNft] = useState('');
  const [material, setMaterial] = useState('');
  const [tipo, setTipo] = useState<MaterialTipo>('Granito');
  const [acabamento, setAcabamento] = useState<string>('Polido');
  const [qtdTexto, setQtdTexto] = useState('50');
  const [qtdDisponivelTexto, setQtdDisponivelTexto] = useState('50');
  const [larguraTexto, setLarguraTexto] = useState('3,20');
  const [alturaTexto, setAlturaTexto] = useState('1,98');
  const [descCm, setDescCm] = useState<DescontoCm>(4);
  const [espTexto, setEspTexto] = useState('2');
  const [dataEntrada, setDataEntrada] = useState(hojeISO());
  const [observacao, setObservacao] = useState('');
  const [salvando, setSalvando] = useState(false);

  // Ações rápidas na linha
  const [loteSomandoId, setLoteSomandoId] = useState<string | null>(null);
  const [qtdSomarTexto, setQtdSomarTexto] = useState('');
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState<
    string | null
  >(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const [listaLotes, listaMat, listaMidias] = await Promise.all([
        listarEstoque(empresaId),
        listarMateriais(empresaId).catch(() => [] as Material[]),
        listarMidiasEstoque(empresaId).catch(() => [] as MidiaEstoque[]),
      ]);
      const nomesEmpresa = new Set(
        listaMat.map((m) => normalizarTextoBusca(m.nome))
      );
      const faltantesUniversais: Material[] = MATERIAIS_COMUNS_CATALOGO.filter(
        (m) => !nomesEmpresa.has(normalizarTextoBusca(m.nome))
      ).map((m, idx) => ({ id: `universal-${idx}`, ...m }));
      setLotes(listaLotes);
      setMateriais(
        [...listaMat, ...faltantesUniversais].sort((a, b) =>
          a.nome.localeCompare(b.nome)
        )
      );
      setMidias(listaMidias);
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível carregar o estoque.')
      );
    } finally {
      setCarregando(false);
    }
  }, [empresaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const limparFormulario = () => {
    setEditandoId(null);
    setBloco('');
    setNft('');
    setMaterial('');
    setTipo('Granito');
    setAcabamento('Polido');
    setQtdTexto('');
    setQtdDisponivelTexto('');
    setLarguraTexto('3,20');
    setAlturaTexto('1,98');
    setDescCm(4);
    setEspTexto('2');
    setDataEntrada(hojeISO());
    setObservacao('');
  };

  const selecionarMaterial = (nomeDigitado: string) => {
    setMaterial(nomeDigitado);
    const encontrado = materiais.find(
      (m) => m.nome.toLowerCase() === nomeDigitado.trim().toLowerCase()
    );
    if (encontrado) {
      setTipo(normalizarTipoMaterial(encontrado.tipo));
      setDescCm(encontrado.descPadraoCm);
    }
  };

  const iniciarEdicao = (l: LoteEstoque) => {
    setErro('');
    setSucesso('');
    setEditandoId(l.id);
    setBloco(l.bloco);
    setNft(l.nft || '');
    setMaterial(formatarNomeMaterial(l.material));
    setTipo(normalizarTipoMaterial(l.tipo));
    setAcabamento(normalizarAcabamentoMaterial(l.acabamento));
    setQtdTexto(String(l.qtdInicial));
    setQtdDisponivelTexto(String(l.qtdDisponivel));
    setLarguraTexto(formatarMedidaInput(l.largura));
    setAlturaTexto(formatarMedidaInput(l.altura));
    setDescCm(l.descCm);
    setEspTexto(fmtDecimalInput(l.esp));
    setDataEntrada(l.dataEntrada || hojeISO());
    setObservacao(l.observacao || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const previewCalculo = useMemo(() => {
    const qtdNum = Math.max(0, Math.round(Number(qtdTexto) || 0));
    const larguraNum = parseMedidaInput(larguraTexto);
    const alturaNum = parseMedidaInput(alturaTexto);
    const r = calcularItem({
      qtd: qtdNum,
      largura: larguraNum,
      altura: alturaNum,
      descCm,
      precoM2: 0,
    });
    return {
      ...r,
      m2BrutoCent: Math.round(r.m2BrutoMM2 / 10000),
    };
  }, [qtdTexto, larguraTexto, alturaTexto, descCm]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!podeGerenciar) return;
    setErro('');
    setSucesso('');

    const blocoLimpo = bloco.trim();
    const materialLimpo = formatarNomeMaterial(material);
    const qtdInicial = Math.round(Number(qtdTexto) || 0);
    const qtdDisponivel = editandoId
      ? Math.max(0, Math.round(Number(qtdDisponivelTexto) || 0))
      : qtdInicial;
    const largura = parseMedidaInput(larguraTexto);
    const altura = parseMedidaInput(alturaTexto);
    const esp = parseDecimalInput(espTexto) || 2;

    if (!blocoLimpo) {
      setErro('Informe o número ou código do bloco.');
      return;
    }
    if (!materialLimpo) {
      setErro('Informe o nome do material.');
      return;
    }
    if (qtdInicial <= 0) {
      setErro('Informe a quantidade de chapas (maior que zero).');
      return;
    }
    if (largura <= 0 || altura <= 0) {
      setErro('Informe a largura e altura bruta em metros.');
      return;
    }

    setSalvando(true);
    try {
      const nftLimpo = nft.trim();
      const base = {
        bloco: blocoLimpo,
        ...(nftLimpo ? { nft: nftLimpo } : editandoId ? { nft: '' } : {}),
        material: materialLimpo,
        tipo: normalizarTipoMaterial(tipo),
        acabamento: normalizarAcabamentoMaterial(acabamento),
        esp,
        largura,
        altura,
        descCm,
        qtdInicial,
        qtdDisponivel,
        dataEntrada: dataEntrada || hojeISO(),
        ...(observacao.trim() ? { observacao: observacao.trim() } : {}),
      };

      if (editandoId) {
        await atualizarLoteEstoque(empresaId, editandoId, base);
        setSucesso(`Bloco ${blocoLimpo} atualizado com sucesso.`);
      } else {
        await criarLoteEstoque(empresaId, {
          ...base,
          criadoEm: new Date().toISOString(),
        });
        setSucesso(
          `Entrada registrada: ${qtdInicial} chapas de ${materialLimpo} (Bloco ${blocoLimpo}).`
        );
      }
      limparFormulario();
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível salvar a entrada no estoque.')
      );
    } finally {
      setSalvando(false);
    }
  };

  const handleSomarChapas = async (lote: LoteEstoque) => {
    const qtd = Math.round(Number(qtdSomarTexto) || 0);
    if (qtd <= 0) return;
    setErro('');
    setSucesso('');
    try {
      await adicionarChapasAoLote(empresaId, lote.id, qtd);
      setLoteSomandoId(null);
      setQtdSomarTexto('');
      setSucesso(
        `Adicionadas +${qtd} chapa(s) ao bloco ${lote.bloco} (${lote.material}).`
      );
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível somar chapas ao bloco.')
      );
    }
  };

  const handleExcluir = async (id: string) => {
    setErro('');
    setSucesso('');
    try {
      const midiasDoBloco = midias.filter((m) => m.loteId === id);
      await excluirLoteEstoque(empresaId, id);
      if (midiasDoBloco.length > 0) {
        await Promise.all(
          midiasDoBloco.map((m) =>
            excluirMidiaEstoque(empresaId, m).catch(() => undefined)
          )
        );
      }
      setConfirmandoExclusaoId(null);
      if (editandoId === id) {
        limparFormulario();
      }
      setSucesso('Registro de bloco excluído do estoque.');
      await carregar();
    } catch (err) {
      setErro(formatarErroFirestore(err, 'Não foi possível excluir o bloco.'));
    }
  };

  const midiasPorLote = useMemo(() => {
    const map = new Map<
      string,
      { fotos: number; videos: number; capa?: string }
    >();
    for (const m of midias) {
      const atual = map.get(m.loteId) || { fotos: 0, videos: 0 };
      if (m.tipo === 'foto') {
        atual.fotos += 1;
        if (!atual.capa) atual.capa = m.url;
      } else {
        atual.videos += 1;
        if (!atual.capa && m.miniatura) atual.capa = m.miniatura;
      }
      map.set(m.loteId, atual);
    }
    return map;
  }, [midias]);

  const abrirMidiasDoBloco = (loteId: string, temMidia: boolean) => {
    setBlocoFiltroMidia(loteId);
    setAbrirAdicionarMidia(!temMidia);
    setAba('midias');
  };

  const resumo = useMemo(() => {
    let blocosAtivos = 0;
    let totalChapas = 0;
    let totalM2LiqCent = 0;
    let saldoBaixo = 0;

    for (const l of lotes) {
      if (l.qtdDisponivel > 0) {
        blocosAtivos += 1;
        totalChapas += l.qtdDisponivel;
        const r = calcularItem({
          qtd: l.qtdDisponivel,
          largura: l.largura,
          altura: l.altura,
          descCm: l.descCm,
          precoM2: 0,
        });
        totalM2LiqCent += r.m2LiqCent;
        if (l.qtdDisponivel <= 5) {
          saldoBaixo += 1;
        }
      }
    }
    return { blocosAtivos, totalChapas, totalM2LiqCent, saldoBaixo };
  }, [lotes]);

  const lotesFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return lotes.filter((l) => {
      if (filtro === 'disponiveis' && l.qtdDisponivel <= 0) return false;
      if (filtro === 'baixo' && (l.qtdDisponivel <= 0 || l.qtdDisponivel > 5)) {
        return false;
      }
      if (filtro === 'esgotados' && l.qtdDisponivel > 0) return false;
      if (!termo) return true;
      return (
        l.bloco.toLowerCase().includes(termo) ||
        (l.nft || '').toLowerCase().includes(termo) ||
        l.material.toLowerCase().includes(termo) ||
        l.tipo.toLowerCase().includes(termo) ||
        (l.observacao || '').toLowerCase().includes(termo)
      );
    });
  }, [lotes, busca, filtro]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">
          Estoque de Chapas e Blocos
        </h1>
        <p className="text-sm text-slate-500">
          {podeGerenciar
            ? 'Registre a entrada de blocos e acompanhe automaticamente o saldo descontado nos pedidos.'
            : 'Consulte os blocos disponíveis no pátio e selecione diretamente nos seus pedidos.'}
        </p>
      </div>

      {/* Resumo quantitativo */}
      <section className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-y-0">
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">Blocos com saldo</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {resumo.blocosAtivos}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">
            Chapas disponíveis
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#1E7B4A] tabular-nums">
            {resumo.totalChapas}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">
            Área líquida em pátio
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {fmtCent(resumo.totalM2LiqCent)} m²
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-slate-500">
            Saldo baixo (até 5 ch.)
          </p>
          <p
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              resumo.saldoBaixo > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {resumo.saldoBaixo}
          </p>
        </div>
      </section>

      {/* Navegação entre Blocos e Galeria de Fotos e Vídeos */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setAba('blocos')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              aba === 'blocos'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Blocos e Saldos ({lotes.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setBlocoFiltroMidia('todos');
              setAbrirAdicionarMidia(false);
              setAba('midias');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              aba === 'midias'
                ? 'bg-white text-[#1E7B4A] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Fotos e Vídeos ({midias.length})
          </button>
        </div>
      </div>

      {aba === 'midias' ? (
        <EstoqueMidiaGaleria
          empresaId={empresaId}
          usuarioUid={usuarioUid}
          perfil={perfil}
          lotes={lotes}
          midias={midias}
          carregando={carregando}
          blocoFiltroInicial={blocoFiltroMidia}
          abrirAdicionarInicial={abrirAdicionarMidia}
          onRecarregar={carregar}
          onUsarBlocoNoPedido={onUsarBlocoNoPedido}
          onVoltarBlocos={() => setAba('blocos')}
        />
      ) : (
        <>
      {/* Painel de entrada para o Dono */}
      {podeGerenciar && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {editandoId
                  ? `Editar Bloco ${bloco}`
                  : 'Dar Entrada de Bloco / Chapas'}
              </h2>
              <p className="text-xs text-slate-500">
                Informe o número do bloco, quantidade de chapas e medidas brutas
                de entrada na empresa.
              </p>
            </div>
            {editandoId && (
              <button
                type="button"
                onClick={limparFormulario}
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <datalist id="estoque-materiais-datalist">
            {materiais.map((m) => (
              <option key={m.id} value={m.nome}>
                {m.tipo} ·{' '}
                {m.descPadraoCm === 0
                  ? 'sem desconto'
                  : `desc. ${m.descPadraoCm} cm`}
              </option>
            ))}
          </datalist>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-12 gap-3">
              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Bloco *
                </span>
                <input
                  type="text"
                  required
                  value={bloco}
                  onChange={(e) => setBloco(e.target.value)}
                  placeholder="Ex.: 526"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-semibold focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  NFT (opcional)
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={nft}
                  onChange={(e) => setNft(e.target.value)}
                  placeholder="Ex.: 1042"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  {editandoId ? 'Qtd entrada *' : 'Qtd chapas *'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={qtdTexto}
                  onChange={(e) =>
                    setQtdTexto(e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="50"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              {editandoId && (
                <label className="col-span-6 sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-700">
                    Saldo disp. *
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={qtdDisponivelTexto}
                    onChange={(e) =>
                      setQtdDisponivelTexto(e.target.value.replace(/\D/g, ''))
                    }
                    className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                  />
                </label>
              )}

              <label
                className={
                  editandoId
                    ? 'col-span-12 sm:col-span-4'
                    : 'col-span-12 sm:col-span-4'
                }
              >
                <span className="block text-xs font-medium text-slate-700">
                  Material *
                </span>
                <input
                  type="text"
                  list="estoque-materiais-datalist"
                  required
                  value={material}
                  onChange={(e) => selecionarMaterial(e.target.value)}
                  onBlur={() =>
                    setMaterial((prev) => formatarNomeMaterial(prev))
                  }
                  placeholder="Ex.: Verde Pérola"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Acabamento
                </span>
                <select
                  value={acabamento}
                  onChange={(e) => setAcabamento(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-[#1E7B4A] focus:outline-none"
                >
                  {ACABAMENTOS_MATERIAL.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Tipo
                </span>
                <select
                  value={tipo}
                  onChange={(e) => {
                    const novoTipo = e.target.value as MaterialTipo;
                    setTipo(novoTipo);
                    if (!editandoId) {
                      setDescCm(descontoPadraoPorTipo(novoTipo));
                    }
                  }}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-[#1E7B4A] focus:outline-none"
                >
                  {MATERIAL_TIPOS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Bruta larg. (m) *
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={larguraTexto}
                  onBlur={() =>
                    setLarguraTexto((v) =>
                      formatarMedidaInput(parseMedidaInput(v))
                    )
                  }
                  onChange={(e) =>
                    setLarguraTexto(limparTextoDecimal(e.target.value))
                  }
                  placeholder="3,20"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Bruta alt. (m) *
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={alturaTexto}
                  onBlur={() =>
                    setAlturaTexto((v) =>
                      formatarMedidaInput(parseMedidaInput(v))
                    )
                  }
                  onChange={(e) =>
                    setAlturaTexto(limparTextoDecimal(e.target.value))
                  }
                  placeholder="1,98"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Desconto (cm)
                </span>
                <select
                  value={descCm}
                  onChange={(e) =>
                    setDescCm(Number(e.target.value) as DescontoCm)
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-[#1E7B4A] focus:outline-none"
                >
                  {DESCONTOS_CM.map((d) => (
                    <option key={d} value={d}>
                      {d === 0 ? 'sem desconto' : `${d} cm`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  ESP (cm)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={espTexto}
                  onChange={(e) =>
                    setEspTexto(limparTextoDecimal(e.target.value))
                  }
                  placeholder="2"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Data entrada
                </span>
                <input
                  type="date"
                  value={dataEntrada}
                  onChange={(e) => setDataEntrada(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="col-span-6 sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Observação / Cavalete
                </span>
                <input
                  type="text"
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Ex.: Cavalete 2"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
                <span>
                  Bruta/chapa: {fmtMM(previewCalculo.brutoL)} ×{' '}
                  {fmtMM(previewCalculo.brutoH)}
                </span>
                <span>
                  Líquida/chapa: {fmtMM(previewCalculo.liqL)} ×{' '}
                  {fmtMM(previewCalculo.liqH)}
                </span>
                <span>
                  Total bruto: {fmtCent(previewCalculo.m2BrutoCent)} m²
                </span>
                <span className="font-semibold text-slate-900">
                  Total líquido: {fmtCent(previewCalculo.m2LiqCent)} m²
                </span>
              </div>
              <button
                type="submit"
                disabled={salvando}
                className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {salvando
                  ? 'Salvando...'
                  : editandoId
                  ? 'Salvar alterações'
                  : 'Registrar entrada'}
              </button>
            </div>
          </form>
        </section>
      )}

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erro}
        </p>
      )}
      {sucesso && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {sucesso}
        </p>
      )}

      {/* Listagem de blocos em estoque */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900 mr-2">
              Blocos ({lotesFiltrados.length})
            </h2>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['todos', 'Todos'],
                  ['disponiveis', 'Com saldo'],
                  ['baixo', 'Saldo baixo'],
                  ['esgotados', 'Esgotados'],
                ] as const
              ).map(([chave, rotulo]) => (
                <button
                  key={chave}
                  type="button"
                  onClick={() => setFiltro(chave)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    filtro === chave
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {rotulo}
                </button>
              ))}
            </div>
          </div>

          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar bloco, material ou cavalete..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none sm:w-72"
          />
        </div>

        {carregando ? (
          <p className="p-6 text-sm text-slate-500">Carregando estoque...</p>
        ) : lotesFiltrados.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            {lotes.length === 0
              ? 'Nenhum bloco cadastrado no estoque ainda.'
              : 'Nenhum bloco encontrado com esse filtro.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Bloco</th>
                  <th className="px-4 py-3">Material</th>
                  <th className="px-4 py-3">Fotos / Vídeos</th>
                  <th className="px-4 py-3 text-center">Med. Bruta</th>
                  <th className="px-4 py-3 text-right">Saldo</th>
                  <th className="px-4 py-3 text-right">Área Líq. Disp.</th>
                  <th className="px-4 py-3">Entrada</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lotesFiltrados.map((l) => {
                  const r = calcularItem({
                    qtd: l.qtdDisponivel,
                    largura: l.largura,
                    altura: l.altura,
                    descCm: l.descCm,
                    precoM2: 0,
                  });
                  const statusSaldo =
                    l.qtdDisponivel <= 0
                      ? { label: 'Esgotado', cls: 'text-red-700' }
                      : l.qtdDisponivel <= 5
                      ? { label: 'Saldo baixo', cls: 'text-amber-700' }
                      : { label: 'Disponível', cls: 'text-[#1E7B4A]' };

                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        <div>{l.bloco}</div>
                        {l.nft && (
                          <div className="text-[11px] font-normal text-slate-500">
                            NFT: {l.nft}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {formatarNomeMaterial(l.material)}
                        </div>
                        <div className="text-xs text-slate-500">
                          {normalizarTipoMaterial(l.tipo)} ·{' '}
                          {normalizarAcabamentoMaterial(l.acabamento)} · ESP{' '}
                          {l.esp} cm
                          {l.observacao ? ` · ${l.observacao}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {(() => {
                          const infoMidia = midiasPorLote.get(l.id);
                          const totalMidia =
                            (infoMidia?.fotos || 0) + (infoMidia?.videos || 0);
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                abrirMidiasDoBloco(l.id, totalMidia > 0)
                              }
                              className="inline-flex min-h-[34px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#1E7B4A] hover:bg-emerald-50/60"
                            >
                              {infoMidia?.capa ? (
                                <img
                                  src={infoMidia.capa}
                                  alt={`Prévia Bloco ${l.bloco}`}
                                  referrerPolicy="no-referrer"
                                  className="h-6 w-8 rounded object-cover"
                                />
                              ) : infoMidia?.videos ? (
                                <Film className="h-4 w-4 text-slate-600" />
                              ) : (
                                <Camera className="h-3.5 w-3.5 text-slate-500" />
                              )}
                              <span>
                                {totalMidia === 0
                                  ? 'Adicionar'
                                  : `${infoMidia?.fotos || 0}f · ${
                                      infoMidia?.videos || 0
                                    }v`}
                              </span>
                            </button>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {fmtMM(r.brutoL)} × {fmtMM(r.brutoH)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div
                          className={`font-mono font-semibold tabular-nums ${statusSaldo.cls}`}
                        >
                          {l.qtdDisponivel} / {l.qtdInicial} ch.
                        </div>
                        <div className={`text-[11px] font-medium ${statusSaldo.cls}`}>
                          {statusSaldo.label}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {fmtCent(r.m2LiqCent)} m²
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {fmtDataBR(l.dataEntrada)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {onUsarBlocoNoPedido && l.qtdDisponivel > 0 && (
                            <button
                              type="button"
                              onClick={() => onUsarBlocoNoPedido(l)}
                              className="min-h-[34px] rounded-md bg-[#1E7B4A] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#17633b] whitespace-nowrap"
                            >
                              Usar no pedido
                            </button>
                          )}

                          {podeGerenciar && (
                            <>
                              {loteSomandoId === l.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={qtdSomarTexto}
                                    onChange={(e) =>
                                      setQtdSomarTexto(
                                        e.target.value.replace(/\D/g, '')
                                      )
                                    }
                                    placeholder="+Qtd"
                                    className="h-8 w-14 rounded border border-slate-300 px-2 text-right font-mono text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSomarChapas(l)}
                                    className="min-h-[32px] rounded bg-[#1E7B4A] px-2 text-xs font-semibold text-white"
                                  >
                                    Somar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLoteSomandoId(null);
                                      setQtdSomarTexto('');
                                    }}
                                    className="min-h-[32px] rounded border border-slate-300 px-2 text-xs text-slate-600"
                                  >
                                    ×
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLoteSomandoId(l.id);
                                    setQtdSomarTexto('');
                                  }}
                                  className="min-h-[34px] rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                >
                                  + Chapas
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => iniciarEdicao(l)}
                                className="min-h-[34px] rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                              >
                                Editar
                              </button>

                              {confirmandoExclusaoId === l.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleExcluir(l.id)}
                                    className="min-h-[34px] rounded-md bg-red-700 px-2.5 py-1 text-xs font-semibold text-white"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmandoExclusaoId(null)}
                                    className="min-h-[34px] rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-600"
                                  >
                                    Não
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmandoExclusaoId(l.id)}
                                  className="min-h-[34px] rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                                >
                                  Excluir
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
