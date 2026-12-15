import type { DescontoCm } from '../lib/calculo.ts';

export type PerfilUsuario = 'superadmin' | 'dono' | 'vendedor';

export interface Usuario {
  uid: string;
  perfil: PerfilUsuario;
  empresaId?: string;
  ativo: boolean;
  nome: string;
  email: string;
  telefone?: string;
  comissaoPct?: number;
  codigoConvite?: string;
  lgpdAceitoEm?: string;
  lgpdVersao?: string;
}

export interface Convite {
  email: string;
  empresaId: string;
  perfil: 'dono' | 'vendedor';
  criadoEm: string;
}

export interface CodigoConvite {
  codigo: string;
  empresaId: string;
  empresaNome: string;
  perfil: 'dono' | 'vendedor';
  ativo: boolean;
  usoUnico: boolean;
  usadoPorUid?: string | null;
  usadoPorEmail?: string | null;
  usadoEm?: string | null;
  criadoEm: string;
  criadoPorUid: string;
}

export type TipoVencimentoAssinatura =
  | 'mensal'
  | 'anual'
  | 'teste_gratis'
  | 'isento';

export type StatusAssinatura = 'teste' | 'ativo' | 'atrasado' | 'suspenso';

export interface AssinaturaEmpresa {
  tipoVencimento: TipoVencimentoAssinatura;
  diaVencimento: number;
  valorMensalCent: number;
  periodoTesteDias: number;
  testeExpiraEm: string;
  proximoVencimento: string;
  cobrancaWhatsapp: string;
  cobrancaEmail: string;
  pixRecebimento?: string;
  status: StatusAssinatura;
  ultimoEnvioEm?: string;
  ultimoPagamentoEm?: string;
  observacao?: string;
}

export type ModeloRomaneio = 'modelo_01' | 'modelo_02' | 'modelo_03';

export const MODELOS_ROMANEIO: {
  id: ModeloRomaneio;
  label: string;
  descricao: string;
}[] = [
  {
    id: 'modelo_01',
    label: 'Modelo 01',
    descricao: 'Romaneio padrão atual StoneEasy',
  },
  {
    id: 'modelo_02',
    label: 'Modelo 02',
    descricao: 'Layout alternativo compacto',
  },
  {
    id: 'modelo_03',
    label: 'Modelo 03',
    descricao: 'Romaneio paisagem completo (A4 horizontal)',
  },
];

export interface Empresa {
  id: string;
  nome: string;
  razaoSocial: string;
  cnpj: string;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string;
  fone: string;
  ie: string;
  email: string;
  logo?: string;
  mostrarLogo: boolean;
  logoAlturaCm: number;
  pixChave?: string;
  pixNome?: string;
  catalogoUniversalVersao?: number;
  modeloRomaneio?: ModeloRomaneio;
  assinatura?: AssinaturaEmpresa;
  criadoEm: string;
}

export interface NumeracaoConfig {
  ultimo: number;
}

export interface Cliente {
  id: string;
  nome: string;
  cnpj: string;
  ie: string;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string;
  fone: string;
  contato: string;
  contato2?: string;
  email: string;
}

export type MaterialTipo =
  | 'Granito'
  | 'Lâmina'
  | 'Quartzo'
  | 'Quartzito'
  | 'Glass'
  | 'Nano'
  | 'Mármore';

export const MATERIAL_TIPOS: MaterialTipo[] = [
  'Granito',
  'Lâmina',
  'Quartzo',
  'Quartzito',
  'Nano',
  'Glass',
  'Mármore',
];

export function normalizarTipoMaterial(valor?: string): MaterialTipo {
  const limpo = (valor || '').trim().toLowerCase();
  switch (limpo) {
    case 'lâmina':
    case 'lamina':
      return 'Lâmina';
    case 'quartzo':
      return 'Quartzo';
    case 'quartzito':
      return 'Quartzito';
    case 'glass':
      return 'Glass';
    case 'nano':
    case 'nanoglass':
    case 'super nano':
    case 'marmoglass':
      return 'Nano';
    case 'mármore':
    case 'marmore':
      return 'Mármore';
    case 'granito':
    default:
      return 'Granito';
  }
}

export const ACABAMENTOS_MATERIAL = [
  'Polido',
  'Escovado',
  'Bruto',
  'Flameado',
  'Levigado',
  'Bi-polido',
] as const;

export function normalizarAcabamentoMaterial(valor?: string): string {
  const limpo = (valor || '').trim().toLowerCase();
  switch (limpo) {
    case '':
    case 'polido':
      return 'Polido';
    case 'escovado':
      return 'Escovado';
    case 'bruto':
      return 'Bruto';
    case 'flameado':
      return 'Flameado';
    case 'levigado':
      return 'Levigado';
    case 'bi-polido':
    case 'bipolido':
    case 'bi polido':
      return 'Bi-polido';
    default: {
      const original = (valor || '').trim();
      return original.charAt(0).toUpperCase() + original.slice(1);
    }
  }
}

const CONECTORES_NORMA_CULTA = new Set([
  'a',
  'as',
  'com',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'na',
  'nas',
  'no',
  'nos',
  'o',
  'os',
  'para',
  'por',
]);

const ROMANOS_MAIUSCULOS = new Set([
  'ii',
  'iii',
  'iv',
  'vi',
  'vii',
  'viii',
  'ix',
  'xi',
  'xii',
]);

function capitalizarPalavraComposta(
  palavra: string,
  ehPrimeiraGlobal: boolean
): string {
  return palavra
    .split('-')
    .map((parteHifen, hIdx) =>
      parteHifen
        .split("'")
        .map((parte, aIdx) => {
          const lower = parte.toLowerCase();
          if (!lower) return '';
          if (ROMANOS_MAIUSCULOS.has(lower)) {
            return lower.toUpperCase();
          }
          if (
            (!ehPrimeiraGlobal || hIdx > 0 || aIdx > 0) &&
            CONECTORES_NORMA_CULTA.has(lower)
          ) {
            return lower;
          }
          return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join("'")
    )
    .join('-');
}

export function formatarNomeMaterial(valor?: string): string {
  const limpo = (valor || '').trim().replace(/\s+/g, ' ');
  if (!limpo) return '';

  return limpo
    .split(' ')
    .map((palavra, idx) => capitalizarPalavraComposta(palavra, idx === 0))
    .join(' ');
}

export function formatarNomeProprio(valor?: string): string {
  const limpo = (valor || '').trim().replace(/\s+/g, ' ');
  if (!limpo) return '';

  return limpo
    .split(' ')
    .map((palavra, idx) => capitalizarPalavraComposta(palavra, idx === 0))
    .join(' ');
}

export interface Material {
  id: string;
  tipo: MaterialTipo;
  nome: string;
  precoM2?: number;
  descPadraoCm: DescontoCm;
}

export interface LoteEstoque {
  id: string;
  bloco: string;
  nft?: string;
  material: string;
  tipo: MaterialTipo;
  acabamento: string;
  esp: number;
  largura: number;
  altura: number;
  descCm: DescontoCm;
  qtdInicial: number;
  qtdDisponivel: number;
  dataEntrada: string;
  observacao?: string;
  criadoEm: string;
}

export type TipoMidiaEstoque = 'foto' | 'video';
export type OrigemMidiaEstoque = 'upload' | 'storage' | 'link';

export interface MidiaEstoque {
  id: string;
  loteId: string;
  bloco: string;
  material: string;
  tipo: TipoMidiaEstoque;
  origem: OrigemMidiaEstoque;
  url: string;
  miniatura?: string;
  titulo?: string;
  storagePath?: string;
  criadoEm: string;
  criadoPorUid: string;
}

export interface PedidoClienteSnapshot {
  id?: string;
  nome: string;
  cnpj: string;
  ie: string;
  endereco: string;
  cidade: string;
  uf: string;
  cep: string;
  fone: string;
  contato: string;
  contato2?: string;
  email: string;
}

export interface PedidoItem {
  qtd: number;
  material: string;
  tipo: string;
  acabamento?: string;
  esp: number;
  largura: number;
  altura: number;
  descCm: DescontoCm;
  precoM2: number;
  loteId?: string;
  bloco?: string;
  nft?: string;
  apontarTrinca?: boolean;
  trincaDesenho?: string;
  trincaObs?: string;
}

export interface PedidoExtras {
  desconto: number;
  ipi: number;
  seguro: number;
  frete: number;
  outros: number;
}

export const DOCS_FINANCEIRO = [
  'Boleto',
  'Dinheiro',
  'PIX',
  'Cheque',
  'Cartão',
  'Duplicata',
  'Transferência',
  'Permuta',
] as const;

export type DocFinanceiro = (typeof DOCS_FINANCEIRO)[number];

export interface PedidoFinanceiroParcela {
  doc: string;
  numero: string;
  dias: number;
  vencimento: string;
  valorCent: number;
}

export interface PedidoTotais {
  qtd: number;
  m2BrutoCent: number;
  m2LiqCent: number;
  subtotal?: number;
  total: number;
}

export type PedidoStatus = 'emitido' | 'cancelado';

export interface Pedido {
  id: string;
  numero: number | null;
  vendedorUid: string;
  vendedorNome: string;
  emissao: string;
  saida: string;
  hora: string;
  bloco?: string;
  nft?: string;
  cliente: PedidoClienteSnapshot;
  itens: PedidoItem[];
  extras: PedidoExtras;
  financeiro: PedidoFinanceiroParcela[];
  pixChave?: string;
  pixNome?: string;
  motorista: string;
  placa: string;
  obs: string;
  totais: PedidoTotais;
  comissaoPct?: number;
  comissaoCent?: number;
  modeloRomaneio?: ModeloRomaneio;
  status: PedidoStatus;
  criadoEm: string;
}

export interface Carregamento {
  id: string;
  data: string;
  hora: string;
  clienteNome: string;
  clienteId?: string;
  material: string;
  qtdChapas: number;
  bloco?: string;
  nft?: string;
  motorista?: string;
  placa?: string;
  observacao?: string;
  fotoMaterial?: string;
  fotoPlaca?: string;
  criadoPorUid: string;
  criadoPorNome: string;
  criadoEm: string;
}

