import { useEffect, useState, type FormEvent } from 'react';
import { Delete, KeyRound, Lock, LogOut } from 'lucide-react';
import { StoneEasyMark } from './StoneEasyMark.tsx';
import {
  formatarTelefoneInput,
  marcarPinDesbloqueadoNaSessao,
  removerPinLocal,
  verificarPinLocal,
} from '../lib/acessoRapido.ts';

const MAX_TENTATIVAS_PIN = 5;

export function PinLockScreen({
  uid,
  usuarioNome,
  empresaNome,
  telefone,
  tamanhoPin,
  onDesbloqueado,
  onSairParaSenha,
}: {
  uid: string;
  usuarioNome: string;
  empresaNome?: string;
  telefone?: string;
  tamanhoPin: number;
  onDesbloqueado: () => void;
  onSairParaSenha: () => Promise<void>;
}) {
  const [pin, setPin] = useState('');
  const [erro, setErro] = useState('');
  const [tentativas, setTentativas] = useState(0);
  const [validando, setValidando] = useState(false);

  const tentarValidar = async (valor: string) => {
    if (validando || valor.length < 4) return;
    setValidando(true);
    setErro('');
    try {
      const ok = await verificarPinLocal(uid, valor);
      if (ok) {
        marcarPinDesbloqueadoNaSessao(uid);
        onDesbloqueado();
        return;
      }
      const novasTentativas = tentativas + 1;
      setTentativas(novasTentativas);
      setPin('');
      if (novasTentativas >= MAX_TENTATIVAS_PIN) {
        removerPinLocal(uid);
        await onSairParaSenha();
        return;
      }
      const restantes = MAX_TENTATIVAS_PIN - novasTentativas;
      setErro(
        `PIN incorreto. Restam ${restantes} tentativa${restantes === 1 ? '' : 's'}.`
      );
    } finally {
      setValidando(false);
    }
  };

  useEffect(() => {
    if (pin.length === tamanhoPin && tamanhoPin >= 4) {
      void tentarValidar(pin);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, tamanhoPin]);

  const digitar = (digito: string) => {
    if (validando || pin.length >= 6) return;
    setErro('');
    setPin((prev) => prev + digito);
  };

  const apagar = () => {
    if (validando) return;
    setErro('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pin.length < 4) {
      setErro('Digite pelo menos 4 números do seu PIN.');
      return;
    }
    void tentarValidar(pin);
  };

  const totalBolinhas = Math.max(4, Math.min(6, tamanhoPin || 4));

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <StoneEasyMark size={36} />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">
              {empresaNome || 'StoneEasy'}
            </p>
            <p className="truncate text-xs text-slate-500">
              {usuarioNome}
              {telefone ? ` · ${formatarTelefoneInput(telefone)}` : ''}
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 text-slate-900">
          <Lock className="h-4 w-4 text-[#1E7B4A]" />
          <h1 className="text-base font-bold">Desbloquear com PIN</h1>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Digite seu PIN rápido ({totalBolinhas} números) para liberar o acesso neste aparelho.
        </p>

        <form onSubmit={handleSubmit} className="mt-5">
          <div className="flex items-center justify-center gap-3 py-2">
            {Array.from({ length: totalBolinhas }).map((_, i) => {
              const preenchido = i < pin.length;
              return (
                <span
                  key={i}
                  className={`h-3.5 w-3.5 rounded-full border transition-colors ${
                    preenchido
                      ? 'border-[#1E7B4A] bg-[#1E7B4A]'
                      : 'border-slate-300 bg-slate-100'
                  }`}
                />
              );
            })}
          </div>

          <input
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={pin}
            onChange={(e) => {
              setErro('');
              setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
            }}
            placeholder="Ou digite no teclado"
            className="mt-3 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-center font-mono text-base tracking-[0.4em] text-slate-900 focus:border-[#1E7B4A] focus:outline-none"
          />

          {erro && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-center text-xs font-medium text-red-800"
            >
              {erro}
            </p>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
              <button
                key={n}
                type="button"
                disabled={validando}
                onClick={() => digitar(n)}
                className="min-h-[52px] rounded-xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-900 active:bg-slate-200 hover:bg-slate-100 disabled:opacity-50"
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              disabled={validando}
              onClick={apagar}
              aria-label="Apagar número"
              className="flex min-h-[52px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 active:bg-slate-100 hover:bg-slate-50"
            >
              <Delete className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={validando}
              onClick={() => digitar('0')}
              className="min-h-[52px] rounded-xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-900 active:bg-slate-200 hover:bg-slate-100 disabled:opacity-50"
            >
              0
            </button>
            <button
              type="submit"
              disabled={validando || pin.length < 4}
              className="min-h-[52px] rounded-xl bg-[#1E7B4A] text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-50"
            >
              {validando ? '...' : 'Entrar'}
            </button>
          </div>
        </form>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
          <button
            type="button"
            onClick={() => void onSairParaSenha()}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#1E7B4A]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Entrar com senha ou trocar de conta</span>
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
