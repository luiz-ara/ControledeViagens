import axios from 'axios';
import { API_BASE_URL, appPath } from './config';
import { toast } from './components/ToastBus';
import { clearAuthSession, setAuthSession, SESSION_MARKER } from './utils/authSession';

export const api = axios.create({ baseURL: `${API_BASE_URL}/api`, withCredentials: true });
axios.defaults.withCredentials = true;

function clearAuthData() {
  clearAuthSession();
  localStorage.removeItem('tenantId');
  localStorage.removeItem('role');
  localStorage.removeItem('userId');
  localStorage.removeItem('permissions');
}

// Interceptor de requisição: autenticação via cookie HttpOnly; nunca envia o marcador de sessão como Bearer
const requestInterceptor = (config: any) => {
  const tenantId = localStorage.getItem('tenantId');
  const authHeader = config.headers?.Authorization;
  if (typeof authHeader === 'string' && (authHeader.includes(SESSION_MARKER) || authHeader.endsWith(' null'))) {
    delete config.headers.Authorization;
  }
  if (tenantId && !config.headers['X-Tenant-Id']) {
    config.headers['X-Tenant-Id'] = tenantId;
  }
  return config;
};

api.interceptors.request.use(requestInterceptor);
axios.interceptors.request.use(requestInterceptor);

let isRefreshing = false;
let queue: Array<() => void> = [];

// Interceptor de resposta: trata expiração do token (401) e erros de servidor
const responseInterceptorSuccess = (r: any) => r;

const responseInterceptorError = async (error: any) => {
  const original = error.config || {};

  const url = (original.url || '').toString();
  if (url.includes('/auth/login') || url.includes('/auth/refresh')) {
    return Promise.reject(error);
  }

  // Se o servidor retornar 401 Unauthorized, tenta renovar o token
  if (error.response?.status === 401 && !original._retry) {
    original._retry = true;
    
    if (isRefreshing) {
      await new Promise<void>((resolve) => queue.push(resolve));
      if (original.headers) delete original.headers.Authorization;
      return original.baseURL?.includes('/api') ? api(original) : axios(original);
    }

    const tenantId = localStorage.getItem('tenantId');

    try {
      isRefreshing = true;
      // refreshToken segue no cookie HttpOnly; o backend devolve novos cookies
      await axios.post(`${API_BASE_URL}/api/auth/refresh`, { tenantId }, { withCredentials: true });
      setAuthSession();

      queue.forEach((fn) => fn());
      queue = [];

      if (original.headers) delete original.headers.Authorization;
      if (tenantId) original.headers['X-Tenant-Id'] = tenantId;

      return original.baseURL?.includes('/api') ? api(original) : axios(original);
    } catch (e) {
      clearAuthData();
      window.location.href = appPath('/login');
      return Promise.reject(e);
    } finally {
      isRefreshing = false;
    }
  }

  // Toast global apenas para erros de servidor (500+)
  const status = error?.response?.status;
  const msg = error?.response?.data?.message || error.message || 'Erro de comunicação com o servidor';
  
  if (status && status >= 500) {
    try { toast(msg, 'error', 4000); } catch {}
  }

  return Promise.reject(error);
};

api.interceptors.response.use(responseInterceptorSuccess, responseInterceptorError);
axios.interceptors.response.use(responseInterceptorSuccess, responseInterceptorError);

export default api;