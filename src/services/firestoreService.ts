import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytes,
} from 'firebase/storage';
import {
  OperationType,
  db,
  handleFirestoreError,
  storage,
} from '../lib/firebase.ts';
import { gerarMiniaturaVideo, lerArquivoComoDataUrl } from '../lib/midia.ts';
import { normalizarTextoBusca } from '../lib/lancamentoRapido.ts';
import {
  gerarHashTelefone,
  normalizarTelefoneDigitos,
  validarTelefoneBrasileiro,
} from '../lib/acessoRapido.ts';
import {
  MATERIAIS_COMUNS_CATALOGO,
  VERSAO_CATALOGO_UNIVERSAL,
} from '../lib/materiaisComuns.ts';
import {
  formatarNomeProprio,
  type Carregamento,
  type Cliente,
  type CodigoConvite,
  type Convite,
  type Empresa,
  type LoteEstoque,
  type Material,
  type MidiaEstoque,
  type Pedido,
  type PedidoItem,
  type PerfilUsuario,
  type Usuario,
} from '../types/models.ts';

function isPermissionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: string }).code;
  const msg = (error as { message?: string }).message || '';
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions')
  );
}

export async function carregarUsuario(uid: string): Promise<Usuario | null> {
  const path = `usuarios/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'usuarios', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<Usuario, 'uid'>;
    return { uid, ...data };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function resgatarConviteECriarUsuario(
  uid: string,
  email: string,
  nomeFallback: string,
  telefoneRaw?: string
): Promise<Usuario | null> {
  const emailLower = email.trim().toLowerCase();
  const convitePath = `convites/${emailLower}`;
  let conviteData: Omit<Convite, 'email'> | null = null;

  try {
    const conviteSnap = await getDoc(doc(db, 'convites', emailLower));
    if (!conviteSnap.exists()) {
      return null;
    }
    conviteData = conviteSnap.data() as Omit<Convite, 'email'>;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, convitePath);
    }
    throw error;
  }

  const telefoneDigits =
    telefoneRaw && validarTelefoneBrasileiro(telefoneRaw)
      ? normalizarTelefoneDigitos(telefoneRaw)
      : '';

  const novoUsuario: Omit<Usuario, 'uid'> = {
    perfil: conviteData.perfil,
    empresaId: conviteData.empresaId,
    ativo: true,
    nome:
      formatarNomeProprio(nomeFallback) ||
      formatarNomeProprio(emailLower.split('@')[0]),
    email: emailLower,
    ...(telefoneDigits ? { telefone: telefoneDigits } : {}),
    comissaoPct: 0,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'usuarios', uid), novoUsuario);
    batch.delete(doc(db, 'convites', emailLower));
    await batch.commit();
    if (telefoneDigits) {
      try {
        await vincularTelefoneUsuario(uid, emailLower, telefoneDigits);
      } catch {
        // usuário já foi criado; não bloqueia entrada se vínculo falhar offline
      }
    }
    return { uid, ...novoUsuario };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `usuarios/${uid}`);
    }
    throw error;
  }
}

export async function carregarEmpresa(eid: string): Promise<Empresa | null> {
  const path = `empresas/${eid}`;
  try {
    const snap = await getDoc(doc(db, 'empresas', eid));
    if (!snap.exists()) return null;
    const data = snap.data() as Omit<Empresa, 'id'>;
    return { id: eid, ...data };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function listarEmpresas(): Promise<Empresa[]> {
  const path = 'empresas';
  try {
    const snap = await getDocs(query(collection(db, 'empresas'), limit(100)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Empresa, 'id'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function listarConvitesEmpresa(
  empresaId: string
): Promise<Convite[]> {
  const path = 'convites';
  try {
    const q = query(
      collection(db, 'convites'),
      where('empresaId', '==', empresaId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      email: d.id,
      ...(d.data() as Omit<Convite, 'email'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarConviteVendedor(
  empresaId: string,
  email: string
): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  const path = `convites/${emailLower}`;
  try {
    await setDoc(doc(db, 'convites', emailLower), {
      empresaId,
      perfil: 'vendedor',
      criadoEm: new Date().toISOString(),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function criarConviteDono(
  empresaId: string,
  email: string
): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  const path = `convites/${emailLower}`;
  try {
    const existente = await getDoc(doc(db, 'convites', emailLower));
    if (existente.exists()) {
      throw new Error(
        `Já existe um convite pendente para ${emailLower}. Cancele o convite existente ou use outro e-mail.`
      );
    }
    await setDoc(doc(db, 'convites', emailLower), {
      empresaId,
      perfil: 'dono',
      criadoEm: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Já existe um convite')) {
      throw error;
    }
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function cancelarConvite(email: string): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  const path = `convites/${emailLower}`;
  try {
    await deleteDoc(doc(db, 'convites', emailLower));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

export async function listarTodosConvites(): Promise<Convite[]> {
  const path = 'convites';
  try {
    const snap = await getDocs(query(collection(db, 'convites'), limit(200)));
    return snap.docs.map((d) => ({
      email: d.id,
      ...(d.data() as Omit<Convite, 'email'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarConvitePorSuperadmin(
  empresaId: string,
  email: string,
  perfil: 'dono' | 'vendedor'
): Promise<void> {
  const emailLower = email.trim().toLowerCase();
  const path = `convites/${emailLower}`;
  try {
    const existente = await getDoc(doc(db, 'convites', emailLower));
    if (existente.exists()) {
      throw new Error(
        `Já existe um convite pendente para ${emailLower}. Remova o anterior antes de criar outro.`
      );
    }
    await setDoc(doc(db, 'convites', emailLower), {
      empresaId,
      perfil,
      criadoEm: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Já existe um convite')) {
      throw error;
    }
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

function montarCodigoAcesso(
  empresaNome: string,
  perfil: 'dono' | 'vendedor'
): string {
  const prefixo =
    empresaNome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'EMP';
  const tag = perfil === 'dono' ? 'D' : 'V';
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let sufixo = '';
  for (let i = 0; i < 6; i++) {
    sufixo += alfabeto[Math.floor(Math.random() * alfabeto.length)];
  }
  return `${prefixo}-${tag}-${sufixo}`;
}

export async function gerarCodigoConvite(
  empresaId: string,
  empresaNome: string,
  perfil: 'dono' | 'vendedor',
  usoUnico: boolean,
  criadoPorUid: string
): Promise<CodigoConvite> {
  const codigo = montarCodigoAcesso(empresaNome, perfil);
  const path = `codigosConvite/${codigo}`;
  const registro: CodigoConvite = {
    codigo,
    empresaId,
    empresaNome,
    perfil,
    ativo: true,
    usoUnico,
    usadoPorUid: null,
    usadoPorEmail: null,
    usadoEm: null,
    criadoEm: new Date().toISOString(),
    criadoPorUid,
  };
  try {
    await setDoc(doc(db, 'codigosConvite', codigo), registro);
    return registro;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function listarTodosCodigosConvite(): Promise<CodigoConvite[]> {
  const path = 'codigosConvite';
  try {
    const snap = await getDocs(
      query(collection(db, 'codigosConvite'), limit(200))
    );
    return snap.docs
      .map((d) => ({
        ...(d.data() as CodigoConvite),
        codigo: d.id,
      }))
      .sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function listarCodigosEmpresa(
  empresaId: string
): Promise<CodigoConvite[]> {
  const path = 'codigosConvite';
  try {
    const q = query(
      collection(db, 'codigosConvite'),
      where('empresaId', '==', empresaId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as CodigoConvite),
        codigo: d.id,
      }))
      .sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function alternarStatusCodigoConvite(
  codigo: string,
  ativo: boolean
): Promise<void> {
  const path = `codigosConvite/${codigo}`;
  try {
    await updateDoc(doc(db, 'codigosConvite', codigo), { ativo });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function excluirCodigoConvite(codigo: string): Promise<void> {
  const path = `codigosConvite/${codigo}`;
  try {
    await deleteDoc(doc(db, 'codigosConvite', codigo));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

export async function resgatarCodigoECriarUsuario(
  uid: string,
  email: string,
  nomeFallback: string,
  codigoRaw: string,
  telefoneRaw?: string
): Promise<Usuario> {
  const codigoLimpo = codigoRaw.trim().toUpperCase();
  if (!codigoLimpo) {
    throw new Error('Informe o código de convite.');
  }
  const emailLower = email.trim().toLowerCase();
  const codigoPath = `codigosConvite/${codigoLimpo}`;

  let codigoData: CodigoConvite | null = null;
  try {
    const snap = await getDoc(doc(db, 'codigosConvite', codigoLimpo));
    if (!snap.exists()) {
      throw new Error(
        'Código de convite não encontrado. Confira se digitou exatamente como enviado.'
      );
    }
    codigoData = { ...(snap.data() as CodigoConvite), codigo: snap.id };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith('Código de convite não encontrado')
    ) {
      throw error;
    }
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, codigoPath);
    }
    throw error;
  }

  if (codigoData.ativo !== true) {
    throw new Error('Este código de convite já foi usado ou foi desativado.');
  }

  const telefoneDigits =
    telefoneRaw && validarTelefoneBrasileiro(telefoneRaw)
      ? normalizarTelefoneDigitos(telefoneRaw)
      : '';

  const novoUsuario: Omit<Usuario, 'uid'> = {
    perfil: codigoData.perfil,
    empresaId: codigoData.empresaId,
    ativo: true,
    nome:
      formatarNomeProprio(nomeFallback) ||
      formatarNomeProprio(emailLower.split('@')[0]),
    email: emailLower,
    ...(telefoneDigits ? { telefone: telefoneDigits } : {}),
    comissaoPct: 0,
    codigoConvite: codigoLimpo,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'usuarios', uid), novoUsuario);
    if (codigoData.usoUnico !== false) {
      batch.update(doc(db, 'codigosConvite', codigoLimpo), {
        ativo: false,
        usadoPorUid: uid,
        usadoPorEmail: emailLower,
        usadoEm: new Date().toISOString(),
      });
    }
    await batch.commit();
    if (telefoneDigits) {
      try {
        await vincularTelefoneUsuario(uid, emailLower, telefoneDigits);
      } catch {
        // usuário já foi criado; não bloqueia entrada se vínculo falhar
      }
    }
    return { uid, ...novoUsuario };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `usuarios/${uid}`);
    }
    throw error;
  }
}

export async function listarUsuariosEmpresa(
  empresaId: string
): Promise<Usuario[]> {
  const path = 'usuarios';
  try {
    const q = query(
      collection(db, 'usuarios'),
      where('empresaId', '==', empresaId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      uid: d.id,
      ...(d.data() as Omit<Usuario, 'uid'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function alterarStatusUsuario(
  uid: string,
  ativo: boolean
): Promise<void> {
  const path = `usuarios/${uid}`;
  try {
    await updateDoc(doc(db, 'usuarios', uid), { ativo });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function atualizarMinhaComissaoPadrao(
  uid: string,
  comissaoPct: number
): Promise<void> {
  const path = `usuarios/${uid}`;
  try {
    await updateDoc(doc(db, 'usuarios', uid), { comissaoPct });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function aceitarTermoLgpdUsuario(
  uid: string,
  versao: string,
  aceitoEm: string
): Promise<void> {
  const path = `usuarios/${uid}`;
  try {
    await updateDoc(doc(db, 'usuarios', uid), {
      lgpdVersao: versao,
      lgpdAceitoEm: aceitoEm,
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function verificarTelefoneDisponivel(
  telefoneRaw: string,
  ignorarUid?: string
): Promise<boolean> {
  if (!validarTelefoneBrasileiro(telefoneRaw)) return false;
  const hash = await gerarHashTelefone(telefoneRaw);
  const path = `vinculosTelefone/${hash}`;
  try {
    const snap = await getDoc(doc(db, 'vinculosTelefone', hash));
    if (!snap.exists()) return true;
    const data = snap.data() as { uid?: string };
    return Boolean(ignorarUid && data.uid === ignorarUid);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function buscarEmailPorTelefone(
  telefoneRaw: string
): Promise<string | null> {
  if (!validarTelefoneBrasileiro(telefoneRaw)) return null;
  const hash = await gerarHashTelefone(telefoneRaw);
  const path = `vinculosTelefone/${hash}`;
  try {
    const snap = await getDoc(doc(db, 'vinculosTelefone', hash));
    if (!snap.exists()) return null;
    const data = snap.data() as { email?: string };
    return typeof data.email === 'string' && data.email.includes('@')
      ? data.email.trim().toLowerCase()
      : null;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function vincularTelefoneUsuario(
  uid: string,
  email: string,
  telefoneRaw: string,
  telefoneAnterior?: string
): Promise<string> {
  const digits = normalizarTelefoneDigitos(telefoneRaw);
  if (!validarTelefoneBrasileiro(digits)) {
    throw new Error('Informe um celular com DDD válido (ex.: (28) 99999-9999).');
  }
  const hashNovo = await gerarHashTelefone(digits);
  const pathNovo = `vinculosTelefone/${hashNovo}`;
  const emailLower = email.trim().toLowerCase();

  try {
    const existente = await getDoc(doc(db, 'vinculosTelefone', hashNovo));
    if (existente.exists()) {
      const dados = existente.data() as { uid?: string };
      if (dados.uid && dados.uid !== uid) {
        throw new Error('Este número de celular já está vinculado a outra conta.');
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('já está vinculado')) {
      throw error;
    }
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, pathNovo);
    }
    throw error;
  }

  try {
    const batch = writeBatch(db);
    if (telefoneAnterior && validarTelefoneBrasileiro(telefoneAnterior)) {
      const hashAntigo = await gerarHashTelefone(telefoneAnterior);
      if (hashAntigo !== hashNovo) {
        batch.delete(doc(db, 'vinculosTelefone', hashAntigo));
      }
    }
    batch.set(doc(db, 'vinculosTelefone', hashNovo), {
      uid,
      email: emailLower,
      atualizadoEm: new Date().toISOString(),
    });
    batch.update(doc(db, 'usuarios', uid), { telefone: digits });
    await batch.commit();
    return digits;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, pathNovo);
    }
    throw error;
  }
}

export function gerarIdEmpresa(nome: string): string {
  const base = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let sufixo = '';
  for (let i = 0; i < 4; i++) {
    sufixo += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${base || 'empresa'}-${sufixo}`;
}

export async function criarEmpresaComConviteDono(
  dados: Omit<Empresa, 'id' | 'criadoEm'>,
  numeroInicial: number,
  emailDono: string
): Promise<Empresa> {
  const eid = gerarIdEmpresa(dados.nome || dados.razaoSocial);
  const emailLower = emailDono.trim().toLowerCase();
  const criadoEm = new Date().toISOString();

  const assinaturaLimpa = dados.assinatura
    ? {
        tipoVencimento: dados.assinatura.tipoVencimento,
        diaVencimento: dados.assinatura.diaVencimento,
        valorMensalCent: dados.assinatura.valorMensalCent,
        periodoTesteDias: dados.assinatura.periodoTesteDias,
        testeExpiraEm: dados.assinatura.testeExpiraEm,
        proximoVencimento: dados.assinatura.proximoVencimento,
        cobrancaWhatsapp: dados.assinatura.cobrancaWhatsapp.trim(),
        cobrancaEmail: dados.assinatura.cobrancaEmail.trim().toLowerCase(),
        status: dados.assinatura.status,
        ...(dados.assinatura.pixRecebimento?.trim()
          ? { pixRecebimento: dados.assinatura.pixRecebimento.trim() }
          : {}),
        ...(dados.assinatura.observacao?.trim()
          ? { observacao: dados.assinatura.observacao.trim() }
          : {}),
        ...(dados.assinatura.ultimoEnvioEm
          ? { ultimoEnvioEm: dados.assinatura.ultimoEnvioEm }
          : {}),
        ...(dados.assinatura.ultimoPagamentoEm
          ? { ultimoPagamentoEm: dados.assinatura.ultimoPagamentoEm }
          : {}),
      }
    : undefined;

  const empresaPayload: Omit<Empresa, 'id'> = {
    nome: dados.nome.trim(),
    razaoSocial: dados.razaoSocial.trim(),
    cnpj: dados.cnpj.replace(/\D/g, ''),
    endereco: dados.endereco.trim(),
    cidade: dados.cidade.trim(),
    uf: dados.uf.trim().toUpperCase(),
    cep: dados.cep.trim(),
    fone: dados.fone.trim(),
    ie: dados.ie.trim(),
    email: dados.email.trim().toLowerCase(),
    logo: dados.logo || '',
    mostrarLogo: dados.mostrarLogo !== false,
    logoAlturaCm: Number(dados.logoAlturaCm) || 2.5,
    catalogoUniversalVersao: VERSAO_CATALOGO_UNIVERSAL,
    ...(assinaturaLimpa ? { assinatura: assinaturaLimpa } : {}),
    criadoEm,
  };

  if (empresaPayload.logo && empresaPayload.logo.length > 850_000) {
    throw new Error(
      'A imagem do logo ficou muito grande. Escolha uma imagem menor ou mais simples.'
    );
  }

  try {
    const conviteExistente = await getDoc(doc(db, 'convites', emailLower));
    if (conviteExistente.exists()) {
      throw new Error(
        `Já existe um convite pendente para o e-mail ${emailLower}. Use outro e-mail para o dono ou exclua o convite antigo.`
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Já existe um convite')) {
      throw error;
    }
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, `convites/${emailLower}`);
    }
    throw error;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'empresas', eid), empresaPayload);
    batch.set(doc(db, 'empresas', eid, 'config', 'numeracao'), {
      ultimo: Math.max(0, Math.floor(Number(numeroInicial) || 0)),
    });
    batch.set(doc(db, 'convites', emailLower), {
      empresaId: eid,
      perfil: 'dono',
      criadoEm,
    });
    const materiaisCol = collection(db, 'empresas', eid, 'materiais');
    for (const mat of MATERIAIS_COMUNS_CATALOGO) {
      batch.set(doc(materiaisCol), mat);
    }
    await batch.commit();
    return { id: eid, ...empresaPayload };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `empresas/${eid}`);
    }
    throw error;
  }
}

export async function atualizarEmpresa(
  eid: string,
  dados: Partial<Omit<Empresa, 'id' | 'criadoEm'>>
): Promise<void> {
  const path = `empresas/${eid}`;
  try {
    await updateDoc(doc(db, 'empresas', eid), dados);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function carregarNumeracaoEmpresa(eid: string): Promise<number> {
  const path = `empresas/${eid}/config/numeracao`;
  try {
    const snap = await getDoc(doc(db, 'empresas', eid, 'config', 'numeracao'));
    if (!snap.exists()) return 0;
    return Number((snap.data() as { ultimo?: number }).ultimo) || 0;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function listarClientes(eid: string): Promise<Cliente[]> {
  const path = `empresas/${eid}/clientes`;
  try {
    const q = query(
      collection(db, 'empresas', eid, 'clientes'),
      orderBy('nome', 'asc'),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Cliente, 'id'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarCliente(
  eid: string,
  dados: Omit<Cliente, 'id'>
): Promise<string> {
  const path = `empresas/${eid}/clientes`;
  try {
    const ref = await addDoc(collection(db, 'empresas', eid, 'clientes'), dados);
    return ref.id;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function atualizarCliente(
  eid: string,
  id: string,
  dados: Omit<Cliente, 'id'>
): Promise<void> {
  const path = `empresas/${eid}/clientes/${id}`;
  try {
    await updateDoc(doc(db, 'empresas', eid, 'clientes', id), dados);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function excluirCliente(eid: string, id: string): Promise<void> {
  const path = `empresas/${eid}/clientes/${id}`;
  try {
    await deleteDoc(doc(db, 'empresas', eid, 'clientes', id));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

export async function listarMateriais(eid: string): Promise<Material[]> {
  const path = `empresas/${eid}/materiais`;
  try {
    const q = query(
      collection(db, 'empresas', eid, 'materiais'),
      orderBy('nome', 'asc'),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Material, 'id'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarMaterial(
  eid: string,
  dados: Omit<Material, 'id'>
): Promise<string> {
  const path = `empresas/${eid}/materiais`;
  try {
    const ref = await addDoc(collection(db, 'empresas', eid, 'materiais'), dados);
    return ref.id;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function criarMateriaisEmLote(
  eid: string,
  lista: Omit<Material, 'id'>[]
): Promise<number> {
  const path = `empresas/${eid}/materiais`;
  if (lista.length === 0) return 0;

  try {
    const colRef = collection(db, 'empresas', eid, 'materiais');
    for (let i = 0; i < lista.length; i += 400) {
      const lote = lista.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of lote) {
        batch.set(doc(colRef), item);
      }
      await batch.commit();
    }
    return lista.length;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    throw error;
  }
}

export async function sincronizarCatalogoUniversalEmpresa(
  eid: string
): Promise<{ adicionados: number; versao: number }> {
  const existentes = await listarMateriais(eid);
  const nomesSet = new Set(existentes.map((m) => normalizarTextoBusca(m.nome)));

  const faltantes = MATERIAIS_COMUNS_CATALOGO.filter(
    (m) => !nomesSet.has(normalizarTextoBusca(m.nome))
  );

  let adicionados = 0;
  if (faltantes.length > 0) {
    adicionados = await criarMateriaisEmLote(eid, faltantes);
  }

  await atualizarEmpresa(eid, {
    catalogoUniversalVersao: VERSAO_CATALOGO_UNIVERSAL,
  });

  return { adicionados, versao: VERSAO_CATALOGO_UNIVERSAL };
}

export async function atualizarMaterial(
  eid: string,
  id: string,
  dados: Omit<Material, 'id'>
): Promise<void> {
  const path = `empresas/${eid}/materiais/${id}`;
  try {
    await updateDoc(doc(db, 'empresas', eid, 'materiais', id), dados);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function excluirMaterial(eid: string, id: string): Promise<void> {
  const path = `empresas/${eid}/materiais/${id}`;
  try {
    await deleteDoc(doc(db, 'empresas', eid, 'materiais', id));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

export async function listarEstoque(eid: string): Promise<LoteEstoque[]> {
  const path = `empresas/${eid}/estoque`;
  try {
    const q = query(collection(db, 'empresas', eid, 'estoque'), limit(500));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LoteEstoque, 'id'>),
      }))
      .sort((a, b) => {
        if ((a.qtdDisponivel > 0) !== (b.qtdDisponivel > 0)) {
          return a.qtdDisponivel > 0 ? -1 : 1;
        }
        return (b.criadoEm || '').localeCompare(a.criadoEm || '');
      });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarLoteEstoque(
  eid: string,
  dados: Omit<LoteEstoque, 'id'>
): Promise<string> {
  const path = `empresas/${eid}/estoque`;
  try {
    const ref = await addDoc(collection(db, 'empresas', eid, 'estoque'), dados);
    return ref.id;
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function atualizarLoteEstoque(
  eid: string,
  id: string,
  dados: Partial<Omit<LoteEstoque, 'id' | 'criadoEm'>>
): Promise<void> {
  const path = `empresas/${eid}/estoque/${id}`;
  try {
    await updateDoc(doc(db, 'empresas', eid, 'estoque', id), dados);
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function adicionarChapasAoLote(
  eid: string,
  id: string,
  qtdAdicionar: number
): Promise<void> {
  const qtd = Math.round(Number(qtdAdicionar) || 0);
  if (qtd <= 0) return;
  const path = `empresas/${eid}/estoque/${id}`;
  try {
    await updateDoc(doc(db, 'empresas', eid, 'estoque', id), {
      qtdInicial: increment(qtd),
      qtdDisponivel: increment(qtd),
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function excluirLoteEstoque(eid: string, id: string): Promise<void> {
  const path = `empresas/${eid}/estoque/${id}`;
  try {
    await deleteDoc(doc(db, 'empresas', eid, 'estoque', id));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

export async function listarMidiasEstoque(
  eid: string
): Promise<MidiaEstoque[]> {
  const path = `empresas/${eid}/estoqueMidias`;
  try {
    const q = query(
      collection(db, 'empresas', eid, 'estoqueMidias'),
      orderBy('criadoEm', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MidiaEstoque, 'id'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarMidiaEstoque(
  eid: string,
  dados: Omit<MidiaEstoque, 'id'>
): Promise<MidiaEstoque> {
  const path = `empresas/${eid}/estoqueMidias`;
  const payload: Omit<MidiaEstoque, 'id'> = {
    loteId: dados.loteId,
    bloco: dados.bloco.trim().slice(0, 40),
    material: dados.material.trim().slice(0, 120),
    tipo: dados.tipo,
    origem: dados.origem,
    url: dados.url,
    criadoEm: dados.criadoEm,
    criadoPorUid: dados.criadoPorUid,
    ...(dados.miniatura ? { miniatura: dados.miniatura } : {}),
    ...(dados.titulo?.trim()
      ? { titulo: dados.titulo.trim().slice(0, 160) }
      : {}),
    ...(dados.storagePath ? { storagePath: dados.storagePath } : {}),
  };

  try {
    const refDoc = await addDoc(
      collection(db, 'empresas', eid, 'estoqueMidias'),
      payload
    );
    return { id: refDoc.id, ...payload };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function enviarVideoEstoque(
  eid: string,
  lote: LoteEstoque,
  file: File,
  uid: string,
  titulo?: string
): Promise<MidiaEstoque> {
  const nomeLimpo = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60);
  const storagePath = `empresas/${eid}/estoque/${lote.id}/${Date.now()}_${nomeLimpo}`;
  const miniatura = await gerarMiniaturaVideo(file);

  try {
    const refArquivo = storageRef(storage, storagePath);
    await uploadBytes(refArquivo, file, {
      contentType: file.type || 'video/mp4',
    });
    const url = await getDownloadURL(refArquivo);
    return await criarMidiaEstoque(eid, {
      loteId: lote.id,
      bloco: lote.bloco,
      material: lote.material,
      tipo: 'video',
      origem: 'storage',
      url,
      storagePath,
      miniatura,
      titulo,
      criadoEm: new Date().toISOString(),
      criadoPorUid: uid,
    });
  } catch (storageErr) {
    if (file.size <= 600 * 1024) {
      const dataUrl = await lerArquivoComoDataUrl(file);
      if (dataUrl.length <= 880_000) {
        return await criarMidiaEstoque(eid, {
          loteId: lote.id,
          bloco: lote.bloco,
          material: lote.material,
          tipo: 'video',
          origem: 'upload',
          url: dataUrl,
          miniatura,
          titulo,
          criadoEm: new Date().toISOString(),
          criadoPorUid: uid,
        });
      }
    }
    const code = (storageErr as { code?: string })?.code || '';
    if (code.includes('unauthorized') || code.includes('storage')) {
      throw new Error(
        'Para enviar vídeos maiores que 600 KB diretamente pelo arquivo, libere o Firebase Storage no projeto — ou cole um link do YouTube / Google Drive na opção "Link de vídeo".'
      );
    }
    throw storageErr;
  }
}

export async function excluirMidiaEstoque(
  eid: string,
  midia: MidiaEstoque
): Promise<void> {
  const path = `empresas/${eid}/estoqueMidias/${midia.id}`;
  try {
    await deleteDoc(doc(db, 'empresas', eid, 'estoqueMidias', midia.id));
    if (midia.origem === 'storage' && midia.storagePath) {
      await deleteObject(storageRef(storage, midia.storagePath)).catch(
        () => undefined
      );
    }
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}

function calcularDeltasEstoque(
  itensAnteriores: PedidoItem[],
  itensNovos: PedidoItem[]
): Map<string, number> {
  const deltas = new Map<string, number>();
  for (const it of itensAnteriores) {
    if (it.loteId && it.qtd > 0) {
      deltas.set(it.loteId, (deltas.get(it.loteId) || 0) + Math.round(it.qtd));
    }
  }
  for (const it of itensNovos) {
    if (it.loteId && it.qtd > 0) {
      deltas.set(it.loteId, (deltas.get(it.loteId) || 0) - Math.round(it.qtd));
    }
  }
  for (const [k, v] of deltas.entries()) {
    if (v === 0) deltas.delete(k);
  }
  return deltas;
}

async function validarSaldoEstoque(
  eid: string,
  deltas: Map<string, number>
): Promise<Set<string>> {
  const existentes = new Set<string>();
  for (const [loteId, delta] of deltas.entries()) {
    const snap = await getDoc(doc(db, 'empresas', eid, 'estoque', loteId));
    if (!snap.exists()) continue;
    existentes.add(loteId);
    if (delta < 0) {
      const lote = snap.data() as Omit<LoteEstoque, 'id'>;
      const necessario = Math.abs(delta);
      const disponivel = Number(lote.qtdDisponivel) || 0;
      if (disponivel < necessario) {
        throw new Error(
          `Saldo insuficiente no bloco ${lote.bloco} (${lote.material}): disponível ${disponivel} chapa(s), solicitado ${necessario}.`
        );
      }
    }
  }
  return existentes;
}

export async function listarPedidos(
  eid: string,
  perfil: PerfilUsuario,
  uid: string
): Promise<Pedido[]> {
  const path = `empresas/${eid}/pedidos`;
  try {
    const baseRef = collection(db, 'empresas', eid, 'pedidos');
    const q =
      perfil === 'vendedor'
        ? query(
            baseRef,
            where('vendedorUid', '==', uid),
            orderBy('emissao', 'desc'),
            limit(300)
          )
        : query(baseRef, orderBy('emissao', 'desc'), limit(300));
    const snap = await getDocs(q);
    const lista = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Pedido, 'id'>),
    }));
    return lista.sort((a, b) => {
      if (a.emissao !== b.emissao) return b.emissao.localeCompare(a.emissao);
      return (b.criadoEm || '').localeCompare(a.criadoEm || '');
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function listarPedidosPorPeriodo(
  eid: string,
  perfil: PerfilUsuario,
  uid: string,
  dataInicio: string,
  dataFim: string
): Promise<Pedido[]> {
  const path = `empresas/${eid}/pedidos`;
  try {
    const baseRef = collection(db, 'empresas', eid, 'pedidos');
    const filtros = [
      ...(perfil === 'vendedor' ? [where('vendedorUid', '==', uid)] : []),
      ...(dataInicio ? [where('emissao', '>=', dataInicio)] : []),
      ...(dataFim ? [where('emissao', '<=', dataFim)] : []),
      orderBy('emissao', 'desc'),
      limit(500),
    ];
    const snap = await getDocs(query(baseRef, ...filtros));
    const lista = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Pedido, 'id'>),
    }));
    return lista.sort((a, b) => {
      if (a.emissao !== b.emissao) return b.emissao.localeCompare(a.emissao);
      return (b.criadoEm || '').localeCompare(a.criadoEm || '');
    });
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarPedido(
  eid: string,
  dados: Omit<Pedido, 'id'>
): Promise<Pedido> {
  const colRef = collection(db, 'empresas', eid, 'pedidos');
  const docRef = doc(colRef);
  const path = `empresas/${eid}/pedidos/${docRef.id}`;
  const deltas = calcularDeltasEstoque([], dados.itens);
  const online = typeof navigator === 'undefined' || navigator.onLine;

  let lotesExistentes: Set<string> | null = null;
  if (online && deltas.size > 0) {
    lotesExistentes = await validarSaldoEstoque(eid, deltas);
  }

  const batch = writeBatch(db);
  batch.set(docRef, dados);
  for (const [loteId, delta] of deltas.entries()) {
    if (lotesExistentes && !lotesExistentes.has(loteId)) continue;
    batch.update(doc(db, 'empresas', eid, 'estoque', loteId), {
      qtdDisponivel: increment(delta),
    });
  }

  const writePromise = batch.commit().catch((error) => {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  });

  if (typeof navigator !== 'undefined' && navigator.onLine) {
    await Promise.race([
      writePromise,
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  }

  return { id: docRef.id, ...dados };
}

export async function atualizarPedido(
  eid: string,
  id: string,
  dados: Partial<Omit<Pedido, 'id'>>,
  itensAnteriores?: PedidoItem[]
): Promise<void> {
  const path = `empresas/${eid}/pedidos/${id}`;
  const deltas =
    itensAnteriores && dados.itens
      ? calcularDeltasEstoque(itensAnteriores, dados.itens)
      : new Map<string, number>();
  const online = typeof navigator === 'undefined' || navigator.onLine;

  let lotesExistentes: Set<string> | null = null;
  if (online && deltas.size > 0) {
    lotesExistentes = await validarSaldoEstoque(eid, deltas);
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'empresas', eid, 'pedidos', id), dados);
  for (const [loteId, delta] of deltas.entries()) {
    if (lotesExistentes && !lotesExistentes.has(loteId)) continue;
    batch.update(doc(db, 'empresas', eid, 'estoque', loteId), {
      qtdDisponivel: increment(delta),
    });
  }

  const writePromise = batch.commit().catch((error) => {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  });

  if (typeof navigator !== 'undefined' && navigator.onLine) {
    await Promise.race([
      writePromise,
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  }
}

export async function cancelarPedido(eid: string, id: string): Promise<void> {
  const path = `empresas/${eid}/pedidos/${id}`;
  try {
    const pedRef = doc(db, 'empresas', eid, 'pedidos', id);
    const pedSnap = await getDoc(pedRef);
    const batch = writeBatch(db);
    batch.update(pedRef, { status: 'cancelado' });

    if (pedSnap.exists()) {
      const ped = pedSnap.data() as Omit<Pedido, 'id'>;
      if (ped.status !== 'cancelado') {
        const deltas = calcularDeltasEstoque(ped.itens || [], []);
        for (const [loteId, delta] of deltas.entries()) {
          const loteRef = doc(db, 'empresas', eid, 'estoque', loteId);
          const loteSnap = await getDoc(loteRef);
          if (loteSnap.exists()) {
            batch.update(loteRef, { qtdDisponivel: increment(delta) });
          }
        }
      }
    }

    await batch.commit();
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    throw error;
  }
}

export async function carregarPedido(
  eid: string,
  id: string
): Promise<Pedido | null> {
  const path = `empresas/${eid}/pedidos/${id}`;
  try {
    const snap = await getDoc(doc(db, 'empresas', eid, 'pedidos', id));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Pedido, 'id'>) };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

let numerandoEmAndamento = false;

export async function numerarPendentes(
  eid: string,
  perfil: PerfilUsuario,
  uid: string
): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 0;
  }
  if (numerandoEmAndamento) return 0;
  if (perfil !== 'dono' && perfil !== 'vendedor') return 0;

  numerandoEmAndamento = true;
  let numerados = 0;

  try {
    const colRef = collection(db, 'empresas', eid, 'pedidos');
    const q =
      perfil === 'vendedor'
        ? query(
            colRef,
            where('vendedorUid', '==', uid),
            where('numero', '==', null),
            limit(50)
          )
        : query(colRef, where('numero', '==', null), limit(50));

    const snap = await getDocs(q);
    const pendentes = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Pedido, 'id'>) }))
      .sort((a, b) => (a.criadoEm || '').localeCompare(b.criadoEm || ''));

    for (const ped of pendentes) {
      const numRef = doc(db, 'empresas', eid, 'config', 'numeracao');
      const pedRef = doc(db, 'empresas', eid, 'pedidos', ped.id);

      await runTransaction(db, async (tx) => {
        const [numSnap, pedSnap] = await Promise.all([
          tx.get(numRef),
          tx.get(pedRef),
        ]);

        if (!pedSnap.exists()) return;
        const pedAtual = pedSnap.data() as Omit<Pedido, 'id'>;
        if (pedAtual.numero !== null) return;

        const ultimoAtual = numSnap.exists()
          ? Number((numSnap.data() as { ultimo?: number }).ultimo) || 0
          : 0;
        const proximoNumero = ultimoAtual + 1;

        if (numSnap.exists()) {
          tx.update(numRef, { ultimo: proximoNumero });
        } else {
          tx.set(numRef, { ultimo: proximoNumero });
        }
        tx.update(pedRef, { numero: proximoNumero });
        numerados += 1;
      });
    }
  } catch (error) {
    if (isPermissionError(error)) {
      console.error('Erro de permissão ao numerar pendentes:', error);
    }
  } finally {
    numerandoEmAndamento = false;
  }

  return numerados;
}

export async function listarCarregamentos(eid: string): Promise<Carregamento[]> {
  const path = `empresas/${eid}/carregamentos`;
  try {
    const q = query(
      collection(db, 'empresas', eid, 'carregamentos'),
      orderBy('criadoEm', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Carregamento, 'id'>),
    }));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export async function criarCarregamento(
  eid: string,
  dados: Omit<Carregamento, 'id'>
): Promise<Carregamento> {
  const path = `empresas/${eid}/carregamentos`;
  const payload: Omit<Carregamento, 'id'> = {
    data: dados.data,
    hora: dados.hora,
    clienteNome: dados.clienteNome.trim().slice(0, 200),
    material: dados.material.trim().slice(0, 120),
    qtdChapas: Math.max(1, Math.round(Number(dados.qtdChapas) || 1)),
    criadoPorUid: dados.criadoPorUid,
    criadoPorNome: dados.criadoPorNome.trim().slice(0, 150),
    criadoEm: dados.criadoEm,
    ...(dados.clienteId ? { clienteId: dados.clienteId.slice(0, 128) } : {}),
    ...(dados.bloco?.trim() ? { bloco: dados.bloco.trim().slice(0, 40) } : {}),
    ...(dados.nft?.trim() ? { nft: dados.nft.trim().slice(0, 40) } : {}),
    ...(dados.motorista?.trim()
      ? { motorista: dados.motorista.trim().slice(0, 120) }
      : {}),
    ...(dados.placa?.trim()
      ? { placa: dados.placa.trim().toUpperCase().slice(0, 20) }
      : {}),
    ...(dados.observacao?.trim()
      ? { observacao: dados.observacao.trim().slice(0, 500) }
      : {}),
    ...(dados.fotoMaterial ? { fotoMaterial: dados.fotoMaterial } : {}),
    ...(dados.fotoPlaca ? { fotoPlaca: dados.fotoPlaca } : {}),
  };

  try {
    const refDoc = await addDoc(
      collection(db, 'empresas', eid, 'carregamentos'),
      payload
    );
    return { id: refDoc.id, ...payload };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    throw error;
  }
}

export async function excluirCarregamento(
  eid: string,
  id: string
): Promise<void> {
  const path = `empresas/${eid}/carregamentos/${id}`;
  try {
    await deleteDoc(doc(db, 'empresas', eid, 'carregamentos', id));
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    throw error;
  }
}



