export const DESCONTOS_CM = [0, 3, 4, 5] as const;

export type DescontoCm = (typeof DESCONTOS_CM)[number];

export const descCmValido = (v: unknown): boolean =>
  DESCONTOS_CM.includes(Number(v) as DescontoCm);

export const opcoesDescCm = (sel: number = 0): string =>
  DESCONTOS_CM.map(
    (d) =>
      `<option value="${d}" ${Number(sel) === d ? 'selected' : ''}>${
        d === 0 ? 'sem desconto' : d + ' cm'
      }</option>`
  ).join('');

export const DESCONTO_CM_OPCOES = DESCONTOS_CM.map((d) => ({
  value: d,
  label: d === 0 ? 'sem desconto' : `${d} cm`,
}));

const mm = (m: number | string): number => Math.round(Number(m) * 1000);

export interface ItemCalculoInput {
  qtd: number;
  largura: number;
  altura: number;
  descCm: number;
  precoM2: number;
}

export interface ItemCalculoResultado {
  qtd: number;
  brutoL: number;
  brutoH: number;
  liqL: number;
  liqH: number;
  m2ChapaCent: number;
  m2LiqCent: number;
  m2BrutoMM2: number;
  precoCent: number;
  totalCent: number;
}

export interface ExtrasCentavos {
  desconto?: number;
  ipi?: number;
  seguro?: number;
  frete?: number;
  outros?: number;
}

export interface PedidoCalculoResultado {
  linhas: ItemCalculoResultado[];
  qtd: number;
  m2BrutoCent: number;
  m2LiqCent: number;
  subtotal: number;
  total: number;
}

export function calcularItem({
  qtd,
  largura,
  altura,
  descCm,
  precoM2,
}: ItemCalculoInput): ItemCalculoResultado {
  const q = Math.round(Number(qtd)) || 0;
  const brutoL = mm(largura);
  const brutoH = mm(altura);
  const d = Number(descCm) || 0;
  const liqL = brutoL - d * 10;
  const liqH = brutoH - d * 10;
  const m2ChapaCent = Math.round((liqL * liqH) / 10000);
  const m2LiqCent = q * m2ChapaCent;
  const m2BrutoMM2 = q * brutoL * brutoH;
  const precoCent = Math.round(Number(precoM2) * 100);
  const totalCent = Math.round((m2LiqCent * precoCent) / 100);
  return {
    qtd: q,
    brutoL,
    brutoH,
    liqL,
    liqH,
    m2ChapaCent,
    m2LiqCent,
    m2BrutoMM2,
    precoCent,
    totalCent,
  };
}

export function calcularPedido(
  itens: ItemCalculoInput[],
  extras: ExtrasCentavos = {}
): PedidoCalculoResultado {
  const linhas = itens.map(calcularItem);
  const qtd = linhas.reduce((s, l) => s + l.qtd, 0);
  const m2BrutoCent = Math.round(
    linhas.reduce((s, l) => s + l.m2BrutoMM2, 0) / 10000
  );
  const m2LiqCent = linhas.reduce((s, l) => s + l.m2LiqCent, 0);
  const subtotal = linhas.reduce((s, l) => s + l.totalCent, 0);
  const ex = (k: keyof ExtrasCentavos) => Math.round(Number(extras[k]) || 0);
  const total =
    subtotal -
    ex('desconto') +
    ex('ipi') +
    ex('seguro') +
    ex('frete') +
    ex('outros');
  return { linhas, qtd, m2BrutoCent, m2LiqCent, subtotal, total };
}

export const fmtMM = (n: number): string =>
  (n / 1000).toFixed(3).replace('.', ',');

export const fmtCent = (c: number): string =>
  (c / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const fmtMts3 = (qtd: number, liqL: number, liqH: number): string =>
  ((qtd * liqL * liqH) / 1_000_000).toFixed(3).replace('.', ',');

export const calcularComissaoCent = (
  totalCent: number,
  comissaoPct: number
): number => Math.round((totalCent * comissaoPct) / 100);

export function parseMedidaInput(valor: string): number {
  const bruto = (valor || '').trim().replace(/\s+/g, '');
  if (!bruto) return 0;

  if (bruto.includes(',') || bruto.includes('.')) {
    const normalizado = bruto.replace(',', '.');
    const partes = normalizado.split('.');
    const textoNum =
      partes.length > 2
        ? `${partes[0]}.${partes.slice(1).join('')}`
        : normalizado;
    const n = Number(textoNum);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  const digitos = bruto.replace(/\D/g, '');
  if (!digitos) return 0;
  if (digitos.length === 1) return Number(digitos);
  if (digitos.length <= 3) return Number(digitos) / 100;
  return Number(digitos) / Math.pow(10, digitos.length - 1);
}

export function formatarMedidaInput(metros: number | undefined): string {
  if (metros === undefined || Number.isNaN(metros) || metros <= 0) return '';
  const mmVal = Math.round(Number(metros) * 1000);
  if (mmVal <= 0) return '';
  const decimais = mmVal % 10 === 0 ? 2 : 3;
  return (mmVal / 1000).toFixed(decimais).replace('.', ',');
}
