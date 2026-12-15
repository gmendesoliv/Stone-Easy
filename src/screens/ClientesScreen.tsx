import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  atualizarCliente,
  criarCliente,
  excluirCliente,
  listarClientes,
} from '../services/firestoreService.ts';
import {
  consultarCnpjBrasilApi,
  formatarCNPJ,
  soDigitos,
} from '../lib/cnpj.ts';
import {
  formatarNomeProprio,
  type Cliente,
  type PerfilUsuario,
} from '../types/models.ts';

type FormCliente = Omit<Cliente, 'id'>;

const CLIENTE_VAZIO: FormCliente = {
  nome: '',
  cnpj: '',
  ie: '',
  endereco: '',
  cidade: '',
  uf: '',
  cep: '',
  fone: '',
  contato: '',
  contato2: '',
  email: '',
};

export function ClientesScreen({
  empresaId,
  perfil,
}: {
  empresaId: string;
  perfil: PerfilUsuario;
}) {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState('');
  const [form, setForm] = useState<FormCliente>(CLIENTE_VAZIO);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmandoExclusaoId, setConfirmandoExclusaoId] = useState<
    string | null
  >(null);
  const [carregando, setCarregando] = useState(true);
  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [avisoConferenciaCnpj, setAvisoConferenciaCnpj] = useState('');
  const ultimoCnpjBuscadoRef = useRef<string>('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const lista = await listarClientes(empresaId);
      setClientes(lista);
    } catch {
      setErro('Não foi possível carregar os clientes.');
    } finally {
      setCarregando(false);
    }
  }, [empresaId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const executarBuscaCnpj = async (cnpjTexto: string) => {
    const digitos = soDigitos(cnpjTexto);
    if (digitos.length !== 14) {
      setErro('Informe um CNPJ válido com 14 dígitos.');
      return;
    }
    setErro('');
    setAvisoConferenciaCnpj('');
    setBuscandoCnpj(true);
    ultimoCnpjBuscadoRef.current = digitos;
    try {
      const dados = await consultarCnpjBrasilApi(digitos);
      setForm((prev) => ({
        ...prev,
        cnpj: formatarCNPJ(dados.cnpj),
        nome: dados.razaoSocial || prev.nome,
        endereco: dados.endereco || prev.endereco,
        cidade: dados.cidade || prev.cidade,
        uf: dados.uf || prev.uf,
        cep: dados.cep || prev.cep,
        fone: dados.fone || prev.fone,
        email: dados.email || prev.email,
      }));
      setAvisoConferenciaCnpj(
        'Atenção: dados preenchidos automaticamente pela consulta do CNPJ. Confira se nome, endereço, telefone, e-mail e Inscrição Estadual (IE) estão corretos antes de salvar.'
      );
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : 'Erro ao consultar o CNPJ.'
      );
    } finally {
      setBuscandoCnpj(false);
    }
  };

  const handleCnpjChange = (valor: string) => {
    const formatado = formatarCNPJ(valor);
    setForm((prev) => ({ ...prev, cnpj: formatado }));
    const digitos = soDigitos(formatado);
    if (
      digitos.length === 14 &&
      !editandoId &&
      ultimoCnpjBuscadoRef.current !== digitos
    ) {
      void executarBuscaCnpj(digitos);
    }
  };

  const iniciarEdicao = (c: Cliente) => {
    setErro('');
    setSucesso('');
    setAvisoConferenciaCnpj('');
    setEditandoId(c.id);
    ultimoCnpjBuscadoRef.current = soDigitos(c.cnpj || '');
    setForm({
      nome: c.nome || '',
      cnpj: c.cnpj ? formatarCNPJ(c.cnpj) : '',
      ie: c.ie || '',
      endereco: c.endereco || '',
      cidade: c.cidade || '',
      uf: c.uf || '',
      cep: c.cep || '',
      fone: c.fone || '',
      contato: c.contato || '',
      contato2: c.contato2 || '',
      email: c.email || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelarEdicao = () => {
    setEditandoId(null);
    setForm(CLIENTE_VAZIO);
    ultimoCnpjBuscadoRef.current = '';
    setErro('');
    setAvisoConferenciaCnpj('');
  };

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');
    if (!form.nome.trim()) {
      setErro('Informe o nome / razão social do cliente.');
      return;
    }

    const payload: FormCliente = {
      nome: formatarNomeProprio(form.nome),
      cnpj: soDigitos(form.cnpj),
      ie: form.ie.trim(),
      endereco: formatarNomeProprio(form.endereco),
      cidade: formatarNomeProprio(form.cidade),
      uf: form.uf.trim().toUpperCase(),
      cep: form.cep.trim(),
      fone: form.fone.trim(),
      contato: formatarNomeProprio(form.contato),
      contato2: formatarNomeProprio(form.contato2),
      email: form.email.trim().toLowerCase(),
    };

    setSalvando(true);
    try {
      if (editandoId) {
        await atualizarCliente(empresaId, editandoId, payload);
        setSucesso('Cliente atualizado com sucesso.');
        setEditandoId(null);
      } else {
        await criarCliente(empresaId, payload);
        setSucesso('Cliente cadastrado com sucesso.');
      }
      setForm(CLIENTE_VAZIO);
      ultimoCnpjBuscadoRef.current = '';
      setAvisoConferenciaCnpj('');
      await carregar();
    } catch {
      setErro('Não foi possível salvar o cliente.');
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluir = async (id: string) => {
    setErro('');
    setSucesso('');
    try {
      await excluirCliente(empresaId, id);
      setConfirmandoExclusaoId(null);
      setSucesso('Cliente excluído.');
      if (editandoId === id) {
        cancelarEdicao();
      }
      await carregar();
    } catch {
      setErro('Não foi possível excluir o cliente.');
    }
  };

  const clientesFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const digitosBusca = soDigitos(termo);
    if (!termo) return clientes;
    return clientes.filter((c) => {
      const nomeMatch = c.nome.toLowerCase().includes(termo);
      const cnpjMatch =
        digitosBusca.length > 0 && soDigitos(c.cnpj || '').includes(digitosBusca);
      return nomeMatch || cnpjMatch;
    });
  }, [clientes, busca]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {editandoId ? 'Editar Cliente' : 'Cadastrar Cliente'}
            </h1>
            <p className="text-sm text-slate-500">
              Digite o CNPJ para preencher os dados automaticamente. A Inscrição
              Estadual é digitada à mão.
            </p>
          </div>
          {editandoId && (
            <button
              type="button"
              onClick={cancelarEdicao}
              className="min-h-[38px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <form onSubmit={handleSalvar} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-slate-700">
                CNPJ / CPF
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  value={form.cnpj}
                  onChange={(e) => handleCnpjChange(e.target.value)}
                  placeholder="00.000.000/0000-00"
                  className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={buscandoCnpj}
                  onClick={() => executarBuscaCnpj(form.cnpj)}
                  className="min-h-[44px] rounded-lg border border-[#1E7B4A] bg-white px-3.5 text-xs font-semibold text-[#1E7B4A] hover:bg-emerald-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {buscandoCnpj ? 'Buscando...' : 'Buscar CNPJ'}
                </button>
              </div>
            </div>

            <label className="sm:col-span-4">
              <span className="block text-xs font-medium text-slate-700">
                Nome / Razão social *
              </span>
              <input
                type="text"
                autoCapitalize="words"
                required
                value={form.nome}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    nome: formatarNomeProprio(prev.nome),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, nome: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Insc. Estadual (IE)
              </span>
              <input
                type="text"
                value={form.ie}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, ie: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-6">
              <span className="block text-xs font-medium text-slate-700">
                Endereço
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={form.endereco}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    endereco: formatarNomeProprio(prev.endereco),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, endereco: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Cidade
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={form.cidade}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    cidade: formatarNomeProprio(prev.cidade),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, cidade: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-1">
              <span className="block text-xs font-medium text-slate-700">
                UF
              </span>
              <input
                type="text"
                maxLength={2}
                value={form.uf}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    uf: e.target.value.toUpperCase(),
                  }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm uppercase focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-2">
              <span className="block text-xs font-medium text-slate-700">
                CEP
              </span>
              <input
                type="text"
                value={form.cep}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, cep: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Fone / Fax
              </span>
              <input
                type="text"
                value={form.fone}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, fone: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Contato I
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={form.contato}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    contato: formatarNomeProprio(prev.contato),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, contato: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                Contato II
              </span>
              <input
                type="text"
                autoCapitalize="words"
                value={form.contato2 || ''}
                onBlur={() =>
                  setForm((prev) => ({
                    ...prev,
                    contato2: formatarNomeProprio(prev.contato2),
                  }))
                }
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, contato2: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>

            <label className="sm:col-span-3">
              <span className="block text-xs font-medium text-slate-700">
                E-mail
              </span>
              <input
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, email: e.target.value }))
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
            </label>
          </div>

          {avisoConferenciaCnpj && (
            <p
              role="status"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-950"
            >
              {avisoConferenciaCnpj}
            </p>
          )}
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
                : 'Cadastrar cliente'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Clientes ({clientesFiltrados.length})
          </h2>
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou CNPJ..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none sm:w-72"
          />
        </div>

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : clientesFiltrados.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhum cliente encontrado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">CNPJ</th>
                  <th className="px-4 py-3">Cidade/UF</th>
                  <th className="px-4 py-3">Fone</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {clientesFiltrados.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {c.nome}
                      {c.contato && (
                        <span className="block text-xs font-normal text-slate-500">
                          Contato: {c.contato}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                      {c.cnpj ? formatarCNPJ(c.cnpj) : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {c.cidade ? `${c.cidade}/${c.uf}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {c.fone || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => iniciarEdicao(c)}
                          className="min-h-[36px] rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Editar
                        </button>
                        {perfil === 'dono' &&
                          (confirmandoExclusaoId === c.id ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleExcluir(c.id)}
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
                              onClick={() => setConfirmandoExclusaoId(c.id)}
                              className="min-h-[36px] rounded-md border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              Excluir
                            </button>
                          ))}
                      </div>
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
