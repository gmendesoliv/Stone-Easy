import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Mail,
  MessageCircle,
  Wallet,
} from 'lucide-react';
import { AvisoAssinaturaBanner } from '../components/AvisoAssinaturaBanner.tsx';
import {
  alterarStatusUsuario,
  atualizarEmpresa,
  cancelarConvite,
  carregarNumeracaoEmpresa,
  criarConviteDono,
  criarEmpresaComConviteDono,
  listarConvitesEmpresa,
  listarEmpresas,
  listarUsuariosEmpresa,
} from '../services/firestoreService.ts';
import {
  consultarCnpjBrasilApi,
  formatarCNPJ,
  soDigitos,
} from '../lib/cnpj.ts';
import {
  avancarProximoCiclo,
  avaliarAssinatura,
  calcularProximoVencimentoMensal,
  formatarDataBR,
  formatarValorAssinatura,
  gerarMensagemCobranca,
  hojeIsoLocal,
  LABELS_STATUS_ASSINATURA,
  LABELS_TIPO_VENCIMENTO,
  somarDiasIso,
  type SituacaoAssinatura,
} from '../lib/assinatura.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import { prepararLogo } from '../lib/logo.ts';
import {
  formatarNomeProprio,
  type AssinaturaEmpresa,
  type Convite,
  type Empresa,
  type StatusAssinatura,
  type TipoVencimentoAssinatura,
  type Usuario,
} from '../types/models.ts';

const PIX_PADRAO_STORAGE_KEY = 'stoneeasy_superadmin_pix_v1';

interface FormEmpresaState {
  cnpj: string;
  razaoSocial: string;
  nome: string;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string;
  fone: string;
  ie: string;
  email: string;
  logo: string;
  mostrarLogo: boolean;
  logoAlturaCm: number;
  numeroInicial: string;
  emailDono: string;
  tipoVencimento: TipoVencimentoAssinatura;
  diaVencimento: number;
  valorMensalReais: string;
  periodoTesteDias: number;
  testeExpiraEm: string;
  proximoVencimento: string;
  cobrancaWhatsapp: string;
  cobrancaEmail: string;
  pixRecebimento: string;
  statusAssinatura: StatusAssinatura;
  observacaoCobranca: string;
}

function lerPixPadrao(): string {
  try {
    return localStorage.getItem(PIX_PADRAO_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function criarFormVazio(): FormEmpresaState {
  const hoje = hojeIsoLocal();
  return {
    cnpj: '',
    razaoSocial: '',
    nome: '',
    endereco: '',
    cidade: '',
    uf: '',
    cep: '',
    fone: '',
    ie: '',
    email: '',
    logo: '',
    mostrarLogo: true,
    logoAlturaCm: 2.5,
    numeroInicial: '',
    emailDono: '',
    tipoVencimento: 'mensal',
    diaVencimento: 10,
    valorMensalReais: '199,00',
    periodoTesteDias: 15,
    testeExpiraEm: somarDiasIso(hoje, 15),
    proximoVencimento: calcularProximoVencimentoMensal(10, somarDiasIso(hoje, 15)),
    cobrancaWhatsapp: '',
    cobrancaEmail: '',
    pixRecebimento: lerPixPadrao(),
    statusAssinatura: 'teste',
    observacaoCobranca: '',
  };
}

function parseValorCent(texto: string): number {
  const limpo = texto
    .replace(/\s+/g, '')
    .replace(/^R\$/i, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const num = Number(limpo);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

function formatCentParaInput(centavos: number): string {
  return (Math.max(0, centavos || 0) / 100).toFixed(2).replace('.', ',');
}

function badgeClassesPorSituacao(situacao: SituacaoAssinatura): string {
  switch (situacao) {
    case 'teste_ativo':
      return 'border-sky-200 bg-sky-50 text-sky-900';
    case 'teste_vencendo':
    case 'vence_hoje':
    case 'vencendo':
      return 'border-amber-200 bg-amber-50 text-amber-900';
    case 'teste_expirado':
    case 'atrasado':
    case 'suspenso':
      return 'border-red-200 bg-red-50 text-red-800';
    case 'em_dia':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900';
    case 'isento':
    default:
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

export function EmpresasScreen() {
  const [empresas, setEmpresas] = useState<
    (Empresa & { ultimoNumero?: number })[]
  >([]);
  const [carregando, setCarregando] = useState(true);
  const [form, setForm] = useState<FormEmpresaState>(() => criarFormVazio());
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editandoAssinaturaOriginal, setEditandoAssinaturaOriginal] =
    useState<AssinaturaEmpresa | null>(null);
  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [processandoLogo, setProcessandoLogo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [convitesEmpresa, setConvitesEmpresa] = useState<Convite[]>([]);
  const [usuariosEmpresa, setUsuariosEmpresa] = useState<Usuario[]>([]);
  const [carregandoAcessos, setCarregandoAcessos] = useState(false);
  const [novoEmailDono, setNovoEmailDono] = useState('');
  const [salvandoConvite, setSalvandoConvite] = useState(false);
  const [erroConvite, setErroConvite] = useState('');
  const [sucessoConvite, setSucessoConvite] = useState('');

  const [cobrancaAbertaId, setCobrancaAbertaId] = useState<string | null>(null);
  const [copiadoEmpresaId, setCopiadoEmpresaId] = useState<string | null>(null);
  const [processandoCobrancaId, setProcessandoCobrancaId] = useState<
    string | null
  >(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const lista = await listarEmpresas();
      const comNumeracao = await Promise.all(
        lista.map(async (emp) => {
          try {
            const ultimo = await carregarNumeracaoEmpresa(emp.id);
            return { ...emp, ultimoNumero: ultimo };
          } catch {
            return emp;
          }
        })
      );
      setEmpresas(comNumeracao);
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível carregar as empresas.')
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const resumoFinanceiro = useMemo(() => {
    let ativas = 0;
    let emTeste = 0;
    let atencao = 0;
    let receitaMensalCent = 0;

    for (const emp of empresas) {
      const aval = avaliarAssinatura(emp);
      if (
        aval.situacao === 'teste_ativo' ||
        aval.situacao === 'teste_vencendo'
      ) {
        emTeste += 1;
      }
      if (
        aval.situacao === 'teste_vencendo' ||
        aval.situacao === 'teste_expirado' ||
        aval.situacao === 'vence_hoje' ||
        aval.situacao === 'vencendo' ||
        aval.situacao === 'atrasado'
      ) {
        atencao += 1;
      }
      if (
        aval.situacao === 'em_dia' ||
        aval.situacao === 'vence_hoje' ||
        aval.situacao === 'vencendo'
      ) {
        ativas += 1;
      }
      if (
        emp.assinatura &&
        emp.assinatura.tipoVencimento !== 'isento' &&
        emp.assinatura.status !== 'suspenso'
      ) {
        receitaMensalCent += aval.valorCent;
      }
    }

    return { ativas, emTeste, atencao, receitaMensalCent };
  }, [empresas]);

  const handleBuscarCnpj = async () => {
    setErro('');
    setBuscandoCnpj(true);
    try {
      const dados = await consultarCnpjBrasilApi(form.cnpj);
      setForm((prev) => ({
        ...prev,
        cnpj: formatarCNPJ(dados.cnpj),
        razaoSocial: dados.razaoSocial || prev.razaoSocial,
        nome: dados.nomeFantasia || prev.nome,
        endereco: dados.endereco || prev.endereco,
        cidade: dados.cidade || prev.cidade,
        uf: dados.uf || prev.uf,
        cep: dados.cep || prev.cep,
        fone: dados.fone || prev.fone,
        email: dados.email || prev.email,
        cobrancaWhatsapp: prev.cobrancaWhatsapp || dados.fone || '',
        cobrancaEmail: prev.cobrancaEmail || dados.email || '',
      }));
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : 'Erro ao consultar o CNPJ.'
      );
    } finally {
      setBuscandoCnpj(false);
    }
  };

  const handleUploadLogo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErro('');
    setProcessandoLogo(true);
    try {
      const pngDataUrl = await prepararLogo(file);
      setForm((prev) => ({ ...prev, logo: pngDataUrl }));
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não foi possível identificar o logo nesta imagem.'
      );
    } finally {
      setProcessandoLogo(false);
      e.target.value = '';
    }
  };

  const carregarAcessos = useCallback(async (eid: string) => {
    setCarregandoAcessos(true);
    setErroConvite('');
    try {
      const [listaConvites, listaUsuarios] = await Promise.all([
        listarConvitesEmpresa(eid),
        listarUsuariosEmpresa(eid),
      ]);
      setConvitesEmpresa(listaConvites);
      setUsuariosEmpresa(listaUsuarios);
    } catch (err) {
      setErroConvite(
        formatarErroFirestore(
          err,
          'Não foi possível carregar os acessos da empresa.'
        )
      );
    } finally {
      setCarregandoAcessos(false);
    }
  }, []);

  const iniciarEdicao = (emp: Empresa) => {
    setErro('');
    setSucesso('');
    setErroConvite('');
    setSucessoConvite('');
    setNovoEmailDono('');
    setEditandoId(emp.id);
    setEditandoAssinaturaOriginal(emp.assinatura || null);

    const a = emp.assinatura;
    const hoje = hojeIsoLocal();
    const diaVenc = a?.diaVencimento || 10;

    setForm({
      cnpj: emp.cnpj ? formatarCNPJ(emp.cnpj) : '',
      razaoSocial: emp.razaoSocial || '',
      nome: emp.nome || '',
      endereco: emp.endereco || '',
      cidade: emp.cidade || '',
      uf: emp.uf || '',
      cep: emp.cep || '',
      fone: emp.fone || '',
      ie: emp.ie || '',
      email: emp.email || '',
      logo: emp.logo || '',
      mostrarLogo: emp.mostrarLogo !== false,
      logoAlturaCm: emp.logoAlturaCm || 2.5,
      numeroInicial: '',
      emailDono: '',
      tipoVencimento: a?.tipoVencimento || 'mensal',
      diaVencimento: diaVenc,
      valorMensalReais: a
        ? formatCentParaInput(a.valorMensalCent)
        : '199,00',
      periodoTesteDias: a?.periodoTesteDias ?? 0,
      testeExpiraEm: a?.testeExpiraEm || '',
      proximoVencimento:
        a?.proximoVencimento || calcularProximoVencimentoMensal(diaVenc, hoje),
      cobrancaWhatsapp: a?.cobrancaWhatsapp || emp.fone || '',
      cobrancaEmail: a?.cobrancaEmail || emp.email || '',
      pixRecebimento: a?.pixRecebimento || lerPixPadrao(),
      statusAssinatura: a?.status || 'ativo',
      observacaoCobranca: a?.observacao || '',
    });
    void carregarAcessos(emp.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelarEdicao = () => {
    setEditandoId(null);
    setEditandoAssinaturaOriginal(null);
    setForm(criarFormVazio());
    setErro('');
    setConvitesEmpresa([]);
    setUsuariosEmpresa([]);
    setNovoEmailDono('');
    setErroConvite('');
    setSucessoConvite('');
  };

  const aplicarDiasTeste = (dias: number) => {
    const d = Math.max(0, Math.round(dias));
    const hoje = hojeIsoLocal();
    const expira = d > 0 ? somarDiasIso(hoje, d) : '';
    setForm((prev) => ({
      ...prev,
      periodoTesteDias: d,
      testeExpiraEm: expira,
      statusAssinatura:
        d > 0
          ? 'teste'
          : prev.statusAssinatura === 'teste'
          ? 'ativo'
          : prev.statusAssinatura,
      proximoVencimento:
        d > 0 && prev.tipoVencimento !== 'isento'
          ? calcularProximoVencimentoMensal(prev.diaVencimento, expira)
          : prev.proximoVencimento ||
            calcularProximoVencimentoMensal(prev.diaVencimento, hoje),
    }));
  };

  const montarAssinaturaPayload = (): AssinaturaEmpresa => {
    const valorMensalCent =
      form.tipoVencimento === 'isento'
        ? 0
        : parseValorCent(form.valorMensalReais);
    const diaVenc = Math.min(31, Math.max(1, Math.round(form.diaVencimento || 10)));
    const pixLimpo = form.pixRecebimento.trim();

    if (pixLimpo) {
      try {
        localStorage.setItem(PIX_PADRAO_STORAGE_KEY, pixLimpo);
      } catch {
        // ignora quota de storage
      }
    }

    return {
      tipoVencimento: form.tipoVencimento,
      diaVencimento: diaVenc,
      valorMensalCent,
      periodoTesteDias: Math.max(0, Math.round(form.periodoTesteDias || 0)),
      testeExpiraEm: form.testeExpiraEm.trim(),
      proximoVencimento:
        form.tipoVencimento === 'isento' ? '' : form.proximoVencimento.trim(),
      cobrancaWhatsapp: (form.cobrancaWhatsapp || form.fone).trim(),
      cobrancaEmail: (form.cobrancaEmail || form.email || form.emailDono)
        .trim()
        .toLowerCase(),
      status: form.statusAssinatura,
      ...(pixLimpo ? { pixRecebimento: pixLimpo } : {}),
      ...(form.observacaoCobranca.trim()
        ? { observacao: form.observacaoCobranca.trim() }
        : {}),
      ...(editandoAssinaturaOriginal?.ultimoEnvioEm
        ? { ultimoEnvioEm: editandoAssinaturaOriginal.ultimoEnvioEm }
        : {}),
      ...(editandoAssinaturaOriginal?.ultimoPagamentoEm
        ? { ultimoPagamentoEm: editandoAssinaturaOriginal.ultimoPagamentoEm }
        : {}),
    };
  };

  const handleLiberarDono = async (e: FormEvent) => {
    e.preventDefault();
    if (!editandoId) return;
    setErroConvite('');
    setSucessoConvite('');
    const limpo = novoEmailDono.trim().toLowerCase();
    if (!limpo || !limpo.includes('@')) {
      setErroConvite('Informe um e-mail válido para o dono.');
      return;
    }
    setSalvandoConvite(true);
    try {
      await criarConviteDono(editandoId, limpo);
      setNovoEmailDono('');
      setSucessoConvite(
        `Acesso liberado para ${limpo}. Agora clique em "Sair" no topo, vá em "Primeiro acesso" e crie a conta com esse e-mail.`
      );
      await carregarAcessos(editandoId);
    } catch (err) {
      setErroConvite(
        formatarErroFirestore(err, 'Não foi possível liberar o acesso do dono.')
      );
    } finally {
      setSalvandoConvite(false);
    }
  };

  const handleCancelarConvite = async (emailConvite: string) => {
    if (!editandoId) return;
    setErroConvite('');
    setSucessoConvite('');
    try {
      await cancelarConvite(emailConvite);
      setSucessoConvite(`Convite de ${emailConvite} removido.`);
      await carregarAcessos(editandoId);
    } catch (err) {
      setErroConvite(
        formatarErroFirestore(err, 'Não foi possível remover o convite.')
      );
    }
  };

  const handleAlternarStatusUsuario = async (u: Usuario) => {
    if (!editandoId) return;
    setErroConvite('');
    setSucessoConvite('');
    try {
      await alterarStatusUsuario(u.uid, !u.ativo);
      setSucessoConvite(
        `${u.nome} foi ${!u.ativo ? 'ativado(a)' : 'desativado(a)'}.`
      );
      await carregarAcessos(editandoId);
    } catch (err) {
      setErroConvite(
        formatarErroFirestore(err, 'Não foi possível atualizar o usuário.')
      );
    }
  };

  const registrarEnvioCobranca = async (emp: Empresa) => {
    if (!emp.assinatura) return;
    const agora = new Date().toISOString();
    const novaAssinatura: AssinaturaEmpresa = {
      ...emp.assinatura,
      ultimoEnvioEm: agora,
    };
    try {
      await atualizarEmpresa(emp.id, { assinatura: novaAssinatura });
      setEmpresas((prev) =>
        prev.map((item) =>
          item.id === emp.id ? { ...item, assinatura: novaAssinatura } : item
        )
      );
    } catch {
      // envio via link já ocorreu; falha silenciosa no registro auxiliar
    }
  };

  const handleCopiarCobranca = async (emp: Empresa, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoEmpresaId(emp.id);
      setTimeout(() => setCopiadoEmpresaId(null), 2200);
      await registrarEnvioCobranca(emp);
    } catch {
      setErro('Não foi possível copiar o texto automaticamente.');
    }
  };

  const handleConfirmarPagamento = async (emp: Empresa) => {
    const hoje = hojeIsoLocal();
    const base: AssinaturaEmpresa = emp.assinatura || {
      tipoVencimento: 'mensal',
      diaVencimento: 10,
      valorMensalCent: 0,
      periodoTesteDias: 0,
      testeExpiraEm: '',
      proximoVencimento: hoje,
      cobrancaWhatsapp: emp.fone || '',
      cobrancaEmail: emp.email || '',
      status: 'ativo',
    };

    const proximo =
      base.tipoVencimento === 'isento'
        ? ''
        : avancarProximoCiclo(base, hoje);

    const atualizada: AssinaturaEmpresa = {
      ...base,
      tipoVencimento:
        base.tipoVencimento === 'teste_gratis' ? 'mensal' : base.tipoVencimento,
      status: 'ativo',
      ultimoPagamentoEm: hoje,
      proximoVencimento: proximo,
    };

    setProcessandoCobrancaId(emp.id);
    setErro('');
    setSucesso('');
    try {
      await atualizarEmpresa(emp.id, { assinatura: atualizada });
      setEmpresas((prev) =>
        prev.map((item) =>
          item.id === emp.id ? { ...item, assinatura: atualizada } : item
        )
      );
      setSucesso(
        `Pagamento de "${emp.nome}" confirmado! Próximo vencimento: ${
          proximo ? formatarDataBR(proximo) : 'Isento'
        }.`
      );
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível confirmar o pagamento.')
      );
    } finally {
      setProcessandoCobrancaId(null);
    }
  };

  const handleSimularTesteHoje = async (emp: Empresa) => {
    const hoje = hojeIsoLocal();
    const atual = emp.assinatura;
    const simulada: AssinaturaEmpresa = {
      tipoVencimento:
        atual?.tipoVencimento && atual.tipoVencimento !== 'isento'
          ? atual.tipoVencimento
          : 'mensal',
      diaVencimento: atual?.diaVencimento || 10,
      valorMensalCent:
        atual?.valorMensalCent && atual.valorMensalCent > 0
          ? atual.valorMensalCent
          : 19900,
      periodoTesteDias: atual?.periodoTesteDias || 15,
      testeExpiraEm: hoje,
      proximoVencimento:
        atual?.proximoVencimento ||
        calcularProximoVencimentoMensal(atual?.diaVencimento || 10, hoje),
      cobrancaWhatsapp: atual?.cobrancaWhatsapp || emp.fone || '',
      cobrancaEmail: atual?.cobrancaEmail || emp.email || '',
      status: 'teste',
      ...(atual?.pixRecebimento ? { pixRecebimento: atual.pixRecebimento } : {}),
      ...(atual?.observacao ? { observacao: atual.observacao } : {}),
      ...(atual?.ultimoEnvioEm ? { ultimoEnvioEm: atual.ultimoEnvioEm } : {}),
      ...(atual?.ultimoPagamentoEm
        ? { ultimoPagamentoEm: atual.ultimoPagamentoEm }
        : {}),
    };

    setProcessandoCobrancaId(emp.id);
    setErro('');
    setSucesso('');
    try {
      await atualizarEmpresa(emp.id, { assinatura: simulada });
      setEmpresas((prev) =>
        prev.map((item) =>
          item.id === emp.id ? { ...item, assinatura: simulada } : item
        )
      );
      setCobrancaAbertaId(emp.id);
      setSucesso(
        `Simulação ativada em "${emp.nome}": período de teste configurado para expirar hoje (${formatarDataBR(
          hoje
        )}). Ao entrar na conta dessa empresa, o aviso aparecerá no topo.`
      );
    } catch (err) {
      setErro(
        formatarErroFirestore(
          err,
          'Não foi possível ativar a simulação de teste.'
        )
      );
    } finally {
      setProcessandoCobrancaId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');

    if (!form.nome.trim()) {
      setErro('Informe o nome fantasia da empresa.');
      return;
    }

    if (!editandoId) {
      const emailDonoLimpo = form.emailDono.trim().toLowerCase();
      if (!emailDonoLimpo || !emailDonoLimpo.includes('@')) {
        setErro('Informe o e-mail do dono da empresa.');
        return;
      }
    }

    const assinaturaPayload = montarAssinaturaPayload();

    setSalvando(true);
    try {
      if (editandoId) {
        await atualizarEmpresa(editandoId, {
          cnpj: soDigitos(form.cnpj),
          razaoSocial: formatarNomeProprio(form.razaoSocial),
          nome: formatarNomeProprio(form.nome),
          endereco: formatarNomeProprio(form.endereco),
          cidade: formatarNomeProprio(form.cidade),
          uf: form.uf.trim().toUpperCase(),
          cep: form.cep.trim(),
          fone: form.fone.trim(),
          ie: form.ie.trim(),
          email: form.email.trim().toLowerCase(),
          logo: form.logo,
          mostrarLogo: form.mostrarLogo,
          logoAlturaCm: Math.min(
            6,
            Math.max(0.5, Number(form.logoAlturaCm) || 2.5)
          ),
          assinatura: assinaturaPayload,
        });
        setSucesso('Dados e plano de cobrança da empresa atualizados.');
        setEditandoId(null);
        setEditandoAssinaturaOriginal(null);
        setForm(criarFormVazio());
      } else {
        const inicial = form.numeroInicial.trim()
          ? Math.max(0, Math.floor(Number(form.numeroInicial)))
          : 0;
        const criada = await criarEmpresaComConviteDono(
          {
            cnpj: soDigitos(form.cnpj),
            razaoSocial: formatarNomeProprio(form.razaoSocial),
            nome: formatarNomeProprio(form.nome),
            endereco: formatarNomeProprio(form.endereco),
            cidade: formatarNomeProprio(form.cidade),
            uf: form.uf.trim().toUpperCase(),
            cep: form.cep.trim(),
            fone: form.fone.trim(),
            ie: form.ie.trim(),
            email: form.email.trim().toLowerCase(),
            logo: form.logo,
            mostrarLogo: form.mostrarLogo,
            logoAlturaCm: Math.min(
              6,
              Math.max(0.5, Number(form.logoAlturaCm) || 2.5)
            ),
            assinatura: assinaturaPayload,
          },
          inicial,
          form.emailDono
        );
        setSucesso(
          `Empresa "${criada.nome}" criada (próximo pedido nº ${String(
            inicial + 1
          ).padStart(4, '0')}). Acesso liberado para ${form.emailDono
            .trim()
            .toLowerCase()} — agora basta essa pessoa abrir o StoneEasy e criar a senha na aba "Primeiro acesso".`
        );
        setForm(criarFormVazio());
      }
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível salvar a empresa.')
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-950">
        Você está logado como <strong>superadmin</strong> (gestão de empresas e
        cobranças). Para usar os menus de{' '}
        <strong>Pedidos, Novo pedido, Clientes, Materiais e Empresa</strong>,
        clique em <strong>Sair</strong> no topo direito e entre com a conta do{' '}
        <strong>dono</strong> que você convidou usando a aba{' '}
        <strong>Primeiro acesso</strong>.
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs font-medium text-slate-500">
            Empresas ativas
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {resumoFinanceiro.ativas}
          </p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 px-4 py-3">
          <p className="text-xs font-medium text-sky-800">Em período teste</p>
          <p className="mt-1 font-mono text-xl font-bold text-sky-950 tabular-nums">
            {resumoFinanceiro.emTeste}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3">
          <p className="text-xs font-medium text-amber-800">
            Vencendo / Atraso
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-950 tabular-nums">
            {resumoFinanceiro.atencao}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3">
          <p className="text-xs font-medium text-emerald-800">
            Receita mensal prevista
          </p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-950 tabular-nums">
            {formatarValorAssinatura(resumoFinanceiro.receitaMensalCent)}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {editandoId ? 'Editar Empresa' : 'Cadastrar Nova Empresa'}
            </h1>
            <p className="text-sm text-slate-500">
              Cadastre a empresa, defina a cobrança/período teste e convide o
              dono.
            </p>
          </div>
          {editandoId && (
            <button
              type="button"
              onClick={cancelarEdicao}
              className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700">
                CNPJ
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={form.cnpj}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cnpj: formatarCNPJ(e.target.value),
                    }))
                  }
                  placeholder="00.000.000/0000-00"
                  className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={buscandoCnpj}
                  onClick={handleBuscarCnpj}
                  className="min-h-[44px] rounded-lg border border-[#1E7B4A] bg-white px-3.5 text-xs font-semibold text-[#1E7B4A] hover:bg-emerald-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {buscandoCnpj ? 'Buscando...' : 'Buscar CNPJ'}
                </button>
              </div>
            </div>

            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-700">
                Nome fantasia (cabeçalho) *
              </span>
              <input
                type="text"
                autoCapitalize="words"
                required
                value={form.nome}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    nome: formatarNomeProprio(prev.nome),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, nome: e.target.value }))
                }
                placeholder="Ex.: MSC Granitos"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Inscrição Estadual (IE)
              </span>
              <input
                type="text"
                value={form.ie}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, ie: e.target.value }))
                }
                placeholder="Digitada à mão"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Razão social
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={form.razaoSocial}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    razaoSocial: formatarNomeProprio(prev.razaoSocial),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, razaoSocial: e.target.value }))
                }
                placeholder="PREENCHER"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Endereço
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={form.endereco}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    endereco: formatarNomeProprio(prev.endereco),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, endereco: e.target.value }))
                }
                placeholder="PREENCHER"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-700">
                Cidade
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={form.cidade}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    cidade: formatarNomeProprio(prev.cidade),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, cidade: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="block text-xs font-medium text-slate-700">
                UF
              </span>
              <input
                type="text"
                maxLength={2}
                value={form.uf}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    uf: e.target.value.toUpperCase(),
                  }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                CEP
              </span>
              <input
                type="text"
                value={form.cep}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, cep: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Telefone
              </span>
              <input
                type="text"
                value={form.fone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, fone: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-5">
              <span className="block text-xs font-medium text-slate-700">
                E-mail da empresa
              </span>
              <input
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, email: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            {!editandoId && (
              <>
                <label className="sm:col-span-4">
                  <span className="block text-xs font-medium text-slate-700">
                    E-mail do dono (convite) *
                  </span>
                  <input
                    type="email"
                    required
                    value={form.emailDono}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        emailDono: e.target.value,
                      }))
                    }
                    placeholder="dono@empresa.com.br"
                    className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                  />
                </label>

                <label className="sm:col-span-3">
                  <span className="block text-xs font-medium text-slate-700">
                    Último número já usado (opcional)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.numeroInicial}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        numeroInicial: e.target.value,
                      }))
                    }
                    placeholder="Vazio = 0"
                    className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                  />
                  <span className="mt-1 block text-[11px] leading-tight text-slate-500">
                    Ex.: se o último pedido foi 4859, informe 4859 para o
                    próximo sair 0004860.
                  </span>
                </label>
              </>
            )}
          </div>

          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-3">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[#1E7B4A]" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Cobrança, Vencimento e Período de Teste
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 7, 15, 30].map((dias) => (
                  <button
                    key={dias}
                    type="button"
                    onClick={() => aplicarDiasTeste(dias)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      form.periodoTesteDias === dias
                        ? 'border-[#1E7B4A] bg-[#1E7B4A] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {dias === 0 ? 'Sem teste' : `${dias} dias teste`}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <label className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-700">
                  Tipo de vencimento
                </span>
                <select
                  value={form.tipoVencimento}
                  onChange={(e) => {
                    const novoTipo = e.target
                      .value as TipoVencimentoAssinatura;
                    setForm((prev) => ({
                      ...prev,
                      tipoVencimento: novoTipo,
                      proximoVencimento:
                        novoTipo === 'isento'
                          ? ''
                          : prev.proximoVencimento ||
                            calcularProximoVencimentoMensal(prev.diaVencimento),
                    }));
                  }}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                >
                  {(
                    Object.keys(
                      LABELS_TIPO_VENCIMENTO
                    ) as TipoVencimentoAssinatura[]
                  ).map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {LABELS_TIPO_VENCIMENTO[tipo]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Dia venc. (1–31)
                </span>
                <input
                  type="number"
                  min={1}
                  max={31}
                  disabled={form.tipoVencimento === 'isento'}
                  value={form.diaVencimento}
                  onChange={(e) => {
                    const dia = Math.min(
                      31,
                      Math.max(1, Number(e.target.value) || 1)
                    );
                    setForm((prev) => ({
                      ...prev,
                      diaVencimento: dia,
                      proximoVencimento: calcularProximoVencimentoMensal(
                        dia,
                        prev.testeExpiraEm || hojeIsoLocal()
                      ),
                    }));
                  }}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none disabled:bg-slate-100"
                />
              </label>

              <label className="sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Valor mensal (R$)
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={form.tipoVencimento === 'isento'}
                  value={form.valorMensalReais}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      valorMensalReais: e.target.value,
                    }))
                  }
                  placeholder="199,00"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none disabled:bg-slate-100"
                />
              </label>

              <label className="sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700">
                  Teste expira em
                </span>
                <input
                  type="date"
                  value={form.testeExpiraEm}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      testeExpiraEm: e.target.value,
                    }))
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-700">
                  Próximo vencimento
                </span>
                <input
                  type="date"
                  disabled={form.tipoVencimento === 'isento'}
                  value={form.proximoVencimento}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      proximoVencimento: e.target.value,
                    }))
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none disabled:bg-slate-100"
                />
              </label>

              <label className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-700">
                  Situação da assinatura
                </span>
                <select
                  value={form.statusAssinatura}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      statusAssinatura: e.target.value as StatusAssinatura,
                    }))
                  }
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                >
                  {(
                    Object.keys(
                      LABELS_STATUS_ASSINATURA
                    ) as StatusAssinatura[]
                  ).map((st) => (
                    <option key={st} value={st}>
                      {LABELS_STATUS_ASSINATURA[st]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-700">
                  WhatsApp para cobrança
                </span>
                <input
                  type="text"
                  value={form.cobrancaWhatsapp}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cobrancaWhatsapp: e.target.value,
                    }))
                  }
                  placeholder="(28) 99999-9999"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-700">
                  E-mail para cobrança
                </span>
                <input
                  type="email"
                  value={form.cobrancaEmail}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cobrancaEmail: e.target.value,
                    }))
                  }
                  placeholder="financeiro@cliente.com.br"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="sm:col-span-3">
                <span className="block text-xs font-medium text-slate-700">
                  Sua chave PIX (para receber)
                </span>
                <input
                  type="text"
                  value={form.pixRecebimento}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      pixRecebimento: e.target.value,
                    }))
                  }
                  placeholder="Sua chave PIX padrão"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="sm:col-span-12">
                <span className="block text-xs font-medium text-slate-700">
                  Observação de cobrança (opcional — incluída na mensagem)
                </span>
                <input
                  type="text"
                  value={form.observacaoCobranca}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      observacaoCobranca: e.target.value,
                    }))
                  }
                  placeholder="Ex.: Plano completo com estoque e romaneio ilimitado"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-center">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-700">
                  Logo (PNG ou JPEG, fundo removido automaticamente)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={handleUploadLogo}
                  className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#1E7B4A] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#17633b]"
                />
                {processandoLogo && (
                  <p className="mt-1 text-xs text-slate-500">
                    Processando logotipo...
                  </p>
                )}
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700">
                  Altura do logo (cm)
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={6}
                  step={0.1}
                  value={form.logoAlturaCm}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      logoAlturaCm: Number(e.target.value),
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4 flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.mostrarLogo}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        mostrarLogo: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#1E7B4A]"
                  />
                  Mostrar logo no romaneio
                </label>

                {form.logo && (
                  <div className="flex items-center gap-3">
                    <img
                      src={form.logo}
                      alt="Prévia do logo"
                      className="h-12 max-w-[140px] rounded border border-slate-200 bg-white object-contain p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, logo: '' }))}
                      className="text-xs font-medium text-red-700 hover:underline"
                    >
                      Remover logo
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {erro && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {erro}
            </p>
          )}
          {sucesso && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              {sucesso}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={salvando || processandoLogo}
              className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
            >
              {salvando
                ? 'Salvando...'
                : editandoId
                ? 'Salvar alterações'
                : 'Criar empresa'}
            </button>
          </div>
        </form>

        {editandoId && (
          <div className="mt-6 border-t border-slate-200 pt-6">
            <h2 className="text-base font-semibold text-slate-900">
              Acesso do Dono e Convites desta Empresa
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Libere aqui um e-mail de dono para entrar na empresa (ou remova um
              convite antigo). Depois de liberar, saia da conta superadmin e use
              a aba <strong>Primeiro acesso</strong> com o e-mail liberado.
            </p>

            <form
              onSubmit={handleLiberarDono}
              className="mt-3 flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="email"
                required
                value={novoEmailDono}
                onChange={(e) => setNovoEmailDono(e.target.value)}
                placeholder="email-do-dono@dominio.com"
                className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
              <button
                type="submit"
                disabled={salvandoConvite}
                className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {salvandoConvite ? 'Liberando...' : 'Liberar e-mail de dono'}
              </button>
            </form>

            {erroConvite && (
              <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {erroConvite}
              </p>
            )}
            {sucessoConvite && (
              <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                {sucessoConvite}
              </p>
            )}

            {carregandoAcessos ? (
              <p className="mt-4 text-xs text-slate-500">
                Carregando convites e usuários...
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Convites pendentes
                  </h3>
                  {convitesEmpresa.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Nenhum convite pendente.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {convitesEmpresa.map((c) => (
                        <li
                          key={c.email}
                          className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {c.email}
                            </p>
                            <p className="text-slate-500">Perfil: {c.perfil}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCancelarConvite(c.email)}
                            className="min-h-[32px] rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 shrink-0"
                          >
                            Remover
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Usuários já cadastrados
                  </h3>
                  {usuariosEmpresa.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      Nenhum usuário ativou a conta ainda.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {usuariosEmpresa.map((u) => (
                        <li
                          key={u.uid}
                          className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {u.nome} ({u.perfil})
                            </p>
                            <p className="truncate text-slate-500">{u.email}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAlternarStatusUsuario(u)}
                            className={`min-h-[32px] rounded border px-2.5 py-1 text-xs font-medium shrink-0 ${
                              u.ativo
                                ? 'border-slate-300 text-slate-700 hover:bg-slate-50'
                                : 'border-emerald-300 text-[#1E7B4A] hover:bg-emerald-50'
                            }`}
                          >
                            {u.ativo ? 'Desativar' : 'Ativar'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Empresas Cadastradas e Cobrança ({empresas.length})
          </h2>
        </div>

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : empresas.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhuma empresa cadastrada ainda.
          </p>
        ) : (
          <div className="divide-y divide-slate-200">
            {empresas.map((emp) => {
              const aval = avaliarAssinatura(emp);
              const cob = gerarMensagemCobranca(emp);
              const painelAberto = cobrancaAbertaId === emp.id;

              return (
                <div key={emp.id} className="p-4 sm:px-6 space-y-3">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">
                          {emp.nome}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${badgeClassesPorSituacao(
                            aval.situacao
                          )}`}
                        >
                          {aval.tituloBadge}
                        </span>
                        {emp.assinatura?.tipoVencimento !== 'isento' &&
                          aval.valorCent > 0 && (
                            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                              {formatarValorAssinatura(aval.valorCent)}/mês
                            </span>
                          )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {emp.razaoSocial || 'PREENCHER'} ·{' '}
                        {emp.cnpj ? formatarCNPJ(emp.cnpj) : 'Sem CNPJ'} ·{' '}
                        {emp.cidade ? `${emp.cidade}/${emp.uf}` : '—'} · Pedido Nº{' '}
                        {String(emp.ultimoNumero ?? 0).padStart(4, '0')}
                      </p>
                      {(emp.assinatura?.ultimoEnvioEm ||
                        emp.assinatura?.ultimoPagamentoEm) && (
                        <p className="text-[11px] text-slate-500">
                          {emp.assinatura.ultimoPagamentoEm
                            ? `Último pagamento: ${formatarDataBR(
                                emp.assinatura.ultimoPagamentoEm
                              )}`
                            : ''}
                          {emp.assinatura.ultimoPagamentoEm &&
                          emp.assinatura.ultimoEnvioEm
                            ? ' · '
                            : ''}
                          {emp.assinatura.ultimoEnvioEm
                            ? `Última cobrança enviada em ${new Date(
                                emp.assinatura.ultimoEnvioEm
                              ).toLocaleDateString('pt-BR')}`
                            : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {cob.whatsappUrl ? (
                        <a
                          href={cob.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void registrarEnvioCobranca(emp)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      ) : (
                        <span
                          title="Cadastre um telefone ou WhatsApp de cobrança na empresa"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-400"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Sem WhatsApp
                        </span>
                      )}

                      {cob.mailtoUrl ? (
                        <a
                          href={cob.mailtoUrl}
                          onClick={() => void registrarEnvioCobranca(emp)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          E-mail
                        </a>
                      ) : (
                        <span
                          title="Cadastre um e-mail na empresa"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-400"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Sem e-mail
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setCobrancaAbertaId((prev) =>
                            prev === emp.id ? null : emp.id
                          )
                        }
                        className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {painelAberto ? 'Ocultar mensagem' : 'Mensagem'}
                      </button>

                      {emp.assinatura?.tipoVencimento !== 'isento' && (
                        <button
                          type="button"
                          disabled={processandoCobrancaId === emp.id}
                          onClick={() => void handleConfirmarPagamento(emp)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#1E7B4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {processandoCobrancaId === emp.id
                            ? 'Confirmando...'
                            : 'Pago (+1 ciclo)'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={processandoCobrancaId === emp.id}
                        onClick={() => void handleSimularTesteHoje(emp)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Simular teste hoje
                      </button>

                      <button
                        type="button"
                        onClick={() => iniciarEdicao(emp)}
                        className="min-h-[36px] rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Editar
                      </button>
                    </div>
                  </div>

                  {painelAberto && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-3">
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Como aparece ao abrir o app para {emp.nome}:
                        </p>
                        {avaliarAssinatura(emp).avisoTelaTitulo ? (
                          <AvisoAssinaturaBanner empresa={emp} emPreview />
                        ) : (
                          <AvisoAssinaturaBanner
                            empresa={emp}
                            simulacaoModo="teste_hoje"
                            emPreview
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-700">
                          Prévia da cobrança ·{' '}
                          {cob.telefoneWa
                            ? `WhatsApp: +${cob.telefoneWa}`
                            : 'Sem WhatsApp'}{' '}
                          ·{' '}
                          {cob.emailDestino
                            ? `E-mail: ${cob.emailDestino}`
                            : 'Sem e-mail'}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopiarCobranca(emp, cob.texto)
                          }
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {copiadoEmpresaId === emp.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#1E7B4A]" />
                              Copiada!
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copiar texto
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap rounded-md border border-slate-200 bg-white p-3 font-sans text-xs leading-relaxed text-slate-700">
                        {cob.texto}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
