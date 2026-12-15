import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Eraser, Undo2 } from 'lucide-react';

interface ChapaTrincaCanvasProps {
  largura: number;
  altura: number;
  valor?: string;
  onChange: (dataUrl: string) => void;
}

type CorTraco = '#dc2626' | '#0f172a';

export function ChapaTrincaCanvas({
  largura,
  altura,
  valor,
  onChange,
}: ChapaTrincaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const desenhandoRef = useRef(false);
  const historicoRef = useRef<ImageData[]>([]);
  const ultimoValorCarregadoRef = useRef<string>('');
  const [cor, setCor] = useState<CorTraco>('#dc2626');
  const [temDesenho, setTemDesenho] = useState(Boolean(valor));

  const razao =
    largura > 0 && altura > 0
      ? Math.min(2.2, Math.max(1.1, largura / altura))
      : 1.5;
  const canvasWidth = 480;
  const canvasHeight = Math.round(canvasWidth / razao);

  const ultimaAlturaCanvasRef = useRef<number>(canvasHeight);
  const inicializadoRef = useRef(false);

  const desenharBordaChapa = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
  ) => {
    ctx.save();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.restore();
  };

  const preencherFundoBranco = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
  ) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    desenharBordaChapa(ctx, w, h);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const alturaMudou = ultimaAlturaCanvasRef.current !== canvasHeight;
    ultimaAlturaCanvasRef.current = canvasHeight;

    if (!valor) {
      if (!inicializadoRef.current || ultimoValorCarregadoRef.current !== '' || alturaMudou) {
        preencherFundoBranco(ctx, canvas.width, canvas.height);
      }
      inicializadoRef.current = true;
      ultimoValorCarregadoRef.current = '';
      setTemDesenho(false);
      return;
    }

    if (
      inicializadoRef.current &&
      valor === ultimoValorCarregadoRef.current &&
      !alturaMudou
    ) {
      return;
    }

    inicializadoRef.current = true;
    const img = new Image();
    img.onload = () => {
      preencherFundoBranco(ctx, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      desenharBordaChapa(ctx, canvas.width, canvas.height);
      ultimoValorCarregadoRef.current = valor;
      setTemDesenho(true);
    };
    img.src = valor;
  }, [valor, canvasHeight]);

  const pontoNoCanvas = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const exportar = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      desenharBordaChapa(ctx, canvas.width, canvas.height);
    }
    const dataUrl = canvas.toDataURL('image/png');
    ultimoValorCarregadoRef.current = dataUrl;
    setTemDesenho(true);
    onChange(dataUrl);
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    historicoRef.current = [
      ...historicoRef.current.slice(-14),
      ctx.getImageData(0, 0, canvas.width, canvas.height),
    ];

    const { x, y } = pontoNoCanvas(e);
    desenhandoRef.current = true;
    ctx.strokeStyle = cor;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!desenhandoRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = pontoNoCanvas(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const finalizarTraco = () => {
    if (!desenhandoRef.current) return;
    desenhandoRef.current = false;
    exportar();
  };

  const handleDesfazer = () => {
    const canvas = canvasRef.current;
    if (!canvas || historicoRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const anterior = historicoRef.current[historicoRef.current.length - 1];
    historicoRef.current = historicoRef.current.slice(0, -1);
    ctx.putImageData(anterior, 0, 0);
    exportar();
  };

  const handleLimpar = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    historicoRef.current = [
      ...historicoRef.current.slice(-14),
      ctx.getImageData(0, 0, canvas.width, canvas.height),
    ];
    preencherFundoBranco(ctx, canvas.width, canvas.height);
    ultimoValorCarregadoRef.current = '';
    setTemDesenho(false);
    onChange('');
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCor('#dc2626')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
              cor === '#dc2626'
                ? 'border-red-600 bg-red-50 text-red-800'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            Trinca / Fissura
          </button>
          <button
            type="button"
            onClick={() => setCor('#0f172a')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
              cor === '#0f172a'
                ? 'border-slate-800 bg-slate-100 text-slate-900'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full bg-slate-900" />
            Marcação
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDesfazer}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Desfazer
          </button>
          <button
            type="button"
            onClick={handleLimpar}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Eraser className="h-3.5 w-3.5" />
            Limpar chapa
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-md">
        <div className="mb-1 flex items-center justify-between text-[11px] font-mono text-slate-500">
          <span>Chapa em branco (desenhe com o dedo ou mouse)</span>
          <span>
            {largura > 0 ? largura.toFixed(2).replace('.', ',') : '—'} m ×{' '}
            {altura > 0 ? altura.toFixed(2).replace('.', ',') : '—'} m
          </span>
        </div>
        <canvas
          ref={canvasRef}
          width={canvasWidth}
          height={canvasHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finalizarTraco}
          onPointerCancel={finalizarTraco}
          onLostPointerCapture={finalizarTraco}
          className="w-full cursor-crosshair touch-none rounded-md border-2 border-slate-800 bg-white shadow-sm"
        />
        {!temDesenho && (
          <p className="mt-1 text-[11px] text-slate-500">
            Risco vermelho indica trinca ou fissura na chapa.
          </p>
        )}
      </div>
    </div>
  );
}
