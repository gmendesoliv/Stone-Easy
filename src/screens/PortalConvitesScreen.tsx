import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, FileText, KeyRound, Link2, Mail, Trash2 } from 'lucide-react';
import {
  alternarStatusCodigoConvite,
  cancelarConvite,
  criarConvitePorSuperadmin,
  excluirCodigoConvite,
  gerarCodigoConvite,
  listarEmpresas,
  listarTodosCodigosConvite,
  listarTodosConvites,
} from '../services/firestoreService.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import {
  montarLinkConvite,
  montarMensagemTutorialConvite,
  obterUrlBaseConvite,
} from '../lib/tutorialConvite.ts';
import { ConfigLinkConviteBar } from '../components/ConfigLinkConviteBar.tsx';
import type { CodigoConvite, Convite, Empresa } from '../types/models.ts';

export function PortalConvitesScreen({
  superadminUid,
}: {
  superadminUid: string;
}) {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [codigos, setCodigos] = useState<CodigoConvite[]>([]);
  const [convites, setConvites] = useState<Convite[]>([]);
  const [carregando, setCarregando] = useState(true);

  const [empresaId, setEmpresaId] = useState('');
  const [perfil, setPerfil] = useState<'dono' | 'vendedor'>('dono');
  const [usoUnico, setUsoUnico] = useState(true);
  const [emailConvite, setEmailConvite] = useState('');
  const [filtroEmpresaId, setFiltroEmpresaId] = useState('todas');

  const [gerandoCodigo, setGerandoCodigo] = useState(false);
  const [liberandoEmail, setLiberandoEmail] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [copiadoItem, setCopiadoItem] = useState('');
  const [urlBaseConvite, setUrlBaseConvite] = useState(() =>
    obterUrlBaseConvite()
  );

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const [listaEmp, listaCodigos, listaConvites] = await Promise.all([
        listarEmpresas(),
        listarTodosCodigosConvite(),
        listarTodosConvites(),
      ]);
      setEmpresas(listaEmp);
      setCodigos(listaCodigos);
      setConvites(listaConvites);
      setEmpresaId((atual) =>
        atual && listaEmp.some((e) => e.id === atual)
          ? atual
          : listaEmp[0]?.id || ''
      );
    } catch (err) {
      setErro(
        formatarErroFirestore(
          err,
          'Não foi possível carregar o portal de convites.'
        )
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const copiarTexto = async (chave: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoItem(chave);
      setTimeout(() => setCopiadoItem(''), 2000);
    } catch {
      setCopiadoItem('');
    }
  };

  const empresaSelecionada = empresas.find((e) => e.id === empresaId);

  const handleGerarCodigo = async () => {
    setErro('');
    setSucesso('');
    if (!empresaSelecionada) {
      setErro('Cadastre ou selecione uma empresa primeiro.');
      return;
    }

    setGerandoCodigo(true);
    try {
      const novo = await gerarCodigoConvite(
        empresaSelecionada.id,
        empresaSelecionada.nome,
        perfil,
        usoUnico,
        superadminUid
      );
      setSucesso(
        `Código ${novo.codigo} gerado para ${
          perfil === 'dono' ? 'Dono' : 'Vendedor'
        } da empresa "${empresaSelecionada.nome}". Envie o código ou o link para a pessoa usar.`
      );
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível gerar o código de convite.')
      );
    } finally {
      setGerandoCodigo(false);
    }
  };

  const handleLiberarEmail = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');
    if (!empresaSelecionada) {
      setErro('Selecione uma empresa.');
      return;
    }
    const emailLimpo = emailConvite.trim().toLowerCase();
    if (!emailLimpo || !emailLimpo.includes('@')) {
      setErro('Informe um e-mail válido.');
      return;
    }

    setLiberandoEmail(true);
    try {
      await criarConvitePorSuperadmin(
        empresaSelecionada.id,
        emailLimpo,
        perfil
      );
      setEmailConvite('');
      setSucesso(
        `E-mail ${emailLimpo} liberado como ${
          perfil === 'dono' ? 'Dono' : 'Vendedor'
        } da empresa "${empresaSelecionada.nome}". Basta essa pessoa entrar na aba "Primeiro acesso" com esse e-mail.`
      );
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível liberar o e-mail.')
      );
    } finally {
      setLiberandoEmail(false);
    }
  };

  const handleAlternarStatus = async (c: CodigoConvite) => {
    setErro('');
    setSucesso('');
    try {
      await alternarStatusCodigoConvite(c.codigo, !c.ativo);
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível alterar o status do código.')
      );
    }
  };

  const handleExcluirCodigo = async (codigo: string) => {
    setErro('');
    setSucesso('');
    try {
      await excluirCodigoConvite(codigo);
      setSucesso(`Código ${codigo} excluído.`);
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível excluir o código.')
      );
    }
  };

  const handleRemoverConviteEmail = async (email: string) => {
    setErro('');
    setSucesso('');
    try {
      await cancelarConvite(email);
      setSucesso(`Convite de ${email} removido.`);
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível remover o convite.')
      );
    }
  };

  const nomeEmpresaPorId = (eid: string) =>
    empresas.find((e) => e.id === eid)?.nome || eid;

  const codigosFiltrados =
    filtroEmpresaId === 'todas'
      ? codigos
      : codigos.filter((c) => c.empresaId === filtroEmpresaId);

  const convitesFiltrados =
    filtroEmpresaId === 'todas'
      ? convites
      : convites.filter((c) => c.empresaId === filtroEmpresaId);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-lg font-bold text-slate-900">
            Portal de Convites e Códigos de Acesso
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Gere códigos separados para <strong>Dono</strong> ou{' '}
            <strong>Vendedor</strong> de qualquer empresa. Quem usar um{' '}
            <strong>código</strong> entra direto em{' '}
            <strong>Primeiro acesso</strong>, sem precisar verificar o e-mail;
            quem for liberado apenas por e-mail continua confirmando o link no
            e-mail.
          </p>
        </div>

        {empresas.length === 0 && !carregando ? (
          <p className="mt-4 text-sm text-slate-600">
            Cadastre uma empresa na aba <strong>Empresas</strong> primeiro para
            gerar convites.
          </p>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="block text-xs font-medium text-slate-700">
                  Empresa
                </span>
                <select
                  value={empresaId}
                  onChange={(e) => setEmpresaId(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                >
                  {empresas.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nome}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <span className="block text-xs font-medium text-slate-700">
                  Perfil do acesso
                </span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPerfil('dono');
                      setUsoUnico(true);
                    }}
                    className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold transition-colors ${
                      perfil === 'dono'
                        ? 'border-[#1E7B4A] bg-emerald-50 text-[#1E7B4A]'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Dono da empresa
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerfil('vendedor')}
                    className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold transition-colors ${
                      perfil === 'vendedor'
                        ? 'border-[#1E7B4A] bg-emerald-50 text-[#1E7B4A]'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Vendedor
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <KeyRound className="h-4 w-4 text-[#1E7B4A]" />
                  <span>Gerar Código de Convite</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Ideal para enviar por WhatsApp. A pessoa usa o código ou abre
                  o link direto.
                </p>

                <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="usoUnicoPortal"
                      checked={usoUnico}
                      onChange={() => setUsoUnico(true)}
                      className="accent-[#1E7B4A]"
                    />
                    Uso único (desativa após 1 cadastro)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="usoUnicoPortal"
                      checked={!usoUnico}
                      onChange={() => setUsoUnico(false)}
                      className="accent-[#1E7B4A]"
                    />
                    Vários usos (até você desativar)
                  </label>
                </div>

                <button
                  type="button"
                  disabled={gerandoCodigo || !empresaSelecionada}
                  onClick={handleGerarCodigo}
                  className="mt-4 min-h-[44px] w-full rounded-lg bg-[#1E7B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
                >
                  {gerandoCodigo
                    ? 'Gerando código...'
                    : `Gerar código de ${
                        perfil === 'dono' ? 'Dono' : 'Vendedor'
                      }`}
                </button>
              </div>

              <form
                onSubmit={handleLiberarEmail}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Mail className="h-4 w-4 text-[#1E7B4A]" />
                  <span>Ou liberar por E-mail direto</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Quando você já sabe o e-mail exato da pessoa, basta liberar
                  aqui para ela entrar em <strong>Primeiro acesso</strong>.
                </p>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="email"
                    required
                    value={emailConvite}
                    onChange={(e) => setEmailConvite(e.target.value)}
                    placeholder="pessoa@empresa.com"
                    className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={liberandoEmail || !empresaSelecionada}
                    className="min-h-[44px] rounded-lg border border-[#1E7B4A] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E7B4A] hover:bg-emerald-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {liberandoEmail ? 'Liberando...' : 'Liberar e-mail'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {erro && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {erro}
          </p>
        )}
        {sucesso && (
          <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {sucesso}
          </p>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Códigos de Acesso Criados
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Para enviar no WhatsApp: clique em <strong>Tutorial</strong> para
              copiar as instruções e depois em <strong>Código</strong> para
              mandar só o código em uma mensagem separada.
            </p>
          </div>
          <select
            value={filtroEmpresaId}
            onChange={(e) => setFiltroEmpresaId(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 focus:border-[#1E7B4A] focus:outline-none"
          >
            <option value="todas">Todas as empresas</option>
            {empresas.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.nome}
              </option>
            ))}
          </select>
        </div>

        <ConfigLinkConviteBar
          urlBase={urlBaseConvite}
          onChangeUrlBase={setUrlBaseConvite}
        />

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : codigosFiltrados.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhum código gerado ainda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3">Empresa</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {codigosFiltrados.map((c) => {
                  const link = montarLinkConvite(c.codigo, urlBaseConvite);
                  const chaveCod = `cod-${c.codigo}`;
                  const chaveLink = `lnk-${c.codigo}`;
                  const chaveTut = `tut-${c.codigo}`;
                  const nomeEmp = c.empresaNome || nomeEmpresaPorId(c.empresaId);
                  const msgTutorial = montarMensagemTutorialConvite({
                    empresaNome: nomeEmp,
                    perfil: c.perfil,
                    codigo: c.codigo,
                    link,
                  });
                  return (
                    <tr key={c.codigo}>
                      <td className="px-4 py-3 font-mono text-sm font-bold text-slate-900 whitespace-nowrap">
                        {c.codigo}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {nomeEmp}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-medium ${
                            c.perfil === 'dono'
                              ? 'text-slate-900'
                              : 'text-[#1E7B4A]'
                          }`}
                        >
                          {c.perfil === 'dono' ? 'Dono' : 'Vendedor'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {c.usoUnico !== false ? 'Uso único' : 'Vários usos'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {c.ativo ? (
                          <span className="font-semibold text-[#1E7B4A]">
                            Ativo
                          </span>
                        ) : (
                          <div>
                            <span className="font-semibold text-slate-500">
                              {c.usadoPorEmail ? 'Utilizado' : 'Desativado'}
                            </span>
                            {c.usadoPorEmail && (
                              <span className="block text-[11px] text-slate-500">
                                {c.usadoPorEmail}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => copiarTexto(chaveCod, c.codigo)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {copiadoItem === chaveCod ? (
                              <Check className="h-3.5 w-3.5 text-[#1E7B4A]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            {copiadoItem === chaveCod ? 'Copiado' : 'Código'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copiarTexto(chaveLink, link)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {copiadoItem === chaveLink ? (
                              <Check className="h-3.5 w-3.5 text-[#1E7B4A]" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5" />
                            )}
                            {copiadoItem === chaveLink ? 'Copiado' : 'Link'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copiarTexto(chaveTut, msgTutorial)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded border border-[#1E7B4A]/40 bg-[#1E7B4A]/5 px-2.5 py-1 text-xs font-semibold text-[#1E7B4A] hover:bg-[#1E7B4A]/10 whitespace-nowrap"
                          >
                            {copiadoItem === chaveTut ? (
                              <Check className="h-3.5 w-3.5 text-[#1E7B4A]" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" />
                            )}
                            {copiadoItem === chaveTut
                              ? 'Tutorial copiado'
                              : 'Tutorial'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAlternarStatus(c)}
                            className="min-h-[34px] rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {c.ativo ? 'Desativar' : 'Ativar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExcluirCodigo(c.codigo)}
                            aria-label={`Excluir código ${c.codigo}`}
                            className="inline-flex min-h-[34px] items-center rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {convitesFiltrados.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
            <h2 className="text-base font-semibold text-slate-900">
              Convites por E-mail Pendentes
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">E-mail</th>
                  <th className="px-4 py-3">Empresa</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {convitesFiltrados.map((c) => (
                  <tr key={c.email}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {c.email}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {nomeEmpresaPorId(c.empresaId)}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {c.perfil === 'dono' ? 'Dono' : 'Vendedor'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleRemoverConviteEmail(c.email)}
                        className="min-h-[34px] rounded border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Remover
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
