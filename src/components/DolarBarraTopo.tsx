import { useCallback, useEffect, useRef, useState } from 'react';
import { DollarSign, RefreshCw } from 'lucide-react';

interface CotacaoUsd {
  valor: number;
  variacaoPct?: number;
  atualizadoEm: number;
}

const STORAGE_KEY = 'stoneeasy_cotacao_usd_v1';
const INTERVALO_ATUALIZACAO_MS = 60_000;
const INTERVALO_MIN_FOCUS_MS = 30_000;

function lerCache(): CotacaoUsd | null {
  try {
    const bruto = localStorage.getItem(STORAGE_KEY);
    if (!bruto) return null;
    const parsed = JSON.parse(bruto) as Partial<CotacaoUsd>;
    if (
      typeof parsed.valor === 'number' &&
      Number.isFinite(parsed.valor) &&
      parsed.valor > 0
    ) {
      return {
        valor: parsed.valor,
        variacaoPct:
          typeof parsed.variacaoPct === 'number' &&
          Number.isFinite(parsed.variacaoPct)
            ? parsed.variacaoPct
            : undefined,
        atualizadoEm:
          typeof parsed.atualizadoEm === 'number'
            ? parsed.atualizadoEm
            : Date.now(),
      };
    }
  } catch {
    // ignora erro de leitura do storage
  }
  return null;
}

function salvarCache(cotacao: CotacaoUsd) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cotacao));
  } catch {
    // ignora erro de gravação
  }
}

async function fetchJsonComTimeout(url: string, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return (await resp.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

async function buscarCotacaoUsdBrl(): Promise<CotacaoUsd> {
  try {
    const data = await fetchJsonComTimeout(
      'https://economia.awesomeapi.com.br/json/last/USD-BRL'
    );
    const usd = data.USDBRL as
      | { bid?: string; pctChange?: string }
      | undefined;
    const valor = Number(usd?.bid);
    if (Number.isFinite(valor) && valor > 0) {
      const pct = Number(usd?.pctChange);
      return {
        valor,
        variacaoPct: Number.isFinite(pct) ? pct : undefined,
        atualizadoEm: Date.now(),
      };
    }
  } catch {
    // tenta fallback
  }

  try {
    const data = await fetchJsonComTimeout(
      'https://open.er-api.com/v6/latest/USD'
    );
    const rates = data.rates as Record<string, unknown> | undefined;
    const valor = Number(rates?.BRL);
    if (Number.isFinite(valor) && valor > 0) {
      return { valor, atualizadoEm: Date.now() };
    }
  } catch {
    // tenta segundo fallback
  }

  const data = await fetchJsonComTimeout(
    'https://api.frankfurter.app/latest?from=USD&to=BRL'
  );
  const rates = data.rates as Record<string, unknown> | undefined;
  const valor = Number(rates?.BRL);
  if (Number.isFinite(valor) && valor > 0) {
    return { valor, atualizadoEm: Date.now() };
  }

  throw new Error('Cotação indisponível');
}

function fmtHora(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

export function DolarBarraTopo() {
  const [cotacao, setCotacao] = useState<CotacaoUsd | null>(() => lerCache());
  const [atualizando, setAtualizando] = useState(false);
  const ultimaTentativaRef = useRef(0);

  const atualizar = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    ultimaTentativaRef.current = Date.now();
    setAtualizando(true);
    try {
      const nova = await buscarCotacaoUsdBrl();
      setCotacao(nova);
      salvarCache(nova);
    } catch {
      // mantém última cotação em cache
    } finally {
      setAtualizando(false);
    }
  }, []);

  useEffect(() => {
    void atualizar();
    const id = setInterval(() => {
      void atualizar();
    }, INTERVALO_ATUALIZACAO_MS);

    const onFocus = () => {
      if (Date.now() - ultimaTentativaRef.current >= INTERVALO_MIN_FOCUS_MS) {
        void atualizar();
      }
    };
    const onOnline = () => {
      void atualizar();
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [atualizar]);

  const valorFmt = cotacao
    ? cotacao.valor.toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : '--,--';

  const variacao = cotacao?.variacaoPct;
  const variacaoTexto =
    variacao !== undefined
      ? `${variacao >= 0 ? '+' : ''}${variacao
          .toFixed(2)
          .replace('.', ',')}%`
      : null;

  return (
    <div className="border-b border-emerald-200/80 bg-emerald-50/90 text-emerald-950 print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-1 text-xs sm:px-6">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 font-semibold text-[#1E7B4A]">
            <DollarSign className="h-3.5 w-3.5 shrink-0" />
            <span>Dólar (USD)</span>
          </span>
          <span className="font-mono font-bold text-slate-900 tabular-nums">
            R$ {valorFmt}
          </span>
          {variacaoTexto && (
            <span
              className={`font-mono text-[11px] font-semibold tabular-nums ${
                variacao !== undefined && variacao < 0
                  ? 'text-red-700'
                  : 'text-[#1E7B4A]'
              }`}
            >
              {variacaoTexto}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => void atualizar()}
          disabled={atualizando}
          title="Atualizar cotação do dólar"
          className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100/80 disabled:opacity-60"
        >
          {cotacao && (
            <span className="font-mono tabular-nums text-emerald-800">
              {fmtHora(cotacao.atualizadoEm)}
            </span>
          )}
          <RefreshCw
            className={`h-3 w-3 shrink-0 ${atualizando ? 'animate-spin' : ''}`}
          />
        </button>
      </div>
    </div>
  );
}
