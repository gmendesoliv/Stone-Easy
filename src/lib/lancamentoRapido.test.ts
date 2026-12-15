import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analisarListaRapidaMateriais,
  buscarMateriaisSugestoes,
} from './lancamentoRapido.ts';
import type { Material } from '../types/models.ts';

const MATERIAIS_MOCK: Material[] = [
  { id: '1', tipo: 'Granito', nome: 'Verde Ubatuba', descPadraoCm: 3 },
  { id: '2', tipo: 'Granito', nome: 'Verde Guatemala', descPadraoCm: 3 },
  { id: '3', tipo: 'Granito', nome: 'Preto São Gabriel', descPadraoCm: 3 },
  { id: '4', tipo: 'Quartzo', nome: 'Branco Estelar', descPadraoCm: 0 },
];

test('analisarListaRapidaMateriais analisa lista estilo WhatsApp', () => {
  const res = analisarListaRapidaMateriais(
    '01 verde, 03 preto, 05 verde guatemala',
    MATERIAIS_MOCK
  );

  assert.equal(res.length, 3);

  assert.equal(res[0].qtd, 1);
  assert.equal(res[0].materialNome, 'Verde');
  assert.equal(res[0].materialMatch, null);
  assert.equal(res[0].sugestoes.length, 2);

  assert.equal(res[1].qtd, 3);
  assert.equal(res[1].materialNome, 'Preto São Gabriel');
  assert.equal(res[1].materialMatch?.id, '3');

  assert.equal(res[2].qtd, 5);
  assert.equal(res[2].materialNome, 'Verde Guatemala');
  assert.equal(res[2].materialMatch?.id, '2');
});

test('analisarListaRapidaMateriais aceita formatos variados e sem acento', () => {
  const res = analisarListaRapidaMateriais(
    '2x branco estelar\nsao gabriel 4\n6 chapas de verde ubatuba',
    MATERIAIS_MOCK
  );

  assert.equal(res.length, 3);
  assert.deepEqual(
    res.map((r) => [r.qtd, r.materialNome]),
    [
      [2, 'Branco Estelar'],
      [4, 'Preto São Gabriel'],
      [6, 'Verde Ubatuba'],
    ]
  );
});

test('buscarMateriaisSugestoes ignora acentos', () => {
  const res = buscarMateriaisSugestoes('sao gabriel', MATERIAIS_MOCK);
  assert.equal(res.length, 1);
  assert.equal(res[0].nome, 'Preto São Gabriel');
});
