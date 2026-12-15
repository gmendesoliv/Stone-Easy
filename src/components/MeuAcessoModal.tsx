import { useEffect, useState, type FormEvent } from 'react';
import { Check, Lock, Phone, ShieldCheck, Unlock, X } from 'lucide-react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
} from 'firebase/auth';
import { auth } from '../lib/firebase.ts';
import {
  bloquearPinNaSessao,
  formatarTelefoneInput,
  lerConfigPinLocal,
  lerPreferenciaLembrarAcesso,
  removerPinLocal,
  salvarPinLocal,
  salvarPreferenciaLembrarAcesso,
  validarFormatoPin,
  validarTelefoneBrasileiro,
} from '../lib/acessoRapido.ts';
import { vincularTelefoneUsuario } from '../services/firestoreService.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import type { Usuario } from '../types/models.ts';

export function MeuAcessoModal({
  aberto,
  usuario,
  onTelefoneAtualizado,
  onPinAlterado,
  onBloquearAgora,
  onFechar,
}: {
  aberto: boolean;
  usuario: Usuario;
  onTelefoneAtualizado: (novoTelefone: string) => void;
  onPinAlterado: () => void;
  onBloquearAgora: () => void;
  onFechar: () => void;
}) {
  const [telefone, setTelefone] = useState(() =>
    usuario.telefone ? formatarTelefoneInput(usuario.telefone) : ''
  );
  const [salvandoTel, setSalvandoTel] = useState(false);
  const [erroTel, setErroTel] = useState('');
  const [okTel, setOkTel] = useState('');

  const [pinAtivo, setPinAtivo] = useState(() =>
    Boolean(lerConfigPinLocal(usuario.uid))
  );
  const [lembrarAcesso, setLembrarAcesso] = useState(() =>
    lerPreferenciaLembrarAcesso()
  );
  const [novoPin, setNovoPin] = useState('');
  const [confirmarPin, setConfirmarPin] = useState('');
  const [salvandoPin, setSalvandoPin] = useState(false);
  const [erroPin, setErroPin] = useState('');
  const [okPin, setOkPin] = useState('');

  useEffect(() => {
    if (!aberto) return;
    setTelefone(usuario.telefone ? formatarTelefoneInput(usuario.telefone) : '');
    setPinAtivo(Boolean(lerConfigPinLocal(usuario.uid)));
    setLembrarAcesso(lerPreferenciaLembrarAcesso());
    setNovoPin('');
    setConfirmarPin('');
    setErroTel('');
    setOkTel('');
    setErroPin('');
    setOkPin('');
  }, [aberto, usuario.uid, usuario.telefone]);

  if (!aberto) return null;

  const handleSalvarTelefone = async (e: FormEvent) => {
    e.preventDefault();
    setErroTel('');
    setOkTel('');
    if (!validarTelefoneBrasileiro(telefone)) {
      setErroTel('Informe um celular válido com DDD (ex.: (28) 99999-9999).');
      return;
    }
    setSalvandoTel(true);
    try {
      const digits = await vincularTelefoneUsuario(
        usuario.uid,
        usuario.email,
        telefone,
        usuario.telefone
      );
      setTelefone(formatarTelefoneInput(digits));
      onTelefoneAtualizado(digits);
      setOkTel('Número vinculado! Agora você também pode entrar usando este telefone.');
    } catch (err) {
      setErroTel(
        formatarErroFirestore(
          err,
          'Não foi possível vincular este número agora.'
        )
      );
    } finally {
      setSalvandoTel(false);
    }
  };

  const handleAlternarLembrarAcesso = async (manter: boolean) => {
    setErroPin('');
    setOkPin('');
    setLembrarAcesso(manter);
    salvarPreferenciaLembrarAcesso(manter);
    try {
      await setPersistence(
        auth,
        manter ? browserLocalPersistence : browserSessionPersistence
      );
    } catch {
      // ignora erro em modo offline
    }
    if (!manter && pinAtivo) {
      removerPinLocal(usuario.uid);
      setPinAtivo(false);
      onPinAlterado();
    }
    setOkPin(
      manter
        ? 'Acesso configurado para permanecer conectado neste aparelho.'
        : 'Sessão configurada para encerrar ao fechar o navegador.'
    );
  };

  const handleSalvarPin = async (e: FormEvent) => {
    e.preventDefault();
    setErroPin('');
    setOkPin('');
    if (!validarFormatoPin(novoPin)) {
      setErroPin('O PIN deve conter de 4 a 6 números.');
      return;
    }
    if (novoPin !== confirmarPin) {
      setErroPin('Os dois campos do PIN não conferem.');
      return;
    }
    setSalvandoPin(true);
    try {
      salvarPreferenciaLembrarAcesso(true);
      setLembrarAcesso(true);
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {
        // segue com PIN local
      }
      await salvarPinLocal(usuario.uid, novoPin);
      setPinAtivo(true);
      setNovoPin('');
      setConfirmarPin('');
      onPinAlterado();
      setOkPin('PIN ativado neste aparelho! Ao reabrir o app, pedirá apenas o PIN.');
    } catch (err) {
      setErroPin(
        err instanceof Error ? err.message : 'Não foi possível salvar o PIN.'
      );
    } finally {
      setSalvandoPin(false);
    }
  };

  const handleDesativarPin = () => {
    removerPinLocal(usuario.uid);
    setPinAtivo(false);
    setNovoPin('');
    setConfirmarPin('');
    onPinAlterado();
    setOkPin('PIN desativado. Este aparelho permanece com acesso sempre liberado.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#1E7B4A]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Meu Acesso, Celular e PIN
              </h2>
              <p className="text-xs text-slate-500">
                {usuario.nome} · {usuario.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4">
          <form
            onSubmit={handleSalvarTelefone}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Phone className="h-4 w-4 text-[#1E7B4A]" />
              <span>Número de celular para entrar no sistema</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Com o celular vinculado, você pode fazer login digitando o número
              ou o e-mail.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="tel"
                inputMode="tel"
                value={telefone}
                onChange={(e) => setTelefone(formatarTelefoneInput(e.target.value))}
                placeholder="(28) 99999-9999"
                className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
              <button
                type="submit"
                disabled={salvandoTel}
                className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60 whitespace-nowrap"
              >
                {salvandoTel ? 'Salvando...' : 'Vincular número'}
              </button>
            </div>
            {erroTel && (
              <p className="mt-2 text-xs font-medium text-red-700">{erroTel}</p>
            )}
            {okTel && (
              <p className="mt-2 flex items-center gap-1 text-xs font-medium text-[#1E7B4A]">
                <Check className="h-3.5 w-3.5" />
                <span>{okTel}</span>
              </p>
            )}
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                {pinAtivo ? (
                  <Lock className="h-4 w-4 text-[#1E7B4A]" />
                ) : (
                  <Unlock className="h-4 w-4 text-[#1E7B4A]" />
                )}
                <span>Como abrir neste aparelho</span>
              </div>
              {pinAtivo && (
                <button
                  type="button"
                  onClick={() => {
                    bloquearPinNaSessao(usuario.uid);
                    onFechar();
                    onBloquearAgora();
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Bloquear agora
                </button>
              )}
            </div>

            <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={lembrarAcesso}
                onChange={(e) => void handleAlternarLembrarAcesso(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#1E7B4A]"
              />
              <span>
                <strong className="block text-slate-900">
                  Lembrar meu acesso (manter conectado neste aparelho)
                </strong>
                Quando marcado, não pede sua senha ao reabrir o app — entra direto
                ou pede só o PIN rápido se você ativar abaixo.
              </span>
            </label>

            <form onSubmit={handleSalvarPin} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-900">
                  {pinAtivo
                    ? 'PIN ativo neste aparelho (trocar PIN):'
                    : 'Ativar desbloqueio rápido com PIN (ideal no celular):'}
                </p>
                {pinAtivo && (
                  <button
                    type="button"
                    onClick={handleDesativarPin}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Desativar PIN
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={novoPin}
                  onChange={(e) =>
                    setNovoPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="PIN (4 a 6 números)"
                  className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-center font-mono text-base sm:text-sm tracking-widest focus:border-[#1E7B4A] focus:outline-none"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmarPin}
                  onChange={(e) =>
                    setConfirmarPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="Confirmar PIN"
                  className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-center font-mono text-base sm:text-sm tracking-widest focus:border-[#1E7B4A] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={salvandoPin}
                className="min-h-[42px] w-full rounded-lg border border-[#1E7B4A] bg-emerald-50/70 px-4 py-2 text-sm font-semibold text-[#1E7B4A] hover:bg-emerald-100/70 disabled:opacity-60"
              >
                {salvandoPin
                  ? 'Salvando PIN...'
                  : pinAtivo
                  ? 'Atualizar PIN deste aparelho'
                  : 'Ativar desbloqueio com PIN'}
              </button>

              {erroPin && (
                <p className="text-xs font-medium text-red-700">{erroPin}</p>
              )}
              {okPin && (
                <p className="flex items-center gap-1 text-xs font-medium text-[#1E7B4A]">
                  <Check className="h-3.5 w-3.5" />
                  <span>{okPin}</span>
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
