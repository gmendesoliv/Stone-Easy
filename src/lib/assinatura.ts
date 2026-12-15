import { fmtCent } from './calculo.ts';
import type {
  AssinaturaEmpresa,
  Empresa,
  StatusAssinatura,
  TipoVencimentoAssinatura,
} from '../types/models.ts';

export function hojeIsoLocal(refDate = new Date()): string {
  const ano = refDate.getFullYear();
  const mes = String(refDate.getMonth() + 1).padStart(2, '0');
  const dia = String(refDate.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function parseIsoUtc(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!m) return null;
  const ano = Number(m[1]);
  const mes = Number(m[2]) - 1;
  const dia = Number(m[3]);
  const d = new Date(Date.UTC(ano, mes, dia));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function formatUtcIso(d: Date): string {
  const ano = d.getUTCFullYear();
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(d.getUTCDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function somarDiasIso(isoBase: string, dias: number): string {
  const d = parseIsoUtc(isoBase);
  if (!d) return '';
  const n = new Date(d.getTime() + Math.round(dias) * 86_400_000);
  return formatUtcIso(n);
}

export function diferencaDiasIso(
  dataAlvoIso: string,
  baseIso = hojeIsoLocal()
): number | null {
  const alvo = parseIsoUtc(dataAlvoIso);
  const base = parseIsoUtc(baseIso);
  if (!alvo || !base) return null;
  return Math.round((alvo.getTime() - base.getTime()) / 86_400_000);
}

export function formatarDataBR(iso?: string): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function formatarValorAssinatura(centavos: number): string {
  return `R$ ${fmtCent(Math.max(0, Math.round(centavos || 0)))}`;
}

export function ultimoDiaDoMesUtc(ano: number, mesZeroBased: number): number {
  return new Date(Date.UTC(ano, mesZeroBased + 1, 0)).getUTCDate();
}

export function calcularDataNoMes(
  ano: number,
  mesZeroBased: number,
  diaPreferido: number
): string {
  const diaClamped = Math.min(
    Math.max(1, Math.round(diaPreferido || 1)),
    ultimoDiaDoMesUtc(ano, mesZeroBased)
  );
  return formatUtcIso(new Date(Date.UTC(ano, mesZeroBased, diaClamped)));
}

export function calcularProximoVencimentoMensal(
  diaVencimento: number,
  baseIso = hojeIsoLocal()
): string {
  const base = parseIsoUtc(baseIso) || new Date();
  const ano = base.getUTCFullYear();
  const mes = base.getUTCMonth();
  const diaAtual = base.getUTCDate();
  const diaAlvo = Math.min(31, Math.max(1, Math.round(diaVencimento || 10)));

  if (diaAtual <= diaAlvo) {
    return calcularDataNoMes(ano, mes, diaAlvo);
  }
  const proxMes = mes + 1;
  return calcularDataNoMes(
    proxMes > 11 ? ano + 1 : ano,
    proxMes % 12,
    diaAlvo
  );
}

export function avancarProximoCiclo(
  assinatura: Pick<
    AssinaturaEmpresa,
    'tipoVencimento' | 'diaVencimento' | 'proximoVencimento'
  >,
  baseIso = hojeIsoLocal()
): string {
  const referencia =
    parseIsoUtc(assinatura.proximoVencimento || '') &&
    (assinatura.proximoVencimento || '') >= baseIso
      ? parseIsoUtc(assinatura.proximoVencimento)!
      : parseIsoUtc(baseIso)!;

  const ano = referencia.getUTCFullYear();
  const mes = referencia.getUTCMonth();
  const diaPref = Math.min(
    31,
    Math.max(1, Math.round(assinatura.diaVencimento || referencia.getUTCDate()))
  );

  if (assinatura.tipoVencimento === 'anual') {
    return calcularDataNoMes(ano + 1, mes, diaPref);
  }

  const proxMes = mes + 1;
  return calcularDataNoMes(
    proxMes > 11 ? ano + 1 : ano,
    proxMes % 12,
    diaPref
  );
}

export type SituacaoAssinatura =
  | 'isento'
  | 'teste_ativo'
  | 'teste_vencendo'
  | 'teste_expirado'
  | 'em_dia'
  | 'vence_hoje'
  | 'vencendo'
  | 'atrasado'
  | 'suspenso';

export interface AvaliacaoAssinatura {
  configurada: boolean;
  situacao: SituacaoAssinatura;
  tituloBadge: string;
  avisoTelaTitulo?: string;
  avisoTelaDetalhe?: string;
  nivelAviso?: 'info' | 'alerta' | 'critico';
  diasRestantes?: number;
  dataReferencia?: string;
  valorCent: number;
}

export const LABELS_TIPO_VENCIMENTO: Record<TipoVencimentoAssinatura, string> = {
  mensal: 'Mensal (dia fixo)',
  anual: 'Anual',
  teste_gratis: 'Somente período de teste',
  isento: 'Cortesia / Isento',
};

export const LABELS_STATUS_ASSINATURA: Record<StatusAssinatura, string> = {
  teste: 'Em período de teste',
  ativo: 'Ativo / Em dia',
  atrasado: 'Em atraso',
  suspenso: 'Suspenso',
};

function pluralDia(dias: number): string {
  return Math.abs(dias) === 1 ? '1 dia' : `${Math.abs(dias)} dias`;
}

export function avaliarAssinatura(
  empresa: Pick<Empresa, 'nome' | 'assinatura'>,
  baseIso = hojeIsoLocal()
): AvaliacaoAssinatura {
  const a = empresa.assinatura;
  if (!a) {
    return {
      configurada: false,
      situacao: 'isento',
      tituloBadge: 'Sem plano configurado',
      valorCent: 0,
    };
  }

  const valorCent = Math.max(0, Math.round(a.valorMensalCent || 0));

  if (a.status === 'suspenso') {
    return {
      configurada: true,
      situacao: 'suspenso',
      tituloBadge: 'Suspenso',
      nivelAviso: 'critico',
      avisoTelaTitulo: `Assinatura da ${empresa.nome} aguardando regularização`,
      avisoTelaDetalhe:
        'Entre em contato com o suporte administrativo do StoneEasy para reativar a assinatura.',
      dataReferencia: a.proximoVencimento || a.testeExpiraEm,
      valorCent,
    };
  }

  if (a.tipoVencimento === 'isento') {
    return {
      configurada: true,
      situacao: 'isento',
      tituloBadge: 'Cortesia / Isento',
      valorCent: 0,
    };
  }

  if (
    a.status === 'teste' ||
    (a.tipoVencimento === 'teste_gratis' && a.status !== 'ativo')
  ) {
    const dataTeste = a.testeExpiraEm || a.proximoVencimento || '';
    const dias = diferencaDiasIso(dataTeste, baseIso);

    if (dias === null) {
      return {
        configurada: true,
        situacao: 'teste_ativo',
        tituloBadge: 'Em teste',
        nivelAviso: 'info',
        avisoTelaTitulo: 'Período de teste ativo',
        avisoTelaDetalhe:
          'Sua empresa está utilizando o sistema em período de teste.',
        valorCent,
      };
    }

    const dataBr = formatarDataBR(dataTeste);
    if (dias < 0) {
      return {
        configurada: true,
        situacao: 'teste_expirado',
        tituloBadge: `Teste expirou há ${pluralDia(dias)}`,
        nivelAviso: 'critico',
        diasRestantes: dias,
        dataReferencia: dataTeste,
        avisoTelaTitulo: `Período de teste expirado em ${dataBr}`,
        avisoTelaDetalhe:
          valorCent > 0
            ? `Plano mensal: ${formatarValorAssinatura(valorCent)}. Fale com a administração para liberar a assinatura contínua.`
            : 'Fale com a administração do sistema para confirmar a ativação do seu plano.',
        valorCent,
      };
    }

    if (dias === 0) {
      return {
        configurada: true,
        situacao: 'teste_vencendo',
        tituloBadge: 'Teste expira hoje',
        nivelAviso: 'alerta',
        diasRestantes: 0,
        dataReferencia: dataTeste,
        avisoTelaTitulo: `Seu período de teste expira hoje (${dataBr})`,
        avisoTelaDetalhe:
          valorCent > 0
            ? `Valor mensal do plano: ${formatarValorAssinatura(valorCent)}. Confirme a contratação para evitar interrupções.`
            : 'Confirme com o suporte a continuidade do uso.',
        valorCent,
      };
    }

    if (dias <= 3) {
      return {
        configurada: true,
        situacao: 'teste_vencendo',
        tituloBadge: `Teste: falta ${pluralDia(dias)}`,
        nivelAviso: 'alerta',
        diasRestantes: dias,
        dataReferencia: dataTeste,
        avisoTelaTitulo: `Período de teste expira em ${dataBr} (falta${dias === 1 ? '' : 'm'} ${pluralDia(dias)})`,
        avisoTelaDetalhe:
          valorCent > 0
            ? `Após o teste, a mensalidade será ${formatarValorAssinatura(valorCent)}.`
            : 'Aproveite os últimos dias de avaliação do sistema.',
        valorCent,
      };
    }

    return {
      configurada: true,
      situacao: 'teste_ativo',
      tituloBadge: `Teste até ${dataBr}`,
      nivelAviso: 'info',
      diasRestantes: dias,
      dataReferencia: dataTeste,
      avisoTelaTitulo: `Período de teste ativo — expira em ${dataBr} (faltam ${pluralDia(dias)})`,
      avisoTelaDetalhe:
        valorCent > 0
          ? `Plano previsto após o teste: ${formatarValorAssinatura(valorCent)}/mês.`
          : undefined,
      valorCent,
    };
  }

  const venc = a.proximoVencimento || '';
  const dias = diferencaDiasIso(venc, baseIso);
  const dataBr = formatarDataBR(venc);

  if (dias === null) {
    return {
      configurada: true,
      situacao: a.status === 'atrasado' ? 'atrasado' : 'em_dia',
      tituloBadge: a.status === 'atrasado' ? 'Em atraso' : 'Ativo',
      nivelAviso: a.status === 'atrasado' ? 'critico' : undefined,
      avisoTelaTitulo:
        a.status === 'atrasado'
          ? 'Mensalidade em aberto'
          : undefined,
      avisoTelaDetalhe:
        a.status === 'atrasado'
          ? 'Regularize a assinatura com a administração para manter o acesso em dia.'
          : undefined,
      valorCent,
    };
  }

  if (dias < 0 || a.status === 'atrasado') {
    const atrasoTexto =
      dias < 0 ? `Vencido há ${pluralDia(dias)}` : 'Em atraso';
    return {
      configurada: true,
      situacao: 'atrasado',
      tituloBadge: atrasoTexto,
      nivelAviso: 'critico',
      diasRestantes: dias,
      dataReferencia: venc,
      avisoTelaTitulo: `Mensalidade vencida em ${dataBr}`,
      avisoTelaDetalhe:
        valorCent > 0
          ? `Valor em aberto: ${formatarValorAssinatura(valorCent)}. Caso já tenha pago, desconsidere ou envie o comprovante.`
          : 'Entre em contato com a administração para regularizar o vencimento.',
      valorCent,
    };
  }

  if (dias === 0) {
    return {
      configurada: true,
      situacao: 'vence_hoje',
      tituloBadge: 'Vence hoje',
      nivelAviso: 'alerta',
      diasRestantes: 0,
      dataReferencia: venc,
      avisoTelaTitulo: `Assinatura vence hoje (${dataBr})`,
      avisoTelaDetalhe:
        valorCent > 0
          ? `Valor da mensalidade: ${formatarValorAssinatura(valorCent)}.`
          : undefined,
      valorCent,
    };
  }

  if (dias <= 5) {
    return {
      configurada: true,
      situacao: 'vencendo',
      tituloBadge: `Vence em ${pluralDia(dias)}`,
      nivelAviso: 'alerta',
      diasRestantes: dias,
      dataReferencia: venc,
      avisoTelaTitulo: `Assinatura vence em ${dataBr} (falta${dias === 1 ? '' : 'm'} ${pluralDia(dias)})`,
      avisoTelaDetalhe:
        valorCent > 0
          ? `Valor previsto: ${formatarValorAssinatura(valorCent)}.`
          : undefined,
      valorCent,
    };
  }

  return {
    configurada: true,
    situacao: 'em_dia',
    tituloBadge: `Em dia · vence ${dataBr}`,
    diasRestantes: dias,
    dataReferencia: venc,
    valorCent,
  };
}

export function normalizarTelefoneWhatsApp(telefone?: string): string {
  const digitos = (telefone || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.startsWith('55') && digitos.length >= 12) return digitos;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos.length >= 10 ? digitos : '';
}

export function gerarMensagemCobranca(
  empresa: Empresa,
  baseIso = hojeIsoLocal()
): {
  assunto: string;
  texto: string;
  telefoneWa: string;
  emailDestino: string;
  whatsappUrl: string;
  mailtoUrl: string;
} {
  const a = empresa.assinatura;
  const aval = avaliarAssinatura(empresa, baseIso);
  const valorTexto =
    aval.valorCent > 0 ? formatarValorAssinatura(aval.valorCent) : 'a combinar';
  const dataRefBr = formatarDataBR(
    aval.dataReferencia || a?.proximoVencimento || a?.testeExpiraEm
  );
  const pixLinha = a?.pixRecebimento?.trim()
    ? `\nChave PIX para pagamento: ${a.pixRecebimento.trim()}`
    : '';
  const obsLinha = a?.observacao?.trim()
    ? `\nObs.: ${a.observacao.trim()}`
    : '';

  let assunto = `Cobrança StoneEasy — ${empresa.nome}`;
  let corpo = '';

  if (
    aval.situacao === 'teste_ativo' ||
    aval.situacao === 'teste_vencendo' ||
    aval.situacao === 'teste_expirado'
  ) {
    assunto = `Período de teste StoneEasy — ${empresa.nome}`;
    const statusTeste =
      aval.situacao === 'teste_expirado'
        ? `encerrou em *${dataRefBr}*`
        : `expira em *${dataRefBr}*`;
    corpo =
      `Olá, equipe da *${empresa.nome}*!\n\n` +
      `Passando para lembrar que o período de teste do sistema *StoneEasy* ${statusTeste}.\n` +
      `Valor mensal do plano: *${valorTexto}*\n` +
      (a?.diaVencimento
        ? `Vencimento mensal escolhido: todo dia ${a.diaVencimento}\n`
        : '') +
      `${pixLinha}${obsLinha}\n\n` +
      `Assim que confirmar o pagamento, já seguimos com o acesso ativo sem interrupções. Qualquer dúvida, estamos à disposição!`;
  } else {
    const prazoTexto =
      aval.situacao === 'atrasado'
        ? `com vencimento em *${dataRefBr}* (em aberto)`
        : aval.situacao === 'vence_hoje'
        ? `com vencimento *hoje (${dataRefBr})*`
        : `com vencimento em *${dataRefBr}*`;

    corpo =
      `Olá, equipe da *${empresa.nome}*!\n\n` +
      `Segue o lembrete da mensalidade do sistema *StoneEasy*, ${prazoTexto}.\n` +
      `• Empresa: ${empresa.nome}${empresa.razaoSocial ? ` (${empresa.razaoSocial})` : ''}\n` +
      `• Valor: *${valorTexto}*\n` +
      `• Vencimento: *${dataRefBr}*` +
      `${pixLinha}${obsLinha}\n\n` +
      `Após o pagamento, por favor envie o comprovante por aqui para darmos baixa no sistema. Obrigado!`;
  }

  const telefoneWa = normalizarTelefoneWhatsApp(
    a?.cobrancaWhatsapp || empresa.fone
  );
  const emailDestino = (a?.cobrancaEmail || empresa.email || '')
    .trim()
    .toLowerCase();

  const whatsappUrl = telefoneWa
    ? `https://wa.me/${telefoneWa}?text=${encodeURIComponent(corpo)}`
    : '';
  const mailtoUrl = emailDestino
    ? `mailto:${emailDestino}?subject=${encodeURIComponent(
        assunto
      )}&body=${encodeURIComponent(corpo.replace(/\*/g, ''))}`
    : '';

  return {
    assunto,
    texto: corpo,
    telefoneWa,
    emailDestino,
    whatsappUrl,
    mailtoUrl,
  };
}
