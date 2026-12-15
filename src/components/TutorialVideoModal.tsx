import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface CenaTutorial {
  id: number;
  titulo: string;
  inicioSeg: number;
  fimSeg: number;
  legenda: string;
  locucao: string;
}

const CENAS_TUTORIAL: CenaTutorial[] = [
  {
    id: 0,
    titulo: '1. Início e Novo Pedido',
    inicioSeg: 0,
    fimSeg: 7,
    legenda:
      'Abra o StoneEasy, acompanhe o dólar no topo e toque em "Novo pedido" ou "Abrir listagem".',
    locucao:
      'Bem-vindo ao StoneEasy. Acompanhe o dólar no topo e toque em Novo Pedido para começar.',
  },
  {
    id: 1,
    titulo: '2. Medidas sem Vírgula',
    inicioSeg: 7,
    fimSeg: 14,
    legenda:
      'Digite 299 e o sistema converte para 2,99 automaticamente. Cada material ganha sua cor e o desconto já vem ajustado.',
    locucao:
      'Ao digitar 299 nas medidas, o sistema converte para 2 vírgula 99 e aplica o desconto correto de cada material.',
  },
  {
    id: 2,
    titulo: '3. Modelos 01, 02 e 03',
    inicioSeg: 14,
    fimSeg: 21,
    legenda:
      'Escolha entre Modelo 01, 02 ou 03, confira em Pré-visualizar e sua preferência já fica salva para os próximos.',
    locucao:
      'Escolha entre Modelo 01, 02 ou 03 paisagem, visualize antes de baixar e deixe sua escolha salva.',
  },
  {
    id: 3,
    titulo: '4. PDF e WhatsApp',
    inicioSeg: 21,
    fimSeg: 28,
    legenda:
      'O PDF é salvo como "Cliente-Rom. Nº 01.pdf". Baixe ou compartilhe direto pelo WhatsApp.',
    locucao:
      'Seu romaneio é salvo com o nome do cliente e o número sequencial, pronto para enviar no WhatsApp.',
  },
];

const DURACAO_TOTAL_SEG = 28;

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function desenharCenaCanvas(
  ctx: CanvasRenderingContext2D,
  tempoSeg: number
): number {
  const W = 960;
  const H = 540;
  ctx.clearRect(0, 0, W, H);

  // Fundo limpo
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(1, '#eef7f2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Barra superior simulada (Dólar + Cabeçalho StoneEasy)
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, 30);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 12px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('StoneEasy · Dólar comercial hoje: R$ 5,72', 24, 19);
  ctx.fillStyle = '#34d399';
  ctx.textAlign = 'right';
  ctx.fillText('Tutorial Rápido · 28s', W - 24, 19);

  // Card principal estilo janela do app
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundRect(ctx, 48, 52, W - 96, H - 104, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  drawRoundRect(ctx, 48, 52, W - 96, H - 104, 20);
  ctx.stroke();

  const cenaIdx = Math.min(
    CENAS_TUTORIAL.length - 1,
    Math.floor(tempoSeg / 7)
  );
  const localT = (tempoSeg - cenaIdx * 7) / 7; // 0..1

  // Badge da etapa no topo do card
  drawRoundRect(ctx, 74, 72, 230, 28, 8);
  ctx.fillStyle = '#ecfdf5';
  ctx.fill();
  ctx.fillStyle = '#1E7B4A';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(CENAS_TUTORIAL[cenaIdx].titulo, 88, 91);

  if (cenaIdx === 0) {
    // Cena 1: Tela inicial leve
    ctx.save();
    ctx.globalAlpha = 0.25;
    drawRoundRect(ctx, W / 2 - 42, 130, 84, 84, 20);
    ctx.fillStyle = '#1E7B4A';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SE', W / 2, 184);
    ctx.restore();

    ctx.fillStyle = '#475569';
    ctx.font = '300 26px "Outfit", "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Rocha firme, pedido fácil.', W / 2, 252);

    const pulse = localT > 0.55 ? 1 + Math.sin((localT - 0.55) * 14) * 0.04 : 1;
    ctx.save();
    ctx.translate(W / 2 - 105, 326);
    ctx.scale(pulse, pulse);
    drawRoundRect(ctx, -90, -24, 180, 48, 12);
    ctx.fillStyle = '#1E7B4A';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 15px "DM Sans", sans-serif';
    ctx.fillText('Novo pedido', 0, 5);
    ctx.restore();

    drawRoundRect(ctx, W / 2 + 15, 302, 180, 48, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.font = '500 15px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Abrir listagem (12)', W / 2 + 105, 331);

    // Cursor animado indo até Novo pedido
    const cx = 640 - Math.min(1, localT * 1.6) * 260;
    const cy = 410 - Math.min(1, localT * 1.6) * 80;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (cenaIdx === 1) {
    // Cena 2: Digitação sem vírgula + cores por material
    drawRoundRect(ctx, 84, 124, W - 168, 130, 14);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.strokeStyle = '#a7f3d0';
    ctx.stroke();

    ctx.fillStyle = '#065f46';
    ctx.font = '700 14px "DM Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Item 1 · Verde Perola · Granito (desconto 4 cm)', 106, 154);

    // Campo medida digitando 2 -> 29 -> 299 -> 2,99
    const digitado =
      localT < 0.25
        ? '2'
        : localT < 0.45
        ? '29'
        : localT < 0.65
        ? '299'
        : '2,99';

    drawRoundRect(ctx, 106, 174, 210, 56, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1E7B4A';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 11px "DM Sans", sans-serif';
    ctx.fillText('Comprimento Bruto (m)', 118, 192);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(digitado, 302, 219);

    // Seta -> Medida Líquida
    ctx.fillStyle = '#1E7B4A';
    ctx.font = '700 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('→', 355, 208);

    drawRoundRect(ctx, 395, 174, 250, 56, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 11px "DM Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Medida Líquida Calculada', 410, 192);
    ctx.fillStyle = '#1E7B4A';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(
      localT >= 0.65 ? '2,95 x 1,96 m' : 'Calculando...',
      410,
      219
    );

    // Segundo item com outra cor
    drawRoundRect(ctx, 84, 274, W - 168, 110, 14);
    ctx.fillStyle = '#f0f9ff';
    ctx.fill();
    ctx.strokeStyle = '#bae6fd';
    ctx.stroke();

    ctx.fillStyle = '#0c4a6e';
    ctx.font = '700 14px "DM Sans", sans-serif';
    ctx.fillText(
      'Item 2 · Lâmina Ultracompacta · (desconto padrão 0 cm)',
      106,
      308
    );
    ctx.fillStyle = '#475569';
    ctx.font = '500 13px "DM Sans", sans-serif';
    ctx.fillText(
      'Cada material adicionado usa uma cor suave distinta para facilitar a conferência.',
      106,
      338
    );
  } else if (cenaIdx === 2) {
    // Cena 3: Modelos 01, 02 e 03 + Pré-visualizar
    const selecionado = localT < 0.33 ? 0 : localT < 0.66 ? 1 : 2;
    const labels = ['Modelo 01', 'Modelo 02', 'Modelo 03 (Paisagem)'];
    const cores = ['#1E7B4A', '#0f172a', '#b91c1c'];

    for (let i = 0; i < 3; i++) {
      const bx = 92 + i * 268;
      const ativo = selecionado === i;
      drawRoundRect(ctx, bx, 134, 244, 240, 14);
      ctx.fillStyle = ativo ? '#ffffff' : '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = ativo ? cores[i] : '#cbd5e1';
      ctx.lineWidth = ativo ? 3 : 1.2;
      ctx.stroke();

      // Cabeçalho do card
      drawRoundRect(ctx, bx + 16, 152, 212, 28, 6);
      ctx.fillStyle = cores[i];
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[i], bx + 122, 170);

      // Linhas simuladas
      ctx.fillStyle = '#e2e8f0';
      for (let r = 0; r < 5; r++) {
        ctx.fillRect(bx + 20, 196 + r * 24, 204, 12);
      }

      if (ativo) {
        drawRoundRect(ctx, bx + 54, 332, 136, 28, 8);
        ctx.fillStyle = '#ecfdf5';
        ctx.fill();
        ctx.fillStyle = '#1E7B4A';
        ctx.font = '700 11px "DM Sans", sans-serif';
        ctx.fillText('✓ Padrão salvo', bx + 122, 350);
      }
    }
  } else {
    // Cena 4: PDF com nome Requinte-Rom. Nº 01.pdf e WhatsApp
    drawRoundRect(ctx, 110, 138, 340, 220, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Arquivo PDF gerado', 136, 176);

    drawRoundRect(ctx, 136, 198, 288, 52, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1E7B4A';
    ctx.stroke();
    ctx.fillStyle = '#1E7B4A';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText('Requinte-Rom. Nº 01.pdf', 152, 229);

    ctx.fillStyle = '#475569';
    ctx.font = '500 13px "DM Sans", sans-serif';
    ctx.fillText('Sempre com nome do cliente e nº sequencial.', 136, 280);

    // Bloco WhatsApp e Suporte IA
    drawRoundRect(ctx, 490, 138, 360, 220, 16);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.strokeStyle = '#a7f3d0';
    ctx.stroke();

    ctx.fillStyle = '#065f46';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Compartilhe ou tire dúvidas', 518, 176);

    drawRoundRect(ctx, 518, 200, 304, 48, 10);
    ctx.fillStyle = '#1E7B4A';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Enviar no WhatsApp do Cliente', 670, 229);

    drawRoundRect(ctx, 518, 264, 304, 48, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1E7B4A';
    ctx.stroke();
    ctx.fillStyle = '#1E7B4A';
    ctx.fillText('Suporte IA ou (28) 99921-6790', 670, 293);
  }

  // Barra de progresso interna na base do card
  const progW = W - 144;
  drawRoundRect(ctx, 72, H - 78, progW, 6, 3);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  drawRoundRect(
    ctx,
    72,
    H - 78,
    Math.max(8, (tempoSeg / DURACAO_TOTAL_SEG) * progW),
    6,
    3
  );
  ctx.fillStyle = '#1E7B4A';
  ctx.fill();

  return cenaIdx;
}

export function TutorialVideoModal({
  aberto,
  onFechar,
}: {
  aberto: boolean;
  onFechar: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reproduzindo, setReproduzindo] = useState(true);
  const [tempoSeg, setTempoSeg] = useState(0);
  const [vozAtiva, setVozAtiva] = useState(false);
  const [exportando, setExportando] = useState(false);

  const tempoRef = useRef(0);
  const ultimaCenaFaladaRef = useRef(-1);

  const podeNarrar =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const podeExportarVideo =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

  const pararVoz = useCallback(() => {
    if (podeNarrar) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignora
      }
    }
  }, [podeNarrar]);

  const falarCena = useCallback(
    (cenaIdx: number) => {
      if (!vozAtiva || !podeNarrar) return;
      const cena = CENAS_TUTORIAL[cenaIdx];
      if (!cena) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cena.locucao);
        utter.lang = 'pt-BR';
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignora erro de síntese
      }
    },
    [vozAtiva, podeNarrar]
  );

  useEffect(() => {
    if (!aberto) {
      pararVoz();
      ultimaCenaFaladaRef.current = -1;
      return;
    }
    tempoRef.current = 0;
    setTempoSeg(0);
    setReproduzindo(true);
    ultimaCenaFaladaRef.current = -1;
  }, [aberto, pararVoz]);

  useEffect(() => {
    if (!aberto) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let ultimoTs = performance.now();

    const loop = (agora: number) => {
      const dt = Math.min(0.1, (agora - ultimoTs) / 1000);
      ultimoTs = agora;

      if (reproduzindo) {
        tempoRef.current += dt;
        if (tempoRef.current >= DURACAO_TOTAL_SEG) {
          tempoRef.current = DURACAO_TOTAL_SEG;
          setReproduzindo(false);
        }
        setTempoSeg(tempoRef.current);
      }

      const cenaAtual = desenharCenaCanvas(ctx, tempoRef.current);
      if (
        reproduzindo &&
        vozAtiva &&
        ultimaCenaFaladaRef.current !== cenaAtual
      ) {
        ultimaCenaFaladaRef.current = cenaAtual;
        falarCena(cenaAtual);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [aberto, reproduzindo, vozAtiva, falarCena]);

  useEffect(() => {
    if (!vozAtiva) {
      pararVoz();
    } else if (aberto && reproduzindo) {
      const idx = Math.min(
        CENAS_TUTORIAL.length - 1,
        Math.floor(tempoRef.current / 7)
      );
      ultimaCenaFaladaRef.current = idx;
      falarCena(idx);
    }
  }, [vozAtiva, aberto, reproduzindo, pararVoz, falarCena]);

  if (!aberto) return null;

  const cenaAtualIdx = Math.min(
    CENAS_TUTORIAL.length - 1,
    Math.floor(tempoSeg / 7)
  );
  const cenaAtual = CENAS_TUTORIAL[cenaAtualIdx];

  const irParaTempo = (novoTempo: number) => {
    const t = Math.max(0, Math.min(DURACAO_TOTAL_SEG, novoTempo));
    tempoRef.current = t;
    setTempoSeg(t);
    ultimaCenaFaladaRef.current = -1;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) desenharCenaCanvas(ctx, t);
  };

  const handleBaixarVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !podeExportarVideo) return;
    setExportando(true);
    setReproduzindo(false);
    pararVoz();

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const concluido = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: 'video/webm' }));
        };
      });

      const ctx = canvas.getContext('2d');
      recorder.start();
      for (let f = 0; f <= DURACAO_TOTAL_SEG * 15; f++) {
        if (ctx) {
          desenharCenaCanvas(ctx, f / 15);
        }
        await new Promise((r) => setTimeout(r, 25));
      }
      recorder.stop();
      const blob = await concluido;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'StoneEasy-Tutorial.webm';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      // ignora se navegador bloquear gravação de canvas
    } finally {
      setExportando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-xs sm:p-6"
      onClick={() => {
        pararVoz();
        onFechar();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tutorial Rápido StoneEasy (28s)
            </h2>
            <p className="text-xs text-slate-500">
              Veja em menos de 30 segundos como emitir pedidos, pré-visualizar
              modelos e enviar o PDF.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              pararVoz();
              onFechar();
            }}
            aria-label="Fechar tutorial"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
            <canvas
              ref={canvasRef}
              width={960}
              height={540}
              className="aspect-video w-full block"
            />

            <div className="border-t border-slate-800 bg-slate-950 px-4 py-3 text-white">
              <p className="text-xs text-slate-200 sm:text-sm">
                {cenaAtual.legenda}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (tempoRef.current >= DURACAO_TOTAL_SEG) {
                        irParaTempo(0);
                      }
                      setReproduzindo((p) => !p);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1E7B4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17633b]"
                  >
                    {reproduzindo ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        Pausar
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        Reproduzir
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      irParaTempo(0);
                      setReproduzindo(true);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reiniciar
                  </button>

                  {podeNarrar && (
                    <button
                      type="button"
                      onClick={() => setVozAtiva((v) => !v)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        vozAtiva
                          ? 'border-emerald-500 bg-emerald-950 text-emerald-300'
                          : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {vozAtiva ? (
                        <>
                          <Volume2 className="h-3.5 w-3.5" />
                          Narração ativa
                        </>
                      ) : (
                        <>
                          <VolumeX className="h-3.5 w-3.5" />
                          Ativar voz
                        </>
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    0:{String(Math.floor(tempoSeg)).padStart(2, '0')} / 0:
                    {DURACAO_TOTAL_SEG}
                  </span>

                  {podeExportarVideo && (
                    <button
                      type="button"
                      disabled={exportando}
                      onClick={handleBaixarVideo}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {exportando ? 'Gerando vídeo...' : 'Baixar vídeo'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CENAS_TUTORIAL.map((c) => {
              const ativo = c.id === cenaAtualIdx;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    irParaTempo(c.inicioSeg);
                    setReproduzindo(true);
                  }}
                  className={`rounded-xl border p-2.5 text-left transition-colors ${
                    ativo
                      ? 'border-[#1E7B4A] bg-emerald-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p
                    className={`text-xs font-bold ${
                      ativo ? 'text-[#1E7B4A]' : 'text-slate-800'
                    }`}
                  >
                    {c.titulo}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    0:{String(c.inicioSeg).padStart(2, '0')} – 0:
                    {String(c.fimSeg).padStart(2, '0')}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
