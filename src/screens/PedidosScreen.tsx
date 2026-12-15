import { useCallback, useEffect, useMemo, useState } from 'react';
import { fmtCent } from '../lib/calculo.ts';
import { formatarErroFirestore } from '../lib/erroFirestore.ts';
import {
  lerPreferenciaModeloRomaneio,
  normalizarModeloRomaneio,
} from '../lib/modeloRomaneio.ts';
import { gerarPDF } from '../lib/pdf.ts';
import {
  listarPedidos,
  numerarPendentes,
} from '../services/firestoreService.ts';
import type {
  Empresa,
  ModeloRomaneio,
  Pedido,
  Usuario,
} from '../types/models.ts';
import { PedidoDetalheScreen } from './PedidoDetalheScreen.tsx';
import { PedidoFormScreen } from './PedidoFormScreen.tsx';

function fmtDataBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function PedidosScreen({
  empresa,
  usuario,
  onNovoPedido,
  onGerarPdf,
  onAbrirTutorial,
  onAbrirSuporte,
  onAbrirLgpd,
  onAbrirMeuAcesso,
}: {
  empresa: Empresa;
  usuario: Usuario;
  onNovoPedido: () => void;
  onGerarPdf?: (
    pedido: Pedido,
    empresa: Empresa | null,
    modelo?: ModeloRomaneio
  ) => void;
  onAbrirTutorial?: () => void;
  onAbrirSuporte?: () => void;
  onAbrirLgpd?: () => void;
  onAbrirMeuAcesso?: () => void;
}) {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [busca, setBusca] = useState('');
  const [mostrarListagem, setMostrarListagem] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [sincronizando, setSincronizando] = useState(false);
  const [erro, setErro] = useState('');

  const [selecionado, setSelecionado] = useState<Pedido | null>(null);
  const [editando, setEditando] = useState<Pedido | null>(null);
  const [duplicando, setDuplicando] = useState<Pedido | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      const lista = await listarPedidos(
        empresa.id,
        usuario.perfil,
        usuario.uid
      );
      setPedidos(lista);
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível carregar os pedidos.')
      );
    } finally {
      setCarregando(false);
    }
  }, [empresa.id, usuario.perfil, usuario.uid]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const pendentesCount = useMemo(
    () => pedidos.filter((p) => p.numero === null).length,
    [pedidos]
  );

  const handleSincronizar = async () => {
    setSincronizando(true);
    setErro('');
    try {
      await numerarPendentes(empresa.id, usuario.perfil, usuario.uid);
      await carregar();
    } catch (err) {
      setErro(
        formatarErroFirestore(err, 'Não foi possível numerar os pedidos.')
      );
    } finally {
      setSincronizando(false);
    }
  };

  const pedidosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return pedidos;
    return pedidos.filter((p) => {
      const numStr =
        p.numero != null ? String(p.numero).padStart(4, '0') : 'aguardando';
      return (
        numStr.includes(termo) ||
        p.cliente.nome.toLowerCase().includes(termo) ||
        p.vendedorNome.toLowerCase().includes(termo)
      );
    });
  }, [pedidos, busca]);

  if (duplicando) {
    return (
      <PedidoFormScreen
        empresaId={empresa.id}
        empresa={empresa}
        usuario={usuario}
        pedidoInicial={duplicando}
        modoEdicao={false}
        onSalvo={(salvo) => {
          setDuplicando(null);
          setSelecionado(salvo);
          void carregar();
        }}
        onCancelar={() => setDuplicando(null)}
      />
    );
  }

  if (editando) {
    return (
      <PedidoFormScreen
        empresaId={empresa.id}
        empresa={empresa}
        usuario={usuario}
        pedidoInicial={editando}
        modoEdicao
        onSalvo={(salvo) => {
          setEditando(null);
          setSelecionado(salvo);
          void carregar();
        }}
        onCancelar={() => setEditando(null)}
      />
    );
  }

  if (selecionado) {
    return (
      <PedidoDetalheScreen
        pedido={selecionado}
        empresa={empresa}
        perfil={usuario.perfil}
        onVoltar={() => {
          setSelecionado(null);
          void carregar();
        }}
        onEditar={() => setEditando(selecionado)}
        onDuplicar={() => {
          setDuplicando({ ...selecionado, numero: null });
          setSelecionado(null);
        }}
        onAtualizado={(atualizado) => {
          setSelecionado(atualizado);
          void carregar();
        }}
        onGerarPdf={onGerarPdf}
      />
    );
  }

  if (!mostrarListagem) {
    return (
      <div className="space-y-4">
        {erro && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {erro}
          </p>
        )}

        <section className="flex min-h-[62vh] flex-col items-center justify-center rounded-2xl border border-slate-200/70 bg-gradient-to-b from-emerald-50/30 via-white to-slate-50/40 px-5 py-12 text-center sm:py-16">
          <img
            src="/pwa-512x512.png"
            alt="StoneEasy"
            referrerPolicy="no-referrer"
            className="h-32 w-32 select-none rounded-3xl object-contain opacity-25 sm:h-40 sm:w-40"
          />

          <h1 className="font-leve mt-5 text-lg font-light tracking-wide text-slate-600 sm:text-xl">
            Rocha firme, pedido fácil.
          </h1>

          <div className="mt-14 flex items-center justify-center gap-3 sm:mt-16">
            <button
              type="button"
              onClick={onNovoPedido}
              className="min-h-[44px] whitespace-nowrap shrink-0 rounded-xl bg-[#1E7B4A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#17633b] sm:px-6"
            >
              Novo pedido
            </button>

            <button
              type="button"
              onClick={() => setMostrarListagem(true)}
              className="min-h-[44px] whitespace-nowrap shrink-0 rounded-xl border border-slate-300/90 bg-white/95 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-[#1E7B4A]/50 hover:text-[#1E7B4A] sm:px-5"
            >
              {carregando
                ? 'Abrir listagem'
                : `Abrir listagem (${pedidos.length})`}
            </button>
          </div>

          {pendentesCount > 0 && (
            <button
              type="button"
              disabled={sincronizando}
              onClick={handleSincronizar}
              className="mt-4 min-h-[40px] rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
            >
              {sincronizando
                ? 'Numerando...'
                : `Numerar pendentes (${pendentesCount})`}
            </button>
          )}

          {(onAbrirTutorial ||
            onAbrirSuporte ||
            onAbrirLgpd ||
            onAbrirMeuAcesso) && (
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500">
              {onAbrirTutorial && (
                <button
                  type="button"
                  onClick={onAbrirTutorial}
                  className="hover:text-[#1E7B4A] hover:underline"
                >
                  Tutorial em vídeo
                </button>
              )}
              {onAbrirSuporte && (
                <button
                  type="button"
                  onClick={onAbrirSuporte}
                  className="hover:text-[#1E7B4A] hover:underline"
                >
                  Suporte IA & WhatsApp
                </button>
              )}
              {onAbrirMeuAcesso && (
                <button
                  type="button"
                  onClick={onAbrirMeuAcesso}
                  className="hover:text-[#1E7B4A] hover:underline"
                >
                  Celular & PIN de acesso
                </button>
              )}
              {onAbrirLgpd && (
                <button
                  type="button"
                  onClick={onAbrirLgpd}
                  className="hover:text-[#1E7B4A] hover:underline"
                >
                  Termo LGPD
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pedidos</h1>
          <p className="text-sm text-slate-500">
            {usuario.perfil === 'dono'
              ? 'Todos os pedidos emitidos pela empresa'
              : 'Seus pedidos emitidos'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarListagem(false)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Recolher listagem
          </button>
          {pendentesCount > 0 && (
            <button
              type="button"
              disabled={sincronizando}
              onClick={handleSincronizar}
              className="min-h-[40px] rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
            >
              {sincronizando
                ? 'Numerando...'
                : `Numerar pendentes (${pendentesCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={onNovoPedido}
            className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b]"
          >
            Novo pedido
          </button>
        </div>
      </div>

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erro}
        </p>
      )}

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Listagem ({pedidosFiltrados.length})
          </h2>
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por número ou cliente..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-[#1E7B4A] focus:outline-none sm:w-72"
          />
        </div>

        {carregando ? (
          <p className="p-4 text-sm text-slate-500 sm:px-6">Carregando...</p>
        ) : pedidosFiltrados.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-sm text-slate-500">
              Nenhum pedido encontrado.
            </p>
            <button
              type="button"
              onClick={onNovoPedido}
              className="mt-3 min-h-[40px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b]"
            >
              Emitir primeiro pedido
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">Número</th>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Cliente</th>
                  {usuario.perfil === 'dono' && (
                    <th className="px-4 py-3">Vendedor</th>
                  )}
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Status</th>
                  <th className="px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pedidosFiltrados.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelecionado(p)}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {p.numero != null
                        ? String(p.numero).padStart(4, '0')
                        : '(aguardando nº)'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {fmtDataBR(p.emissao)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {p.cliente.nome}
                    </td>
                    {usuario.perfil === 'dono' && (
                      <td className="px-4 py-3 text-slate-600">
                        {p.vendedorNome}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      R$ {fmtCent(p.totais.total)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right text-xs font-semibold ${
                        p.status === 'cancelado'
                          ? 'text-red-700'
                          : 'text-[#1E7B4A]'
                      }`}
                    >
                      {p.status === 'cancelado' ? 'Cancelado' : 'Emitido'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const modeloPdf = p.modeloRomaneio
                            ? normalizarModeloRomaneio(p.modeloRomaneio)
                            : lerPreferenciaModeloRomaneio(empresa);
                          if (onGerarPdf) {
                            onGerarPdf(p, empresa, modeloPdf);
                          } else {
                            void gerarPDF(
                              p,
                              p.totais,
                              empresa,
                              'baixar',
                              modeloPdf
                            );
                          }
                        }}
                        className="min-h-[32px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#1E7B4A] hover:text-[#1E7B4A] whitespace-nowrap"
                      >
                        Baixar PDF
                      </button>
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
