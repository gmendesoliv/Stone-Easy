import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESCONTOS_CM,
  calcularComissaoCent,
  calcularItem,
  calcularPedido,
  descCmValido,
  fmtCent,
  fmtMM,
  fmtMts3,
  formatarMedidaInput,
  parseMedidaInput,
} from './calculo.ts';

test('Caso 1: 20 chapas de 3,080 x 2,040, desconto 3 cm, R$ 21,00/m²', () => {
  const res = calcularPedido([
    { qtd: 20, largura: 3.08, altura: 2.04, descCm: 3, precoM2: 21 },
  ]);

  assert.equal(res.linhas[0].liqL, 3050);
  assert.equal(res.linhas[0].liqH, 2010);
  assert.equal(res.m2LiqCent, 12260);
  assert.equal(res.m2BrutoCent, 12566);
  assert.equal(res.total, 257460);
  assert.equal(fmtCent(res.m2LiqCent), '122,60');
  assert.equal(fmtCent(res.m2BrutoCent), '125,66');
  assert.equal(fmtCent(res.total), '2.574,60');
});

test('Caso 2: Mesmo pedido com extras { desconto: 1000, frete: 5000 }', () => {
  const res = calcularPedido(
    [{ qtd: 20, largura: 3.08, altura: 2.04, descCm: 3, precoM2: 21 }],
    { desconto: 1000, frete: 5000 }
  );

  assert.equal(res.subtotal, 257460);
  assert.equal(res.total, 261460);
});

test('Caso 3: Modelo 4465 (5 chapas 3,000 x 2,020, desc 3 cm, R$ 21,00/m²)', () => {
  const res = calcularPedido([
    { qtd: 5, largura: 3.0, altura: 2.02, descCm: 3, precoM2: 21 },
  ]);

  assert.equal(res.total, 62055);
  assert.equal(res.m2LiqCent, 2955);
  assert.equal(res.m2BrutoCent, 3030);
  assert.equal(fmtCent(res.m2LiqCent), '29,55');
  assert.equal(fmtCent(res.m2BrutoCent), '30,30');
  assert.equal(
    fmtMts3(res.linhas[0].qtd, res.linhas[0].liqL, res.linhas[0].liqH),
    '29,552'
  );
});

test('Caso 4: Descontos [0, 3, 4, 5] na chapa 3,000 x 2,000', () => {
  for (const d of DESCONTOS_CM) {
    assert.equal(descCmValido(d), true);
    const linha = calcularItem({
      qtd: 1,
      largura: 3.0,
      altura: 2.0,
      descCm: d,
      precoM2: 100,
    });
    assert.equal(linha.liqL, 3000 - d * 10);
    assert.equal(linha.liqH, 2000 - d * 10);
  }
  assert.equal(fmtMM(2950), '2,950');
  assert.equal(fmtMM(1950), '1,950');
  assert.equal(descCmValido(2), false);
  assert.equal(descCmValido(6), false);
});

test('Comissão sobre total com extras', () => {
  assert.equal(calcularComissaoCent(261460, 5), 13073);
});

test('parseMedidaInput e formatarMedidaInput entendem medidas sem vírgula', () => {
  assert.equal(parseMedidaInput('299'), 2.99);
  assert.equal(parseMedidaInput('185'), 1.85);
  assert.equal(parseMedidaInput('3085'), 3.085);
  assert.equal(parseMedidaInput('3'), 3);
  assert.equal(parseMedidaInput('85'), 0.85);
  assert.equal(parseMedidaInput('2,99'), 2.99);
  assert.equal(parseMedidaInput('2.99'), 2.99);
  assert.equal(formatarMedidaInput(2.99), '2,99');
  assert.equal(formatarMedidaInput(3), '3,00');
  assert.equal(formatarMedidaInput(3.085), '3,085');
});
