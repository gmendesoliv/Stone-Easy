import { formatarNomeMaterial, type Carregamento } from '../types/models.ts';

export interface CarregamentoExtraidoWhatsApp {
  clienteNome: string;
  qtdChapas: number | null;
  material: string;
  bloco: string;
  nft: string;
  placa: string;
  motorista: string;
}

export function analisarTextoCarregamentoWhatsApp(
  texto: string
): CarregamentoExtraidoWhatsApp {
  const limpo = texto.trim();
  const resultado: CarregamentoExtraidoWhatsApp = {
    clienteNome: '',
    qtdChapas: null,
    material: '',
    bloco: '',
    nft: '',
    placa: '',
    motorista: '',
  };
  if (!limpo) return resultado;

  // Extrai quantidade e material: ex "03 chapas de verde guatemala", "5 chapas Branco Siena"
  const qtdMatMatch = limpo.match(
    /(\d{1,3})\s*(?:chapas?|ch\.?|pe[çc]as?|p[çc]s?)\s*(?:de\s+)?([^,\n;]+)/i
  );
  if (qtdMatMatch) {
    resultado.qtdChapas = Math.max(1, parseInt(qtdMatMatch[1], 10));
    const brutoMat = qtdMatMatch[2]
      .replace(/\b(?:bloco|nft|placa|motorista)\b[\s:]*.*$/i, '')
      .trim();
    if (brutoMat) {
      resultado.material = formatarNomeMaterial(brutoMat);
    }
  }

  // Extrai cliente: ex "cliente: joao," ou "cliente joao"
  const cliMatch = limpo.match(
    /cliente\s*[:\-]?\s*([^\n,;]+?)(?=,|\n|;|\b\d{1,3}\s*(?:chapas?|pe[çc]as?)\b|$)/i
  );
  if (cliMatch) {
    const brutoCli = cliMatch[1]
      .replace(/\b(?:bloco|nft|placa|motorista)\b[\s:]*.*$/i, '')
      .trim();
    if (brutoCli) {
      resultado.clienteNome = formatarNomeMaterial(brutoCli);
    }
  }

  // Bloco
  const blocoMatch = limpo.match(/\bbloco\s*[:#\-]?\s*([a-zA-Z0-9./-]{1,30})/i);
  if (blocoMatch) {
    resultado.bloco = blocoMatch[1].trim().toUpperCase();
  }

  // NFT
  const nftMatch = limpo.match(/\bnft\s*[:#\-]?\s*([a-zA-Z0-9./-]{1,30})/i);
  if (nftMatch) {
    resultado.nft = nftMatch[1].trim().toUpperCase();
  }

  // Placa explícita ou padrão brasileiro AAA1234 / AAA1A23
  const placaExplicita = limpo.match(
    /\bplaca\s*[:\-]?\s*([A-Z0-9-]{7,8})/i
  );
  if (placaExplicita) {
    resultado.placa = placaExplicita[1].trim().toUpperCase();
  } else {
    const placaPadrao = limpo.match(/\b([A-Z]{3}[- ]?\d[A-Z0-9]\d{2})\b/i);
    if (placaPadrao) {
      resultado.placa = placaPadrao[1].replace(/\s+/g, '').toUpperCase();
    }
  }

  // Motorista
  const motMatch = limpo.match(/motorista\s*[:\-]?\s*([^\n,;]+)/i);
  if (motMatch) {
    resultado.motorista = formatarNomeMaterial(motMatch[1].trim());
  }

  return resultado;
}

export function montarMensagemWhatsAppCarregamento(
  c: Pick<
    Carregamento,
    | 'data'
    | 'clienteNome'
    | 'qtdChapas'
    | 'material'
    | 'bloco'
    | 'nft'
    | 'motorista'
    | 'placa'
    | 'observacao'
  >
): string {
  const hoje = new Date();
  const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(hoje.getDate()).padStart(2, '0')}`;

  const cabecalhoData =
    c.data === hojeIso
      ? 'Carregamento hoje'
      : `Carregamento ${c.data.split('-').reverse().join('/')}`;

  const qtdStr = String(c.qtdChapas || 1).padStart(2, '0');
  const unidade = c.qtdChapas === 1 ? 'chapa' : 'chapas';
  const matFmt = formatarNomeMaterial(c.material);

  const linhas = [
    cabecalhoData,
    `Cliente: ${c.clienteNome}`,
    `${qtdStr} ${unidade} de ${matFmt}`,
  ];

  const extrasBloco: string[] = [];
  if (c.bloco) extrasBloco.push(`Bloco: ${c.bloco}`);
  if (c.nft) extrasBloco.push(`NFT: ${c.nft}`);
  if (extrasBloco.length > 0) linhas.push(extrasBloco.join(' · '));

  const extrasTransp: string[] = [];
  if (c.motorista) extrasTransp.push(`Motorista: ${c.motorista}`);
  if (c.placa) extrasTransp.push(`Placa: ${c.placa}`);
  if (extrasTransp.length > 0) linhas.push(extrasTransp.join(' · '));

  if (c.observacao) linhas.push(`Obs.: ${c.observacao}`);

  return linhas.join('\n');
}

function dataUrlParaFile(dataUrl: string, nomeArquivo: string): File | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1];
  const bin = atob(match[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new File([bytes], nomeArquivo, { type: mime });
}

export function linkWhatsAppCarregamento(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

export async function tentarCompartilharCarregamentoNativo(
  c: Carregamento
): Promise<'compartilhado' | 'cancelado' | 'sem-suporte'> {
  const texto = montarMensagemWhatsAppCarregamento(c);
  const arquivos: File[] = [];

  if (c.fotoMaterial) {
    const f1 = dataUrlParaFile(c.fotoMaterial, 'material-carregado.jpg');
    if (f1) arquivos.push(f1);
  }
  if (c.fotoPlaca) {
    const f2 = dataUrlParaFile(c.fotoPlaca, 'placa-caminhao.jpg');
    if (f2) arquivos.push(f2);
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const payloadComArquivos: ShareData =
      arquivos.length > 0 ? { text: texto, files: arquivos } : { text: texto };

    const podeArquivos =
      arquivos.length === 0 ||
      (typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: arquivos }));

    if (podeArquivos) {
      try {
        await navigator.share(payloadComArquivos);
        return 'compartilhado';
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return 'cancelado';
        }
      }
    }
  }

  return 'sem-suporte';
}
