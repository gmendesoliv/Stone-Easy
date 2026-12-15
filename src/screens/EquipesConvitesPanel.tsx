import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, FileText, KeyRound, Link2, Trash2 } from 'lucide-react';
import {
  alternarStatusCodigoConvite,
  alterarStatusUsuario,
  cancelarConvite,
  criarConviteVendedor,
  excluirCodigoConvite,
  gerarCodigoConvite,
  listarCodigosEmpresa,
  listarConvitesEmpresa,
  listarUsuariosEmpresa,
} from '../services/firestoreService.ts';
import {
  montarLinkConvite,
  montarMensagemTutorialConvite,
  obterUrlBaseConvite,
} from '../lib/tutorialConvite.ts';
import { ConfigLinkConviteBar } from '../components/ConfigLinkConviteBar.tsx';
import type { CodigoConvite, Convite, Usuario } from '../types/models.ts';

export function EquipesConvitesPanel({
  empresaId,
  empresaNome,
  usuarioAtualUid,
}: {
  empresaId: string;
  empresaNome: string;
  usuarioAtualUid: string;
}) {
  const [emailConvite, setEmailConvite] = useState('');
  const [convites, setConvites] = useState<Convite[]>([]);
  const [codigos, setCodigos] = useState<CodigoConvite[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [usoUnico, setUsoUnico] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [gerandoCodigo, setGerandoCodigo] = useState(false);
  const [copiadoItem, setCopiadoItem] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const [urlBaseConvite, setUrlBaseConvite] = useState(() =>
    obterUrlBaseConvite()
  );

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const [listaConvites, listaCodigos, listaUsuarios] = await Promise.all([
        listarConvitesEmpresa(empresaId),
        listarCodigosEmpresa(empresaId),
        listarUsuariosEmpresa(empresaId),
      ]);
      setConvites(listaConvites);
      setCodigos(listaCodigos);
      setUsuarios(listaUsuarios);
    } catch {
      setErro('Não foi possível carregar os convites e usuários.');
    } finally {
      setCarregando(false);
    }
  }, [empresaId]);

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

  const handleGerarCodigoVendedor = async () => {
    setErro('');
    setMensagem('');
    setGerandoCodigo(true);
    try {
      const novo = await gerarCodigoConvite(
        empresaId,
        empresaNome,
        'vendedor',
        usoUnico,
        usuarioAtualUid
      );
      setMensagem(
        `Código de vendedor ${novo.codigo} gerado! Envie o código ou o link para o vendedor usar.`
      );
      await carregar();
    } catch {
      setErro('Não foi possível gerar o código de vendedor.');
    } finally {
      setGerandoCodigo(false);
    }
  };

  const handleAlternarCodigo = async (c: CodigoConvite) => {
    setErro('');
    setMensagem('');
    try {
      await alternarStatusCodigoConvite(c.codigo, !c.ativo);
      await carregar();
    } catch {
      setErro('Não foi possível alterar o status do código.');
    }
  };

  const handleExcluirCodigo = async (codigo: string) => {
    setErro('');
    setMensagem('');
    try {
      await excluirCodigoConvite(codigo);
      setMensagem(`Código ${codigo} excluído.`);
      await carregar();
    } catch {
      setErro('Não foi possível excluir o código.');
    }
  };

  const handleConvidar = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setMensagem('');
    const limpo = emailConvite.trim().toLowerCase();
    if (!limpo || !limpo.includes('@')) {
      setErro('Informe um e-mail válido para convidar.');
      return;
    }

    setSalvando(true);
    try {
      await criarConviteVendedor(empresaId, limpo);
      setEmailConvite('');
      setMensagem(
        `Acesso liberado para ${limpo}. Peça para o vendedor abrir o app e criar a senha na aba "Primeiro acesso".`
      );
      await carregar();
    } catch {
      setErro('Não foi possível criar o convite.');
    } finally {
      setSalvando(false);
    }
  };

  const handleCancelarConvite = async (email: string) => {
    setErro('');
    setMensagem('');
    try {
      await cancelarConvite(email);
      setMensagem(`Convite de ${email} cancelado.`);
      await carregar();
    } catch {
      setErro('Não foi possível cancelar o convite.');
    }
  };

  const handleAlternarStatus = async (u: Usuario) => {
    setErro('');
    setMensagem('');
    try {
      await alterarStatusUsuario(u.uid, !u.ativo);
      setMensagem(
        `${u.nome} foi ${!u.ativo ? 'ativado(a)' : 'desativado(a)'}.`
      );
      await carregar();
    } catch {
      setErro('Não foi possível alterar o status do usuário.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">
          Convidar Vendedor
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Gere um código de acesso para compartilhar ou libere diretamente pelo
          e-mail do vendedor.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-[#1E7B4A]" />
              <span>Código de Convite (Vendedor)</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="usoUnicoVend"
                  checked={usoUnico}
                  onChange={() => setUsoUnico(true)}
                  className="accent-[#1E7B4A]"
                />
                Uso único
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="usoUnicoVend"
                  checked={!usoUnico}
                  onChange={() => setUsoUnico(false)}
                  className="accent-[#1E7B4A]"
                />
                Vários usos
              </label>
            </div>
            <button
              type="button"
              disabled={gerandoCodigo}
              onClick={handleGerarCodigoVendedor}
              className="mt-3 min-h-[44px] w-full rounded-lg bg-[#1E7B4A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#17633b] disabled:opacity-60"
            >
              {gerandoCodigo ? 'Gerando...' : 'Gerar código de vendedor'}
            </button>
          </div>

          <form
            onSubmit={handleConvidar}
            className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
          >
            <p className="text-sm font-semibold text-slate-900">
              Ou liberar por e-mail
            </p>
            <p className="mt-1 text-xs text-slate-500">
              O vendedor cria a senha em Primeiro acesso usando este e-mail.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                required
                value={emailConvite}
                onChange={(e) => setEmailConvite(e.target.value)}
                placeholder="vendedor@empresa.com.br"
                className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none"
              />
              <button
                type="submit"
                disabled={salvando}
                className="min-h-[44px] rounded-lg border border-[#1E7B4A] bg-white px-4 py-2.5 text-sm font-semibold text-[#1E7B4A] hover:bg-emerald-50 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {salvando ? 'Liberando...' : 'Convidar vendedor'}
              </button>
            </div>
          </form>
        </div>

        {mensagem && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {mensagem}
          </p>
        )}
        {erro && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {erro}
          </p>
        )}
      </section>

      {codigos.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
            <h3 className="text-base font-semibold text-slate-900">
              Códigos de Acesso da Empresa
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Para enviar no WhatsApp: clique em <strong>Tutorial</strong> para
              mandar as instruções e depois em <strong>Código</strong> para enviar
              só o código em uma mensagem separada.
            </p>
          </div>
          <ConfigLinkConviteBar
            urlBase={urlBaseConvite}
            onChangeUrlBase={setUrlBaseConvite}
          />
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Código</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {codigos.map((c) => {
                  const link = montarLinkConvite(c.codigo, urlBaseConvite);
                  const chaveCod = `cod-${c.codigo}`;
                  const chaveLink = `lnk-${c.codigo}`;
                  const chaveTut = `tut-${c.codigo}`;
                  const msgTutorial = montarMensagemTutorialConvite({
                    empresaNome,
                    perfil: c.perfil,
                    codigo: c.codigo,
                    link,
                  });
                  return (
                    <tr key={c.codigo}>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {c.codigo}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{c.perfil}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {c.usoUnico !== false ? 'Uso único' : 'Vários usos'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {c.ativo ? (
                          <span className="font-semibold text-[#1E7B4A]">
                            Ativo
                          </span>
                        ) : (
                          <span className="font-medium text-slate-500">
                            {c.usadoPorEmail
                              ? `Usado (${c.usadoPorEmail})`
                              : 'Desativado'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => copiarTexto(chaveCod, c.codigo)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {copiadoItem === chaveCod ? (
                              <Check className="h-3.5 w-3.5 text-[#1E7B4A]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Código
                          </button>
                          <button
                            type="button"
                            onClick={() => copiarTexto(chaveLink, link)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {copiadoItem === chaveLink ? (
                              <Check className="h-3.5 w-3.5 text-[#1E7B4A]" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5" />
                            )}
                            Link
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
                            {copiadoItem === chaveTut ? 'Copiado' : 'Tutorial'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAlternarCodigo(c)}
                            className="min-h-[34px] rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <h3 className="text-base font-semibold text-slate-900">
            Convites por E-mail Pendentes
          </h3>
        </div>
        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : convites.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhum convite pendente no momento.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">E-mail</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {convites.map((c) => (
                  <tr key={c.email}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {c.email}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{c.perfil}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleCancelarConvite(c.email)}
                        className="min-h-[36px] rounded-md border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Cancelar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6">
          <h3 className="text-base font-semibold text-slate-900">
            Usuários da Empresa
          </h3>
        </div>
        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : usuarios.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">
            Nenhum usuário cadastrado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Nome</th>
                  <th className="px-4 py-3">E-mail</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {usuarios.map((u) => (
                  <tr key={u.uid}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {u.nome}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 text-slate-600">{u.perfil}</td>
                    <td
                      className={`px-4 py-3 font-medium ${
                        u.ativo ? 'text-[#1E7B4A]' : 'text-red-700'
                      }`}
                    >
                      {u.ativo ? 'Ativo' : 'Desativado'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.uid === usuarioAtualUid ? (
                        <span className="text-xs text-slate-400">Você</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAlternarStatus(u)}
                          className="min-h-[36px] rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {u.ativo ? 'Desativar' : 'Ativar'}
                        </button>
                      )}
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
