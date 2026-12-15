import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, X } from 'lucide-react';
import {
  avaliarAssinatura,
  hojeIsoLocal,
  somarDiasIso,
} from '../lib/assinatura.ts';
import type { Empresa } from '../types/models.ts';

export type ModoSimulacaoAssinatura =
  | 'teste_hoje'
  | 'teste_3_dias'
  | 'teste_expirado';

const SIMULACAO_SESSION_KEY = 'stoneeasy_simular_teste_v1';

function lerSimulacaoUrlOuSessao(): ModoSimulacaoAssinatura | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const param = (params.get('simularTeste') || '').trim().toLowerCase();
    if (param === 'hoje' || param === 'teste_hoje') {
      sessionStorage.setItem(SIMULACAO_SESSION_KEY, 'teste_hoje');
      return 'teste_hoje';
    }
    if (param === '3dias' || param === 'teste_3_dias') {
      sessionStorage.setItem(SIMULACAO_SESSION_KEY, 'teste_3_dias');
      return 'teste_3_dias';
    }
    if (param === 'expirado' || param === 'teste_expirado') {
      sessionStorage.setItem(SIMULACAO_SESSION_KEY, 'teste_expirado');
      return 'teste_expirado';
    }
    if (param === 'limpar' || param === 'off') {
      sessionStorage.removeItem(SIMULACAO_SESSION_KEY);
      return null;
    }
    const salvo = sessionStorage.getItem(SIMULACAO_SESSION_KEY);
    if (
      salvo === 'teste_hoje' ||
      salvo === 'teste_3_dias' ||
      salvo === 'teste_expirado'
    ) {
      return salvo;
    }
  } catch {
    return null;
  }
  return null;
}

export function montarEmpresaSimulada(
  empresa: Empresa,
  modo: ModoSimulacaoAssinatura
): Empresa {
  const hoje = hojeIsoLocal();
  const dataAlvo =
    modo === 'teste_expirado'
      ? somarDiasIso(hoje, -1)
      : modo === 'teste_3_dias'
      ? somarDiasIso(hoje, 3)
      : hoje;

  return {
    ...empresa,
    assinatura: {
      tipoVencimento: 'mensal',
      diaVencimento: empresa.assinatura?.diaVencimento || 10,
      valorMensalCent: empresa.assinatura?.valorMensalCent ?? 19900,
      periodoTesteDias: empresa.assinatura?.periodoTesteDias || 15,
      testeExpiraEm: dataAlvo,
      proximoVencimento: empresa.assinatura?.proximoVencimento || dataAlvo,
      cobrancaWhatsapp: empresa.assinatura?.cobrancaWhatsapp || empresa.fone || '',
      cobrancaEmail: empresa.assinatura?.cobrancaEmail || empresa.email || '',
      status: 'teste',
    },
  };
}

export function AvisoAssinaturaBanner({
  empresa,
  simulacaoModo,
  emPreview = false,
}: {
  empresa: Empresa | null;
  simulacaoModo?: ModoSimulacaoAssinatura | null;
  emPreview?: boolean;
}) {
  const [dispensado, setDispensado] = useState(false);
  const [modoSessao, setModoSessao] =
    useState<ModoSimulacaoAssinatura | null>(() => lerSimulacaoUrlOuSessao());

  useEffect(() => {
    setModoSessao(lerSimulacaoUrlOuSessao());
  }, []);

  if (!empresa || dispensado) return null;

  const modoAtivo = simulacaoModo ?? modoSessao;
  const empresaAvaliada = modoAtivo
    ? montarEmpresaSimulada(empresa, modoAtivo)
    : empresa;

  const aval = avaliarAssinatura(empresaAvaliada);
  if (!aval.avisoTelaTitulo || !aval.nivelAviso) return null;

  const ehCritico = aval.nivelAviso === 'critico';
  const ehAlerta = aval.nivelAviso === 'alerta';

  const containerClass = ehCritico
    ? 'border-red-200 bg-red-50/90 text-red-900'
    : ehAlerta
    ? 'border-amber-200 bg-amber-50/90 text-amber-950'
    : 'border-emerald-200/80 bg-emerald-50/60 text-emerald-950';

  const Icon = ehCritico || ehAlerta ? AlertTriangle : Clock;

  const encerrarOuDispensar = () => {
    if (modoAtivo && !emPreview) {
      try {
        sessionStorage.removeItem(SIMULACAO_SESSION_KEY);
        const params = new URLSearchParams(window.location.search);
        if (params.has('simularTeste')) {
          params.delete('simularTeste');
          const q = params.toString();
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`
          );
        }
      } catch {
        // ignora erro de history/storage
      }
      setModoSessao(null);
    }
    setDispensado(true);
  };

  return (
    <div
      className={
        emPreview
          ? 'print:hidden'
          : 'mx-auto max-w-6xl px-4 pt-4 sm:px-6 print:hidden'
      }
    >
      <div
        role="status"
        className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${containerClass}`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 opacity-85" />
          <div className="min-w-0">
            <p className="font-semibold leading-snug">
              {aval.avisoTelaTitulo}
            </p>
            {aval.avisoTelaDetalhe && (
              <p className="mt-0.5 text-xs opacity-85">
                {aval.avisoTelaDetalhe}
              </p>
            )}
          </div>
        </div>

        {!emPreview && (!ehCritico || Boolean(modoAtivo)) && (
          <button
            type="button"
            onClick={encerrarOuDispensar}
            aria-label="Dispensar aviso nesta sessão"
            className="rounded-md p-1 opacity-60 transition-opacity hover:opacity-100 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
