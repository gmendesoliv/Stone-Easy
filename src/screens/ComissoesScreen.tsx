import { useCallback, useEffect, useMemo, useState } from 'react';
import { calcularComissaoCent, fmtCent } from '../lib/calculo.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import {
  atualizarMinhaComissaoPadrao,
  listarPedidosPorPeriodo,
} from '../services/firestoreService.ts';
import type { Pedido, Usuario } from '../types/models.ts';

function hojeISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function inicioMesISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

function fmtDataBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function fmtPct(pct: number): string {
  return `${pct.toLocaleString('pt-BR', {
    minimumFractionDigits: pct % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  })}%`;
}

function csvCelulaTexto(valor: string): string {
  return `"${String(valor ?? '').replace(/"/g, '""')}"`;
}

function resolverComissaoPedido(p: Pedido): {
  pctTexto: string;
  comissaoCent: number;
} {
  if (typeof p.comissaoPct !== 'number' || Number.isNaN(p.comissaoPct)) {
    return { pctTexto: '—', comissaoCent: 0 };
  }
  const valor =
    typeof p.comissaoCent === 'number' && !Number.isNaN(p.comissaoCent)
      ? p.comissaoCent
      : calcularComissaoCent(p.totais.total, p.comissaoPct);
  return {
    pctTexto: fmtPct(p.comissaoPct),
    comissaoCent: valor,
  };
}

export function ComissoesScreen({
  empresaId,
  usuario,
  onComissaoAtualizada,
}: {
  empresaId: string;
  usuario: Usuario;
  onComissaoAtualizada: (novaPct: number) => void;
}) {
  const [padraoPct, setPadraoPct] = useState(
    String(usuario.comissaoPct ?? 0)
  );
  const [salvandoPadrao, setSalvandoPadrao] = useState(false);
  const [avisoPadrao, setAvisoPadrao] = useState('');

  const [de, setDe] = useState(inicioMesISO);
  const [ate, setAte] = useState(hojeISO);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setPadraoPct(String(usuario.comissaoPct ?? 0));
  }, [usuario.comissaoPct]);

  const carregar = useCallback(async () => {
    if (de && ate && de > ate) {
      setErro('A data inicial deve ser anterior ou igual à data final.');
      return;
    }
    setCarregando(true);
    setErro('');
    try {
      const lista = await listarPedidosPorPeriodo(
        empresaId,
        usuario.perfil,
        usuario.uid,
        de,
        ate
      );
      setPedidos(lista);
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível carregar as comissões.')
      );
    } finally {
      setCarregando(false);
    }
  }, [empresaId, usuario.perfil, usuario.uid, de, ate]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const handleSalvarPadrao = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setAvisoPadrao('');
    const num = Number(padraoPct.replace(',', '.'));
    if (Number.isNaN(num) || num < 0 || num > 100) {
      setErro('Informe uma comissão padrão entre 0% e 100%.');
      return;
    }
    setSalvandoPadrao(true);
    try {
      await atualizarMinhaComissaoPadrao(usuario.uid, num);
      onComissaoAtualizada(num);
      setAvisoPadrao(
        'Comissão padrão salva. Novos pedidos já usarão este percentual.'
      );
    } catch (err) {
      setErro(
        formatarErroFirestore(
          err,
          'Não foi possível salvar sua comissão padrão.'
        )
      );
    } finally {
      setSalvandoPadrao(false);
    }
  };

  const pedidosAtivos = useMemo(
    () => pedidos.filter((p) => p.status !== 'cancelado'),
    [pedidos]
  );

  const resumo = useMemo(() => {
    let totalVendido = 0;
    let totalComissao = 0;
    for (const p of pedidosAtivos) {
      totalVendido += p.totais.total;
      totalComissao += resolverComissaoPedido(p).comissaoCent;
    }
    return {
      qtdPedidos: pedidosAtivos.length,
      totalVendido,
      totalComissao,
    };
  }, [pedidosAtivos]);

  const porVendedor = useMemo(() => {
    if (usuario.perfil !== 'dono') return [];
    const mapa = new Map<
      string,
      {
        vendedorUid: string;
        vendedorNome: string;
        pedidos: number;
        vendasCent: number;
        comissaoCent: number;
      }
    >();

    for (const p of pedidosAtivos) {
      const atual = mapa.get(p.vendedorUid) || {
        vendedorUid: p.vendedorUid,
        vendedorNome: p.vendedorNome || 'Sem nome',
        pedidos: 0,
        vendasCent: 0,
        comissaoCent: 0,
      };
      atual.pedidos += 1;
      atual.vendasCent += p.totais.total;
      atual.comissaoCent += resolverComissaoPedido(p).comissaoCent;
      mapa.set(p.vendedorUid, atual);
    }

    return Array.from(mapa.values()).sort(
      (a, b) => b.comissaoCent - a.comissaoCent
    );
  }, [pedidosAtivos, usuario.perfil]);

  const handleBaixarCSV = () => {
    const cabecalho =
      usuario.perfil === 'dono'
        ? [
            'Emissão',
            'Número',
            'Cliente',
            'Vendedor',
            'Total (R$)',
            'Comissão (%)',
            'Comissão (R$)',
          ]
        : [
            'Emissão',
            'Número',
            'Cliente',
            'Total (R$)',
            'Comissão (%)',
            'Comissão (R$)',
          ];

    const linhas = pedidosAtivos.map((p) => {
      const { pctTexto, comissaoCent } = resolverComissaoPedido(p);
      const numero =
        p.numero != null ? String(p.numero).padStart(4, '0') : '(aguardando nº)';
      const cols = [
        csvCelulaTexto(fmtDataBR(p.emissao)),
        csvCelulaTexto(numero),
        csvCelulaTexto(p.cliente.nome),
        ...(usuario.perfil === 'dono'
          ? [csvCelulaTexto(p.vendedorNome)]
          : []),
        csvCelulaTexto(fmtCent(p.totais.total)),
        csvCelulaTexto(pctTexto),
        csvCelulaTexto(fmtCent(comissaoCent)),
      ];
      return cols.join(';');
    });

    const conteudo = '\uFEFF' + [cabecalho.map(csvCelulaTexto).join(';'), ...linhas].join('\r\n');
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `comissoes-${de || 'inicio'}-a-${ate || 'hoje'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Comissões</h1>
          <p className="text-sm text-slate-500">
            {usuario.perfil === 'dono'
              ? 'Apuração das comissões por período e por vendedor (exclui pedidos cancelados)'
              : 'Suas vendas e comissões no período (exclui pedidos cancelados)'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleBaixarCSV}
          disabled={carregando || pedidosAtivos.length === 0}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Baixar CSV
        </button>
      </div>

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erro}
        </p>
      )}
      {avisoPadrao && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {avisoPadrao}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <form
          onSubmit={handleSalvarPadrao}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="w-full sm:w-64">
            <label
              htmlFor="comissao-padrao"
              className="block text-sm font-medium text-slate-700"
            >
              Minha comissão padrão (%)
            </label>
            <input
              id="comissao-padrao"
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={padraoPct}
              onChange={(e) => setPadraoPct(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-right font-mono tabular-nums focus:border-[#1E7B4A] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={salvandoPadrao}
            className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
          >
            {salvandoPadrao ? 'Salvando...' : 'Salvar'}
          </button>
          <p className="text-xs text-slate-500 sm:pb-2">
            Sugestão automática em novos pedidos. Pedidos já emitidos não mudam.
          </p>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <label
              htmlFor="comissao-de"
              className="block text-xs font-medium text-slate-600"
            >
              De
            </label>
            <input
              id="comissao-de"
              type="date"
              value={de}
              onChange={(e) => setDe(e.target.value)}
              className="mt-1 h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="comissao-ate"
              className="block text-xs font-medium text-slate-600"
            >
              Até
            </label>
            <input
              id="comissao-ate"
              type="date"
              value={ate}
              onChange={(e) => setAte(e.target.value)}
              className="mt-1 h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={carregando}
            onClick={() => void carregar()}
            className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
          >
            {carregando ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Pedidos</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {resumo.qtdPedidos}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Total vendido</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              R$ {fmtCent(resumo.totalVendido)}
            </p>
          </div>
          <div className="rounded-lg border border-[#1E7B4A]/25 bg-[#1E7B4A]/5 p-4">
            <p className="text-xs font-medium text-[#1E7B4A]">
              Total de comissão
            </p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E7B4A]">
              R$ {fmtCent(resumo.totalComissao)}
            </p>
          </div>
        </div>
      </section>

      {usuario.perfil === 'dono' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
            <h2 className="text-base font-semibold text-slate-900">
              Resumo por vendedor
            </h2>
          </div>
          {carregando ? (
            <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
          ) : porVendedor.length === 0 ? (
            <p className="p-4 text-sm text-slate-500 sm:px-6">
              Nenhum pedido ativo no período selecionado.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-3">Vendedor</th>
                    <th className="px-4 py-3 text-right">Pedidos</th>
                    <th className="px-4 py-3 text-right">Vendas</th>
                    <th className="px-4 py-3 text-right">Comissão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {porVendedor.map((v) => (
                    <tr key={v.vendedorUid}>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {v.vendedorNome}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {v.pedidos}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        R$ {fmtCent(v.vendasCent)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#1E7B4A]">
                        R$ {fmtCent(v.comissaoCent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Pedidos no período ({pedidosAtivos.length})
          </h2>
        </div>

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : pedidosAtivos.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhum pedido ativo encontrado neste período.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Emissão</th>
                  <th className="px-4 py-3">Número</th>
                  <th className="px-4 py-3">Cliente</th>
                  {usuario.perfil === 'dono' && (
                    <th className="px-4 py-3">Vendedor</th>
                  )}
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">%</th>
                  <th className="px-4 py-3 text-right">Comissão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pedidosAtivos.map((p) => {
                  const { pctTexto, comissaoCent } = resolverComissaoPedido(p);
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-3 text-slate-600">
                        {fmtDataBR(p.emissao)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {p.numero != null
                          ? String(p.numero).padStart(4, '0')
                          : '(aguardando nº)'}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {p.cliente.nome}
                      </td>
                      {usuario.perfil === 'dono' && (
                        <td className="px-4 py-3 text-slate-600">
                          {p.vendedorNome}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                        R$ {fmtCent(p.totais.total)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {pctTexto}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#1E7B4A]">
                        R$ {fmtCent(comissaoCent)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
