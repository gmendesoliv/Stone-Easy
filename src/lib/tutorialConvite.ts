export const PUBLIC_APP_URL_STORAGE_KEY = 'stoneeasy_public_app_url';

export function converterDevParaSharedUrl(origin: string): string {
  return origin.replace(/^(https?:\/\/)ais-dev-/i, '$1ais-pre-');
}

export function normalizarUrlBase(urlRaw: string): string {
  const limpa = urlRaw.trim();
  if (!limpa) return '';
  try {
    const comProtocolo = /^https?:\/\//i.test(limpa)
      ? limpa
      : `https://${limpa}`;
    const parsed = new URL(comProtocolo);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return converterDevParaSharedUrl(parsed.origin);
  } catch {
    return '';
  }
}

export function origemAtualEhPrivadaDev(): boolean {
  if (typeof window === 'undefined') return false;
  return /^ais-dev-/i.test(window.location.hostname);
}

export function detectarUrlPublicaPadrao(): string {
  if (typeof window === 'undefined') return '';
  return converterDevParaSharedUrl(window.location.origin);
}

export function obterUrlBaseConvite(): string {
  if (typeof window === 'undefined') return '';
  try {
    const salva = localStorage.getItem(PUBLIC_APP_URL_STORAGE_KEY);
    if (salva) {
      const normalizada = normalizarUrlBase(salva);
      if (normalizada) return normalizada;
    }
  } catch {
    // ignora erro de acesso ao localStorage
  }
  return detectarUrlPublicaPadrao();
}

export function salvarUrlBaseConvite(urlRaw: string): string {
  const normalizada = normalizarUrlBase(urlRaw);
  try {
    if (!urlRaw.trim()) {
      localStorage.removeItem(PUBLIC_APP_URL_STORAGE_KEY);
      return detectarUrlPublicaPadrao();
    }
    if (normalizada) {
      localStorage.setItem(PUBLIC_APP_URL_STORAGE_KEY, normalizada);
      return normalizada;
    }
  } catch {
    // ignora erro de acesso ao localStorage
  }
  return obterUrlBaseConvite();
}

export function montarLinkConvite(codigo: string, baseUrl?: string): string {
  const base =
    (baseUrl ? normalizarUrlBase(baseUrl) : '') || obterUrlBaseConvite();
  const cod = encodeURIComponent(codigo.trim().toUpperCase());
  return base ? `${base}/?codigo=${cod}` : `/?codigo=${cod}`;
}

export function montarMensagemTutorialConvite({
  empresaNome,
  perfil,
  link,
}: {
  empresaNome: string;
  perfil: 'dono' | 'vendedor';
  codigo?: string;
  link: string;
}): string {
  const papel = perfil === 'dono' ? 'Patrão / Dono' : 'Vendedor';
  const passoExtraDono =
    perfil === 'dono'
      ? '\n5. Na primeira entrada, complete os dados da empresa (CNPJ, endereço, PIX e logotipo) em *Empresa* e depois gere códigos para seus vendedores.'
      : '';

  return [
    `*StoneEasy — ${empresaNome}*`,
    `Acesso liberado como: *${papel}*`,
    '',
    '*LINK DIRETO (já preenche o código sozinho):*',
    link,
    '',
    '*Como fazer seu primeiro acesso:*',
    '1. Toque no *link acima* (ou abra o app e clique em *Primeiro acesso*).',
    '2. Preencha seu *Nome completo*, seu *E-mail* e crie uma *Senha* (mínimo 6 caracteres).',
    '3. Se pedir o código, copie a *mensagem separada com o código* enviada logo abaixo e cole no campo *Código de convite*, depois toque em *Criar conta*.',
    '4. Pronto! Você já entra direto no sistema (não precisa confirmar e-mail).' +
      passoExtraDono,
    '',
    'Nos próximos acessos, entre na aba *Entrar* com seu e-mail e senha.',
  ].join('\n');
}

export function extrairCodigoConvite(valor: string): string {
  const matchQuery = valor.match(/[?&]codigo=([A-Z0-9_-]+)/i);
  if (matchQuery?.[1]) {
    return decodeURIComponent(matchQuery[1]).trim().toUpperCase();
  }
  const match = valor.match(/\b([A-Z0-9]{1,8}-[DV]-[A-Z0-9]{4,10})\b/i);
  if (match && (valor.trim().length > match[1].length + 2 || /\s/.test(valor))) {
    return match[1].toUpperCase();
  }
  return valor.toUpperCase();
}
