import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Globe, RotateCcw } from 'lucide-react';
import {
  detectarUrlPublicaPadrao,
  normalizarUrlBase,
  origemAtualEhPrivadaDev,
  salvarUrlBaseConvite,
} from '../lib/tutorialConvite.ts';

type StatusLinkPublico =
  | null
  | { tipo: 'publico' | 'direto' | 'nao-publicado' | 'requer-login-google' | 'indisponivel' | 'erro-rede'; status: number };

export function ConfigLinkConviteBar({
  urlBase,
  onChangeUrlBase,
}: {
  urlBase: string;
  onChangeUrlBase: (novaUrl: string) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(urlBase);
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);
  const [statusLink, setStatusLink] = useState<StatusLinkPublico>(null);

  const emPreviewDev = origemAtualEhPrivadaDev();
  const urlPadrao = detectarUrlPublicaPadrao();
  const usandoLinkAisPrePadrao =
    emPreviewDev && /^https?:\/\/ais-pre-/i.test(urlBase);

  useEffect(() => {
    if (!usandoLinkAisPrePadrao) {
      setStatusLink(null);
      return;
    }
    let ativo = true;
    fetch('/api/status-link-convite')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (ativo && data && typeof data.tipo === 'string') {
          setStatusLink(data as StatusLinkPublico);
        }
      })
      .catch(() => {
        // ignora falha de verificação
      });
    return () => {
      ativo = false;
    };
  }, [usandoLinkAisPrePadrao]);

  const handleSalvar = (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    const limpa = rascunho.trim();
    if (!limpa) {
      const restaurada = salvarUrlBaseConvite('');
      onChangeUrlBase(restaurada);
      setRascunho(restaurada);
      setEditando(false);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2000);
      return;
    }
    const normalizada = normalizarUrlBase(limpa);
    if (!normalizada) {
      setErro('Informe um endereço válido (ex.: https://seusite.run.app).');
      return;
    }
    const gravada = salvarUrlBaseConvite(normalizada);
    onChangeUrlBase(gravada);
    setRascunho(gravada);
    setEditando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  const handleRestaurarPadrao = () => {
    setErro('');
    const restaurada = salvarUrlBaseConvite('');
    onChangeUrlBase(restaurada);
    setRascunho(restaurada);
    setEditando(false);
  };

  const precisaPublicar =
    usandoLinkAisPrePadrao &&
    (statusLink?.tipo === 'nao-publicado' ||
      statusLink?.tipo === 'requer-login-google');

  return (
    <div
      className={`border-b border-slate-200 px-4 py-3 sm:px-6 ${
        precisaPublicar ? 'bg-amber-50/70' : 'bg-emerald-50/50'
      }`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Globe className="h-3.5 w-3.5 shrink-0 text-[#1E7B4A]" />
            <span>Endereço usado nos links de convite:</span>
          </div>
          <p className="mt-0.5 truncate font-mono text-xs text-[#1E7B4A]">
            {urlBase}
          </p>

          {precisaPublicar ? (
            <div className="mt-1.5 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-white/80 p-2 text-[11px] leading-relaxed text-amber-950">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                {statusLink?.tipo === 'nao-publicado'
                  ? 'Este endereço ais-pre ainda não está publicado (retorna erro 404 em outros computadores). Para funcionar na máquina do cliente: clique no botão Deploy (Implantar / Cloud Run) ou Share no topo do AI Studio e cole o endereço público gerado em "Alterar endereço".'
                  : 'O link ais-pre está exigindo login do Google antes de abrir o app. Para liberar qualquer cliente sem conta Google, publique pelo botão Deploy (Cloud Run) no AI Studio e cole a URL gerada em "Alterar endereço".'}
              </span>
            </div>
          ) : (
            <p className="mt-1 flex items-center gap-1 text-[11px] leading-relaxed text-slate-600">
              {statusLink?.tipo === 'publico' && (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#1E7B4A]" />
              )}
              <span>
                {emPreviewDev
                  ? 'Se publicar o app no botão Deploy (Cloud Run) ou em domínio próprio, clique em "Alterar endereço" e cole a URL definitiva para os links abrirem em qualquer computador.'
                  : 'Este é o endereço incluído nos links de convite enviados aos clientes e vendedores.'}
              </span>
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {salvo && (
            <span className="text-xs font-semibold text-[#1E7B4A]">Salvo!</span>
          )}
          {!editando && (
            <button
              type="button"
              onClick={() => {
                setRascunho(urlBase);
                setErro('');
                setEditando(true);
              }}
              className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Alterar endereço
            </button>
          )}
        </div>
      </div>

      {editando && (
        <form
          onSubmit={handleSalvar}
          className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            type="url"
            value={rascunho}
            onChange={(e) => setRascunho(e.target.value)}
            placeholder={urlPadrao || 'https://...'}
            className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-base sm:text-xs focus:border-[#1E7B4A] focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#17633b]"
            >
              Salvar
            </button>
            <button
              type="button"
              onClick={handleRestaurarPadrao}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Padrão
            </button>
            <button
              type="button"
              onClick={() => {
                setEditando(false);
                setErro('');
              }}
              className="min-h-[40px] px-2 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {erro && <p className="mt-1.5 text-xs font-medium text-red-700">{erro}</p>}
    </div>
  );
}
