import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { HelpCircle, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { auth } from './lib/firebase.ts';
import { VERSAO_CATALOGO_UNIVERSAL } from './lib/materiaisComuns.ts';
import {
  PENDING_INVITE_PHONE_KEY,
  bloquearPinNaSessao,
  lerConfigPinLocal,
  pinEstaDesbloqueadoNaSessao,
} from './lib/acessoRapido.ts';
import {
  LGPD_VERSAO_ATUAL,
  consumirAceiteLgpdPendenteCadastro,
  lerAceiteLgpdLocal,
  salvarAceiteLgpdLocal,
} from './lib/lgpd.ts';
import {
  aceitarTermoLgpdUsuario,
  carregarEmpresa,
  carregarUsuario,
  numerarPendentes,
  resgatarCodigoECriarUsuario,
  resgatarConviteECriarUsuario,
  sincronizarCatalogoUniversalEmpresa,
  vincularTelefoneUsuario,
} from './services/firestoreService.ts';
import type {
  Carregamento,
  Empresa,
  LoteEstoque,
  Pedido,
  PerfilUsuario,
  Usuario,
} from './types/models.ts';
import { formatarErroFirestore } from './lib/erroFirestore.ts';
import { StoneEasyMark } from './components/StoneEasyMark.tsx';
import {
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWABannerControls.tsx';
import { DolarBarraTopo } from './components/DolarBarraTopo.tsx';
import { AvisoAssinaturaBanner } from './components/AvisoAssinaturaBanner.tsx';
import { SuporteModal } from './components/SuporteModal.tsx';
import { TermoLgpdModal } from './components/TermoLgpdModal.tsx';
import { TutorialVideoModal } from './components/TutorialVideoModal.tsx';
import { PinLockScreen } from './components/PinLockScreen.tsx';
import { MeuAcessoModal } from './components/MeuAcessoModal.tsx';
import {
  AuthScreen,
  PENDING_INVITE_CODE_KEY,
  PENDING_INVITE_NAME_KEY,
} from './screens/AuthScreen.tsx';
import {
  InactiveUserScreen,
  NeedInviteScreen,
  VerifyEmailScreen,
} from './screens/PendingAccessScreens.tsx';
import { CalculoWorkbenchScreen } from './screens/CalculoWorkbenchScreen.tsx';
import { EmpresasScreen } from './screens/EmpresasScreen.tsx';
import { PortalConvitesScreen } from './screens/PortalConvitesScreen.tsx';
import { EmpresaScreen } from './screens/EmpresaScreen.tsx';
import { ClientesScreen } from './screens/ClientesScreen.tsx';
import { MateriaisScreen } from './screens/MateriaisScreen.tsx';
import { EstoqueScreen } from './screens/EstoqueScreen.tsx';
import { PedidosScreen } from './screens/PedidosScreen.tsx';
import { PedidoFormScreen } from './screens/PedidoFormScreen.tsx';
import { PedidoDetalheScreen } from './screens/PedidoDetalheScreen.tsx';
import { ComissoesScreen } from './screens/ComissoesScreen.tsx';
import { PainelScreen } from './screens/PainelScreen.tsx';
import { CarregamentoScreen } from './screens/CarregamentoScreen.tsx';

type Rota =
  | 'empresas'
  | 'portal-convites'
  | 'pedidos'
  | 'novo-pedido'
  | 'carregamento'
  | 'estoque'
  | 'clientes'
  | 'materiais'
  | 'painel'
  | 'comissoes'
  | 'empresa';

const MENUS_POR_PERFIL: Record<
  PerfilUsuario,
  { id: Rota; label: string }[]
> = {
  superadmin: [
    { id: 'empresas', label: 'Empresas' },
    { id: 'portal-convites', label: 'Portal de Convites' },
  ],
  vendedor: [
    { id: 'pedidos', label: 'Pedidos' },
    { id: 'novo-pedido', label: 'Novo pedido' },
    { id: 'carregamento', label: 'Carregamento' },
    { id: 'estoque', label: 'Estoque' },
    { id: 'clientes', label: 'Clientes' },
    { id: 'comissoes', label: 'Comissões' },
  ],
  dono: [
    { id: 'pedidos', label: 'Pedidos' },
    { id: 'novo-pedido', label: 'Novo pedido' },
    { id: 'carregamento', label: 'Carregamento' },
    { id: 'estoque', label: 'Estoque' },
    { id: 'clientes', label: 'Clientes' },
    { id: 'materiais', label: 'Materiais' },
    { id: 'painel', label: 'Painel' },
    { id: 'comissoes', label: 'Comissões' },
    { id: 'empresa', label: 'Empresa' },
  ],
};

type EstadoAcesso =
  | { fase: 'carregando' }
  | { fase: 'deslogado' }
  | { fase: 'verificar-email'; user: User; erroCodigo?: string }
  | { fase: 'sem-convite'; user: User; erroCodigo?: string }
  | { fase: 'desativado'; user: User; usuario: Usuario }
  | {
      fase: 'pronto';
      user: User;
      usuario: Usuario;
      empresa: Empresa | null;
    };

export default function App() {
  const [estado, setEstado] = useState<EstadoAcesso>({ fase: 'carregando' });
  const [rota, setRota] = useState<Rota>('pedidos');
  const [modoSimuladorOffline, setModoSimuladorOffline] = useState(false);
  const [pedidoRecemCriado, setPedidoRecemCriado] = useState<Pedido | null>(
    null
  );
  const [loteParaNovoPedido, setLoteParaNovoPedido] =
    useState<LoteEstoque | null>(null);
  const [carregamentoParaPedido, setCarregamentoParaPedido] =
    useState<Carregamento | null>(null);
  const [editandoRecemCriado, setEditandoRecemCriado] = useState(false);
  const [mostrarSuporte, setMostrarSuporte] = useState(false);
  const [mostrarTutorial, setMostrarTutorial] = useState(false);
  const [mostrarLgpd, setMostrarLgpd] = useState(false);
  const [salvandoLgpd, setSalvandoLgpd] = useState(false);
  const [mostrarMeuAcesso, setMostrarMeuAcesso] = useState(false);
  const [pinRevisao, setPinRevisao] = useState(0);
  const empresasCatalogoSincRef = useRef<Set<string>>(new Set());

  const resolverAcesso = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setEstado({ fase: 'deslogado' });
      return;
    }

    try {
      await firebaseUser.getIdToken(true);
    } catch {
      // ignora se estiver offline usando cache local
    }

    let perfilUsuario = await carregarUsuario(firebaseUser.uid);
    let erroCodigo: string | undefined;
    const telefonePendente =
      localStorage.getItem(PENDING_INVITE_PHONE_KEY) || '';

    if (!perfilUsuario && firebaseUser.email) {
      const codigoPendente = localStorage.getItem(PENDING_INVITE_CODE_KEY);
      if (codigoPendente) {
        try {
          const nomePendente =
            localStorage.getItem(PENDING_INVITE_NAME_KEY) ||
            firebaseUser.displayName ||
            '';
          perfilUsuario = await resgatarCodigoECriarUsuario(
            firebaseUser.uid,
            firebaseUser.email,
            nomePendente,
            codigoPendente,
            telefonePendente
          );
          localStorage.removeItem(PENDING_INVITE_CODE_KEY);
          localStorage.removeItem(PENDING_INVITE_NAME_KEY);
          localStorage.removeItem(PENDING_INVITE_PHONE_KEY);
        } catch (err) {
          erroCodigo = formatarErroFirestore(
            err,
            'Não foi possível validar o código de convite.'
          );
        }
      } else if (firebaseUser.emailVerified) {
        perfilUsuario = await resgatarConviteECriarUsuario(
          firebaseUser.uid,
          firebaseUser.email,
          firebaseUser.displayName || '',
          telefonePendente
        );
        if (perfilUsuario) {
          localStorage.removeItem(PENDING_INVITE_PHONE_KEY);
        }
      }
    } else if (perfilUsuario && telefonePendente && !perfilUsuario.telefone) {
      try {
        const digits = await vincularTelefoneUsuario(
          perfilUsuario.uid,
          perfilUsuario.email,
          telefonePendente
        );
        perfilUsuario = { ...perfilUsuario, telefone: digits };
      } catch {
        // ignora se já estiver vinculado
      }
      localStorage.removeItem(PENDING_INVITE_PHONE_KEY);
    }

    const podeEntrarSemVerificar = Boolean(perfilUsuario?.codigoConvite);

    if (!firebaseUser.emailVerified && !podeEntrarSemVerificar) {
      setEstado({
        fase: 'verificar-email',
        user: firebaseUser,
        erroCodigo,
      });
      return;
    }

    if (!perfilUsuario) {
      setEstado({ fase: 'sem-convite', user: firebaseUser, erroCodigo });
      return;
    }

    if (perfilUsuario.ativo !== true) {
      setEstado({
        fase: 'desativado',
        user: firebaseUser,
        usuario: perfilUsuario,
      });
      return;
    }

    const aceitePendente = consumirAceiteLgpdPendenteCadastro();
    if (aceitePendente && !perfilUsuario.lgpdAceitoEm) {
      try {
        await aceitarTermoLgpdUsuario(
          perfilUsuario.uid,
          aceitePendente.versao,
          aceitePendente.aceitoEm
        );
      } catch {
        // mantém aceite salvo localmente se offline
      }
      salvarAceiteLgpdLocal(
        perfilUsuario.uid,
        aceitePendente.versao,
        aceitePendente.aceitoEm
      );
      perfilUsuario = {
        ...perfilUsuario,
        lgpdVersao: aceitePendente.versao,
        lgpdAceitoEm: aceitePendente.aceitoEm,
      };
    } else if (
      perfilUsuario.lgpdAceitoEm &&
      perfilUsuario.lgpdVersao === LGPD_VERSAO_ATUAL
    ) {
      salvarAceiteLgpdLocal(
        perfilUsuario.uid,
        perfilUsuario.lgpdVersao,
        perfilUsuario.lgpdAceitoEm
      );
    }

    let empresa: Empresa | null = null;
    if (perfilUsuario.empresaId) {
      empresa = await carregarEmpresa(perfilUsuario.empresaId);
    }

    if (perfilUsuario.perfil === 'superadmin') {
      setRota('empresas');
    } else if (
      perfilUsuario.perfil === 'dono' &&
      (!empresa?.cnpj || empresa.cnpj === 'PREENCHER')
    ) {
      setRota('empresa');
    } else {
      setRota('pedidos');
    }

    setEstado({
      fase: 'pronto',
      user: firebaseUser,
      usuario: perfilUsuario,
      empresa,
    });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cod = params.get('codigo');
    if (cod && cod.trim()) {
      localStorage.setItem(PENDING_INVITE_CODE_KEY, cod.trim().toUpperCase());
      params.delete('codigo');
      const novaQuery = params.toString();
      const novaUrl = `${window.location.pathname}${
        novaQuery ? `?${novaQuery}` : ''
      }${window.location.hash}`;
      window.history.replaceState({}, '', novaUrl);
    }
    const unsub = onAuthStateChanged(auth, (u) => {
      void resolverAcesso(u);
    });
    return unsub;
  }, [resolverAcesso]);

  useEffect(() => {
    if (estado.fase !== 'pronto') return;
    const eid = estado.usuario.empresaId;
    if (!eid) return;
    const { perfil, uid } = estado.usuario;
    if (perfil !== 'dono' && perfil !== 'vendedor') return;

    void numerarPendentes(eid, perfil, uid);
    const onOnline = () => {
      void numerarPendentes(eid, perfil, uid);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [estado]);

  useEffect(() => {
    if (estado.fase !== 'pronto') return;
    if (estado.usuario.perfil !== 'dono') return;
    const eid = estado.usuario.empresaId;
    if (!eid) return;
    const versaoAtual = estado.empresa?.catalogoUniversalVersao ?? 0;
    if (versaoAtual >= VERSAO_CATALOGO_UNIVERSAL) return;
    if (empresasCatalogoSincRef.current.has(eid)) return;

    empresasCatalogoSincRef.current.add(eid);
    void sincronizarCatalogoUniversalEmpresa(eid)
      .then(() => {
        setEstado((prev) =>
          prev.fase === 'pronto' && prev.empresa?.id === eid
            ? {
                ...prev,
                empresa: {
                  ...prev.empresa,
                  catalogoUniversalVersao: VERSAO_CATALOGO_UNIVERSAL,
                },
              }
            : prev
        );
      })
      .catch(() => {
        empresasCatalogoSincRef.current.delete(eid);
      });
  }, [estado]);

  if (estado.fase === 'carregando') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <StoneEasyMark size={28} />
          <span>Carregando StoneEasy...</span>
        </div>
      </div>
    );
  }

  if (estado.fase === 'deslogado') {
    if (modoSimuladorOffline) {
      return (
        <div className="min-h-screen bg-white">
          <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
            <DolarBarraTopo />
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <StoneEasyMark />
                <span className="text-lg font-bold text-slate-900">
                  StoneEasy
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModoSimuladorOffline(false)}
                className="min-h-[40px] rounded-lg bg-[#1E7B4A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#17633b]"
              >
                Entrar no sistema
              </button>
            </div>
          </header>
          <CalculoWorkbenchScreen
            onVoltarLogin={() => setModoSimuladorOffline(false)}
          />
        </div>
      );
    }

    return (
      <AuthScreen onAbrirSimulador={() => setModoSimuladorOffline(true)} />
    );
  }

  if (estado.fase === 'verificar-email') {
    return (
      <VerifyEmailScreen
        user={estado.user}
        erroCodigoInicial={estado.erroCodigo}
        onRecarregado={() => resolverAcesso(auth.currentUser)}
      />
    );
  }

  if (estado.fase === 'sem-convite') {
    return (
      <NeedInviteScreen
        user={estado.user}
        erroCodigoInicial={estado.erroCodigo}
        onTentarNovamente={() => resolverAcesso(auth.currentUser)}
      />
    );
  }

  if (estado.fase === 'desativado') {
    return <InactiveUserScreen email={estado.usuario.email} />;
  }

  const { usuario, empresa } = estado;
  const configPin = lerConfigPinLocal(usuario.uid);
  if (
    pinRevisao >= 0 &&
    configPin &&
    !pinEstaDesbloqueadoNaSessao(usuario.uid)
  ) {
    return (
      <PinLockScreen
        uid={usuario.uid}
        usuarioNome={usuario.nome}
        empresaNome={empresa?.nome}
        telefone={usuario.telefone}
        tamanhoPin={configPin.tamanho}
        onDesbloqueado={() => setPinRevisao((v) => v + 1)}
        onSairParaSenha={() => signOut(auth)}
      />
    );
  }

  const menus = MENUS_POR_PERFIL[usuario.perfil];
  const tituloCabecalho =
    usuario.perfil === 'superadmin'
      ? 'StoneEasy'
      : empresa?.nome || 'StoneEasy';

  const navegarPara = (novaRota: Rota) => {
    setPedidoRecemCriado(null);
    setLoteParaNovoPedido(null);
    setCarregamentoParaPedido(null);
    setEditandoRecemCriado(false);
    setRota(novaRota);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <DolarBarraTopo />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <StoneEasyMark />
            <span className="truncate text-lg font-bold tracking-tight text-slate-900">
              {tituloCabecalho}
            </span>
          </div>

          <nav className="hidden lg:flex items-center gap-4 text-sm font-medium text-slate-600">
            {menus.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => navegarPara(m.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors ${
                  rota === m.id
                    ? 'text-[#1E7B4A] font-semibold underline decoration-2 underline-offset-8'
                    : 'hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setMostrarSuporte(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-semibold text-[#1E7B4A] hover:bg-emerald-100/80 whitespace-nowrap shrink-0"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Suporte
            </button>
            <button
              type="button"
              onClick={() => setMostrarMeuAcesso(true)}
              title="Celular vinculado, lembrar acesso e PIN"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#1E7B4A]" />
              <span className="hidden sm:inline">Meu acesso</span>
            </button>
            {configPin && (
              <button
                type="button"
                onClick={() => {
                  bloquearPinNaSessao(usuario.uid);
                  setPinRevisao((v) => v + 1);
                }}
                title="Bloquear com PIN"
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Lock className="h-3.5 w-3.5 text-slate-600" />
              </button>
            )}
            <span className="hidden md:inline text-xs text-slate-500">
              {usuario.nome} · {usuario.perfil}
            </span>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>

        <nav className="flex lg:hidden border-t border-slate-100 overflow-x-auto px-3">
          {menus.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => navegarPara(m.id)}
              className={`min-h-[44px] border-b-2 px-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                rota === m.id
                  ? 'border-[#1E7B4A] text-[#1E7B4A]'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {m.label}
            </button>
          ))}
        </nav>
      </header>

      {usuario.perfil !== 'superadmin' && (
        <AvisoAssinaturaBanner empresa={empresa} />
      )}

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {rota === 'empresas' && usuario.perfil === 'superadmin' && (
          <EmpresasScreen />
        )}

        {rota === 'portal-convites' && usuario.perfil === 'superadmin' && (
          <PortalConvitesScreen superadminUid={usuario.uid} />
        )}

        {rota === 'empresa' &&
          usuario.perfil === 'dono' &&
          empresa && (
            <EmpresaScreen
              empresa={empresa}
              usuarioAtualUid={usuario.uid}
              onEmpresaAtualizada={(nova) =>
                setEstado((prev) =>
                  prev.fase === 'pronto' ? { ...prev, empresa: nova } : prev
                )
              }
            />
          )}

        {rota === 'estoque' &&
          (usuario.perfil === 'dono' || usuario.perfil === 'vendedor') &&
          usuario.empresaId && (
            <EstoqueScreen
              empresaId={usuario.empresaId}
              perfil={usuario.perfil}
              usuarioUid={usuario.uid}
              onUsarBlocoNoPedido={(lote) => {
                setPedidoRecemCriado(null);
                setCarregamentoParaPedido(null);
                setEditandoRecemCriado(false);
                setLoteParaNovoPedido(lote);
                setRota('novo-pedido');
              }}
            />
          )}

        {rota === 'carregamento' &&
          (usuario.perfil === 'dono' || usuario.perfil === 'vendedor') &&
          usuario.empresaId && (
            <CarregamentoScreen
              empresaId={usuario.empresaId}
              usuario={usuario}
              onGerarPedidoDeCarregamento={(carregamento) => {
                setPedidoRecemCriado(null);
                setLoteParaNovoPedido(null);
                setEditandoRecemCriado(false);
                setCarregamentoParaPedido(carregamento);
                setRota('novo-pedido');
              }}
            />
          )}

        {rota === 'clientes' && usuario.empresaId && (
          <ClientesScreen
            empresaId={usuario.empresaId}
            perfil={usuario.perfil}
          />
        )}

        {rota === 'materiais' &&
          usuario.perfil === 'dono' &&
          usuario.empresaId && <MateriaisScreen empresaId={usuario.empresaId} />}

        {rota === 'pedidos' && empresa && (
          <PedidosScreen
            empresa={empresa}
            usuario={usuario}
            onNovoPedido={() => {
              setPedidoRecemCriado(null);
              setLoteParaNovoPedido(null);
              setCarregamentoParaPedido(null);
              setEditandoRecemCriado(false);
              setRota('novo-pedido');
            }}
            onAbrirTutorial={() => setMostrarTutorial(true)}
            onAbrirSuporte={() => setMostrarSuporte(true)}
            onAbrirLgpd={() => setMostrarLgpd(true)}
            onAbrirMeuAcesso={() => setMostrarMeuAcesso(true)}
          />
        )}

        {rota === 'novo-pedido' && usuario.empresaId && (
          pedidoRecemCriado ? (
            editandoRecemCriado ? (
              <PedidoFormScreen
                empresaId={usuario.empresaId}
                empresa={empresa}
                usuario={usuario}
                pedidoInicial={pedidoRecemCriado}
                modoEdicao
                onSalvo={(salvo) => {
                  setPedidoRecemCriado(salvo);
                  setEditandoRecemCriado(false);
                }}
                onCancelar={() => setEditandoRecemCriado(false)}
              />
            ) : (
              <PedidoDetalheScreen
                pedido={pedidoRecemCriado}
                empresa={empresa}
                perfil={usuario.perfil}
                onVoltar={() => {
                  setPedidoRecemCriado(null);
                  setRota('pedidos');
                }}
                onEditar={() => setEditandoRecemCriado(true)}
                onDuplicar={() => {
                  setPedidoRecemCriado({ ...pedidoRecemCriado, numero: null });
                  setEditandoRecemCriado(false);
                }}
                onAtualizado={(atualizado) => setPedidoRecemCriado(atualizado)}
              />
            )
          ) : (
            <PedidoFormScreen
              empresaId={usuario.empresaId}
              empresa={empresa}
              usuario={usuario}
              loteInicial={loteParaNovoPedido}
              carregamentoInicial={carregamentoParaPedido}
              onSalvo={(salvo) => {
                setLoteParaNovoPedido(null);
                setCarregamentoParaPedido(null);
                setPedidoRecemCriado(salvo);
                setEditandoRecemCriado(false);
              }}
            />
          )
        )}

        {rota === 'comissoes' &&
          (usuario.perfil === 'dono' || usuario.perfil === 'vendedor') &&
          usuario.empresaId && (
            <ComissoesScreen
              empresaId={usuario.empresaId}
              usuario={usuario}
              onComissaoAtualizada={(novaPct) =>
                setEstado((prev) =>
                  prev.fase === 'pronto'
                    ? {
                        ...prev,
                        usuario: { ...prev.usuario, comissaoPct: novaPct },
                      }
                    : prev
                )
              }
            />
          )}

        {rota === 'painel' &&
          usuario.perfil === 'dono' &&
          usuario.empresaId && (
            <PainelScreen
              empresaId={usuario.empresaId}
              usuarioUid={usuario.uid}
            />
          )}
      </main>
      <OfflineIndicator />

      <SuporteModal
        aberto={mostrarSuporte}
        empresaNome={empresa?.nome}
        perfil={usuario.perfil}
        usuarioNome={usuario.nome}
        onAbrirVideoTutorial={() => setMostrarTutorial(true)}
        onAbrirLgpd={() => setMostrarLgpd(true)}
        onFechar={() => setMostrarSuporte(false)}
      />

      <TutorialVideoModal
        aberto={mostrarTutorial}
        onFechar={() => setMostrarTutorial(false)}
      />

      <MeuAcessoModal
        aberto={mostrarMeuAcesso}
        usuario={usuario}
        onTelefoneAtualizado={(novoTel) =>
          setEstado((prev) =>
            prev.fase === 'pronto'
              ? { ...prev, usuario: { ...prev.usuario, telefone: novoTel } }
              : prev
          )
        }
        onPinAlterado={() => setPinRevisao((v) => v + 1)}
        onBloquearAgora={() => setPinRevisao((v) => v + 1)}
        onFechar={() => setMostrarMeuAcesso(false)}
      />

      {(() => {
        const aceiteLocal = lerAceiteLgpdLocal(usuario.uid);
        const aceitoEmEfetivo =
          usuario.lgpdVersao === LGPD_VERSAO_ATUAL && usuario.lgpdAceitoEm
            ? usuario.lgpdAceitoEm
            : aceiteLocal?.aceitoEm || null;
        const versaoEfetiva =
          usuario.lgpdVersao === LGPD_VERSAO_ATUAL
            ? usuario.lgpdVersao
            : aceiteLocal?.versao || null;
        const obrigatorio = !aceitoEmEfetivo;

        return (
          <TermoLgpdModal
            aberto={obrigatorio || mostrarLgpd}
            obrigatorio={obrigatorio}
            aceitoEm={aceitoEmEfetivo}
            versaoAceita={versaoEfetiva}
            salvando={salvandoLgpd}
            onAceitar={async () => {
              setSalvandoLgpd(true);
              const agora = new Date().toISOString();
              salvarAceiteLgpdLocal(usuario.uid, LGPD_VERSAO_ATUAL, agora);
              try {
                await aceitarTermoLgpdUsuario(
                  usuario.uid,
                  LGPD_VERSAO_ATUAL,
                  agora
                );
              } catch {
                // mantém salvo localmente se offline
              } finally {
                setSalvandoLgpd(false);
                setMostrarLgpd(false);
                setEstado((prev) =>
                  prev.fase === 'pronto'
                    ? {
                        ...prev,
                        usuario: {
                          ...prev.usuario,
                          lgpdVersao: LGPD_VERSAO_ATUAL,
                          lgpdAceitoEm: agora,
                        },
                      }
                    : prev
                );
              }
            }}
            onFechar={() => setMostrarLgpd(false)}
          />
        );
      })()}
    </div>
  );
}
