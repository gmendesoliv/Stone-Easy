import assert from 'node:assert/strict';
import test from 'node:test';
import {
  converterDevParaSharedUrl,
  extrairCodigoConvite,
  montarLinkConvite,
  normalizarUrlBase,
} from './tutorialConvite.ts';

test('converterDevParaSharedUrl converte URL privada ais-dev- para ais-pre-', () => {
  assert.equal(
    converterDevParaSharedUrl(
      'https://ais-dev-disquos2kyjbtdzworjsdy-373565018526.us-west2.run.app'
    ),
    'https://ais-pre-disquos2kyjbtdzworjsdy-373565018526.us-west2.run.app'
  );
  assert.equal(
    converterDevParaSharedUrl('https://stoneeasy.com.br'),
    'https://stoneeasy.com.br'
  );
});

test('normalizarUrlBase e montarLinkConvite produzem link válido e público', () => {
  assert.equal(
    normalizarUrlBase('https://ais-dev-abc-123.us-west2.run.app/outra-rota'),
    'https://ais-pre-abc-123.us-west2.run.app'
  );
  assert.equal(
    montarLinkConvite(
      'MSC-D-7K4M9P',
      'https://ais-dev-disquos2kyjbtdzworjsdy-373565018526.us-west2.run.app'
    ),
    'https://ais-pre-disquos2kyjbtdzworjsdy-373565018526.us-west2.run.app/?codigo=MSC-D-7K4M9P'
  );
});

test('extrairCodigoConvite extrai código de URL completa ou texto do WhatsApp', () => {
  assert.equal(
    extrairCodigoConvite(
      'https://ais-pre-disquos2kyjbtdzworjsdy-373565018526.us-west2.run.app/?codigo=msc-d-7k4m9p'
    ),
    'MSC-D-7K4M9P'
  );
  assert.equal(
    extrairCodigoConvite('Seu código é MSC-V-9988AB use no cadastro'),
    'MSC-V-9988AB'
  );
});
