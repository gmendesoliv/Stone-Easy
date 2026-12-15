import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, ListPlus, X } from 'lucide-react';
import {
  atualizarMaterial,
  criarMateriaisEmLote,
  criarMaterial,
  excluirMaterial,
  listarMateriais,
} from '../services/firestoreService.ts';
import { DESCONTOS_CM, type DescontoCm } from '../lib/calculo.ts';
import { normalizarTextoBusca } from '../lib/lancamentoRapido.ts';
import {
  MATERIAIS_COMUNS_CATALOGO,
  descontoPadraoPorTipo,
} from '../lib/materiaisComuns.ts';
import {
  MATERIAL_TIPOS,
  formatarNomeMaterial,
  normalizarTipoMaterial,
  type Material,
  type MaterialTipo,
} from '../types/models.ts';

export function MateriaisScreen({ empresaId }: { empresaId: string }) {
  const [materiais, setMateriais] = useState<Material[]>([]);
  const [tipo, setTipo] = useState<MaterialTipo>('Granito');
  const [nome, setNome] = useState('');
  const [descPadraoCm, setDescPadraoCm] = useState<DescontoCm>(4);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState<
    string | null
  >(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [mostrarCatalogo, setMostrarCatalogo] = useState(false);
  const [filtroCatalogo, setFiltroCatalogo] = useState<'todos' | MaterialTipo>(
    'todos'
  );
  const [modoDescontoLote, setModoDescontoLote] = useState<
    'auto' | '0' | '3' | '4' | '5'
  >('auto');
  const [selecionadosCatalogo, setSelecionadosCatalogo] = useState<string[]>(
    []
  );
  const [importandoLote, setImportandoLote] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const lista = await listarMateriais(empresaId);
      setMateriais(lista);
    } catch {
      setErro('Não foi possível carregar os materiais.');
    } finally {
      setCarregando(false);
    }
  }, [empresaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const limparFormulario = () => {
    setEditandoId(null);
    setTipo('Granito');
    setNome('');
    setDescPadraoCm(4);
  };

  const iniciarEdicao = (m: Material) => {
    setErro('');
    setSucesso('');
    setEditandoId(m.id);
    setTipo(normalizarTipoMaterial(m.tipo));
    setNome(m.nome);
    setDescPadraoCm(m.descPadraoCm);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');

    const nomeLimpo = formatarNomeMaterial(nome);
    if (!nomeLimpo) {
      setErro('Informe o nome da pedra.');
      return;
    }

    const payload: Omit<Material, 'id'> = {
      tipo,
      nome: nomeLimpo,
      descPadraoCm,
    };

    setSalvando(true);
    try {
      if (editandoId) {
        await atualizarMaterial(empresaId, editandoId, payload);
        setSucesso('Material atualizado com sucesso.');
      } else {
        await criarMaterial(empresaId, payload);
        setSucesso('Material cadastrado com sucesso.');
      }
      limparFormulario();
      await carregar();
    } catch {
      setErro('Não foi possível salvar o material.');
    } finally {
      setSalvando(false);
    }
  };

  const nomesExistentesSet = useMemo(() => {
    const s = new Set<string>();
    for (const m of materiais) {
      s.add(normalizarTextoBusca(m.nome));
    }
    return s;
  }, [materiais]);

  const materiaisFaltantes = useMemo(
    () =>
      MATERIAIS_COMUNS_CATALOGO.filter(
        (c) => !nomesExistentesSet.has(normalizarTextoBusca(c.nome))
      ),
    [nomesExistentesSet]
  );

  const catalogoFiltrado = useMemo(
    () =>
      MATERIAIS_COMUNS_CATALOGO.filter(
        (c) => filtroCatalogo === 'todos' || c.tipo === filtroCatalogo
      ),
    [filtroCatalogo]
  );

  const abrirCatalogoComuns = () => {
    setErro('');
    setSucesso('');
    setSelecionadosCatalogo(materiaisFaltantes.map((m) => m.nome));
    setMostrarCatalogo((v) => !v);
  };

  const alternarSelecionadoCatalogo = (nomeItem: string) => {
    setSelecionadosCatalogo((prev) =>
      prev.includes(nomeItem)
        ? prev.filter((n) => n !== nomeItem)
        : [...prev, nomeItem]
    );
  };

  const resolverDescontoItem = (padraoItem: DescontoCm): DescontoCm => {
    if (modoDescontoLote === 'auto') return padraoItem;
    return Number(modoDescontoLote) as DescontoCm;
  };

  const handleImportarLote = async () => {
    setErro('');
    setSucesso('');

    const selecionadosSet = new Set(selecionadosCatalogo);
    const paraCriar: Omit<Material, 'id'>[] = MATERIAIS_COMUNS_CATALOGO.filter(
      (c) =>
        selecionadosSet.has(c.nome) &&
        !nomesExistentesSet.has(normalizarTextoBusca(c.nome))
    ).map((c) => ({
      tipo: c.tipo,
      nome: formatarNomeMaterial(c.nome),
      descPadraoCm: resolverDescontoItem(c.descPadraoCm),
    }));

    if (paraCriar.length === 0) {
      setErro('Selecione pelo menos um material que ainda não esteja cadastrado.');
      return;
    }

    setImportandoLote(true);
    try {
      const total = await criarMateriaisEmLote(empresaId, paraCriar);
      setSucesso(
        `${total} material(is) lançado(s) no catálogo da empresa no mesmo padrão do cadastro manual.`
      );
      setMostrarCatalogo(false);
      await carregar();
    } catch {
      setErro('Não foi possível lançar a lista de materiais.');
    } finally {
      setImportandoLote(false);
    }
  };

  const handleExcluir = async (id: string) => {
    setErro('');
    setSucesso('');
    try {
      await excluirMaterial(empresaId, id);
      setConfirmandoExclusaoId(null);
      setSucesso('Material excluído.');
      if (editandoId === id) {
        limparFormulario();
      }
      await carregar();
    } catch {
      setErro('Não foi possível excluir o material.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {editandoId ? 'Editar Material' : 'Cadastrar Material'}
            </h1>
            <p className="text-sm text-slate-500">
              O vendedor usa estes materiais no autocompletar do pedido e
              informa o valor por m² na hora da venda.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!editandoId && (
              <button
                type="button"
                onClick={abrirCatalogoComuns}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1E7B4A] bg-emerald-50/70 px-3.5 py-2 text-xs font-semibold text-[#1E7B4A] hover:bg-emerald-100"
              >
                <ListPlus className="h-4 w-4" />
                {mostrarCatalogo
                  ? 'Fechar lista comum'
                  : materiaisFaltantes.length > 0
                  ? `Puxar materiais comuns (${materiaisFaltantes.length})`
                  : 'Ver lista comum'}
              </button>
            )}
            {editandoId && (
              <button
                type="button"
                onClick={limparFormulario}
                className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar edição
              </button>
            )}
          </div>
        </div>

        {mostrarCatalogo && !editandoId && (
          <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Catálogo de materiais mais comuns
                </h2>
                <p className="text-xs text-slate-600">
                  Marque os materiais desejados e lance tudo de uma vez no
                  mesmo padrão do cadastro manual (os já cadastrados não são
                  duplicados).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMostrarCatalogo(false)}
                aria-label="Fechar lista comum"
                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['todos', ...MATERIAL_TIPOS.filter((t) => t !== 'Glass')] as const).map(
                  (tipoFiltro) => (
                    <button
                      key={tipoFiltro}
                      type="button"
                      onClick={() => setFiltroCatalogo(tipoFiltro)}
                      className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium ${
                        filtroCatalogo === tipoFiltro
                          ? 'bg-[#1E7B4A] text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {tipoFiltro === 'todos' ? 'Todos' : tipoFiltro}
                    </button>
                  )
                )}
              </div>

              <label className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-700">Desconto:</span>
                <select
                  value={modoDescontoLote}
                  onChange={(e) =>
                    setModoDescontoLote(
                      e.target.value as 'auto' | '0' | '3' | '4' | '5'
                    )
                  }
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-[#1E7B4A] focus:outline-none"
                >
                  <option value="auto">
                    Padrão (4 cm comuns · 0 cm Lâmina/Quartzo/Nano)
                  </option>
                  <option value="4">Todos 4 cm</option>
                  <option value="0">Todos sem desconto (0 cm)</option>
                  <option value="3">Todos 3 cm</option>
                  <option value="5">Todos 5 cm</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelecionadosCatalogo(
                    materiaisFaltantes.map((m) => m.nome)
                  )
                }
                className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Marcar todos novos ({materiaisFaltantes.length})
              </button>
              <button
                type="button"
                onClick={() => setSelecionadosCatalogo([])}
                className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Desmarcar todos
              </button>
            </div>

            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {catalogoFiltrado.map((c) => {
                const jaCadastrado = nomesExistentesSet.has(
                  normalizarTextoBusca(c.nome)
                );
                const marcado =
                  !jaCadastrado && selecionadosCatalogo.includes(c.nome);
                const descEfetivo = resolverDescontoItem(c.descPadraoCm);

                return (
                  <label
                    key={`${c.tipo}-${c.nome}`}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      jaCadastrado
                        ? 'border-slate-200 bg-slate-100/80 text-slate-400'
                        : marcado
                        ? 'cursor-pointer border-[#1E7B4A] bg-white text-slate-900'
                        : 'cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={jaCadastrado}
                        checked={marcado}
                        onChange={() => alternarSelecionadoCatalogo(c.nome)}
                        className="h-4 w-4 rounded border-slate-300 text-[#1E7B4A] focus:ring-[#1E7B4A]"
                      />
                      <span className="truncate font-medium">{c.nome}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {jaCadastrado ? (
                        <span className="inline-flex items-center gap-0.5 font-medium text-[#1E7B4A]">
                          <Check className="h-3 w-3" />
                          Já salvo
                        </span>
                      ) : (
                        `${c.tipo} · ${
                          descEfetivo === 0 ? '0 cm' : `${descEfetivo} cm`
                        }`
                      )}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200 pt-3">
              <span className="text-xs font-medium text-slate-700">
                {selecionadosCatalogo.length} selecionado(s) para lançamento
              </span>
              <button
                type="button"
                disabled={importandoLote || selecionadosCatalogo.length === 0}
                onClick={handleImportarLote}
                className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#17633b] disabled:opacity-50"
              >
                {importandoLote
                  ? 'Lançando materiais...'
                  : `Lançar ${selecionadosCatalogo.length} materiais`}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Tipo
              </span>
              <select
                value={tipo}
                onChange={(e) => {
                  const novoTipo = e.target.value as MaterialTipo;
                  setTipo(novoTipo);
                  if (!editandoId) {
                    setDescPadraoCm(descontoPadraoPorTipo(novoTipo));
                  }
                }}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              >
                {MATERIAL_TIPOS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Nome da pedra *
              </span>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                onBlur={() => setNome((prev) => formatarNomeMaterial(prev))}
                placeholder="Ex.: Preto São Gabriel"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Desconto padrão
              </span>
              <select
                value={descPadraoCm}
                onChange={(e) =>
                  setDescPadraoCm(Number(e.target.value) as DescontoCm)
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              >
                {DESCONTOS_CM.map((d) => (
                  <option key={d} value={d}>
                    {d === 0 ? 'sem desconto' : `${d} cm`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {erro && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {erro}
            </p>
          )}
          {sucesso && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              {sucesso}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={salvando}
              className="min-h-[44px] rounded-lg bg-[#1E7B4A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
            >
              {salvando
                ? 'Salvando...'
                : editandoId
                ? 'Salvar alterações'
                : 'Cadastrar material'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Materiais Cadastrados ({materiais.length})
          </h2>
        </div>

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : materiais.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhum material cadastrado ainda.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {materiais.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="text-sm text-slate-900">
                  <span className="font-medium">
                    {formatarNomeMaterial(m.nome)}
                  </span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span>
                    {m.descPadraoCm === 0
                      ? 'sem desconto'
                      : `desc. ${m.descPadraoCm} cm`}
                  </span>
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="text-xs text-slate-500">
                    {normalizarTipoMaterial(m.tipo)}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => iniciarEdicao(m)}
                    className="min-h-[36px] rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Editar
                  </button>
                  {confirmandoExclusaoId === m.id ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleExcluir(m.id)}
                        className="min-h-[36px] rounded-md bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmandoExclusaoId(null)}
                        className="min-h-[36px] rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600"
                      >
                        Cancelar
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmandoExclusaoId(m.id)}
                      className="min-h-[36px] rounded-md border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      Excluir
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
