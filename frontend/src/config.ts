// Configuração centralizada para URLs da API e caminhos do app (raiz vs /ControleViagens)

const VIRTUAL_DIR = '/ControleViagens';

/** Base do React Router: vazio na raiz do site, ou "/ControleViagens" em aplicativo virtual. */
export function getAppBasename(): string {
  if (typeof window === 'undefined') return '';
  const path = normalizeAppPathname(window.location.pathname);
  if (path === VIRTUAL_DIR || path.startsWith(`${VIRTUAL_DIR}/`)) {
    return VIRTUAL_DIR;
  }
  return '';
}

/** Remove duplicação acidental do diretório virtual na URL. */
export function normalizeAppPathname(pathname: string): string {
  const doubled = `${VIRTUAL_DIR}${VIRTUAL_DIR}`;
  let p = pathname;
  while (p.includes(doubled)) {
    p = p.replace(doubled, VIRTUAL_DIR);
  }
  return p;
}

/**
 * Path para React Router (Link, useNavigate).
 * Não inclui basename — o BrowserRouter já aplica /ControleViagens.
 */
export function routePath(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return p === '/' ? '/' : p;
}

/** Monta path absoluto no mesmo host (ex.: appPath("/login")). Use com window.location, não com navigate(). */
export function appPath(path: string): string {
  const b = getAppBasename();
  const p = path.startsWith('/') ? path : `/${path}`;
  if (!b) return p;
  // Barra final na home: senao ./assets quebra com base relativo do Vite
  if (p === '/') return `${b}/`;
  return `${b}${p}`;
}

const getBaseURL = () => {
  if (import.meta.env.DEV) {
    return import.meta.env.VITE_API_URL || 'http://localhost:5100';
  }

  if (typeof window === 'undefined') {
    return import.meta.env.VITE_API_URL || 'http://localhost:5100';
  }

  const b = getAppBasename();
  if (b) return `${window.location.origin}${b}`;
  return window.location.origin;
};

export const API_BASE_URL = getBaseURL();

// URLs específicas
export const API_ENDPOINTS = {
  login: `${API_BASE_URL}/api/auth/login`,
  employees: `${API_BASE_URL}/api/employees`,
  travels: `${API_BASE_URL}/api/travels`,
  vehicles: `${API_BASE_URL}/api/vehicles`,
  config: `${API_BASE_URL}/api/config`,
  reports: `${API_BASE_URL}/api/reports`,
  reimbursements: `${API_BASE_URL}/api/reimbursements`,
  users: `${API_BASE_URL}/api/users`,
  roles: `${API_BASE_URL}/api/roles`,
  protected: `${API_BASE_URL}/api/protected`,
  auditLogs: `${API_BASE_URL}/api/audit-logs`,
};
