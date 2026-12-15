import test from 'node:test';
import assert from 'node:assert/strict';
import {
  avancarProximoCiclo,
  avaliarAssinatura,
  calcularProximoVencimentoMensal,
  gerarMensagemCobranca,
  somarDiasIso,
} from './assinatura.ts';
import type { Empresa } from '../types/models.ts';

function empresaBase(): Empresa {
  return {
    id: 'msc-granitos-1234',
    nome: 'MSC Granitos',
    razaoSocial: 'MSC Granitos Ltda',
    cnpj: '12345678000199',
    endereco: 'Rua Principal, 100',
    cidade: 'Cachoeiro de Itapemirim',
    uf: 'ES',
    cep: '29300-000',
    fone: '(28) 99999-1234',
    ie: '',
    email: 'financeiro@mscgranitos.com.br',
    mostrarLogo: true,
    logoAlturaCm: 2.5,
    criadoEm: '2026-01-01T00:00:00.000Z',
  };
}

test('avaliarAssinatura informa dias restantes do período de teste', () => {
  const emp: Empresa = {
    ...empresaBase(),
    assinatura: {
      tipoVencimento: 'mensal',
      diaVencimento: 10,
      valorMensalCent: 19900,
      periodoTesteDias: 15,
      testeExpiraEm: '2026-04-20',
      proximoVencimento: '2026-05-10',
      cobrancaWhatsapp: '(28) 99999-1234',
      cobrancaEmail: 'financeiro@mscgranitos.com.br',
      status: 'teste',
    },
  };

  const avalInfo = avaliarAssinatura(emp, '2026-04-10');
  assert.equal(avalInfo.situacao, 'teste_ativo');
  assert.equal(avalInfo.nivelAviso, 'info');
  assert.match(avalInfo.avisoTelaTitulo || '', /20\/04\/2026/);
  assert.match(avalInfo.avisoTelaTitulo || '', /10 dias/);

  const avalAlerta = avaliarAssinatura(emp, '2026-04-18');
  assert.equal(avalAlerta.situacao, 'teste_vencendo');
  assert.equal(avalAlerta.nivelAviso, 'alerta');

  const avalExp = avaliarAssinatura(emp, '2026-04-22');
  assert.equal(avalExp.situacao, 'teste_expirado');
  assert.equal(avalExp.nivelAviso, 'critico');
});

test('calcularProximoVencimentoMensal e avancarProximoCiclo respeitam fim de mês', () => {
  assert.equal(calcularProximoVencimentoMensal(31, '2026-02-10'), '2026-02-28');
  assert.equal(calcularProximoVencimentoMensal(10, '2026-02-15'), '2026-03-10');

  const prox = avancarProximoCiclo(
    {
      tipoVencimento: 'mensal',
      diaVencimento: 31,
      proximoVencimento: '2026-01-31',
    },
    '2026-01-31'
  );
  assert.equal(prox, '2026-02-28');
  assert.equal(somarDiasIso('2026-04-01', 15), '2026-04-16');
});

test('gerarMensagemCobranca gera links de WhatsApp e E-mail com dados da empresa', () => {
  const emp: Empresa = {
    ...empresaBase(),
    assinatura: {
      tipoVencimento: 'mensal',
      diaVencimento: 10,
      valorMensalCent: 25000,
      periodoTesteDias: 0,
      testeExpiraEm: '',
      proximoVencimento: '2026-04-10',
      cobrancaWhatsapp: '(28) 99988-7766',
      cobrancaEmail: 'cobranca@mscgranitos.com.br',
      pixRecebimento: 'pix@stoneeasy.com.br',
      status: 'ativo',
    },
  };

  const cob = gerarMensagemCobranca(emp, '2026-04-10');
  assert.equal(cob.telefoneWa, '5528999887766');
  assert.equal(cob.emailDestino, 'cobranca@mscgranitos.com.br');
  assert.ok(cob.whatsappUrl.startsWith('https://wa.me/5528999887766?text='));
  assert.ok(cob.mailtoUrl.startsWith('mailto:cobranca@mscgranitos.com.br?'));
  assert.match(cob.texto, /MSC Granitos/);
  assert.match(cob.texto, /250,00/);
  assert.match(cob.texto, /pix@stoneeasy\.com\.br/);
});
