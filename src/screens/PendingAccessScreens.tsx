import { useState, type FormEvent } from 'react';
import { sendEmailVerification, signOut, type User } from 'firebase/auth';
import { Check, Copy, KeyRound } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import { resgatarCodigoECriarUsuario } from '../services/firestoreService.ts';
import { extrairCodigoConvite } from '../lib/tutorialConvite.ts';
import { StoneEasyMark } from '../components/StoneEasyMark.tsx';
import { PENDING_INVITE_PHONE_KEY } from '../lib/acessoRapido.ts';
import {
  PENDING_INVITE_CODE_KEY,
  PENDING_INVITE_NAME_KEY,
} from './AuthScreen.tsx';

export function VerifyEmailScreen({
  user,
  erroCodigoInicial = '',
  onRecarregado,
}: {
  user: User;
  erroCodigoInicial?: string;
  onRecarregado: () => Promise<void>;
}) {
  const [carregando, setCarregando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [codigo, setCodigo] = useState(
    () => localStorage.getItem(PENDING_INVITE_CODE_KEY) || ''
  );
  const [resgatandoCodigo, setResgatandoCodigo] = useState(false);
  const [erroCodigo, setErroCodigo] = useState(erroCodigoInicial);

  const handleUsarCodigo = async (e: FormEvent) => {
    e.preventDefault();
    setErroCodigo('');
    const limpo = codigo.trim().toUpperCase();
    if (!limpo) {
      setErroCodigo('Informe o código de convite recebido.');
      return;
    }
    setResgatandoCodigo(true);
    try {
      const nomeSalvo =
        localStorage.getItem(PENDING_INVITE_NAME_KEY) || user.displayName || '';
      const telefoneSalvo =
        localStorage.getItem(PENDING_INVITE_PHONE_KEY) || '';
      await resgatarCodigoECriarUsuario(
        user.uid,
        user.email || '',
        nomeSalvo,
        limpo,
        telefoneSalvo
      );
      localStorage.removeItem(PENDING_INVITE_CODE_KEY);
      localStorage.removeItem(PENDING_INVITE_NAME_KEY);
      localStorage.removeItem(PENDING_INVITE_PHONE_KEY);
      await onRecarregado();
    } catch (err) {
      setErroCodigo(
        formatarErroFirestore(
          err,
          'Não foi possível validar esse código de convite.'
        )
      );
    } finally {
      setResgatandoCodigo(false);
    }
  };

  const handleJaConfirmei = async () => {
    setErro('');
    setAviso('');
    setCarregando(true);
    try {
      await user.reload();
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true);
        await onRecarregado();
      } else {
        setAviso(
          'Seu e-mail ainda aparece como não confirmado. Verifique a caixa de entrada e o spam.'
        );
      }
    } catch {
      setErro('Não foi possível verificar agora. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const handleReenviar = async () => {
    setErro('');
    setAviso('');
    setCarregando(true);
    try {
      await sendEmailVerification(user);
      setAviso('Novo e-mail de confirmação enviado.');
    } catch {
      setErro('Aguarde um instante antes de solicitar um novo e-mail.');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <StoneEasyMark size={34} />
          <h1 className="text-lg font-bold text-slate-900">
            Confirme seu e-mail
          </h1>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Enviamos um link de confirmação para{' '}
          <strong className="text-slate-900">{user.email}</strong>. Abra esse
          link no seu e-mail e depois toque em <strong>Já confirmei</strong>.
        </p>

        {aviso && (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
            {aviso}
          </p>
        )}

        {erro && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
            {erro}
          </p>
        )}

        <form
          onSubmit={handleUsarCodigo}
          className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-[#1E7B4A]" />
            <span>Tem um código de convite? Entre sem verificar e-mail</span>
          </div>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(extrairCodigoConvite(e.target.value))}
              placeholder="Ex.: MSC-D-7K4M9P"
              className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={resgatandoCodigo}
              className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {resgatandoCodigo ? 'Entrando...' : 'Entrar com código'}
            </button>
          </div>
          {erroCodigo && (
            <p className="mt-2 text-xs font-medium text-red-700">{erroCodigo}</p>
          )}
        </form>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={carregando}
            onClick={handleJaConfirmei}
            className="min-h-[44px] w-full rounded-lg bg-[#1E7B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
          >
            Já confirmei
          </button>
          <button
            type="button"
            disabled={carregando}
            onClick={handleReenviar}
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Reenviar
          </button>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="min-h-[40px] w-full text-sm font-medium text-slate-500 hover:text-slate-900"
          >
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}

export function NeedInviteScreen({
  user,
  erroCodigoInicial = '',
  onTentarNovamente,
}: {
  user: User;
  erroCodigoInicial?: string;
  onTentarNovamente: () => Promise<void>;
}) {
  const [copiado, setCopiado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [codigo, setCodigo] = useState(
    () => localStorage.getItem(PENDING_INVITE_CODE_KEY) || ''
  );
  const [resgatandoCodigo, setResgatandoCodigo] = useState(false);
  const [erroCodigo, setErroCodigo] = useState(erroCodigoInicial);

  const copiarUid = async () => {
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  };

  const verificarNovamente = async () => {
    setCarregando(true);
    try {
      await onTentarNovamente();
    } finally {
      setCarregando(false);
    }
  };

  const handleUsarCodigo = async (e: FormEvent) => {
    e.preventDefault();
    setErroCodigo('');
    const limpo = codigo.trim().toUpperCase();
    if (!limpo) {
      setErroCodigo('Informe o código de convite recebido.');
      return;
    }
    setResgatandoCodigo(true);
    try {
      const telefoneSalvo =
        localStorage.getItem(PENDING_INVITE_PHONE_KEY) || '';
      await resgatarCodigoECriarUsuario(
        user.uid,
        user.email || '',
        user.displayName || '',
        limpo,
        telefoneSalvo
      );
      localStorage.removeItem(PENDING_INVITE_CODE_KEY);
      localStorage.removeItem(PENDING_INVITE_NAME_KEY);
      localStorage.removeItem(PENDING_INVITE_PHONE_KEY);
      await onTentarNovamente();
    } catch (err) {
      setErroCodigo(
        formatarErroFirestore(
          err,
          'Não foi possível validar esse código de convite.'
        )
      );
    } finally {
      setResgatandoCodigo(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <StoneEasyMark size={34} />
          <h1 className="text-lg font-bold text-slate-900">
            Você precisa de um convite para acessar.
          </h1>
        </div>

        <p className="mt-3 text-sm text-slate-600">
          O e-mail <strong className="text-slate-900">{user.email}</strong> ainda
          não está vinculado a uma empresa. Digite um{' '}
          <strong>código de convite</strong> abaixo ou peça para liberarem este
          e-mail.
        </p>

        <form
          onSubmit={handleUsarCodigo}
          className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-[#1E7B4A]" />
            <span>Entrar com código de convite</span>
          </div>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(extrairCodigoConvite(e.target.value))}
              placeholder="Ex.: MSC-D-7K4M9P"
              className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={resgatandoCodigo}
              className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {resgatandoCodigo ? 'Validando...' : 'Usar código e entrar'}
            </button>
          </div>
          {erroCodigo && (
            <p className="mt-2 text-xs font-medium text-red-700">{erroCodigo}</p>
          )}
        </form>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-600">
            Seu código de acesso (UID):
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900">
              {user.uid}
            </code>
            <button
              type="button"
              onClick={copiarUid}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E7B4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17633b] whitespace-nowrap shrink-0"
            >
              {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Se você for o administrador inicial do sistema (superadmin), use este
            UID para cadastrar seu documento na coleção usuarios do Firebase.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={carregando}
            onClick={verificarNovamente}
            className="min-h-[44px] flex-1 rounded-lg bg-[#1E7B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
          >
            {carregando ? 'Verificando...' : 'Verificar novamente'}
          </button>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}

export function InactiveUserScreen({ email }: { email: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <StoneEasyMark size={34} />
          <h1 className="text-lg font-bold text-slate-900">Acesso desativado</h1>
        </div>
        <p className="mt-4 text-sm text-slate-600">
          O acesso da conta <strong className="text-slate-900">{email}</strong>{' '}
          foi desativado pelo administrador da empresa. Entre em contato com o
          responsável para reativar.
        </p>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="mt-6 min-h-[44px] w-full rounded-lg bg-[#1E7B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b]"
        >
          Sair
        </button>
      </div>
    </div>
  );
}
