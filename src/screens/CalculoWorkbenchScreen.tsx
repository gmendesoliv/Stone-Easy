import { useMemo, useState } from 'react';
import {
  DESCONTOS_CM,
  calcularComissaoCent,
  calcularItem,
  calcularPedido,
  descCmValido,
  fmtCent,
  fmtMM,
  fmtMts3,
  type DescontoCm,
  type ExtrasCentavos,
} from '../lib/calculo.ts';
import {
  DOCS_FINANCEIRO,
  MATERIAL_TIPOS,
  formatarNomeMaterial,
} from '../types/models.ts';

type AbaEtapa1 = 'simulador' | 'testes' | 'modelo' | 'decisoes';

interface LinhaSimulador {
  id: string;
  material: string;
  tipo: string;
  qtd: number;
  largura: number;
  altura: number;
  descCm: DescontoCm;
  precoM2: number;
}

const PRESET_CASO_1: LinhaSimulador[] = [
  {
    id: '1',
    material: 'Verde Ubatuba',
    tipo: 'Granito',
    qtd: 20,
    largura: 3.08,
    altura: 2.04,
    descCm: 3,
    precoM2: 21,
  },
];

const PRESET_4465: LinhaSimulador[] = [
  {
    id: '1',
    material: 'Preto São Gabriel',
    tipo: 'Granito',
    qtd: 5,
    largura: 3.0,
    altura: 2.02,
    descCm: 3,
    precoM2: 21,
  },
];

export function CalculoWorkbenchScreen({
  onVoltarLogin,
}: {
  onVoltarLogin?: () => void;
}) {
  const [aba, setAba] = useState<AbaEtapa1>('simulador');
  const [itens, setItens] = useState<LinhaSimulador[]>(PRESET_CASO_1);
  const [extrasReais, setExtrasReais] = useState({
    desconto: 0,
    ipi: 0,
    seguro: 0,
    frete: 0,
    outros: 0,
  });
  const [extrasModo, setExtrasModo] = useState<
    Record<'desconto' | 'ipi' | 'seguro' | 'frete' | 'outros', 'R$' | '%'>
  >({
    desconto: 'R$',
    ipi: 'R$',
    seguro: 'R$',
    frete: 'R$',
    outros: 'R$',
  });
  const [comissaoPct, setComissaoPct] = useState<number>(5);

  const subtotalItensCent = useMemo(
    () => calcularPedido(itens).subtotal,
    [itens]
  );

  const extrasCentavos: ExtrasCentavos = useMemo(() => {
    const calc = (k: 'desconto' | 'ipi' | 'seguro' | 'frete' | 'outros') => {
      const val = Number(extrasReais[k]) || 0;
      return extrasModo[k] === '%'
        ? Math.round((subtotalItensCent * val) / 100)
        : Math.round(val * 100);
    };
    return {
      desconto: calc('desconto'),
      ipi: calc('ipi'),
      seguro: calc('seguro'),
      frete: calc('frete'),
      outros: calc('outros'),
    };
  }, [extrasReais, extrasModo, subtotalItensCent]);

  const calculo = useMemo(
    () => calcularPedido(itens, extrasCentavos),
    [itens, extrasCentavos]
  );

  const comissaoCent = useMemo(
    () => calcularComissaoCent(calculo.total, comissaoPct),
    [calculo.total, comissaoPct]
  );

  const casosTeste = useMemo(() => {
    const c1 = calcularPedido([
      { qtd: 20, largura: 3.08, altura: 2.04, descCm: 3, precoM2: 21 },
    ]);
    const c2 = calcularPedido(
      [{ qtd: 20, largura: 3.08, altura: 2.04, descCm: 3, precoM2: 21 }],
      { desconto: 1000, frete: 5000 }
    );
    const c3 = calcularPedido([
      { qtd: 5, largura: 3.0, altura: 2.02, descCm: 3, precoM2: 21 },
    ]);
    const c4 = DESCONTOS_CM.map((d) => {
      const r = calcularItem({
        qtd: 1,
        largura: 3.0,
        altura: 2.0,
        descCm: d,
        precoM2: 100,
      });
      return {
        d,
        liqL: r.liqL,
        liqH: r.liqH,
        ok: r.liqL === 3000 - d * 10 && r.liqH === 2000 - d * 10 && descCmValido(d),
      };
    });

    return [
      {
        nome: 'Caso 1 — 20 chapas 3,080 × 2,040 · desc. 3 cm · R$ 21,00/m²',
        esperado: 'liqL 3050 · liqH 2010 · m² líq. 12260 · m² bruto 12566 · total 257460',
        obtido: `liqL ${c1.linhas[0].liqL} · liqH ${c1.linhas[0].liqH} · m² líq. ${c1.m2LiqCent} · m² bruto ${c1.m2BrutoCent} · total ${c1.total}`,
        passou:
          c1.linhas[0].liqL === 3050 &&
          c1.linhas[0].liqH === 2010 &&
          c1.m2LiqCent === 12260 &&
          c1.m2BrutoCent === 12566 &&
          c1.total === 257460,
      },
      {
        nome: 'Caso 2 — Mesmo pedido com desconto R$ 10,00 e frete R$ 50,00',
        esperado: 'total 261460',
        obtido: `total ${c2.total}`,
        passou: c2.total === 261460,
      },
      {
        nome: 'Caso 3 — Modelo 4465 (5 chapas 3,000 × 2,020 · desc. 3 cm · R$ 21,00/m²)',
        esperado: 'm² líq. 2955 · m² bruto 3030 · total 62055',
        obtido: `m² líq. ${c3.m2LiqCent} · m² bruto ${c3.m2BrutoCent} · total ${c3.total}`,
        passou:
          c3.m2LiqCent === 2955 &&
          c3.m2BrutoCent === 3030 &&
          c3.total === 62055,
      },
      {
        nome: 'Caso 4 — Descontos [0, 3, 4, 5] na chapa 3,000 × 2,000',
        esperado: '0: 3000×2000 · 3: 2970×1970 · 4: 2960×1960 · 5: 2950×1950',
        obtido: c4.map((x) => `${x.d}: ${x.liqL}×${x.liqH}`).join(' · '),
        passou: c4.every((x) => x.ok),
      },
    ];
  }, []);

  const atualizarItem = (
    idx: number,
    campo: keyof LinhaSimulador,
    valor: string | number
  ) => {
    setItens((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [campo]: valor } : item))
    );
  };

  const adicionarItem = () => {
    setItens((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        material: 'Branco Paraná',
        tipo: 'Mármore',
        qtd: 1,
        largura: 2.9,
        altura: 1.85,
        descCm: 3,
        precoM2: 45,
      },
    ]);
  };

  const removerItem = (idx: number) => {
    if (itens.length <= 1) return;
    setItens((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Simulador de Cálculo (Etapa 1)
          </h2>
          <p className="text-sm text-slate-500">
            Fórmulas em milímetros e centavos + conferência dos casos de teste.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setItens(PRESET_CASO_1)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Caso 1 (20 chapas)
          </button>
          <button
            type="button"
            onClick={() => setItens(PRESET_4465)}
            className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-3 py-2 text-xs font-semibold text-white hover:bg-[#17633b]"
          >
            Modelo 4465
          </button>
          {onVoltarLogin && (
            <button
              type="button"
              onClick={onVoltarLogin}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50"
            >
              Voltar ao Login
            </button>
          )}
        </div>
      </div>

      <div className="mb-6 flex gap-2 border-b border-slate-200">
        {(
          [
            ['simulador', 'Simulador'],
            ['testes', 'Testes'],
            ['modelo', 'Modelo'],
            ['decisoes', 'Decisões'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setAba(id)}
            className={`min-h-[44px] border-b-2 px-3 text-sm font-medium transition-colors ${
              aba === id
                ? 'border-[#1E7B4A] text-[#1E7B4A]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {aba === 'simulador' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Itens</h3>
              <button
                type="button"
                onClick={adicionarItem}
                className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#17633b]"
              >
                Adicionar chapa
              </button>
            </div>
            <div className="space-y-4">
              {itens.map((item, idx) => {
                const res = calculo.linhas[idx];
                return (
                  <div
                    key={item.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                      <label className="col-span-2">
                        <span className="block text-xs font-medium text-slate-600">
                          Material
                        </span>
                        <input
                          type="text"
                          value={item.material}
                          onChange={(e) =>
                            atualizarItem(idx, 'material', e.target.value)
                          }
                          onBlur={() =>
                            atualizarItem(
                              idx,
                              'material',
                              formatarNomeMaterial(item.material)
                            )
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                        />
                      </label>
                      <label>
                        <span className="block text-xs font-medium text-slate-600">
                          Qtd
                        </span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={item.qtd}
                          onChange={(e) =>
                            atualizarItem(idx, 'qtd', Number(e.target.value))
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                        />
                      </label>
                      <label>
                        <span className="block text-xs font-medium text-slate-600">
                          Largura (m)
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={0.001}
                          value={item.largura}
                          onChange={(e) =>
                            atualizarItem(idx, 'largura', Number(e.target.value))
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                        />
                      </label>
                      <label>
                        <span className="block text-xs font-medium text-slate-600">
                          Altura (m)
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={0.001}
                          value={item.altura}
                          onChange={(e) =>
                            atualizarItem(idx, 'altura', Number(e.target.value))
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                        />
                      </label>
                      <label>
                        <span className="block text-xs font-medium text-slate-600">
                          Desconto (cm)
                        </span>
                        <select
                          value={item.descCm}
                          onChange={(e) =>
                            atualizarItem(
                              idx,
                              'descCm',
                              Number(e.target.value) as DescontoCm
                            )
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-[#1E7B4A] focus:outline-none"
                        >
                          {DESCONTOS_CM.map((d) => (
                            <option key={d} value={d}>
                              {d === 0 ? 'sem desconto' : `${d} cm`}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <span className="block text-xs font-medium text-slate-600">
                          Preço/m² (R$)
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={0.01}
                          value={item.precoM2}
                          onChange={(e) =>
                            atualizarItem(idx, 'precoM2', Number(e.target.value))
                          }
                          className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs text-slate-600 font-mono tabular-nums">
                      <span>
                        Bruto: {fmtMM(res.brutoL)} × {fmtMM(res.brutoH)} · Líquido:{' '}
                        {fmtMM(res.liqL)} × {fmtMM(res.liqH)} · MTS:{' '}
                        {fmtMts3(res.qtd, res.liqL, res.liqH)} m² · R${' '}
                        {fmtCent(res.totalCent)}
                      </span>
                      {itens.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removerItem(idx)}
                          className="font-sans text-xs font-medium text-red-700 hover:underline"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-7">
              <h3 className="mb-3 text-base font-semibold text-slate-900">
                Extras e Comissão
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {(
                  [
                    ['desconto', 'Desconto'],
                    ['ipi', 'IPI'],
                    ['seguro', 'Seguro'],
                    ['frete', 'Frete'],
                    ['outros', 'Outros'],
                  ] as const
                ).map(([key, label]) => {
                  const modo = extrasModo[key];
                  return (
                    <div key={key}>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-medium text-slate-600">
                          {label}
                        </span>
                        <div className="inline-flex rounded-md border border-slate-300 bg-slate-100 p-0.5">
                          {(['R$', '%'] as const).map((opcao) => (
                            <button
                              key={opcao}
                              type="button"
                              onClick={() =>
                                setExtrasModo((prev) => ({
                                  ...prev,
                                  [key]: opcao,
                                }))
                              }
                              className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                                modo === opcao
                                  ? 'bg-[#1E7B4A] text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opcao}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={extrasReais[key]}
                        onChange={(e) =>
                          setExtrasReais((prev) => ({
                            ...prev,
                            [key]: Number(e.target.value),
                          }))
                        }
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-base sm:text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                      />
                    </div>
                  );
                })}
                <label>
                  <span className="block text-xs font-medium text-slate-600">
                    Comissão (%)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={comissaoPct}
                    onChange={(e) =>
                      setComissaoPct(
                        Math.min(100, Math.max(0, Number(e.target.value)))
                      )
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-right font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6 lg:col-span-5">
              <h3 className="mb-3 text-base font-semibold text-slate-900">
                Totais
              </h3>
              <table className="w-full border-collapse text-sm">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2 text-slate-600">Chapas</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {String(calculo.qtd).padStart(3, '0')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">m² bruto</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {fmtCent(calculo.m2BrutoCent)} m²
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">m² líquido</td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {fmtCent(calculo.m2LiqCent)} m²
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-semibold text-slate-900">Total</td>
                    <td className="py-2 text-right font-mono font-bold text-[#1E7B4A] tabular-nums">
                      R$ {fmtCent(calculo.total)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">
                      Comissão ({comissaoPct}%)
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      R$ {fmtCent(comissaoCent)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          </div>
        </div>
      )}

      {aba === 'testes' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-3">Caso</th>
                <th className="px-4 py-3">Obtido</th>
                <th className="px-4 py-3 text-right">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {casosTeste.map((c) => (
                <tr key={c.nome}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {c.nome}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                    {c.obtido}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${
                      c.passou ? 'text-[#1E7B4A]' : 'text-red-700'
                    }`}
                  >
                    {c.passou ? 'PASSOU' : 'FALHOU'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {aba === 'modelo' && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 text-sm text-slate-700">
          <p className="mb-3 font-medium text-slate-900">
            Coleções do Firestore configuradas:
          </p>
          <ul className="space-y-1.5 font-mono text-xs">
            <li>usuarios/{'{uid}'}</li>
            <li>convites/{'{email}'}</li>
            <li>empresas/{'{eid}'}</li>
            <li>empresas/{'{eid}'}/config/numeracao</li>
            <li>empresas/{'{eid}'}/clientes/{'{id}'}</li>
            <li>
              empresas/{'{eid}'}/materiais/{'{id}'} ({MATERIAL_TIPOS.join(', ')})
            </li>
            <li>
              empresas/{'{eid}'}/pedidos/{'{id}'} ({DOCS_FINANCEIRO.join(', ')})
            </li>
          </ul>
        </section>
      )}

      {aba === 'decisoes' && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <ul className="divide-y divide-slate-200 text-sm text-slate-700">
            <li className="py-2">Espessura (ESP) em centímetros.</li>
            <li className="py-2">
              Desconto em cm por item (0, 3, 4 ou 5) e materiais editáveis pelo dono.
            </li>
            <li className="py-2">
              Comissão editável pelo vendedor por pedido e oculta no PDF do cliente.
            </li>
            <li className="py-2">
              Numeração inicial da DLI GRANITOS: 4859 (primeiro pedido sai como 0004860).
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}
