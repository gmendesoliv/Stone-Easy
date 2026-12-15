export function formatarErroFirestore(
  error: unknown,
  fallback = 'Não foi possível concluir a operação.'
): string {
  if (!error) return fallback;

  const rawMsg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message)
      : String(error);

  if (rawMsg.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMsg) as {
        error?: string;
        operationType?: string;
        path?: string;
        authInfo?: {
          userId?: string | null;
          email?: string | null;
          emailVerified?: boolean | null;
        };
      };
      const detail = parsed.error || rawMsg;
      const pathInfo = parsed.path ? ` (${parsed.path})` : '';
      const contaInfo = parsed.authInfo?.email
        ? ` [Conta: ${parsed.authInfo.email} · verificado: ${
            parsed.authInfo.emailVerified ? 'sim' : 'não'
          }]`
        : '';
      if (
        detail.includes('Missing or insufficient permissions') ||
        detail.includes('permission-denied')
      ) {
        return `Permissão negada pelo Firestore${pathInfo}${contaInfo}. Confira se as regras da seção 9 estão publicadas no Firestore e se o seu usuário em "usuarios" tem perfil "superadmin" e ativo = true (booleano).`;
      }
      return `${fallback} Detalhe${pathInfo}: ${detail}`;
    } catch {
      // fallback abaixo
    }
  }

  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  if (
    code === 'permission-denied' ||
    rawMsg.includes('Missing or insufficient permissions')
  ) {
    return 'Permissão negada pelo Firestore. Confira se as regras estão publicadas e se o usuário tem perfil correto e ativo = true (booleano).';
  }

  if (code === 'unavailable' || rawMsg.includes('offline')) {
    return 'Sem conexão com o servidor no momento. Tente novamente quando a internet voltar.';
  }

  if (rawMsg) {
    return rawMsg;
  }

  return fallback;
}
