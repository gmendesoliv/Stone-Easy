export const LGPD_VERSAO_ATUAL = '2026.1';

export const SUPORTE_WHATSAPP_DIGITOS = '5528999216790';
export const SUPORTE_WHATSAPP_FORMATADO = '(28) 99921-6790';

export function gerarLinkWhatsappSuporte(mensagem?: string): string {
  const texto =
    mensagem?.trim() ||
    'Olá! Preciso de ajuda com o sistema StoneEasy.';
  return `https://wa.me/${SUPORTE_WHATSAPP_DIGITOS}?text=${encodeURIComponent(
    texto
  )}`;
}

export interface RegistroLgpdLocal {
  versao: string;
  aceitoEm: string;
}

const PENDENTE_KEY = 'stoneeasy_lgpd_pendente';

function chaveUsuario(uid: string): string {
  return `stoneeasy_lgpd_${uid}`;
}

export function lerAceiteLgpdLocal(uid: string): RegistroLgpdLocal | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = localStorage.getItem(chaveUsuario(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RegistroLgpdLocal>;
    if (
      typeof parsed?.versao === 'string' &&
      typeof parsed?.aceitoEm === 'string' &&
      parsed.versao === LGPD_VERSAO_ATUAL
    ) {
      return { versao: parsed.versao, aceitoEm: parsed.aceitoEm };
    }
  } catch {
    // ignora erro de leitura
  }
  return null;
}

export function salvarAceiteLgpdLocal(
  uid: string,
  versao: string,
  aceitoEm: string
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(
      chaveUsuario(uid),
      JSON.stringify({ versao, aceitoEm })
    );
  } catch {
    // ignora erro de armazenamento
  }
}

export function marcarAceiteLgpdPendenteCadastro(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      PENDENTE_KEY,
      JSON.stringify({
        versao: LGPD_VERSAO_ATUAL,
        aceitoEm: new Date().toISOString(),
      })
    );
  } catch {
    // ignora
  }
}

export function consumirAceiteLgpdPendenteCadastro(): RegistroLgpdLocal | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDENTE_KEY);
    if (!raw) return null;
    localStorage.removeItem(PENDENTE_KEY);
    const parsed = JSON.parse(raw) as Partial<RegistroLgpdLocal>;
    if (
      typeof parsed?.versao === 'string' &&
      typeof parsed?.aceitoEm === 'string'
    ) {
      return { versao: parsed.versao, aceitoEm: parsed.aceitoEm };
    }
  } catch {
    // ignora
  }
  return null;
}

export const LGPD_SECOES: { titulo: string; texto: string }[] = [
  {
    titulo: '1. Controlador e Finalidade (Lei nº 13.709/2018 — LGPD)',
    texto:
      'O StoneEasy realiza o tratamento de dados cadastrais e operacionais exclusivamente para viabilizar a gestão de empresas, clientes, estoque de chapas, emissão de pedidos/romaneios em PDF, controle financeiro, comissões e cobrança de assinatura do serviço.',
  },
  {
    titulo: '2. Dados Coletados e Armazenados',
    texto:
      'São tratados dados de identificação e acesso do usuário (nome, e-mail e perfil de acesso), dados cadastrais das empresas e clientes finais (razão social, nome fantasia, CNPJ/CPF, IE, endereço, telefone, e-mail e chave PIX), além dos registros de pedidos e carregamentos lançados pela própria equipe.',
  },
  {
    titulo: '3. Segurança, Isolamento por Empresa e Compartilhamento',
    texto:
      'Os registros são isolados por empresa em nuvem segura com autenticação e regras de acesso por perfil (administrador e vendedor). Os dados não são comercializados nem cedidos a terceiros, sendo compartilhados apenas com a infraestrutura de hospedagem/autenticação necessária ao funcionamento do sistema ou mediante emissão de romaneio/PDF pelo usuário.',
  },
  {
    titulo: '4. Suporte com IA e Atendimento Humano',
    texto:
      'As dúvidas enviadas no chat de suporte com Inteligência Artificial são processadas apenas para responder ao atendimento naquele momento, sem uso para treinamento de modelos externos. Ao optar pelo atendimento via WhatsApp (28) 99921-6790, a conversa passa a ocorrer diretamente no ambiente do WhatsApp.',
  },
  {
    titulo: '5. Direitos do Titular e Encarregado (DPO)',
    texto:
      'O titular pode solicitar a confirmação, correção, exportação ou exclusão de seus dados pessoais, bem como revogar consentimentos nos termos dos arts. 18 e 19 da LGPD, entrando em contato pelo WhatsApp de suporte (28) 99921-6790 ou com o administrador da sua empresa.',
  },
];
