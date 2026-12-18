// Sessão autenticada via cookies HttpOnly (accessToken/refreshToken) emitidos pelo backend.
// Nenhum token é guardado no navegador: apenas um marcador não sensível indicando sessão ativa.

const SESSION_KEY = 'authSession';
export const SESSION_MARKER = 'cookie-session';
const LEGACY_TOKEN_KEYS = ['accessToken', 'refreshToken', 'token'];

function purgeLegacyTokens(): void {
  LEGACY_TOKEN_KEYS.forEach((k) => localStorage.removeItem(k));
}

/** Retorna um marcador de sessão (não é o JWT) ou null se não houver sessão. */
export function getAuthToken(): string | null {
  if (localStorage.getItem(SESSION_KEY)) return SESSION_MARKER;
  // Migração: usuários com tokens legados no localStorage passam a usar só o cookie
  const hasLegacy = LEGACY_TOKEN_KEYS.some((k) => !!localStorage.getItem(k));
  if (hasLegacy) {
    purgeLegacyTokens();
    localStorage.setItem(SESSION_KEY, '1');
    return SESSION_MARKER;
  }
  return null;
}

export function setAuthSession(): void {
  purgeLegacyTokens();
  localStorage.setItem(SESSION_KEY, '1');
}

export function clearAuthSession(): void {
  purgeLegacyTokens();
  localStorage.removeItem(SESSION_KEY);
}
