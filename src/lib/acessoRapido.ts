export const PENDING_INVITE_PHONE_KEY = 'stoneeasy_pending_phone';
const PIN_STORAGE_PREFIX = 'stoneeasy_pin_cfg_v1_';
const PIN_UNLOCK_SESSION_PREFIX = 'stoneeasy_pin_ok_v1_';
const LEMBRAR_ACESSO_KEY = 'stoneeasy_lembrar_acesso';

export interface ConfigPinLocal {
  salt: string;
  hash: string;
  tamanho: number;
  criadoEm: string;
}

export function normalizarTelefoneDigitos(valor: string): string {
  let digits = valor.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length >= 12) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 12) {
    digits = digits.slice(1);
  }
  return digits;
}

export function validarTelefoneBrasileiro(valor: string): boolean {
  const d = normalizarTelefoneDigitos(valor);
  return d.length === 10 || d.length === 11;
}

export function formatarTelefoneInput(valor: string): string {
  const d = normalizarTelefoneDigitos(valor).slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function pareceTelefoneLogin(identificador: string): boolean {
  const limpo = identificador.trim();
  if (!limpo || limpo.includes('@')) return false;
  const digits = normalizarTelefoneDigitos(limpo);
  return digits.length >= 8;
}

async function sha256Hex(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function gerarHashTelefone(telefoneRaw: string): Promise<string> {
  const digits = normalizarTelefoneDigitos(telefoneRaw);
  return sha256Hex(`stoneeasy-tel-v1:${digits}`);
}

export function lerPreferenciaLembrarAcesso(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(LEMBRAR_ACESSO_KEY) !== '0';
  } catch {
    return true;
  }
}

export function salvarPreferenciaLembrarAcesso(lembrar: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LEMBRAR_ACESSO_KEY, lembrar ? '1' : '0');
  } catch {
    // ignora falha de armazenamento local
  }
}

export function validarFormatoPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}

export function lerConfigPinLocal(uid: string): ConfigPinLocal | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = localStorage.getItem(`${PIN_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConfigPinLocal>;
    if (
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      typeof parsed.tamanho === 'number'
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        tamanho: parsed.tamanho,
        criadoEm: typeof parsed.criadoEm === 'string' ? parsed.criadoEm : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function salvarPinLocal(uid: string, pinRaw: string): Promise<void> {
  const pin = pinRaw.trim();
  if (!validarFormatoPin(pin)) {
    throw new Error('O PIN deve ter entre 4 e 6 números.');
  }
  const saltBytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(saltBytes);
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256Hex(`${uid}:${salt}:${pin}`);
  const cfg: ConfigPinLocal = {
    salt,
    hash,
    tamanho: pin.length,
    criadoEm: new Date().toISOString(),
  };
  localStorage.setItem(`${PIN_STORAGE_PREFIX}${uid}`, JSON.stringify(cfg));
  marcarPinDesbloqueadoNaSessao(uid);
}

export function removerPinLocal(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.removeItem(`${PIN_STORAGE_PREFIX}${uid}`);
    sessionStorage.removeItem(`${PIN_UNLOCK_SESSION_PREFIX}${uid}`);
  } catch {
    // ignora erro de armazenamento local
  }
}

export async function verificarPinLocal(
  uid: string,
  pinInformado: string
): Promise<boolean> {
  const cfg = lerConfigPinLocal(uid);
  if (!cfg) return false;
  const hash = await sha256Hex(`${uid}:${cfg.salt}:${pinInformado.trim()}`);
  return hash === cfg.hash;
}

export function pinEstaDesbloqueadoNaSessao(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return true;
  try {
    return sessionStorage.getItem(`${PIN_UNLOCK_SESSION_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function marcarPinDesbloqueadoNaSessao(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    sessionStorage.setItem(`${PIN_UNLOCK_SESSION_PREFIX}${uid}`, '1');
  } catch {
    // ignora
  }
}

export function bloquearPinNaSessao(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    sessionStorage.removeItem(`${PIN_UNLOCK_SESSION_PREFIX}${uid}`);
  } catch {
    // ignora
  }
}

export function detectarDispositivoMovel(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    window.matchMedia('(pointer: coarse)').matches
  );
}
