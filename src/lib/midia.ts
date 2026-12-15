export async function otimizarFotoEstoque(
  file: File,
  maxChars: number = 280_000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }

  const dataUrlOriginal = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () =>
      reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error('Não foi possível carregar a imagem selecionada.'));
    el.src = dataUrlOriginal;
  });

  const ladosMax = [1280, 960, 720, 560];
  const qualidades = [0.82, 0.72, 0.6, 0.5];

  for (const maxLado of ladosMax) {
    const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * escala));
    const h = Math.max(1, Math.round(img.height * escala));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível processar a imagem neste navegador.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    for (const q of qualidades) {
      const resultado = canvas.toDataURL('image/jpeg', q);
      if (resultado.length <= maxChars) {
        return resultado;
      }
    }
  }

  throw new Error(
    'A imagem ficou grande demais mesmo após compressão. Tente outra foto.'
  );
}

export async function gerarMiniaturaVideo(file: File): Promise<string> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return '';
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<string>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;

      let finalizado = false;
      const concluir = (valor: string) => {
        if (finalizado) return;
        finalizado = true;
        clearTimeout(timer);
        video.removeAttribute('src');
        video.load();
        resolve(valor);
      };

      const timer = setTimeout(() => concluir(''), 4000);

      video.onloadeddata = () => {
        try {
          if (video.duration && video.duration > 0.5) {
            video.currentTime = 0.5;
          } else {
            desenharFrame();
          }
        } catch {
          desenharFrame();
        }
      };

      const desenharFrame = () => {
        try {
          if (!video.videoWidth || !video.videoHeight) {
            concluir('');
            return;
          }
          const maxLado = 480;
          const escala = Math.min(
            1,
            maxLado / Math.max(video.videoWidth, video.videoHeight)
          );
          const w = Math.max(1, Math.round(video.videoWidth * escala));
          const h = Math.max(1, Math.round(video.videoHeight * escala));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            concluir('');
            return;
          }
          ctx.drawImage(video, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          concluir(dataUrl.length <= 120_000 ? dataUrl : '');
        } catch {
          concluir('');
        }
      };

      video.onseeked = desenharFrame;
      video.onerror = () => concluir('');
      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function lerArquivoComoDataUrl(file: File): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () =>
      reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export interface VideoLinkInfo {
  urlNormalizada: string;
  embedUrl?: string;
  ehDiretoVideo: boolean;
  provedor: 'youtube' | 'vimeo' | 'drive' | 'direto' | 'externo';
}

export function analisarLinkVideo(raw: string): VideoLinkInfo | null {
  const limpo = raw.trim();
  if (!limpo) return null;

  let parsed: URL;
  try {
    parsed = new URL(limpo.startsWith('http') ? limpo : `https://${limpo}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const href = parsed.toString();

  // YouTube
  if (host.includes('youtube.com') || host.includes('youtu.be')) {
    let videoId = '';
    if (host.includes('youtu.be')) {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        urlNormalizada: href,
        embedUrl: `https://www.youtube.com/embed/${videoId}`,
        ehDiretoVideo: false,
        provedor: 'youtube',
      };
    }
  }

  // Vimeo
  if (host.includes('vimeo.com')) {
    const segs = parsed.pathname.split('/').filter(Boolean);
    const id = segs.find((s) => /^\d+$/.test(s));
    if (id) {
      return {
        urlNormalizada: href,
        embedUrl: `https://player.vimeo.com/video/${id}`,
        ehDiretoVideo: false,
        provedor: 'vimeo',
      };
    }
  }

  // Google Drive
  if (host.includes('drive.google.com')) {
    const match = parsed.pathname.match(/\/file\/d\/([^/]+)/);
    const id = match?.[1] || parsed.searchParams.get('id') || '';
    if (id) {
      return {
        urlNormalizada: href,
        embedUrl: `https://drive.google.com/file/d/${id}/preview`,
        ehDiretoVideo: false,
        provedor: 'drive',
      };
    }
  }

  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(parsed.pathname)) {
    return {
      urlNormalizada: href,
      ehDiretoVideo: true,
      provedor: 'direto',
    };
  }

  return {
    urlNormalizada: href,
    ehDiretoVideo: false,
    provedor: 'externo',
  };
}
