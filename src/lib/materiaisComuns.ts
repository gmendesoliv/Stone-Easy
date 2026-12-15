import type { DescontoCm } from './calculo.ts';
import {
  formatarNomeMaterial,
  type Material,
  type MaterialTipo,
} from '../types/models.ts';

export type MaterialCatalogoItem = Omit<Material, 'id'>;

export const VERSAO_CATALOGO_UNIVERSAL = 2;

export function descontoPadraoPorTipo(tipo: MaterialTipo): DescontoCm {
  if (
    tipo === 'Lâmina' ||
    tipo === 'Quartzo' ||
    tipo === 'Nano' ||
    tipo === 'Glass'
  ) {
    return 0;
  }
  return 4;
}

const LISTA_BRUTA: MaterialCatalogoItem[] = [
  // Granitos (4 cm padrão)
  { tipo: 'Granito', nome: 'Preto São Gabriel', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Verde Ubatuba', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Verde Guatemala', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Preto Via Láctea', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Preto Absoluto', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Preto Indiano', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Branco Siena', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Branco Itaúnas', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Branco Dallas', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Branco Ceará', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Branco Fortaleza', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Branco Polar', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Cinza Andorinha', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Cinza Corumbá', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Cinza Castelo', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Cinza Ocre', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Amarelo Ornamental', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Amarelo Icaraí', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Amarelo Santa Cecília', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Café Imperial', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Marrom Tabaco', descPadraoCm: 4 },
  { tipo: 'Granito', nome: 'Vermelho Brasília', descPadraoCm: 4 },

  // Mármores (4 cm padrão)
  { tipo: 'Mármore', nome: 'Mármore Travertino Nacional', descPadraoCm: 4 },
  { tipo: 'Mármore', nome: 'Mármore Travertino Romano', descPadraoCm: 4 },
  { tipo: 'Mármore', nome: 'Mármore Branco Paraná', descPadraoCm: 4 },
  { tipo: 'Mármore', nome: 'Mármore Branco Piguês', descPadraoCm: 4 },
  { tipo: 'Mármore', nome: 'Mármore Branco Carrara', descPadraoCm: 4 },
  { tipo: 'Mármore', nome: 'Mármore Nero Marquina', descPadraoCm: 4 },
  { tipo: 'Mármore', nome: 'Mármore Bege Bahia', descPadraoCm: 4 },
  { tipo: 'Mármore', nome: 'Mármore Crema Marfil', descPadraoCm: 4 },

  // Quartzitos (4 cm padrão)
  { tipo: 'Quartzito', nome: 'Quartzito Taj Mahal', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Mont Blanc', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Perla Santana', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Bronzite', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Matarazzo', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Michelangelo', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Naica', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Cristallo', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Donatello', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Azzurra', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Dakar', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Ijen Blue', descPadraoCm: 4 },
  { tipo: 'Quartzito', nome: 'Quartzito Bianco Superiore', descPadraoCm: 4 },

  // Quartzos (0 cm sem desconto)
  { tipo: 'Quartzo', nome: 'Quartzo Branco Estelar', descPadraoCm: 0 },
  { tipo: 'Quartzo', nome: 'Quartzo Branco Prime', descPadraoCm: 0 },
  { tipo: 'Quartzo', nome: 'Quartzo Branco Absoluto', descPadraoCm: 0 },
  { tipo: 'Quartzo', nome: 'Quartzo Cinza Estelar', descPadraoCm: 0 },
  { tipo: 'Quartzo', nome: 'Quartzo Preto Estelar', descPadraoCm: 0 },
  { tipo: 'Quartzo', nome: 'Quartzo Calacatta', descPadraoCm: 0 },

  // Lâminas (0 cm sem desconto)
  { tipo: 'Lâmina', nome: 'Lâmina Calacatta Gold', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Statuario', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Nero Marquina', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Taj Mahal', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Branco Prime', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Travertino Navona', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Pietra Grey', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Laurent', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Mont Blanc', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Ônix Cristal', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Calacatta Viola', descPadraoCm: 0 },
  { tipo: 'Lâmina', nome: 'Lâmina Branco Neve', descPadraoCm: 0 },

  // Nano (0 cm sem desconto)
  { tipo: 'Nano', nome: 'Nanoglass Branco', descPadraoCm: 0 },
  { tipo: 'Nano', nome: 'Super Nano Branco', descPadraoCm: 0 },
  { tipo: 'Nano', nome: 'Nano Prime Branco', descPadraoCm: 0 },
  { tipo: 'Nano', nome: 'Nano Glass Cinza', descPadraoCm: 0 },
  { tipo: 'Nano', nome: 'Nano Glass Bege', descPadraoCm: 0 },
  { tipo: 'Nano', nome: 'Nano Glass Preto', descPadraoCm: 0 },
  { tipo: 'Nano', nome: 'Marmoglass Branco', descPadraoCm: 0 },
];

export const MATERIAIS_COMUNS_CATALOGO: MaterialCatalogoItem[] = LISTA_BRUTA.map(
  (m) => ({
    ...m,
    nome: formatarNomeMaterial(m.nome),
  })
);
