import { useState } from 'react';
import { CheckCircle2, ShieldCheck, X } from 'lucide-react';
import {
  LGPD_SECOES,
  LGPD_VERSAO_ATUAL,
  SUPORTE_WHATSAPP_FORMATADO,
} from '../lib/lgpd.ts';

function fmtDataHoraBR(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TermoLgpdModal({
  aberto,
  obrigatorio = false,
  aceitoEm,
  versaoAceita,
  salvando = false,
  onAceitar,
  onFechar,
}: {
  aberto: boolean;
  obrigatorio?: boolean;
  aceitoEm?: string | null;
  versaoAceita?: string | null;
  salvando?: boolean;
  onAceitar?: () => void;
  onFechar?: () => void;
}) {
  const [concordo, setConcordo] = useState(false);

  if (!aberto) return null;

  const jaAceito = Boolean(aceitoEm && versaoAceita === LGPD_VERSAO_ATUAL);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-xs sm:p-6"
      onClick={() => {
        if (!obrigatorio && onFechar) onFechar();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#1E7B4A]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Termo de Privacidade e Aceite LGPD
              </h2>
              <p className="text-xs text-slate-500">
                Lei nº 13.709/2018 · Versão {LGPD_VERSAO_ATUAL}
              </p>
            </div>
          </div>

          {!obrigatorio && onFechar && (
            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar termo LGPD"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm text-slate-700">
          {jaAceito && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1E7B4A]" />
              <span>
                Termo aceito em {fmtDataHoraBR(aceitoEm)} (Versão {versaoAceita}).
              </span>
            </div>
          )}

          {LGPD_SECOES.map((sec) => (
            <section
              key={sec.titulo}
              className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5"
            >
              <h3 className="text-xs font-bold text-slate-900">{sec.titulo}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {sec.texto}
              </p>
            </section>
          ))}

          <p className="text-[11px] text-slate-500">
            Dúvidas sobre privacidade ou solicitações de exclusão/alteração de
            dados: suporte oficial via WhatsApp {SUPORTE_WHATSAPP_FORMATADO}.
          </p>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-5 py-4">
          {!jaAceito && onAceitar ? (
            <div className="space-y-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={concordo}
                  onChange={(e) => setConcordo(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#1E7B4A]"
                />
                <span>
                  Declaro que li, compreendi e concordo com o tratamento de
                  dados pessoais descrito neste Termo de Privacidade (LGPD).
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {!obrigatorio && onFechar && (
                  <button
                    type="button"
                    onClick={onFechar}
                    className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Fechar
                  </button>
                )}
                <button
                  type="button"
                  disabled={!concordo || salvando}
                  onClick={onAceitar}
                  className="min-h-[42px] rounded-lg bg-[#1E7B4A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17633b] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {salvando ? 'Registrando aceite...' : 'Aceitar e continuar'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              {onFechar && (
                <button
                  type="button"
                  onClick={onFechar}
                  className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17633b]"
                >
                  Entendi
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
