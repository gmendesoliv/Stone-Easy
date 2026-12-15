import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

interface HistoricoMensagem {
  autor: 'usuario' | 'assistente';
  texto: string;
}

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');

function carregarFirebaseApiKey(): string {
  try {
    const raw = fs.readFileSync(
      path.resolve(ROOT_DIR, 'firebase-applet-config.json'),
      'utf8'
    );
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  } catch {
    return '';
  }
}

const FIREBASE_WEB_API_KEY = carregarFirebaseApiKey();

async function verificarTokenFirebase(
  authHeader: string | undefined
): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || !FIREBASE_WEB_API_KEY) {
    return null;
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        FIREBASE_WEB_API_KEY
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; disabled?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || user.disabled) return null;
    return { uid: user.localId, email: user.email || '' };
  } catch {
    return null;
  }
}

const SYSTEM_INSTRUCTION_SUPORTE = `Você é o assistente oficial de suporte do sistema StoneEasy (software PWA para marmorarias, depósitos e distribuidoras de chapas de granito, mármore, quartzo, quartzito, lâmina, nano e glass).

Responda sempre em português do Brasil (pt-BR), de forma clara, objetiva, educada e prática, em no máximo 3 parágrafos curtos ou lista objetiva.

Principais funcionalidades do StoneEasy para orientar o usuário:
1. Medidas sem vírgula: ao digitar "299", o sistema converte automaticamente para "2,99" (e "3085" para "3,085"). O cursor sempre facilita a edição pela direita.
2. Desconto padrão nas medidas: materiais do tipo Lâmina vêm com desconto padrão de 0 cm; materiais comuns (Granito, Mármore, Quartzo, etc.) vêm com 4 cm (podendo ajustar para 0, 3, 4 ou 5 cm).
3. Cores por material no pedido: cada item/material adicionado ao pedido recebe uma tonalidade suave distinta para facilitar a conferência visual.
4. Dólar em tempo real: exibido no topo do aplicativo para consulta rápida, sem sair impresso no romaneio do cliente.
5. Extras em R$ ou %: desconto, IPI, seguro, frete e outros podem ser informados em valor fixo (R$) ou porcentagem (%).
6. Modelos de romaneio (Modelo 01, Modelo 02 e Modelo 03 em A4 paisagem): o usuário pode pré-visualizar antes de gerar e a última escolha fica salva automaticamente para os próximos pedidos.
7. Nome do arquivo PDF: salvo automaticamente no padrão "Nome do Cliente-Rom. Nº XX.pdf" seguindo a numeração do romaneio.
8. Termo LGPD e Tutorial em vídeo: disponíveis no menu de ajuda e suporte.
9. Atendimento humano / financeiro / solicitação personalizada: sempre que o usuário precisar falar com um atendente, ajustar assinatura/cobrança ou resolver um caso específico, oriente clicar no botão de WhatsApp (28) 99921-6790 disponível na mesma janela.

Regras:
- Nunca invente funções que não existem no sistema.
- Nunca peça senhas ou chaves de API ao usuário.`;

function criarClienteGemini(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function iniciarServidor() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/suporte', async (req: Request, res: Response) => {
    const usuarioAutenticado = await verificarTokenFirebase(
      req.headers.authorization
    );
    if (!usuarioAutenticado) {
      res.status(401).json({
        erro: 'Faça login no sistema para conversar com o suporte com IA.',
      });
      return;
    }

    const body = req.body as {
      mensagem?: unknown;
      historico?: unknown;
      empresaNome?: unknown;
      perfil?: unknown;
    };

    const mensagem =
      typeof body?.mensagem === 'string' ? body.mensagem.trim() : '';
    if (!mensagem || mensagem.length > 1500) {
      res.status(400).json({
        erro: 'Escreva uma dúvida válida (até 1500 caracteres).',
      });
      return;
    }

    const historicoBruto = Array.isArray(body?.historico)
      ? body.historico.slice(-8)
      : [];
    const historicoLimpo: HistoricoMensagem[] = historicoBruto
      .filter(
        (item): item is HistoricoMensagem =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as HistoricoMensagem).autor === 'usuario' ||
            (item as HistoricoMensagem).autor === 'assistente') &&
          typeof (item as HistoricoMensagem).texto === 'string' &&
          (item as HistoricoMensagem).texto.trim().length > 0
      )
      .map((item) => ({
        autor: item.autor,
        texto: item.texto.trim().slice(0, 1500),
      }));

    const ai = criarClienteGemini();
    if (!ai) {
      res.status(503).json({
        erro: 'O suporte com IA não está configurado no momento. Fale diretamente pelo WhatsApp (28) 99921-6790.',
      });
      return;
    }

    const empresaNome =
      typeof body?.empresaNome === 'string'
        ? body.empresaNome.trim().slice(0, 100)
        : '';
    const perfil =
      typeof body?.perfil === 'string' ? body.perfil.trim().slice(0, 30) : '';

    const contextoUsuario = [
      empresaNome ? `Empresa: ${empresaNome}` : '',
      perfil ? `Perfil do usuário: ${perfil}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const historicoTexto = historicoLimpo
      .map((m) => `${m.autor === 'usuario' ? 'Usuário' : 'Suporte IA'}: ${m.texto}`)
      .join('\n');

    const promptFinal = [
      contextoUsuario ? `[Contexto: ${contextoUsuario}]` : '',
      historicoTexto ? `Histórico recente:\n${historicoTexto}` : '',
      `Pergunta atual do usuário: ${mensagem}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: promptFinal,
        system_instruction: SYSTEM_INSTRUCTION_SUPORTE,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const resposta = interaction.output_text?.trim();
      if (!resposta) {
        res.status(502).json({
          erro: 'Não obtive resposta do assistente agora. Tente novamente ou chame no WhatsApp (28) 99921-6790.',
        });
        return;
      }

      res.json({ resposta });
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status?: number }).status)
          : 500;
      if (status === 429) {
        res.status(429).json({
          erro: 'Muitas consultas no momento. Aguarde alguns segundos ou chame no WhatsApp (28) 99921-6790.',
        });
        return;
      }
      res.status(502).json({
        erro: 'Falha ao consultar o suporte com IA. Você pode falar direto pelo WhatsApp (28) 99921-6790.',
      });
    }
  });

  app.get('/api/status-link-convite', async (_req: Request, res: Response) => {
    const appUrl = (process.env.APP_URL || '').trim();
    const sharedUrl = appUrl.replace(/^(https?:\/\/)ais-dev-/i, '$1ais-pre-');
    if (!sharedUrl || sharedUrl === appUrl) {
      res.json({ disponivel: true, status: 200, tipo: 'direto' });
      return;
    }

    try {
      const resp = await fetch(sharedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
      });
      if (resp.status === 404) {
        res.json({ disponivel: false, status: 404, tipo: 'nao-publicado' });
        return;
      }
      if (resp.status >= 300 && resp.status < 400) {
        const location = resp.headers.get('location') || '';
        if (location.startsWith('/__cookie_check.html')) {
          res.json({ disponivel: true, status: 200, tipo: 'publico' });
          return;
        }
        res.json({
          disponivel: false,
          status: resp.status,
          tipo: 'requer-login-google',
        });
        return;
      }
      res.json({
        disponivel: resp.ok,
        status: resp.status,
        tipo: resp.ok ? 'publico' : 'indisponivel',
      });
    } catch {
      res.json({ disponivel: false, status: 0, tipo: 'erro-rede' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StoneEasy rodando na porta ${PORT}`);
  });
}

void iniciarServidor();
