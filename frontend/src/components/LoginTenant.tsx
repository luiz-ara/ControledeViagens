import React, { useState } from 'react';
import { api } from '../api';
import { appPath } from '../config';

const LoginTenant: React.FC = () => {
  const [tenantId, setTenantId] = useState(localStorage.getItem('lastTenantId') || '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/login-tenant', { tenantId, username, password });
      const data = res.data as any;

      // Tokens básicos + compat
      const at = data.accessToken || data.Token;
      if (at) {
        localStorage.setItem('accessToken', at);
        localStorage.setItem('token', at); // compat com código legado
      }
      if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);

      // Metadados
      const finalTenantId = data.tenantId || tenantId;
      if (finalTenantId) {
        localStorage.setItem('tenantId', finalTenantId);
        localStorage.setItem('lastTenantId', finalTenantId); // Salvar para próximo login
      }
      if (data.userId || data.Id || data.id) localStorage.setItem('userId', String(data.userId || data.Id || data.id));
      
      // Role pode vir como string ou objeto
      const roleName = (typeof data.role === 'string') ? data.role : data.role?.name || data.Role?.Name || 'user';
      localStorage.setItem('role', roleName);

      // Permissões (tentar várias estruturas possíveis)
      let perms = data.role?.permissions || data.Role?.Permissions || data.permissions || data.Permissions;
      
      console.log('🔍 Login response data:', data);
      console.log('🔍 Role object:', data.role);
      console.log('🔍 Extracted permissions:', perms);
      
      if (perms && Array.isArray(perms)) {
        try { 
          localStorage.setItem('permissions', JSON.stringify(perms)); 
          console.log('✅ Permissions saved to localStorage:', perms);
        } catch {}
      } else if (roleName.toLowerCase() === 'admin') {
        // Fallback: admin com todas as permissões conhecidas
        const adminPerms = [
          'users:view','users:create','users:edit','users:delete',
          'employees:read','employees:create','employees:update','employees:delete','employees:read_all',
          'travels:read_all','travels:read_own','travels:create','travels:update','travels:delete',
          'vehicles:read','vehicles:create','vehicles:update','vehicles:delete',
          'config:read','config:update',
          'user:manage','role:manage',
          'reports:read','dashboard:view','root:access'
        ];
        try { 
          localStorage.setItem('permissions', JSON.stringify(adminPerms)); 
          console.log('✅ Admin permissions fallback saved:', adminPerms);
        } catch {}
      } else {
        console.log('❌ No permissions found for non-admin user');
      }

      // Logo do usuário (se vier)
      if (data.logoUrl) {
        localStorage.setItem('userLogoUrl', data.logoUrl);
      } else {
        localStorage.removeItem('userLogoUrl');
      }

      window.location.href = appPath('/');
    } catch (e: any) {
      const msg = e?.response?.data?.message || 'Falha no login';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container-login" style={{ maxWidth: 420 }}>
      <h2>Login (Multi‑Tenant)</h2>
      <div className="form-group">
        <label htmlFor="tenantId">Tenant Id (GUID)</label>
        <input id="tenantId" type="text" value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder="11111111-2222-3333-4444-555555555555" title="Tenant Id" />
      </div>
      <div className="form-group">
        <label htmlFor="username">Usuário ou Email</label>
        <input id="username" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="usuario ou email" title="Usuário ou Email" />
      </div>
      <div className="form-group">
        <label htmlFor="password">Senha</label>
        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="senha" title="Senha" />
      </div>
      {error && <p className="error-message">{error}</p>}
      <div className="form-actions">
        <button className="btn btn-primary" onClick={handleLogin} disabled={loading || !tenantId || !username || !password}>
          {loading ? 'Entrando...' : 'Entrar'}
        </button>
      </div>
    </div>
  );
};

export default LoginTenant;
