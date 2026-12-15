import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  Play,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { fmtMM } from '../lib/calculo.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import { analisarLinkVideo, otimizarFotoEstoque } from '../lib/midia.ts';
import {
  criarMidiaEstoque,
  enviarVideoEstoque,
  excluirMidiaEstoque,
} from '../services/firestoreService.ts';
import {
  formatarNomeMaterial,
  normalizarAcabamentoMaterial,
  normalizarTipoMaterial,
  type LoteEstoque,
  type MidiaEstoque,
  type PerfilUsuario,
} from '../types/models.ts';

function fmtDataBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

type FiltroTipoMidia = 'todos' | 'foto' | 'video';

export function EstoqueMidiaGaleria({
  empresaId,
  usuarioUid,
  perfil,
  lotes,
  midias,
  carregando,
  blocoFiltroInicial,
  abrirAdicionarInicial,
  onRecarregar,
  onUsarBlocoNoPedido,
  onVoltarBlocos,
}: {
  empresaId: string;
  usuarioUid: string;
  perfil: PerfilUsuario;
  lotes: LoteEstoque[];
  midias: MidiaEstoque[];
  carregando: boolean;
  blocoFiltroInicial?: string;
  abrirAdicionarInicial?: boolean;
  onRecarregar: () => Promise<void>;
  onUsarBlocoNoPedido?: (lote: LoteEstoque) => void;
  onVoltarBlocos?: () => void;
}) {
  const podeGerenciarTudo = perfil === 'dono';

  const [filtroTipo, setFiltroTipo] = useState<FiltroTipoMidia>('todos');
  const [loteFiltroId, setLoteFiltroId] = useState<string>(
    blocoFiltroInicial || 'todos'
  );
  const [busca, setBusca] = useState('');

  const [mostrarPainelEnvio, setMostrarPainelEnvio] = useState(
    Boolean(abrirAdicionarInicial)
  );
  const [loteDestinoId, setLoteDestinoId] = useState<string>(() => {
    if (blocoFiltroInicial && blocoFiltroInicial !== 'todos') {
      return blocoFiltroInicial;
    }
    return lotes[0]?.id || '';
  });
  const [titulo, setTitulo] = useState('');
  const [modoLinkVideo, setModoLinkVideo] = useState(false);
  const [linkVideo, setLinkVideo] = useState('');
  const [enviandoTexto, setEnviandoTexto] = useState('');
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [midiaAbertaId, setMidiaAbertaId] = useState<string | null>(null);
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState<
    string | null
  >(null);

  const fotoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (blocoFiltroInicial) {
      setLoteFiltroId(blocoFiltroInicial);
      if (blocoFiltroInicial !== 'todos') {
        setLoteDestinoId(blocoFiltroInicial);
      }
    }
  }, [blocoFiltroInicial]);

  useEffect(() => {
    if (abrirAdicionarInicial) {
      setMostrarPainelEnvio(true);
    }
  }, [abrirAdicionarInicial]);

  useEffect(() => {
    if (!loteDestinoId && lotes.length > 0) {
      setLoteDestinoId(lotes[0].id);
    }
  }, [lotes, loteDestinoId]);

  const lotesPorId = useMemo(() => {
    const map = new Map<string, LoteEstoque>();
    for (const l of lotes) {
      map.set(l.id, l);
    }
    return map;
  }, [lotes]);

  const loteSelecionadoDestino = useMemo(
    () => lotes.find((l) => l.id === loteDestinoId) || null,
    [lotes, loteDestinoId]
  );

  const contadores = useMemo(() => {
    let fotos = 0;
    let videos = 0;
    for (const m of midias) {
      if (loteFiltroId !== 'todos' && m.loteId !== loteFiltroId) continue;
      if (m.tipo === 'foto') fotos += 1;
      else videos += 1;
    }
    return { total: fotos + videos, fotos, videos };
  }, [midias, loteFiltroId]);

  const midiasFiltradas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return midias.filter((m) => {
      if (loteFiltroId !== 'todos' && m.loteId !== loteFiltroId) return false;
      if (filtroTipo !== 'todos' && m.tipo !== filtroTipo) return false;
      if (!termo) return true;
      return (
        m.bloco.toLowerCase().includes(termo) ||
        m.material.toLowerCase().includes(termo) ||
        (m.titulo || '').toLowerCase().includes(termo)
      );
    });
  }, [midias, loteFiltroId, filtroTipo, busca]);

  const indiceAberta = useMemo(
    () => midiasFiltradas.findIndex((m) => m.id === midiaAbertaId),
    [midiasFiltradas, midiaAbertaId]
  );
  const midiaAberta =
    indiceAberta >= 0 ? midiasFiltradas[indiceAberta] : null;

  useEffect(() => {
    if (!midiaAberta) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMidiaAbertaId(null);
      } else if (e.key === 'ArrowLeft' && indiceAberta > 0) {
        setMidiaAbertaId(midiasFiltradas[indiceAberta - 1].id);
      } else if (
        e.key === 'ArrowRight' &&
        indiceAberta < midiasFiltradas.length - 1
      ) {
        setMidiaAbertaId(midiasFiltradas[indiceAberta + 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [midiaAberta, indiceAberta, midiasFiltradas]);

  const handleUploadFotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (!loteSelecionadoDestino) {
      setErro('Selecione um bloco para vincular as fotos.');
      return;
    }

    setErro('');
    setSucesso('');
    let salvas = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        setEnviandoTexto(
          files.length > 1
            ? `Otimizando e salvando foto ${i + 1} de ${files.length}...`
            : 'Otimizando e salvando foto...'
        );
        const dataUrl = await otimizarFotoEstoque(files[i]);
        await criarMidiaEstoque(empresaId, {
          loteId: loteSelecionadoDestino.id,
          bloco: loteSelecionadoDestino.bloco,
          material: formatarNomeMaterial(loteSelecionadoDestino.material),
          tipo: 'foto',
          origem: 'upload',
          url: dataUrl,
          titulo: titulo.trim() || undefined,
          criadoEm: new Date().toISOString(),
          criadoPorUid: usuarioUid,
        });
        salvas += 1;
      }
      setTitulo('');
      setSucesso(
        salvas === 1
          ? `Foto adicionada ao Bloco ${loteSelecionadoDestino.bloco}.`
          : `${salvas} fotos adicionadas ao Bloco ${loteSelecionadoDestino.bloco}.`
      );
      await onRecarregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(
          err,
          err instanceof Error
            ? err.message
            : 'Não foi possível enviar as fotos.'
        )
      );
    } finally {
      setEnviandoTexto('');
    }
  };

  const handleUploadVideo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!loteSelecionadoDestino) {
      setErro('Selecione um bloco para vincular o vídeo.');
      return;
    }

    setErro('');
    setSucesso('');
    setEnviandoTexto('Processando e enviando vídeo...');
    try {
      await enviarVideoEstoque(
        empresaId,
        loteSelecionadoDestino,
        file,
        usuarioUid,
        titulo.trim() || undefined
      );
      setTitulo('');
      setSucesso(
        `Vídeo adicionado ao Bloco ${loteSelecionadoDestino.bloco}.`
      );
      await onRecarregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(
          err,
          err instanceof Error ? err.message : 'Não foi possível enviar o vídeo.'
        )
      );
    } finally {
      setEnviandoTexto('');
    }
  };

  const handleSalvarLinkVideo = async () => {
    if (!loteSelecionadoDestino) {
      setErro('Selecione um bloco para vincular o vídeo.');
      return;
    }
    const info = analisarLinkVideo(linkVideo);
    if (!info) {
      setErro(
        'Informe um link válido (YouTube, Google Drive, Vimeo ou URL MP4).'
      );
      return;
    }

    setErro('');
    setSucesso('');
    setEnviandoTexto('Salvando link do vídeo...');
    try {
      await criarMidiaEstoque(empresaId, {
        loteId: loteSelecionadoDestino.id,
        bloco: loteSelecionadoDestino.bloco,
        material: formatarNomeMaterial(loteSelecionadoDestino.material),
        tipo: 'video',
        origem: 'link',
        url: info.urlNormalizada,
        titulo: titulo.trim() || undefined,
        criadoEm: new Date().toISOString(),
        criadoPorUid: usuarioUid,
      });
      setLinkVideo('');
      setTitulo('');
      setModoLinkVideo(false);
      setSucesso(
        `Link de vídeo salvo no Bloco ${loteSelecionadoDestino.bloco}.`
      );
      await onRecarregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível salvar o link do vídeo.')
      );
    } finally {
      setEnviandoTexto('');
    }
  };

  const handleExcluir = async (midia: MidiaEstoque) => {
    setErro('');
    setSucesso('');
    try {
      await excluirMidiaEstoque(empresaId, midia);
      setConfirmandoExclusaoId(null);
      if (midiaAbertaId === midia.id) {
        setMidiaAbertaId(null);
      }
      setSucesso('Mídia removida da galeria do estoque.');
      await onRecarregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível excluir esta mídia.')
      );
    }
  };

  const podeExcluir = (m: MidiaEstoque) =>
    podeGerenciarTudo || m.criadoPorUid === usuarioUid;

  const loteDoFiltro =
    loteFiltroId !== 'todos' ? lotesPorId.get(loteFiltroId) || null : null;

  return (
    <div className="space-y-5">
      {/* Cabeçalho da galeria e ações */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {loteDoFiltro
                ? `Fotos e Vídeos · Bloco ${loteDoFiltro.bloco} (${formatarNomeMaterial(
                    loteDoFiltro.material
                  )})`
                : 'Galeria de Fotos e Vídeos do Estoque'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Registre fotos de chapas, detalhes de veios e vídeos do pátio para
              conferência da equipe e apresentação aos clientes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loteDoFiltro && (
              <button
                type="button"
                onClick={() => setLoteFiltroId('todos')}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Ver todos os blocos
              </button>
            )}
            <button
              type="button"
              disabled={lotes.length === 0}
              onClick={() => setMostrarPainelEnvio((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17633b] disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              {mostrarPainelEnvio ? 'Fechar envio' : 'Adicionar foto ou vídeo'}
            </button>
          </div>
        </div>

        {/* Painel para adicionar fotos e vídeos */}
        {mostrarPainelEnvio && (
          <div className="mt-4 border-t border-slate-200 pt-4">
            {lotes.length === 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Cadastre primeiro um bloco na aba <strong>Blocos e Saldos</strong>{' '}
                para vincular fotos e vídeos.
                {onVoltarBlocos && (
                  <button
                    type="button"
                    onClick={onVoltarBlocos}
                    className="ml-3 font-semibold underline"
                  >
                    Ir para Blocos e Saldos
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <label className="sm:col-span-5">
                    <span className="block text-xs font-medium text-slate-700">
                      Bloco de estoque *
                    </span>
                    <select
                      value={loteDestinoId}
                      onChange={(e) => setLoteDestinoId(e.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                    >
                      {lotes.map((l) => (
                        <option key={l.id} value={l.id}>
                          Bloco {l.bloco} — {formatarNomeMaterial(l.material)} (
                          {l.qtdDisponivel} ch.)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="sm:col-span-7">
                    <span className="block text-xs font-medium text-slate-700">
                      Legenda / observação (opcional)
                    </span>
                    <input
                      type="text"
                      maxLength={160}
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder="Ex.: Chapas 1 a 10 no sol, destaque para os veios"
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                    />
                  </label>
                </div>

                <input
                  ref={fotoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleUploadFotos}
                  className="hidden"
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/*"
                  onChange={handleUploadVideo}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(enviandoTexto)}
                    onClick={() => fotoInputRef.current?.click()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17633b] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Camera className="h-4 w-4" />
                    Enviar foto(s)
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(enviandoTexto)}
                    onClick={() => videoInputRef.current?.click()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    Enviar vídeo do aparelho
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(enviandoTexto)}
                    onClick={() => setModoLinkVideo((v) => !v)}
                    className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold whitespace-nowrap ${
                      modoLinkVideo
                        ? 'border-[#1E7B4A] bg-emerald-50 text-[#1E7B4A]'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <Link2 className="h-4 w-4" />
                    Colar link de vídeo
                  </button>

                  {enviandoTexto && (
                    <span className="text-xs font-medium text-[#1E7B4A]">
                      {enviandoTexto}
                    </span>
                  )}
                </div>

                {modoLinkVideo && (
                  <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-end">
                    <label className="flex-1">
                      <span className="block text-xs font-medium text-slate-700">
                        Link do vídeo (YouTube, Google Drive, Vimeo ou URL MP4)
                      </span>
                      <input
                        type="url"
                        value={linkVideo}
                        onChange={(e) => setLinkVideo(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=... ou https://drive.google.com/file/d/..."
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={Boolean(enviandoTexto) || !linkVideo.trim()}
                      onClick={handleSalvarLinkVideo}
                      className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17633b] disabled:opacity-60 whitespace-nowrap"
                    >
                      Salvar link
                    </button>
                  </div>
                )}

                <p className="text-xs text-slate-500">
                  As fotos são otimizadas automaticamente para abrir rápido em
                  qualquer computador ou celular. Para vídeos, você pode enviar
                  um arquivo do aparelho ou colar um link do YouTube / Google
                  Drive.
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erro}
        </p>
      )}
      {sucesso && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {sucesso}
        </p>
      )}

      {/* Barra de filtros e Grade de Fotos/Vídeos */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['todos', `Tudo (${contadores.total})`],
                  ['foto', `Fotos (${contadores.fotos})`],
                  ['video', `Vídeos (${contadores.videos})`],
                ] as const
              ).map(([chave, rotulo]) => (
                <button
                  key={chave}
                  type="button"
                  onClick={() => setFiltroTipo(chave)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    filtroTipo === chave
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {rotulo}
                </button>
              ))}
            </div>

            <select
              value={loteFiltroId}
              onChange={(e) => {
                setLoteFiltroId(e.target.value);
                if (e.target.value !== 'todos') {
                  setLoteDestinoId(e.target.value);
                }
              }}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-[#1E7B4A] focus:outline-none"
            >
              <option value="todos">Todos os blocos</option>
              {lotes.map((l) => (
                <option key={l.id} value={l.id}>
                  Bloco {l.bloco} — {formatarNomeMaterial(l.material)}
                </option>
              ))}
            </select>
          </div>

          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar bloco, material ou legenda..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none sm:w-64"
          />
        </div>

        {carregando ? (
          <p className="p-6 text-sm text-slate-500">
            Carregando fotos e vídeos do estoque...
          </p>
        ) : midiasFiltradas.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
              <ImageIcon className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-slate-900">
              {midias.length === 0
                ? 'Nenhuma foto ou vídeo cadastrado no estoque ainda.'
                : 'Nenhuma foto ou vídeo encontrado com esse filtro.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Adicione imagens das chapas e vídeos do pátio para consultar com
              facilidade antes de fechar pedidos.
            </p>
            {lotes.length > 0 && !mostrarPainelEnvio && (
              <button
                type="button"
                onClick={() => setMostrarPainelEnvio(true)}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17633b]"
              >
                <Plus className="h-4 w-4" />
                Adicionar primeira mídia
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
            {midiasFiltradas.map((m) => {
              const lote = lotesPorId.get(m.loteId) || null;
              const infoLink =
                m.tipo === 'video' && m.origem === 'link'
                  ? analisarLinkVideo(m.url)
                  : null;

              return (
                <article
                  key={m.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => setMidiaAbertaId(m.id)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900 text-left focus:outline-none"
                  >
                    {m.tipo === 'foto' ? (
                      <img
                        src={m.url}
                        alt={
                          m.titulo ||
                          `Bloco ${m.bloco} - ${formatarNomeMaterial(
                            m.material
                          )}`
                        }
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    ) : m.miniatura ? (
                      <>
                        <img
                          src={m.miniatura}
                          alt={
                            m.titulo ||
                            `Vídeo Bloco ${m.bloco} - ${formatarNomeMaterial(
                              m.material
                            )}`
                          }
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover opacity-90 transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/75 via-black/25 to-transparent">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-sm">
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-900 px-4 text-center text-white">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white">
                          <Play className="ml-0.5 h-5 w-5 fill-current" />
                        </span>
                        <span className="text-xs font-medium text-slate-200">
                          {infoLink?.provedor === 'youtube'
                            ? 'Vídeo no YouTube'
                            : infoLink?.provedor === 'drive'
                            ? 'Vídeo no Google Drive'
                            : infoLink?.provedor === 'vimeo'
                            ? 'Vídeo no Vimeo'
                            : 'Vídeo do bloco'}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div>
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {m.titulo || formatarNomeMaterial(m.material)}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span>Bloco {m.bloco}</span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {m.tipo === 'foto' ? 'Foto' : 'Vídeo'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{fmtDataBR(m.criadoEm)}</span>
                      </p>
                      {lote && (
                        <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">
                          {fmtMM(lote.largura * 1000)} ×{' '}
                          {fmtMM(lote.altura * 1000)} · {lote.qtdDisponivel}{' '}
                          ch. disp.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <button
                        type="button"
                        onClick={() => setMidiaAbertaId(m.id)}
                        className="text-xs font-semibold text-[#1E7B4A] hover:underline"
                      >
                        {m.tipo === 'foto' ? 'Ampliar foto' : 'Assistir vídeo'}
                      </button>

                      <div className="flex items-center gap-2">
                        {lote &&
                          lote.qtdDisponivel > 0 &&
                          onUsarBlocoNoPedido && (
                            <button
                              type="button"
                              onClick={() => onUsarBlocoNoPedido(lote)}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Usar no pedido
                            </button>
                          )}

                        {podeExcluir(m) &&
                          (confirmandoExclusaoId === m.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleExcluir(m)}
                                className="rounded bg-red-700 px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmandoExclusaoId(null)}
                                className="rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-600"
                              >
                                Não
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-label="Excluir mídia"
                              onClick={() => setConfirmandoExclusaoId(m.id)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-red-200 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Visualizador em tela cheia (Lightbox) */}
      {midiaAberta && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-6"
          onClick={() => setMidiaAbertaId(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  {midiaAberta.titulo ||
                    `${formatarNomeMaterial(midiaAberta.material)} — Bloco ${
                      midiaAberta.bloco
                    }`}
                </p>
                <p className="text-xs text-slate-500">
                  Bloco {midiaAberta.bloco} ·{' '}
                  {formatarNomeMaterial(midiaAberta.material)} ·{' '}
                  {fmtDataBR(midiaAberta.criadoEm)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={indiceAberta <= 0}
                  onClick={() =>
                    setMidiaAbertaId(midiasFiltradas[indiceAberta - 1].id)
                  }
                  aria-label="Anterior"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={indiceAberta >= midiasFiltradas.length - 1}
                  onClick={() =>
                    setMidiaAbertaId(midiasFiltradas[indiceAberta + 1].id)
                  }
                  aria-label="Próxima"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMidiaAbertaId(null)}
                  aria-label="Fechar visualização"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-950 p-3 sm:p-4">
              {midiaAberta.tipo === 'foto' ? (
                <img
                  src={midiaAberta.url}
                  alt={midiaAberta.titulo || midiaAberta.material}
                  referrerPolicy="no-referrer"
                  className="max-h-[68vh] w-auto max-w-full rounded object-contain"
                />
              ) : (() => {
                  const info =
                    midiaAberta.origem === 'link'
                      ? analisarLinkVideo(midiaAberta.url)
                      : null;
                  if (
                    midiaAberta.origem !== 'link' ||
                    info?.ehDiretoVideo
                  ) {
                    return (
                      <video
                        key={midiaAberta.id}
                        src={midiaAberta.url}
                        poster={midiaAberta.miniatura || undefined}
                        controls
                        autoPlay
                        playsInline
                        className="max-h-[68vh] w-full rounded bg-black"
                      />
                    );
                  }
                  if (info?.embedUrl) {
                    return (
                      <iframe
                        key={midiaAberta.id}
                        src={info.embedUrl}
                        title={midiaAberta.titulo || 'Vídeo do estoque'}
                        className="aspect-video w-full max-w-3xl rounded bg-black"
                        allow="autoplay; fullscreen; picture-in-picture"
                        allowFullScreen
                      />
                    );
                  }
                  return (
                    <div className="flex flex-col items-center gap-3 py-12 text-center text-white">
                      <Film className="h-10 w-10 text-slate-300" />
                      <p className="text-sm text-slate-200">
                        Este link de vídeo abre diretamente no site de origem.
                      </p>
                      <a
                        href={midiaAberta.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1E7B4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#17633b]"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Abrir vídeo
                      </a>
                    </div>
                  );
                })()}
            </div>

            {(() => {
              const lote = lotesPorId.get(midiaAberta.loteId) || null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                  <div className="text-slate-600">
                    {lote ? (
                      <>
                        <span>
                          {normalizarTipoMaterial(lote.tipo)} ·{' '}
                          {normalizarAcabamentoMaterial(lote.acabamento)} · ESP{' '}
                          {lote.esp} cm
                        </span>
                        <span className="mx-1.5">·</span>
                        <span className="font-mono tabular-nums">
                          {fmtMM(lote.largura * 1000)} ×{' '}
                          {fmtMM(lote.altura * 1000)}
                        </span>
                        <span className="mx-1.5">·</span>
                        <span className="font-semibold text-slate-900">
                          {lote.qtdDisponivel} ch. disponíveis
                        </span>
                      </>
                    ) : (
                      <span>
                        {indiceAberta + 1} de {midiasFiltradas.length}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {midiaAberta.origem !== 'link' ? (
                      <a
                        href={midiaAberta.url}
                        download={`bloco-${midiaAberta.bloco}-${midiaAberta.tipo}`}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Baixar
                      </a>
                    ) : (
                      <a
                        href={midiaAberta.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir link
                      </a>
                    )}

                    {lote &&
                      lote.qtdDisponivel > 0 &&
                      onUsarBlocoNoPedido && (
                        <button
                          type="button"
                          onClick={() => onUsarBlocoNoPedido(lote)}
                          className="min-h-[36px] rounded-lg bg-[#1E7B4A] px-3.5 py-1.5 font-semibold text-white hover:bg-[#17633b]"
                        >
                          Usar no pedido
                        </button>
                      )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
