import axios from 'axios';
import { API_BASE_URL, appPath } from './config';
import { toast } from './components/ToastBus';

export const api = axios.create({ baseURL: `${API_BASE_URL}/api`, withCredentials: true });
axios.defaults.withCredentials = true;

function getAuth() {
  const accessToken = localStorage.getItem('accessToken') || localStorage.getItem('token');
  const tenantId = localStorage.getItem('tenantId');
  return { accessToken, tenantId };
}

function clearAuthData() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('tenantId');
  localStorage.removeItem('token');
  localStorage.removeItem('role');
  localStorage.removeItem('userId');
  localStorage.removeItem('permissions');
}

// Interceptor de requisição: injeta tokens automaticamente
const requestInterceptor = (config: any) => {
  const { accessToken, tenantId } = getAuth();
  
  if (accessToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  if (tenantId && !config.headers['X-Tenant-Id']) {
    config.headers['X-Tenant-Id'] = tenantId;
  }
  return config;
};

api.interceptors.request.use(requestInterceptor);
axios.interceptors.request.use(requestInterceptor);

let isRefreshing = false;
let queue: Array<(t: string) => void> = [];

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
      const token = await new Promise<string>((resolve) => queue.push(resolve));
      original.headers.Authorization = `Bearer ${token}`;
      return original.baseURL?.includes('/api') ? api(original) : axios(original);
    }

    const refreshToken = localStorage.getItem('refreshToken');
    const tenantId = localStorage.getItem('tenantId');

    // Sem token de refresh, desloga e redireciona imediatamente
    if (!refreshToken) {
      clearAuthData();
      window.location.href = appPath('/login');
      return Promise.reject(error);
    }

    try {
      isRefreshing = true;
      const res = await axios.post(`${API_BASE_URL}/api/auth/refresh`, { refreshToken, tenantId });
      const { accessToken, refreshToken: newRefresh } = res.data;

      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('token', accessToken); // Sincroniza chave de token legado
      if (newRefresh) localStorage.setItem('refreshToken', newRefresh);

      queue.forEach((fn) => fn(accessToken));
      queue = [];

      original.headers.Authorization = `Bearer ${accessToken}`;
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