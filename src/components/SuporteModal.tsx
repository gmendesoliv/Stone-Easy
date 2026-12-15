import { useRef, useState, type FormEvent } from 'react';
import {
  Bot,
  MessageCircle,
  PlayCircle,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import {
  SUPORTE_WHATSAPP_FORMATADO,
  gerarLinkWhatsappSuporte,
} from '../lib/lgpd.ts';

interface MensagemChat {
  id: string;
  autor: 'usuario' | 'assistente';
  texto: string;
}

const PERGUNTAS_RAPIDAS = [
  'Como digito medidas sem vírgula?',
  'Como escolho entre Modelo 01, 02 e 03?',
  'Por que lâmina tem desconto 0 cm?',
  'Como envio o PDF pelo WhatsApp?',
];

export function SuporteModal({
  aberto,
  empresaNome,
  perfil,
  usuarioNome,
  onAbrirVideoTutorial,
  onAbrirLgpd,
  onFechar,
}: {
  aberto: boolean;
  empresaNome?: string;
  perfil?: string;
  usuarioNome?: string;
  onAbrirVideoTutorial: () => void;
  onAbrirLgpd: () => void;
  onFechar: () => void;
}) {
  const [mensagens, setMensagens] = useState<MensagemChat[]>([
    {
      id: 'boas-vindas',
      autor: 'assistente',
      texto:
        'Olá! Sou o suporte com IA do StoneEasy. Pergunte qualquer dúvida sobre medidas, modelos de romaneio, PDF, estoque ou cobrança — ou fale direto no WhatsApp acima.',
    },
  ]);
  const [pergunta, setPergunta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const fimChatRef = useRef<HTMLDivElement | null>(null);

  if (!aberto) return null;

  const ultimaPerguntaUsuario = [...mensagens]
    .reverse()
    .find((m) => m.autor === 'usuario')?.texto;

  const mensagemWhatsapp = [
    `Olá! Preciso de suporte no StoneEasy.`,
    usuarioNome ? `Usuário: ${usuarioNome}` : '',
    empresaNome ? `Empresa: ${empresaNome}` : '',
    ultimaPerguntaUsuario ? `Dúvida: ${ultimaPerguntaUsuario}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const enviarPergunta = async (textoCru: string) => {
    const texto = textoCru.trim();
    if (!texto || enviando) return;

    setErro('');
    const novaMsgUsuario: MensagemChat = {
      id: `u-${Date.now()}`,
      autor: 'usuario',
      texto,
    };
    const historicoAnterior = mensagens.slice(-8).map((m) => ({
      autor: m.autor,
      texto: m.texto,
    }));

    setMensagens((prev) => [...prev, novaMsgUsuario]);
    setPergunta('');
    setEnviando(true);

    setTimeout(() => fimChatRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Sessão expirada. Entre novamente para usar o suporte com IA.');
      }

      const resp = await fetch('/api/suporte', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mensagem: texto,
          historico: historicoAnterior,
          empresaNome,
          perfil,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        resposta?: string;
        erro?: string;
      };

      if (!resp.ok || !data.resposta) {
        throw new Error(
          data.erro ||
            `Não foi possível consultar o suporte com IA. Fale pelo WhatsApp ${SUPORTE_WHATSAPP_FORMATADO}.`
        );
      }

      setMensagens((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          autor: 'assistente',
          texto: data.resposta!,
        },
      ]);
      setTimeout(
        () => fimChatRef.current?.scrollIntoView({ behavior: 'smooth' }),
        40
      );
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : `Erro ao consultar o suporte. Chame no WhatsApp ${SUPORTE_WHATSAPP_FORMATADO}.`
      );
    } finally {
      setEnviando(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void enviarPergunta(pergunta);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-xs sm:p-6"
      onClick={onFechar}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#1E7B4A]">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Suporte StoneEasy (IA & WhatsApp)
              </h2>
              <p className="text-xs text-slate-500">
                Tire dúvidas na hora com a IA ou fale direto no WhatsApp.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar suporte"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-emerald-200 bg-emerald-50/70 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-emerald-950">
                Atendimento Humano Direto no WhatsApp
              </p>
              <p className="text-xs text-emerald-800">
                Número oficial: <strong>{SUPORTE_WHATSAPP_FORMATADO}</strong>
              </p>
            </div>

            <a
              href={gerarLinkWhatsappSuporte(mensagemWhatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#17633b] whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              Chamar no WhatsApp
            </a>
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-4 sm:p-5">
          <div className="flex flex-wrap gap-1.5">
            {PERGUNTAS_RAPIDAS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={enviando}
                onClick={() => void enviarPergunta(q)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 hover:border-[#1E7B4A] hover:text-[#1E7B4A] disabled:opacity-60"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {mensagens.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.autor === 'usuario' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.autor === 'usuario'
                      ? 'bg-[#1E7B4A] text-white'
                      : 'border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {m.texto}
                </div>
              </div>
            ))}

            {enviando && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500">
                  Consultando assistente...
                </div>
              </div>
            )}

            {erro && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                <p>{erro}</p>
                <a
                  href={gerarLinkWhatsappSuporte(mensagemWhatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#1E7B4A] underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Enviar esta dúvida para {SUPORTE_WHATSAPP_FORMATADO}
                </a>
              </div>
            )}
            <div ref={fimChatRef} />
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200 bg-white p-3 sm:px-5 sm:py-3.5"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={pergunta}
              onChange={(e) => setPergunta(e.target.value)}
              maxLength={1500}
              placeholder="Digite sua dúvida para a IA..."
              className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={enviando || !pergunta.trim()}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#1E7B4A] px-4 text-xs font-semibold text-white hover:bg-[#17633b] disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              Enviar
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onFechar();
                  onAbrirVideoTutorial();
                }}
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#1E7B4A]"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                Assistir tutorial curto (28s)
              </button>
              <button
                type="button"
                onClick={() => {
                  onFechar();
                  onAbrirLgpd();
                }}
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#1E7B4A]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Termo LGPD
              </button>
            </div>
            <span className="text-[11px] text-slate-400">
              WhatsApp: {SUPORTE_WHATSAPP_FORMATADO}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
