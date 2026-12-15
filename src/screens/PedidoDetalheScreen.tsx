import { useEffect, useState } from 'react';
import { Check, Copy, Download, Eye, Share2 } from 'lucide-react';
import {
  calcularItem,
  fmtCent,
  fmtMM,
  fmtMts3,
} from '../lib/calculo.ts';
import { formatarCNPJ } from '../lib/cnpj.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import { PreviewModeloModal } from '../components/PreviewModeloModal.tsx';
import {
  lerPreferenciaModeloRomaneio,
  normalizarModeloRomaneio,
  salvarPreferenciaModeloRomaneio,
} from '../lib/modeloRomaneio.ts';
import { gerarPDF, type ModoSaidaPdf } from '../lib/pdf.ts';
import {
  atualizarPedido,
  cancelarPedido,
} from '../services/firestoreService.ts';
import {
  MODELOS_ROMANEIO,
  formatarNomeMaterial,
  normalizarAcabamentoMaterial,
  normalizarTipoMaterial,
  type Empresa,
  type ModeloRomaneio,
  type Pedido,
  type PerfilUsuario,
} from '../types/models.ts';

function fmtDataBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function PedidoDetalheScreen({
  pedido,
  empresa,
  perfil,
  onVoltar,
  onEditar,
  onDuplicar,
  onAtualizado,
  onGerarPdf,
}: {
  pedido: Pedido;
  empresa: Empresa | null;
  perfil: PerfilUsuario;
  onVoltar: () => void;
  onEditar: () => void;
  onDuplicar: () => void;
  onAtualizado: (atualizado: Pedido) => void;
  onGerarPdf?: (
    pedido: Pedido,
    empresa: Empresa | null,
    modelo?: ModeloRomaneio
  ) => void;
}) {
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [erro, setErro] = useState('');
  const [pixCopiado, setPixCopiado] = useState(false);
  const [mostrarPreview, setMostrarPreview] = useState(false);
  const [modeloSelecionado, setModeloSelecionado] = useState<ModeloRomaneio>(
    () =>
      pedido.modeloRomaneio
        ? normalizarModeloRomaneio(pedido.modeloRomaneio)
        : lerPreferenciaModeloRomaneio(empresa)
  );

  useEffect(() => {
    setModeloSelecionado(
      pedido.modeloRomaneio
        ? normalizarModeloRomaneio(pedido.modeloRomaneio)
        : lerPreferenciaModeloRomaneio(empresa)
    );
  }, [pedido.id, pedido.modeloRomaneio, empresa]);

  const handleCopiarPix = async () => {
    if (!pedido.pixChave) return;
    try {
      await navigator.clipboard.writeText(pedido.pixChave);
      setPixCopiado(true);
      setTimeout(() => setPixCopiado(false), 2000);
    } catch {
      // ignora se área de transferência não estiver disponível
    }
  };

  const numeroFormatado =
    pedido.numero != null
      ? `Nº ${String(pedido.numero).padStart(4, '0')}`
      : '(aguardando nº)';

  const podeEditar = pedido.status !== 'cancelado';

  const podeCancelar = perfil === 'dono' && pedido.status !== 'cancelado';

  const podeCompartilhar =
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function';

  const handleTrocarModelo = async (novo: ModeloRomaneio) => {
    setModeloSelecionado(novo);
    if (empresa?.id) {
      void salvarPreferenciaModeloRomaneio(
        empresa.id,
        novo,
        perfil === 'dono'
      );
      if (podeEditar) {
        try {
          await atualizarPedido(empresa.id, pedido.id, {
            modeloRomaneio: novo,
          });
          onAtualizado({ ...pedido, modeloRomaneio: novo });
        } catch {
          // mantém seleção local e na preferência caso esteja offline
        }
      }
    }
  };

  const handleGerarPdf = async (modo: ModoSaidaPdf) => {
    setErro('');
    setGerandoPdf(true);
    try {
      if (onGerarPdf && modo === 'baixar') {
        onGerarPdf(pedido, empresa, modeloSelecionado);
      } else {
        await gerarPDF(
          pedido,
          pedido.totais,
          empresa,
          modo,
          modeloSelecionado
        );
      }
    } catch {
      setErro('Não foi possível gerar o PDF deste pedido.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const handleCancelarPedido = async () => {
    if (!empresa) return;
    setErro('');
    setCancelando(true);
    try {
      await cancelarPedido(empresa.id, pedido.id);
      setConfirmandoCancelamento(false);
      onAtualizado({ ...pedido, status: 'cancelado' });
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível cancelar o pedido.')
      );
    } finally {
      setCancelando(false);
    }
  };

  const somaParcelasCent = pedido.financeiro.reduce(
    (s, p) => s + p.valorCent,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs text-slate-500">
            {empresa?.nome || 'Empresa'} · Emissão {fmtDataBR(pedido.emissao)}
            {' · '}
            <span
              className={
                pedido.status === 'cancelado'
                  ? 'font-semibold text-red-700'
                  : 'font-semibold text-[#1E7B4A]'
              }
            >
              {pedido.status === 'cancelado' ? 'Cancelado' : 'Emitido'}
            </span>
          </p>
          <h1 className="mt-0.5 text-xl font-bold text-slate-900">
            Pedido {numeroFormatado}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5"
            title="Modelo do romaneio (salvo como sua preferência)"
          >
            {MODELOS_ROMANEIO.map((m) => {
              const ativo = modeloSelecionado === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void handleTrocarModelo(m.id)}
                  className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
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
          <button
            type="button"
            onClick={() => setMostrarPreview(true)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1E7B4A] hover:text-[#1E7B4A] whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5" />
            Pré-visualizar
          </button>
          <button
            type="button"
            disabled={gerandoPdf}
            onClick={() => handleGerarPdf('baixar')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {gerandoPdf ? 'Gerando PDF...' : 'Baixar PDF'}
          </button>
          {podeCompartilhar && (
            <button
              type="button"
              disabled={gerandoPdf}
              onClick={() => handleGerarPdf('compartilhar')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1E7B4A] bg-white px-3.5 py-2 text-sm font-semibold text-[#1E7B4A] hover:bg-emerald-50 disabled:opacity-60"
            >
              <Share2 className="h-4 w-4" />
              Compartilhar
            </button>
          )}
          {podeEditar && (
            <button
              type="button"
              onClick={onEditar}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Editar pedido
            </button>
          )}
          <button
            type="button"
            onClick={onDuplicar}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Duplicar como novo
          </button>
          <button
            type="button"
            onClick={onVoltar}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Voltar à lista
          </button>
        </div>
      </div>

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erro}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-slate-500">Cliente</p>
            <p className="mt-1 font-semibold text-slate-900">
              {pedido.cliente.nome}
            </p>
            <p className="text-slate-600">
              CNPJ/CPF:{' '}
              {pedido.cliente.cnpj ? formatarCNPJ(pedido.cliente.cnpj) : '—'}
              {pedido.cliente.ie ? ` · IE: ${pedido.cliente.ie}` : ''}
            </p>
            <p className="text-slate-600">
              {pedido.cliente.endereco || '—'}
              {pedido.cliente.cidade
                ? ` · ${pedido.cliente.cidade}/${pedido.cliente.uf}`
                : ''}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-semibold text-slate-500">
              Dados da Emissão
            </p>
            <p className="mt-1 text-slate-900">
              Vendedor: <strong>{pedido.vendedorNome}</strong>
            </p>
            <p className="text-slate-600">
              Emissão: {fmtDataBR(pedido.emissao)} · Saída:{' '}
              {fmtDataBR(pedido.saida)} · Hora: {pedido.hora || '—'}
            </p>
            {(pedido.bloco || pedido.nft) && (
              <p className="mt-0.5 font-mono text-xs text-slate-700">
                Bloco: <strong>{pedido.bloco || '—'}</strong> · NFT:{' '}
                <strong>{pedido.nft || '—'}</strong>
              </p>
            )}
            {pedido.comissaoPct !== undefined && (
              <p className="mt-1 text-xs text-slate-500">
                Comissão interna (não sai no PDF): {pedido.comissaoPct}% (R${' '}
                {fmtCent(pedido.comissaoCent || 0)})
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 font-semibold text-slate-700">
              <tr className="border-b border-slate-200">
                <th className="px-3 py-2.5 text-center">PCs</th>
                <th className="px-3 py-2.5">Material</th>
                <th className="px-3 py-2.5">Acab. / Tipo</th>
                <th className="px-3 py-2.5 text-center">ESP</th>
                <th className="px-3 py-2.5 text-center">Med. Bruta</th>
                <th className="px-3 py-2.5 text-center">Med. Líq.</th>
                <th className="px-3 py-2.5 text-right">MTS</th>
                <th className="px-3 py-2.5 text-right">Unit.</th>
                <th className="px-3 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
              {pedido.itens.map((it, idx) => {
                const r = calcularItem(it);
                return (
                  <tr key={idx}>
                    <td className="px-3 py-2.5 text-center">
                      {String(r.qtd).padStart(3, '0')}
                    </td>
                    <td className="px-3 py-2.5 font-sans font-medium text-slate-900">
                      <div>{formatarNomeMaterial(it.material)}</div>
                      {(it.bloco || it.nft) && (
                        <div className="font-mono text-[11px] font-normal text-slate-500">
                          {it.bloco ? `Bloco: ${it.bloco}` : ''}
                          {it.bloco && it.nft ? ' · ' : ''}
                          {it.nft ? `NFT: ${it.nft}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-sans text-slate-600">
                      {it.acabamento
                        ? normalizarAcabamentoMaterial(it.acabamento)
                        : normalizarTipoMaterial(it.tipo)}
                    </td>
                    <td className="px-3 py-2.5 text-center">{it.esp}</td>
                    <td className="px-3 py-2.5 text-center">
                      {fmtMM(r.brutoL)} x {fmtMM(r.brutoH)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {fmtMM(r.liqL)} x {fmtMM(r.liqH)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {fmtMts3(r.qtd, r.liqL, r.liqH)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {fmtCent(r.precoCent)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                      {fmtCent(r.totalCent)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-50 font-mono text-xs font-semibold tabular-nums">
              <tr className="border-t border-slate-200">
                <td className="px-3 py-2.5 text-center">
                  {String(pedido.totais.qtd).padStart(3, '0')}
                </td>
                <td colSpan={7} className="px-3 py-2.5 text-right font-sans">
                  Bruta: {fmtCent(pedido.totais.m2BrutoCent)} m² · Líquida:{' '}
                  {fmtCent(pedido.totais.m2LiqCent)} m²
                </td>
                <td className="px-3 py-2.5 text-right">
                  R${' '}
                  {fmtCent(
                    pedido.totais.subtotal ??
                      pedido.totais.total +
                        pedido.extras.desconto -
                        pedido.extras.ipi -
                        pedido.extras.seguro -
                        pedido.extras.frete -
                        pedido.extras.outros
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {pedido.itens.some((it) => it.apontarTrinca) && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Apontamento de Trincas / Fissuras
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {pedido.itens.map((it, idx) => {
              if (!it.apontarTrinca) return null;
              const r = calcularItem(it);
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      Item {idx + 1} · {formatarNomeMaterial(it.material)} (
                      {it.qtd} {it.qtd === 1 ? 'chapa' : 'chapas'})
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {fmtMM(r.brutoL)} × {fmtMM(r.brutoH)}
                    </span>
                  </div>
                  {it.trincaDesenho ? (
                    <img
                      src={it.trincaDesenho}
                      alt={`Apontamento de trinca - ${it.material}`}
                      className="w-full rounded-md border-2 border-slate-800 bg-white"
                    />
                  ) : (
                    <p className="rounded-md border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs text-slate-500">
                      Marcado com apontamento de trinca (sem desenho na chapa).
                    </p>
                  )}
                  {it.trincaObs && (
                    <p className="mt-2 text-xs text-slate-700">
                      <strong>Obs.:</strong> {it.trincaObs}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-7">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Financeiro e Transporte
          </h2>
          {pedido.financeiro.length === 0 ? (
            <p className="text-sm text-slate-500">Sem parcelas informadas.</p>
          ) : (
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr className="border-b border-slate-200">
                  <th className="px-3 py-2">Doc</th>
                  <th className="px-3 py-2">Número</th>
                  <th className="px-3 py-2 text-right">Dias</th>
                  <th className="px-3 py-2">Vencimento</th>
                  <th className="px-3 py-2 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pedido.financeiro.map((p, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">{p.doc}</td>
                    <td className="px-3 py-2 font-mono tabular-nums">
                      {p.numero ||
                        (pedido.numero != null
                          ? `${String(pedido.numero).padStart(4, '0')}-${
                              idx + 1
                            }`
                          : `(aguardando)-${idx + 1}`)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {p.dias}
                    </td>
                    <td className="px-3 py-2">{fmtDataBR(p.vencimento)}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      R$ {fmtCent(p.valorCent)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold">
                <tr>
                  <td colSpan={4} className="px-3 py-2 text-right">
                    Soma das parcelas:
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    R$ {fmtCent(somaParcelasCent)}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}

          {(pedido.pixChave || pedido.pixNome) && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">
                  Pagamento via PIX
                </p>
                {pedido.pixChave && (
                  <button
                    type="button"
                    onClick={handleCopiarPix}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    {pixCopiado ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Chave copiada
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar chave
                      </>
                    )}
                  </button>
                )}
              </div>
              <div className="mt-1.5 space-y-0.5 text-slate-800">
                {pedido.pixChave && (
                  <p>
                    <span className="text-xs text-slate-600">Chave PIX: </span>
                    <span className="font-mono font-semibold">
                      {pedido.pixChave}
                    </span>
                  </p>
                )}
                {pedido.pixNome && (
                  <p>
                    <span className="text-xs text-slate-600">
                      Nome / Favorecido:{' '}
                    </span>
                    <span className="font-medium">{pedido.pixNome}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          {(pedido.motorista || pedido.placa || pedido.obs) && (
            <div className="mt-4 space-y-1 border-t border-slate-200 pt-3 text-sm text-slate-700">
              {(pedido.motorista || pedido.placa) && (
                <p>
                  Motorista: {pedido.motorista || '—'} · Placa:{' '}
                  {pedido.placa || '—'}
                </p>
              )}
              {pedido.obs && (
                <p className="whitespace-pre-line">Obs.: {pedido.obs}</p>
              )}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6 lg:col-span-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Totais do Pedido
          </h2>
          <table className="w-full border-collapse text-sm">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-1.5 text-slate-600">Desconto</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  R$ {fmtCent(pedido.extras.desconto)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">IPI</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  R$ {fmtCent(pedido.extras.ipi)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Seguro</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  R$ {fmtCent(pedido.extras.seguro)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Frete</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  R$ {fmtCent(pedido.extras.frete)}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Outros</td>
                <td className="py-1.5 text-right font-mono tabular-nums">
                  R$ {fmtCent(pedido.extras.outros)}
                </td>
              </tr>
              <tr>
                <td className="py-2 font-semibold text-slate-900">Total</td>
                <td className="py-2 text-right font-mono text-base font-bold text-[#1E7B4A] tabular-nums">
                  R$ {fmtCent(pedido.totais.total)}
                </td>
              </tr>
            </tbody>
          </table>

          {podeCancelar && (
            <div className="mt-5 border-t border-slate-200 pt-4">
              {confirmandoCancelamento ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-red-800">
                    Confirmar cancelamento deste pedido?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={cancelando}
                      onClick={handleCancelarPedido}
                      className="min-h-[38px] rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      {cancelando ? 'Cancelando...' : 'Confirmar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmandoCancelamento(false)}
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
                    >
                      Voltar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmandoCancelamento(true)}
                  className="min-h-[40px] w-full rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  Cancelar pedido
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      <PreviewModeloModal
        aberto={mostrarPreview}
        modeloInicial={modeloSelecionado}
        empresa={empresa}
        pedido={pedido}
        onSelecionarModelo={(m) => void handleTrocarModelo(m)}
        onFechar={() => setMostrarPreview(false)}
      />
    </div>
  );
}
