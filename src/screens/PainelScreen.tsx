import { useCallback, useEffect, useMemo, useState } from 'react';
import { calcularItem, fmtCent } from '../lib/calculo.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import { listarPedidosPorPeriodo } from '../services/firestoreService.ts';
import { formatarNomeMaterial, type Pedido } from '../types/models.ts';

type AgrupamentoPainel = 'vendedor' | 'cliente' | 'material';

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

export function PainelScreen({
  empresaId,
  usuarioUid,
}: {
  empresaId: string;
  usuarioUid: string;
}) {
  const [de, setDe] = useState(inicioMesISO);
  const [ate, setAte] = useState(hojeISO);
  const [agrupamento, setAgrupamento] =
    useState<AgrupamentoPainel>('vendedor');
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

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
        'dono',
        usuarioUid,
        de,
        ate
      );
      setPedidos(lista);
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível carregar o painel.')
      );
    } finally {
      setCarregando(false);
    }
  }, [empresaId, usuarioUid, de, ate]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const pedidosAtivos = useMemo(
    () => pedidos.filter((p) => p.status !== 'cancelado'),
    [pedidos]
  );

  const resumoGeral = useMemo(() => {
    let m2LiqCent = 0;
    let totalCent = 0;
    let chapas = 0;
    for (const p of pedidosAtivos) {
      m2LiqCent += p.totais.m2LiqCent;
      totalCent += p.totais.total;
      chapas += p.totais.qtd;
    }
    return {
      pedidos: pedidosAtivos.length,
      chapas,
      m2LiqCent,
      totalCent,
    };
  }, [pedidosAtivos]);

  const linhas = useMemo(() => {
    const mapa = new Map<
      string,
      {
        chave: string;
        grupo: string;
        pedidoIds: Set<string>;
        m2LiqCent: number;
        totalCent: number;
      }
    >();

    for (const p of pedidosAtivos) {
      if (agrupamento === 'vendedor') {
        const chave = p.vendedorUid || p.vendedorNome || 'sem-vendedor';
        const atual = mapa.get(chave) || {
          chave,
          grupo: p.vendedorNome || 'Sem vendedor',
          pedidoIds: new Set<string>(),
          m2LiqCent: 0,
          totalCent: 0,
        };
        atual.pedidoIds.add(p.id);
        atual.m2LiqCent += p.totais.m2LiqCent;
        atual.totalCent += p.totais.total;
        mapa.set(chave, atual);
      } else if (agrupamento === 'cliente') {
        const nome = (p.cliente?.nome || 'Sem cliente').trim();
        const chave = (p.cliente?.cnpj || '').replace(/\D/g, '') || nome.toLowerCase();
        const atual = mapa.get(chave) || {
          chave,
          grupo: nome,
          pedidoIds: new Set<string>(),
          m2LiqCent: 0,
          totalCent: 0,
        };
        atual.pedidoIds.add(p.id);
        atual.m2LiqCent += p.totais.m2LiqCent;
        atual.totalCent += p.totais.total;
        mapa.set(chave, atual);
      } else {
        for (const it of p.itens || []) {
          const nomeMat =
            formatarNomeMaterial(it.material) || 'Material sem nome';
          const chave = nomeMat.toLowerCase();
          const calc = calcularItem({
            qtd: it.qtd,
            largura: it.largura,
            altura: it.altura,
            descCm: it.descCm,
            precoM2: it.precoM2,
          });
          const atual = mapa.get(chave) || {
            chave,
            grupo: nomeMat,
            pedidoIds: new Set<string>(),
            m2LiqCent: 0,
            totalCent: 0,
          };
          atual.pedidoIds.add(p.id);
          atual.m2LiqCent += calc.m2LiqCent;
          atual.totalCent += calc.totalCent;
          mapa.set(chave, atual);
        }
      }
    }

    return Array.from(mapa.values())
      .map((item) => ({
        chave: item.chave,
        grupo: item.grupo,
        pedidos: item.pedidoIds.size,
        m2LiqCent: item.m2LiqCent,
        totalCent: item.totalCent,
      }))
      .sort((a, b) => b.totalCent - a.totalCent);
  }, [pedidosAtivos, agrupamento]);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900">Painel do dono</h1>
        <p className="text-sm text-slate-500">
          Visão consolidada de vendas e metragem líquida (desconsidera pedidos
          cancelados)
        </p>
      </div>

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erro}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="painel-de"
                className="block text-xs font-medium text-slate-600"
              >
                De
              </label>
              <input
                id="painel-de"
                type="date"
                value={de}
                onChange={(e) => setDe(e.target.value)}
                className="mt-1 h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="painel-ate"
                className="block text-xs font-medium text-slate-600"
              >
                Até
              </label>
              <input
                id="painel-ate"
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

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(
              [
                { id: 'vendedor', label: 'Vendedor' },
                { id: 'cliente', label: 'Cliente' },
                { id: 'material', label: 'Material' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAgrupamento(opt.id)}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  agrupamento === opt.id
                    ? 'bg-[#1E7B4A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Pedidos</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
              {resumoGeral.pedidos}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">Chapas</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
              {resumoGeral.chapas}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs font-medium text-slate-500">m² líquido</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
              {fmtCent(resumoGeral.m2LiqCent)}
            </p>
          </div>
          <div className="rounded-lg border border-[#1E7B4A]/25 bg-[#1E7B4A]/5 p-4">
            <p className="text-xs font-medium text-[#1E7B4A]">Total R$</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E7B4A]">
              R$ {fmtCent(resumoGeral.totalCent)}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Agrupado por{' '}
            {agrupamento === 'vendedor'
              ? 'Vendedor'
              : agrupamento === 'cliente'
                ? 'Cliente'
                : 'Material'}
          </h2>
          {agrupamento === 'material' && (
            <p className="mt-0.5 text-xs text-slate-500">
              Totais calculados pelo valor dos itens de cada material (sem
              acréscimos/descontos gerais do pedido).
            </p>
          )}
        </div>

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : linhas.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhum pedido ativo no período selecionado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Grupo</th>
                  <th className="px-4 py-3 text-right">Pedidos</th>
                  <th className="px-4 py-3 text-right">m² líq.</th>
                  <th className="px-4 py-3 text-right">Total R$</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {linhas.map((l) => (
                  <tr key={l.chave}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {l.grupo}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {l.pedidos}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {fmtCent(l.m2LiqCent)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      R$ {fmtCent(l.totalCent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
