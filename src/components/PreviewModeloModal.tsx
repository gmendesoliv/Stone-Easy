import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, X } from 'lucide-react';
import { calcularItem, calcularPedido, fmtCent } from '../lib/calculo.ts';
import { formatarCNPJ } from '../lib/cnpj.ts';
import { gerarPDF } from '../lib/pdf.ts';
import {
  MODELOS_ROMANEIO,
  formatarNomeMaterial,
  type Empresa,
  type ModeloRomaneio,
  type Pedido,
} from '../types/models.ts';

function criarPedidoExemplo(
  empresa: Empresa | null,
  pedidoParcial?: Partial<Pedido> | null
): Pedido {
  const itensBase =
    pedidoParcial?.itens && pedidoParcial.itens.length > 0
      ? pedidoParcial.itens
      : [
          {
            qtd: 2,
            material: 'Verde Perola',
            tipo: 'Granito',
            acabamento: 'Escovado',
            esp: 2,
            largura: 2.95,
            altura: 2.0,
            descCm: 4 as const,
            precoM2: 70,
            bloco: '5204',
          },
          {
            qtd: 3,
            material: 'Preto São Gabriel',
            tipo: 'Granito',
            acabamento: 'Polido',
            esp: 2,
            largura: 3.15,
            altura: 2.08,
            descCm: 4 as const,
            precoM2: 150,
            bloco: '5295',
          },
        ];

  const extras = pedidoParcial?.extras ?? {
    desconto: 0,
    ipi: 0,
    seguro: 0,
    frete: 0,
    outros: 0,
  };
  const calc = calcularPedido(itensBase, extras);

  return {
    id: pedidoParcial?.id || 'preview',
    numero: pedidoParcial?.numero ?? 856,
    vendedorUid: pedidoParcial?.vendedorUid || 'preview',
    vendedorNome: pedidoParcial?.vendedorNome || 'Gabriel Mendes',
    emissao: pedidoParcial?.emissao || new Date().toISOString().slice(0, 10),
    saida: pedidoParcial?.saida || new Date().toISOString().slice(0, 10),
    hora: pedidoParcial?.hora || '14:30',
    bloco: pedidoParcial?.bloco || '5204',
    nft: pedidoParcial?.nft || '1042',
    cliente: pedidoParcial?.cliente?.nome
      ? pedidoParcial.cliente
      : {
          nome: 'Requinte Marmoraria Ltda',
          cnpj: '56964143000178',
          ie: '123.456.789',
          endereco: 'Rua Luiz Vendramini, 170',
          cidade: 'Pindamonhangaba',
          uf: 'SP',
          cep: '12444-450',
          fone: '(28) 99921-6790',
          contato: 'João e Felipe',
          contato2: '',
          email: 'contato@requinte.com.br',
        },
    itens: itensBase,
    extras,
    financeiro:
      pedidoParcial?.financeiro && pedidoParcial.financeiro.length > 0
        ? pedidoParcial.financeiro
        : [
            {
              doc: 'Boleto',
              numero: '0856-1',
              dias: 30,
              vencimento: new Date(Date.now() + 30 * 86400000)
                .toISOString()
                .slice(0, 10),
              valorCent: calc.total,
            },
          ],
    pixChave: pedidoParcial?.pixChave || empresa?.pixChave || '43.091.981/0001-32',
    pixNome: pedidoParcial?.pixNome || empresa?.pixNome || empresa?.nome || 'StoneEasy',
    motorista: pedidoParcial?.motorista || 'Carlos',
    placa: pedidoParcial?.placa || 'ABC-1D23',
    obs: pedidoParcial?.obs || 'Valores de materiais FOB indústria. Frete não incluso.',
    totais: pedidoParcial?.totais || {
      qtd: calc.qtd,
      m2BrutoCent: calc.m2BrutoCent,
      m2LiqCent: calc.m2LiqCent,
      subtotal: calc.subtotal,
      total: calc.total,
    },
    status: pedidoParcial?.status || 'emitido',
    criadoEm: pedidoParcial?.criadoEm || new Date().toISOString(),
  };
}

function fmtDataSimples(iso: string): string {
  const [y, m, d] = (iso || '').split('-');
  if (!y || !m || !d) return iso || '—';
  return `${d}/${m}/${y}`;
}

export function PreviewModeloModal({
  aberto,
  modeloInicial,
  empresa,
  pedido,
  onSelecionarModelo,
  onFechar,
}: {
  aberto: boolean;
  modeloInicial: ModeloRomaneio;
  empresa: Empresa | null;
  pedido?: Partial<Pedido> | null;
  onSelecionarModelo?: (modelo: ModeloRomaneio) => void;
  onFechar: () => void;
}) {
  const [modeloAtivo, setModeloAtivo] = useState<ModeloRomaneio>(modeloInicial);
  const [baixandoPdf, setBaixandoPdf] = useState(false);

  useEffect(() => {
    if (aberto) {
      setModeloAtivo(modeloInicial);
    }
  }, [aberto, modeloInicial]);

  const pedidoPreview = useMemo(
    () => criarPedidoExemplo(empresa, pedido),
    [empresa, pedido]
  );

  if (!aberto) return null;

  const nomeEmpresa = (empresa?.nome || 'StoneEasy').trim();
  const razaoEmpresa = (empresa?.razaoSocial || nomeEmpresa).trim();
  const numeroTxt =
    pedidoPreview.numero != null
      ? String(pedidoPreview.numero).padStart(4, '0')
      : '0001';
  const temLogo = Boolean(empresa?.mostrarLogo !== false && empresa?.logo);

  const handleBaixarExemplo = async () => {
    setBaixandoPdf(true);
    try {
      await gerarPDF(
        pedidoPreview,
        pedidoPreview.totais,
        empresa,
        'baixar',
        modeloAtivo
      );
    } finally {
      setBaixandoPdf(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs sm:p-6"
      onClick={onFechar}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-[#1E7B4A]" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Pré-visualização do Romaneio
              </h2>
              <p className="text-[11px] text-slate-500">
                Compare os modelos antes de gerar ou salvar sua preferência.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
              {MODELOS_ROMANEIO.map((m) => {
                const ativo = modeloAtivo === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setModeloAtivo(m.id)}
                    className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      ativo
                        ? 'bg-[#1E7B4A] text-white shadow-sm'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            {onSelecionarModelo && (
              <button
                type="button"
                onClick={() => {
                  onSelecionarModelo(modeloAtivo);
                  onFechar();
                }}
                className="min-h-[36px] rounded-lg bg-[#1E7B4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#17633b] whitespace-nowrap"
              >
                Usar {MODELOS_ROMANEIO.find((m) => m.id === modeloAtivo)?.label}
              </button>
            )}

            <button
              type="button"
              disabled={baixandoPdf}
              onClick={handleBaixarExemplo}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {baixandoPdf ? 'Gerando...' : 'Abrir PDF'}
            </button>

            <button
              type="button"
              onClick={onFechar}
              aria-label="Fechar pré-visualização"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-3 sm:p-6">
          {modeloAtivo === 'modelo_01' && (
            <div className="mx-auto max-w-[680px] rounded-md border border-slate-300 bg-white p-4 text-[10px] text-slate-900 shadow-md sm:p-6">
              <div className="text-center">
                <p className="text-sm font-bold">{nomeEmpresa}</p>
                <p className="text-[9px] text-slate-600">
                  {razaoEmpresa}
                  {empresa?.cnpj ? ` · CNPJ: ${formatarCNPJ(empresa.cnpj)}` : ''}
                </p>
              </div>

              <div className="mt-2 grid grid-cols-12 border border-slate-400">
                <div className="col-span-4 flex items-center justify-center border-r border-slate-400 p-2">
                  {temLogo && empresa?.logo ? (
                    <img
                      src={empresa.logo}
                      alt={nomeEmpresa}
                      className="max-h-12 object-contain"
                    />
                  ) : (
                    <span className="text-xs font-bold text-slate-500">
                      {nomeEmpresa}
                    </span>
                  )}
                </div>
                <div className="col-span-8 p-2">
                  <p className="text-xs font-bold">PEDIDO Nº {numeroTxt}</p>
                  <p className="text-[9px] text-slate-600">
                    Vendedor: {pedidoPreview.vendedorNome}
                  </p>
                  <p className="text-[9px] text-slate-600">
                    Emissão: {fmtDataSimples(pedidoPreview.emissao)} · Saída:{' '}
                    {fmtDataSimples(pedidoPreview.saida)}
                  </p>
                  <div className="mt-1.5 grid grid-cols-2 border-t border-slate-300 pt-1 text-[9px]">
                    <span>
                      <strong>Bloco:</strong> {pedidoPreview.bloco || '—'}
                    </span>
                    <span>
                      <strong>NFT:</strong> {pedidoPreview.nft || '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-4 border border-slate-400 text-[9px]">
                <div className="border-b border-r border-slate-300 bg-slate-50 px-1.5 py-1 font-bold">
                  Cliente:
                </div>
                <div className="col-span-3 border-b border-slate-300 px-1.5 py-1">
                  {pedidoPreview.cliente.nome}
                </div>
                <div className="border-r border-slate-300 bg-slate-50 px-1.5 py-1 font-bold">
                  CNPJ/CPF:
                </div>
                <div className="border-r border-slate-300 px-1.5 py-1">
                  {pedidoPreview.cliente.cnpj
                    ? formatarCNPJ(pedidoPreview.cliente.cnpj)
                    : '—'}
                </div>
                <div className="border-r border-slate-300 bg-slate-50 px-1.5 py-1 font-bold">
                  Cidade/UF:
                </div>
                <div className="px-1.5 py-1">
                  {pedidoPreview.cliente.cidade}/{pedidoPreview.cliente.uf}
                </div>
              </div>

              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-[9px]">
                  <thead>
                    <tr className="bg-[#1E7B4A] text-white">
                      <th className="border border-slate-400 px-1 py-1">PCs</th>
                      <th className="border border-slate-400 px-1 py-1 text-left">
                        MATERIAL
                      </th>
                      <th className="border border-slate-400 px-1 py-1">TIPO</th>
                      <th className="border border-slate-400 px-1 py-1">
                        MED.BR.
                      </th>
                      <th className="border border-slate-400 px-1 py-1">
                        MED.LIQ.
                      </th>
                      <th className="border border-slate-400 px-1 py-1 text-right">
                        TOTAL
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pedidoPreview.itens.slice(0, 4).map((it, idx) => {
                      const r = calcularItem(it);
                      return (
                        <tr key={idx}>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono">
                            {String(r.qtd).padStart(3, '0')}
                          </td>
                          <td className="border border-slate-300 px-1 py-1">
                            {formatarNomeMaterial(it.material)}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center">
                            {it.acabamento || it.tipo}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono">
                            {r.brutoL.toFixed(2)} x {r.brutoH.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono">
                            {r.liqL.toFixed(2)} x {r.liqH.toFixed(2)}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-right font-mono font-semibold">
                            {fmtCent(r.totalCent)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-2 grid grid-cols-12 gap-2">
                <div className="col-span-7 rounded border border-emerald-200 bg-emerald-50 p-1.5 text-[9px] text-emerald-950">
                  <strong>PAGAMENTO VIA PIX:</strong> {pedidoPreview.pixChave}
                </div>
                <div className="col-span-5 text-right text-[10px] font-bold text-[#1E7B4A]">
                  Total: R$ {fmtCent(pedidoPreview.totais.total)}
                </div>
              </div>

              <div className="mt-3 border-t border-slate-300 pt-2 text-[9px] text-slate-600">
                Confirmação do Orçamento / Pedido · Assinatura e Motorista
              </div>
            </div>
          )}

          {modeloAtivo === 'modelo_02' && (
            <div className="mx-auto max-w-[680px] rounded-md border border-slate-300 bg-white p-4 text-[10px] text-slate-900 shadow-md sm:p-6">
              <div className="grid grid-cols-12 border border-slate-700">
                <div className="col-span-3 flex items-center justify-center p-2">
                  {temLogo && empresa?.logo ? (
                    <img
                      src={empresa.logo}
                      alt={nomeEmpresa}
                      className="max-h-11 object-contain"
                    />
                  ) : (
                    <span className="text-xs font-bold text-slate-700">
                      {nomeEmpresa}
                    </span>
                  )}
                </div>
                <div className="col-span-5 p-2">
                  <p className="text-xs font-bold text-slate-900">
                    {nomeEmpresa}
                  </p>
                  <p className="text-[9px] text-slate-600">
                    {razaoEmpresa}
                    {empresa?.cnpj ? ` · CNPJ ${formatarCNPJ(empresa.cnpj)}` : ''}
                  </p>
                </div>
                <div className="col-span-4 border-l border-slate-700">
                  <div className="bg-slate-900 px-2 py-1 text-center text-[9px] font-bold text-white">
                    ROMANEIO Nº {numeroTxt}
                  </div>
                  <div className="space-y-0.5 p-1.5 text-[9px]">
                    <p>Emissão: {fmtDataSimples(pedidoPreview.emissao)}</p>
                    <p>Vendedor: {pedidoPreview.vendedorNome}</p>
                    <p className="font-semibold">
                      Bloco: {pedidoPreview.bloco || '—'} | NFT:{' '}
                      {pedidoPreview.nft || '—'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-2 border border-slate-400">
                <div className="bg-slate-200 px-2 py-0.5 text-[9px] font-bold">
                  DADOS DO CLIENTE
                </div>
                <div className="grid grid-cols-2 gap-1 px-2 py-1.5 text-[9px]">
                  <span>
                    <strong>Cliente:</strong> {pedidoPreview.cliente.nome}
                  </span>
                  <span>
                    <strong>CNPJ/CPF:</strong>{' '}
                    {pedidoPreview.cliente.cnpj
                      ? formatarCNPJ(pedidoPreview.cliente.cnpj)
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse border border-slate-400 text-[9px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="border border-slate-500 px-1 py-1">#</th>
                      <th className="border border-slate-500 px-1 py-1">QTD</th>
                      <th className="border border-slate-500 px-1 py-1 text-left">
                        MATERIAL
                      </th>
                      <th className="border border-slate-500 px-1 py-1">
                        ACAB. / TIPO
                      </th>
                      <th className="border border-slate-500 px-1 py-1 text-right">
                        TOTAL
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pedidoPreview.itens.slice(0, 4).map((it, idx) => {
                      const r = calcularItem(it);
                      return (
                        <tr
                          key={idx}
                          className={idx % 2 === 1 ? 'bg-slate-50' : ''}
                        >
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center font-mono">
                            {String(r.qtd).padStart(3, '0')}
                          </td>
                          <td className="border border-slate-300 px-1 py-1">
                            {formatarNomeMaterial(it.material)}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-center">
                            {it.acabamento || it.tipo}
                          </td>
                          <td className="border border-slate-300 px-1 py-1 text-right font-mono font-semibold">
                            {fmtCent(r.totalCent)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-2 flex items-center justify-between border border-slate-300 bg-slate-50 p-2">
                <span className="text-[9px] text-slate-600">
                  Condições de Pagamento + Observações
                </span>
                <span className="rounded bg-slate-900 px-2 py-1 text-[10px] font-bold text-white">
                  TOTAL GERAL: R$ {fmtCent(pedidoPreview.totais.total)}
                </span>
              </div>
            </div>
          )}

          {modeloAtivo === 'modelo_03' && (
            <div className="mx-auto min-w-[680px] max-w-[920px] rounded-md border border-slate-400 bg-white p-4 text-[9px] text-black shadow-md">
              <div className="grid grid-cols-12 rounded border border-slate-700">
                <div className="col-span-3 flex items-center justify-center p-2 text-center font-bold">
                  {temLogo && empresa?.logo ? (
                    <img
                      src={empresa.logo}
                      alt={nomeEmpresa}
                      className="max-h-12 object-contain"
                    />
                  ) : (
                    <span className="text-sm uppercase leading-tight">
                      {nomeEmpresa}
                    </span>
                  )}
                </div>
                <div className="col-span-6 p-2 text-center">
                  <p className="text-[10px] font-bold uppercase">
                    {razaoEmpresa}
                  </p>
                  {empresa?.cnpj && (
                    <p className="font-bold italic">
                      CNPJ: {formatarCNPJ(empresa.cnpj)}
                    </p>
                  )}
                  <p className="text-[8px] font-bold italic text-slate-700">
                    {empresa?.fone || ''} {empresa?.email || ''}
                  </p>
                </div>
                <div className="col-span-3 border-l border-slate-700 text-center">
                  <div className="border-b border-slate-700 px-2 py-1">
                    <p className="text-left text-[8px] font-bold">
                      Data Emissão:
                    </p>
                    <p className="font-medium">
                      {fmtDataSimples(pedidoPreview.emissao)}
                    </p>
                  </div>
                  <div className="py-1.5 text-sm font-bold">
                    {pedidoPreview.numero ?? '856'}
                  </div>
                </div>
              </div>

              <div className="mt-1.5 grid grid-cols-12 gap-1">
                <div className="col-span-8 rounded border border-slate-600 px-1.5 py-0.5">
                  <strong>Cliente:</strong> {pedidoPreview.cliente.nome}
                </div>
                <div className="col-span-4 rounded border border-slate-600 px-1.5 py-0.5">
                  <strong>CNPJ/CPF:</strong>{' '}
                  {pedidoPreview.cliente.cnpj
                    ? formatarCNPJ(pedidoPreview.cliente.cnpj)
                    : ''}
                </div>
                <div className="col-span-4 rounded border border-slate-600 px-1.5 py-0.5">
                  <strong>Contato:</strong> {pedidoPreview.cliente.contato}
                </div>
                <div className="col-span-4 rounded border border-slate-600 px-1.5 py-0.5">
                  <strong>Cidade/UF:</strong> {pedidoPreview.cliente.cidade}/
                  {pedidoPreview.cliente.uf}
                </div>
                <div className="col-span-4 rounded border border-slate-600 px-1.5 py-0.5">
                  <strong>Vendedor:</strong>{' '}
                  <span className="font-bold italic text-red-700">
                    {pedidoPreview.vendedorNome}
                  </span>
                </div>
              </div>

              <table className="mt-1.5 w-full border-collapse border border-slate-700 text-[8.5px]">
                <thead>
                  <tr className="bg-white font-bold">
                    <th className="border border-slate-600 px-1 py-1">PÇ</th>
                    <th className="border border-slate-600 px-1 py-1">
                      BLC / Lote
                    </th>
                    <th className="border border-slate-600 px-1 py-1">CHP</th>
                    <th className="border border-slate-600 px-1 py-1 text-left">
                      Material
                    </th>
                    <th className="border border-slate-600 px-1 py-1">Tipo</th>
                    <th className="border border-slate-600 px-1 py-1">
                      Medida Bruta (M)
                    </th>
                    <th className="border border-slate-600 px-1 py-1">
                      Medida Líq. (M)
                    </th>
                    <th className="border border-slate-600 px-1 py-1 text-right">
                      Quantid. Líq. (M2)
                    </th>
                    <th className="border border-slate-600 px-1 py-1 text-right">
                      Valor
                    </th>
                    <th className="border border-slate-600 px-1 py-1 text-right">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pedidoPreview.itens.slice(0, 4).map((it, idx) => {
                    const r = calcularItem(it);
                    const areaM2 = (r.qtd * r.liqL * r.liqH).toFixed(4).replace('.', ',');
                    return (
                      <tr key={idx}>
                        <td className="border border-slate-500 px-1 py-0.5 text-center">
                          {String(r.qtd).padStart(2, '0')}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-center">
                          {it.bloco || ''}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-center">
                          CHP
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5">
                          {formatarNomeMaterial(it.material)}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-center">
                          {it.acabamento || it.tipo}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-center font-mono">
                          {r.brutoL.toFixed(2).replace('.', ',')} X{' '}
                          {r.brutoH.toFixed(2).replace('.', ',')}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-center font-mono">
                          {r.liqL.toFixed(2).replace('.', ',')} X{' '}
                          {r.liqH.toFixed(2).replace('.', ',')}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-right font-mono">
                          {areaM2}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-right font-mono">
                          {fmtCent(r.precoCent)}
                        </td>
                        <td className="border border-slate-500 px-1 py-0.5 text-right font-mono font-semibold">
                          {fmtCent(r.totalCent)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="mt-2 grid grid-cols-12 gap-2">
                <div className="col-span-8 space-y-1.5">
                  <div className="rounded border border-slate-600 p-1.5">
                    <p className="font-bold text-red-700">
                      Condições de Pagamento
                    </p>
                    <div className="mt-1 grid grid-cols-5 border border-slate-500 bg-[#f6f9da] text-center font-bold">
                      <span className="border-r border-slate-400 py-0.5">
                        Docum.
                      </span>
                      <span className="border-r border-slate-400 py-0.5">
                        Dias
                      </span>
                      <span className="border-r border-slate-400 py-0.5">
                        Vencimento
                      </span>
                      <span className="border-r border-slate-400 py-0.5">
                        Valor
                      </span>
                      <span className="py-0.5">Situação</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="rounded border border-slate-600 p-1.5">
                      <strong>Observações:</strong>
                      <p className="mt-0.5 text-slate-700">
                        {pedidoPreview.obs}
                      </p>
                    </div>
                    <div className="rounded border border-slate-600 p-1.5">
                      <strong className="italic">
                        Contas Bancárias para Depósito:
                      </strong>
                      <p className="mt-0.5 italic">
                        {razaoEmpresa} · PIX: {pedidoPreview.pixChave}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="col-span-4 space-y-1.5">
                  <div className="grid grid-cols-2 border border-slate-600">
                    <span className="border-b border-r border-slate-500 bg-[#f6f9da] px-1.5 py-0.5 font-bold">
                      Desconto / Frete
                    </span>
                    <span className="border-b border-slate-500 px-1.5 py-0.5 text-right">
                      {fmtCent(pedidoPreview.extras.frete)}
                    </span>
                    <span className="border-r border-slate-500 bg-[#f6f9da] px-1.5 py-0.5 font-bold">
                      Total:
                    </span>
                    <span className="px-1.5 py-0.5 text-right font-bold text-blue-800">
                      {fmtCent(pedidoPreview.totais.total)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 border border-slate-600">
                    <span className="border-b border-r border-slate-500 bg-[#f6f9da] px-1.5 py-1 font-bold">
                      Liberação Financeiro:
                    </span>
                    <span className="border-b border-slate-500" />
                    <span className="border-r border-slate-500 bg-[#f6f9da] px-1.5 py-1 font-bold">
                      Cliente: Assinatura e Carimbo
                    </span>
                    <span />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
