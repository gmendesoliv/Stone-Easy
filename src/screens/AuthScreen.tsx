import { useEffect, useState, type FormEvent } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { Lock, Phone } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import { extrairCodigoConvite } from '../lib/tutorialConvite.ts';
import { marcarAceiteLgpdPendenteCadastro } from '../lib/lgpd.ts';
import {
  PENDING_INVITE_PHONE_KEY,
  detectarDispositivoMovel,
  formatarTelefoneInput,
  lerPreferenciaLembrarAcesso,
  normalizarTelefoneDigitos,
  pareceTelefoneLogin,
  salvarPinLocal,
  salvarPreferenciaLembrarAcesso,
  validarFormatoPin,
  validarTelefoneBrasileiro,
} from '../lib/acessoRapido.ts';
import {
  buscarEmailPorTelefone,
  verificarTelefoneDisponivel,
} from '../services/firestoreService.ts';
import { formatarNomeProprio } from '../types/models.ts';
import { StoneEasyMark } from '../components/StoneEasyMark.tsx';
import { TermoLgpdModal } from '../components/TermoLgpdModal.tsx';

export const PENDING_INVITE_CODE_KEY = 'stoneeasy_pending_code';
export const PENDING_INVITE_NAME_KEY = 'stoneeasy_pending_name';

type ModoAuth = 'login' | 'primeiro-acesso' | 'recuperar';

function traduzirErroAuth(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: string }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'O endereço de e-mail informado é inválido.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-mail/telefone ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já possui cadastro. Use a aba Entrar.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet no momento.';
    case 'auth/operation-not-allowed':
      return 'O login por E-mail/senha ainda não foi ativado no console do Firebase.';
    default:
      return 'Não foi possível concluir a operação. Verifique os dados e tente novamente.';
  }
}

function lerCodigoConviteInicial(): string {
  if (typeof window === 'undefined') return '';
  const daUrl = new URLSearchParams(window.location.search).get('codigo');
  if (daUrl && daUrl.trim()) {
    return daUrl.trim().toUpperCase();
  }
  return localStorage.getItem(PENDING_INVITE_CODE_KEY) || '';
}

export function AuthScreen({
  onAbrirSimulador,
}: {
  onAbrirSimulador: () => void;
}) {
  const [codigoInicial] = useState(() => lerCodigoConviteInicial());
  const [modo, setModo] = useState<ModoAuth>(() =>
    codigoInicial ? 'primeiro-acesso' : 'login'
  );
  const [nome, setNome] = useState('');
  const [identificadorLogin, setIdentificadorLogin] = useState('');
  const [emailCadastro, setEmailCadastro] = useState('');
  const [telefoneCadastro, setTelefoneCadastro] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [codigoConvite, setCodigoConvite] = useState(codigoInicial);
  const [aceitouLgpd, setAceitouLgpd] = useState(false);
  const [lembrarAcesso, setLembrarAcesso] = useState(() =>
    lerPreferenciaLembrarAcesso()
  );
  const [usarPin, setUsarPin] = useState(false);
  const [pinAcesso, setPinAcesso] = useState('');
  const [mostrarLgpd, setMostrarLgpd] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');

  const emCelular = detectarDispositivoMovel();

  useEffect(() => {
    const salvo = localStorage.getItem(PENDING_INVITE_CODE_KEY);
    if (salvo) {
      setCodigoConvite(salvo);
      setModo('primeiro-acesso');
    }
  }, []);

  const limparMensagens = () => {
    setErro('');
    setMensagem('');
  };

  const resolverEmailDeIdentificador = async (
    valor: string
  ): Promise<string | null> => {
    const limpo = valor.trim();
    if (!limpo) return null;
    if (pareceTelefoneLogin(limpo)) {
      if (!validarTelefoneBrasileiro(limpo)) {
        setErro('Informe um celular válido com DDD (ex.: (28) 99999-9999).');
        return null;
      }
      const emailVinculado = await buscarEmailPorTelefone(limpo);
      if (!emailVinculado) {
        setErro(
          'Este número ainda não está vinculado a uma conta. Entre com seu e-mail e vincule o número em Meu acesso.'
        );
        return null;
      }
      return emailVinculado;
    }
    return limpo.toLowerCase();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    limparMensagens();

    if (modo !== 'recuperar' && usarPin && !validarFormatoPin(pinAcesso)) {
      setErro('Informe um PIN numérico de 4 a 6 dígitos para este aparelho.');
      return;
    }

    setCarregando(true);
    try {
      if (modo === 'login') {
        const emailLogin = await resolverEmailDeIdentificador(identificadorLogin);
        if (!emailLogin) {
          setCarregando(false);
          return;
        }
        const manterConectado = lembrarAcesso || usarPin;
        salvarPreferenciaLembrarAcesso(manterConectado);
        await setPersistence(
          auth,
          manterConectado ? browserLocalPersistence : browserSessionPersistence
        );
        const cred = await signInWithEmailAndPassword(auth, emailLogin, senha);
        if (usarPin) {
          await salvarPinLocal(cred.user.uid, pinAcesso);
        }
      } else if (modo === 'primeiro-acesso') {
        const emailLimpo = emailCadastro.trim().toLowerCase();
        if (!nome.trim()) {
          setErro('Informe seu nome completo.');
          setCarregando(false);
          return;
        }
        if (!emailLimpo) {
          setErro('Informe seu e-mail.');
          setCarregando(false);
          return;
        }
        if (!validarTelefoneBrasileiro(telefoneCadastro)) {
          setErro(
            'Informe seu celular/WhatsApp com DDD (ex.: (28) 99999-9999) para acessar também pelo número.'
          );
          setCarregando(false);
          return;
        }
        if (senha.length < 6) {
          setErro('A senha deve ter pelo menos 6 caracteres.');
          setCarregando(false);
          return;
        }
        if (senha !== confirmarSenha) {
          setErro('As senhas não conferem.');
          setCarregando(false);
          return;
        }
        if (!aceitouLgpd) {
          setErro(
            'Leia e aceite o Termo de Privacidade (LGPD) para criar sua conta.'
          );
          setCarregando(false);
          return;
        }

        const telDisponivel = await verificarTelefoneDisponivel(telefoneCadastro);
        if (!telDisponivel) {
          setErro('Este número de celular já está vinculado a outra conta.');
          setCarregando(false);
          return;
        }

        const manterConectado = lembrarAcesso || usarPin;
        salvarPreferenciaLembrarAcesso(manterConectado);
        await setPersistence(
          auth,
          manterConectado ? browserLocalPersistence : browserSessionPersistence
        );

        marcarAceiteLgpdPendenteCadastro();
        const nomeFormatado = formatarNomeProprio(nome);
        const telefoneDigits = normalizarTelefoneDigitos(telefoneCadastro);
        localStorage.setItem(PENDING_INVITE_PHONE_KEY, telefoneDigits);

        const codigoLimpo = codigoConvite.trim().toUpperCase();
        if (codigoLimpo) {
          localStorage.setItem(PENDING_INVITE_CODE_KEY, codigoLimpo);
          localStorage.setItem(PENDING_INVITE_NAME_KEY, nomeFormatado);
        } else {
          localStorage.removeItem(PENDING_INVITE_CODE_KEY);
          localStorage.removeItem(PENDING_INVITE_NAME_KEY);
        }

        const cred = await createUserWithEmailAndPassword(
          auth,
          emailLimpo,
          senha
        );
        await updateProfile(cred.user, { displayName: nomeFormatado });
        if (usarPin) {
          await salvarPinLocal(cred.user.uid, pinAcesso);
        }
        if (!codigoLimpo) {
          await sendEmailVerification(cred.user);
        }
      } else {
        const emailAlvo = await resolverEmailDeIdentificador(identificadorLogin);
        if (!emailAlvo) {
          setCarregando(false);
          return;
        }
        await sendPasswordResetEmail(auth, emailAlvo);
        setMensagem(
          `Enviamos um link de redefinição de senha para ${emailAlvo}.`
        );
      }
    } catch (err) {
      setErro(traduzirErroAuth(err));
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <StoneEasyMark size={38} />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              StoneEasy
            </h1>
            <p className="text-xs text-slate-500">
              Emissão de pedidos e romaneios de chapas
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setModo('login');
              limparMensagens();
            }}
            className={`min-h-[40px] rounded-md text-sm font-medium transition-colors ${
              modo === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setModo('primeiro-acesso');
              limparMensagens();
            }}
            className={`min-h-[40px] rounded-md text-sm font-medium transition-colors ${
              modo === 'primeiro-acesso'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Primeiro acesso
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {modo === 'primeiro-acesso' ? (
            <>
              <label className="block">
                <span className="block text-xs font-medium text-slate-700">
                  Nome completo
                </span>
                <input
                  type="text"
                  autoComplete="name"
                  autoCapitalize="words"
                  required
                  value={nome}
                  onBlur={() => setNome((v) => formatarNomeProprio(v))}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: João Silva"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-700">
                  E-mail
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={emailCadastro}
                  onChange={(e) => setEmailCadastro(e.target.value)}
                  placeholder="seu@email.com"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="flex items-center gap-1 text-xs font-medium text-slate-700">
                  <Phone className="h-3.5 w-3.5 text-[#1E7B4A]" />
                  <span>Celular / WhatsApp (para entrar pelo número)</span>
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={telefoneCadastro}
                  onChange={(e) =>
                    setTelefoneCadastro(formatarTelefoneInput(e.target.value))
                  }
                  placeholder="(28) 99999-9999"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>
            </>
          ) : (
            <label className="block">
              <span className="block text-xs font-medium text-slate-700">
                E-mail ou número de celular
              </span>
              <input
                type="text"
                autoComplete="username"
                required
                value={identificadorLogin}
                onChange={(e) => setIdentificadorLogin(e.target.value)}
                placeholder="seu@email.com ou (28) 99999-9999"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
          )}

          {modo !== 'recuperar' && (
            <label className="block">
              <span className="block text-xs font-medium text-slate-700">
                Senha
              </span>
              <input
                type="password"
                autoComplete={
                  modo === 'login' ? 'current-password' : 'new-password'
                }
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
          )}

          {modo === 'primeiro-acesso' && (
            <>
              <label className="block">
                <span className="block text-xs font-medium text-slate-700">
                  Confirmar senha
                </span>
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  placeholder="Repita a senha"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-slate-700">
                  Código de convite (dispensa verificar e-mail)
                </span>
                <input
                  type="text"
                  value={codigoConvite}
                  onChange={(e) =>
                    setCodigoConvite(extrairCodigoConvite(e.target.value))
                  }
                  placeholder="Ex.: MSC-D-7K4M9P (opcional)"
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
                />
                <span className="mt-1 block text-[11px] leading-tight text-slate-500">
                  Com código, você entra na hora sem confirmar e-mail. Se foi
                  liberado apenas por e-mail, deixe em branco.
                </span>
              </label>
            </>
          )}

          {modo !== 'recuperar' && (
            <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={lembrarAcesso || usarPin}
                  disabled={usarPin}
                  onChange={(e) => setLembrarAcesso(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#1E7B4A]"
                />
                <span>
                  <strong className="text-slate-900">
                    Lembrar meu acesso neste aparelho
                  </strong>
                  <span className="block text-[11px] text-slate-500">
                    Mantém o acesso sempre liberado ao abrir o app novamente.
                  </span>
                </span>
              </label>

              <div className="border-t border-slate-200/80 pt-2.5">
                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={usarPin}
                    onChange={(e) => {
                      const marcar = e.target.checked;
                      setUsarPin(marcar);
                      if (marcar) setLembrarAcesso(true);
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#1E7B4A]"
                  />
                  <span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                      <Lock className="h-3.5 w-3.5 text-[#1E7B4A]" />
                      Desbloquear com PIN{emCelular ? ' (recomendado no celular)' : ' neste aparelho'}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Ao reabrir o aplicativo, você entra digitando só um PIN rápido de 4 a 6 números.
                    </span>
                  </span>
                </label>

                {usarPin && (
                  <div className="mt-2.5 pl-6">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinAcesso}
                      onChange={(e) =>
                        setPinAcesso(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="Crie seu PIN (4 a 6 números)"
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-center font-mono text-base sm:text-sm tracking-[0.25em] focus:border-[#1E7B4A] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {modo === 'primeiro-acesso' && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={aceitouLgpd}
                onChange={(e) => setAceitouLgpd(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#1E7B4A]"
              />
              <span>
                Li e aceito o{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setMostrarLgpd(true);
                  }}
                  className="font-semibold text-[#1E7B4A] underline"
                >
                  Termo de Privacidade e LGPD
                </button>
                .
              </span>
            </label>
          )}

          {erro && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
            >
              {erro}
            </p>
          )}

          {mensagem && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
              {mensagem}
            </p>
          )}

          <button
            type="submit"
            disabled={carregando}
            className="min-h-[44px] w-full rounded-lg bg-[#1E7B4A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#17633b] disabled:opacity-60"
          >
            {carregando
              ? 'Aguarde...'
              : modo === 'login'
              ? 'Entrar'
              : modo === 'primeiro-acesso'
              ? 'Criar conta'
              : 'Enviar link de redefinição'}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs">
          {modo === 'login' ? (
            <button
              type="button"
              onClick={() => {
                setModo('recuperar');
                limparMensagens();
              }}
              className="font-medium text-[#1E7B4A] hover:underline"
            >
              Esqueci a senha
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setModo('login');
                limparMensagens();
              }}
              className="font-medium text-[#1E7B4A] hover:underline"
            >
              Voltar para o login
            </button>
          )}

          <button
            type="button"
            onClick={onAbrirSimulador}
            className="text-slate-500 hover:text-slate-900 hover:underline"
          >
            Simulador de cálculo
          </button>
        </div>

        <div className="mt-3 border-t border-slate-100 pt-3 text-center">
          <button
            type="button"
            onClick={() => setMostrarLgpd(true)}
            className="text-[11px] font-medium text-slate-500 hover:text-[#1E7B4A] hover:underline"
          >
            Política de Privacidade e Termo LGPD
          </button>
        </div>
      </div>

      <TermoLgpdModal
        aberto={mostrarLgpd}
        onAceitar={() => {
          setAceitouLgpd(true);
          setMostrarLgpd(false);
        }}
        onFechar={() => setMostrarLgpd(false)}
      />
    </div>
  );
}
