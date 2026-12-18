import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { API_ENDPOINTS, appPath } from '../config';
import { setAuthSession } from '../utils/authSession';
import { getErrorMessage } from '../types/axios-error';
import './LoginForm.css';
import { useToast } from './Toast';

interface LoginResponse {
  message?: string;
  token: string;
  role?: string | {
    id: number;
    name: string;
    permissions: string[];
  };
  permissions?: string[];
  id?: number;
  username?: string;
  email?: string;
  Role?: {
    id: number;
    name: string;
    permissions: string[];
  };
}

const LoginForm: React.FC = () => {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');
  const toast = useToast();

  useEffect(() => {
    const fetchPublicConfig = async () => {
      try {
        const res = await axios.get<any>(API_ENDPOINTS.config, { timeout: 3000 });
        const data = res.data || {};
        const color = data.primaryColor || data.PrimaryColor || '#6879E3';
        document.documentElement.style.setProperty('--theme-color', color);
      } catch {
        // Usa padrões
      }
    };
    fetchPublicConfig();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    
    console.log('🚀 INICIANDO PROCESSO DE LOGIN - LoginForm.tsx');

    try {
      const response = await axios.post<LoginResponse>(API_ENDPOINTS.login, {
        email: email,
        password,
      });
      
      // Tokens ficam apenas nos cookies HttpOnly emitidos pelo backend
      if (response.data.token) setAuthSession();
      if (response.data.id) {
        localStorage.setItem('userId', response.data.id.toString());
      }
      
      // Armazenar role (verificando diferentes formatos possíveis)
      let roleName = '';
      if (response.data.Role?.name) {
        roleName = response.data.Role.name;
      } else if (response.data.role && typeof response.data.role === 'object' && 'name' in response.data.role) {
        roleName = (response.data.role as any).name;
      } else if (typeof response.data.role === 'string') {
        roleName = response.data.role;
      }
      localStorage.setItem('role', roleName);
      
      // Verificar e armazenar permissões
      let permissions: string[] = [];
      if (response.data.Role?.permissions && Array.isArray(response.data.Role.permissions)) {
        permissions = response.data.Role.permissions;
      } else if (response.data.permissions && Array.isArray(response.data.permissions)) {
        permissions = response.data.permissions;
      } else {
        try {
          const token = response.data.token;
          const payload = JSON.parse(atob(token.split('.')[1]));
          if (payload.permission && Array.isArray(payload.permission)) {
            permissions = payload.permission;
          }
        } catch {}
      }
      const role = (response.data.Role?.name || response.data.role) as string;
      if (role === 'admin' || role === 'Admin') {
        permissions = [
          'employees:read', 'employees:create', 'employees:update', 'employees:delete',
          'travels:read', 'travels:create', 'travels:update', 'travels:delete',
          'config:read', 'config:update',
          'user:manage', 'role:manage',
          'users:view', 'users:create', 'users:edit', 'users:delete'
        ];
      }
      localStorage.setItem('permissions', JSON.stringify(permissions));
      
      setMessage('Logged in successfully!');
      toast.show('Login realizado com sucesso!', 'success');
      
      // Disparar um evento para notificar a mudança no localStorage
      window.dispatchEvent(new Event('storage'));
      
      // Pequeno atraso para garantir que o estado seja atualizado antes do redirecionamento
      setTimeout(() => {
        window.location.href = appPath('/');
      }, 500);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Erro ao efetuar login');
      setError(msg);
      toast.show(msg, 'error', 4000);
    }
  };

  return (
    <div className="container-login login-form">
      <h2>Login</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="email">Email:</label>
          <input
            type="email"
            id="email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="form-group">
          <label htmlFor="password">Senha:</label>
          <input
            type="password"
            id="password"
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <button type="submit" className="btn btn-primaryentrar">Entrar</button>
      </form>
      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}
    </div>
  );
};

export default LoginForm;



