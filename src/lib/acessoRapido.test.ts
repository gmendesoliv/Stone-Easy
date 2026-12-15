import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatarTelefoneInput,
  gerarHashTelefone,
  normalizarTelefoneDigitos,
  pareceTelefoneLogin,
  validarFormatoPin,
  validarTelefoneBrasileiro,
} from './acessoRapido.ts';

test('normalizarTelefoneDigitos e validarTelefoneBrasileiro aceitam formatos variados', () => {
  assert.equal(normalizarTelefoneDigitos('(28) 99921-6790'), '28999216790');
  assert.equal(normalizarTelefoneDigitos('+55 28 99921-6790'), '28999216790');
  assert.equal(validarTelefoneBrasileiro('(28) 99921-6790'), true);
  assert.equal(validarTelefoneBrasileiro('12345'), false);
  assert.equal(formatarTelefoneInput('28999216790'), '(28) 99921-6790');
});

test('pareceTelefoneLogin distingue telefone de e-mail', () => {
  assert.equal(pareceTelefoneLogin('gabriel@empresa.com'), false);
  assert.equal(pareceTelefoneLogin('(28) 99921-6790'), true);
  assert.equal(pareceTelefoneLogin('28999216790'), true);
});

test('gerarHashTelefone gera SHA-256 determinístico independente de máscara', async () => {
  const h1 = await gerarHashTelefone('(28) 99921-6790');
  const h2 = await gerarHashTelefone('+55 28 999216790');
  assert.equal(h1.length, 64);
  assert.match(h1, /^[a-f0-9]{64}$/);
  assert.equal(h1, h2);
});

test('validarFormatoPin exige 4 a 6 dígitos numéricos', () => {
  assert.equal(validarFormatoPin('1234'), true);
  assert.equal(validarFormatoPin('123456'), true);
  assert.equal(validarFormatoPin('123'), false);
  assert.equal(validarFormatoPin('12ab'), false);
});
