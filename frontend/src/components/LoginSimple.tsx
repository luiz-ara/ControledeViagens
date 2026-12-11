import React, { useEffect, useState } from 'react';
import {
  FaArrowRight,
  FaExclamationTriangle,
  FaEye,
  FaEyeSlash,
  FaFilePdf,
  FaLock,
  FaMoon,
  FaReceipt,
  FaRoute,
  FaShieldAlt,
  FaSun,
  FaUser,
  FaWallet,
} from 'react-icons/fa';
import { api } from '../api';
import { appPath } from '../config';
import { APP_DEVELOPER, APP_VERSION } from '../constants';
import { clearPermissionCache } from '../utils/permissions';
import { getStoredTheme, toggleTheme } from '../utils/theme';
import ForgotPasswordModal from './ForgotPasswordModal';
import './LoginSimple.css';

const REMEMBER_USER_KEY = 'loginRememberUsername';

const getResetTokenFromUrl = (): string => {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('reset')?.trim() || '';
  } catch {
    return '';
  }
};

const LoginSimple: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [darkMode, setDarkMode] = useState(() => getStoredTheme() === 'dark');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isLicenseError, setIsLicenseError] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetToken] = useState(getResetTokenFromUrl);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_USER_KEY);
      if (saved) {
        setUsername(saved);
        setRememberMe(true);
      }
    } catch {
      /* ignore */
    }
    setDarkMode(getStoredTheme() === 'dark');
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
    if (token) {
      window.location.href = appPath('/');
    }
  }, []);

  const handleResetPassword = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setLoading(true);
    setError('');
    setResetMessage('');
    if (newPassword.length < 6) {
      setError('A nova senha deve ter pelo menos 6 caracteres.');
      setLoading(false);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('As senhas não coincidem.');
      setLoading(false);
      return;
    }
    try {
      const res = await api.post('/auth/reset-password', { token: resetToken, newPassword });
      setResetMessage((res.data as { message?: string })?.message || 'Senha redefinida com sucesso.');
      setNewPassword('');
      setConfirmPassword('');
      window.history.replaceState({}, '', appPath('/login'));
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Não foi possível redefinir a senha. Solicite um novo link.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setLoading(true);
    setError('');
    setIsLicenseError(false);

    try {
      const res = await api.post('/auth/login-simple', { username, password });
      const data = res.data as any;

      const at = data.accessToken || data.Token;
      if (at) {
        localStorage.setItem('accessToken', at);
        localStorage.setItem('token', at);
      }
      if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);

      const finalTenantId = data.tenantId;
      if (finalTenantId) {
        localStorage.setItem('tenantId', finalTenantId);
        localStorage.setItem('lastTenantId', finalTenantId);
      }
      if (data.userId || data.Id || data.id) {
        localStorage.setItem('userId', String(data.userId || data.Id || data.id));
      }

      const roleName = typeof data.role === 'string' ? data.role : data.role?.name || data.Role?.Name || 'user';
      localStorage.setItem('role', roleName);
      try {
        localStorage.setItem('displayUsername', username.trim());
      } catch {
        /* ignore */
      }

      const perms = data.role?.permissions || data.Role?.Permissions || data.permissions || data.Permissions;

      clearPermissionCache();

      if (perms && Array.isArray(perms)) {
        try {
          localStorage.setItem('permissions', JSON.stringify(perms));
        } catch {
          /* ignore */
        }
      } else if (roleName.toLowerCase() === 'admin') {
        const adminPerms = [
          'users:view',
          'users:create',
          'users:edit',
          'users:delete',
          'employees:read',
          'employees:create',
          'employees:update',
          'employees:delete',
          'employees:read_all',
          'travels:read_all',
          'travels:read_own',
          'travels:create',
          'travels:update',
          'travels:delete',
          'vehicles:read',
          'vehicles:create',
          'vehicles:update',
          'vehicles:delete',
          'config:read',
          'config:update',
          'user:manage',
          'role:manage',
          'reports:read',
          'dashboard:view',
          'root:access',
        ];
        try {
          localStorage.setItem('permissions', JSON.stringify(adminPerms));
        } catch {
          /* ignore */
        }
      }

      if (data.logoUrl) {
        localStorage.setItem('userLogoUrl', data.logoUrl);
      } else {
        localStorage.removeItem('userLogoUrl');
      }

      try {
        if (rememberMe) localStorage.setItem(REMEMBER_USER_KEY, username.trim());
        else localStorage.removeItem(REMEMBER_USER_KEY);
      } catch {
        /* ignore */
      }

      window.location.href = appPath('/');
    } catch (e: any) {
      const data = e?.response?.data;
      const rawMsg = data?.message || (typeof data === 'string' ? data : null) || '';
      const isLicense =
        data?.code === 'LICENSE_EXPIRED' ||
        (typeof rawMsg === 'string' && (rawMsg.toLowerCase().includes('licen') || rawMsg.toLowerCase().includes('license')));

      if (isLicense) {
        setIsLicenseError(true);
        setError(
          typeof rawMsg === 'string' && rawMsg.length > 5
            ? rawMsg
            : 'A licença da empresa está expirada ou inativa. Entre em contato com o administrador para renovar o acesso.'
        );
      } else {
        setIsLicenseError(false);
        setError(rawMsg || 'Credenciais inválidas. Verifique seu usuário e senha.');
      }
    } finally {
      setLoading(false);
    }
  };

  const year = new Date().getFullYear();

  return (
    <div className={`login-simple-page${darkMode ? ' login-simple-page--dark' : ''}`}>
      <div className="login-simple-bg-blobs" aria-hidden="true" />

      <section className="login-simple-hero" aria-label="Tela de login do sistema">
        <div className="login-simple-hero-top">
          <div className="login-simple-brand">
            <div className="login-simple-logo" aria-hidden="true">
              <FaRoute />
            </div>
            <p className="login-simple-brand-title">Controle de Viagens</p>
          </div>

          <h1 className="login-simple-welcome">
            <span className="login-simple-welcome-plain">Bem-vindo</span>
          </h1>
          <p className="login-simple-lead">
            Plataforma completa para gestão de viagens corporativas, despesas, reembolsos e relatórios gerenciais.
          </p>
        </div>

        <div className="login-simple-highlights" aria-hidden="true">
          <div className="login-simple-highlight-card">
            <div className="login-simple-stat-icon">
              <FaReceipt />
            </div>
            <div>
              <strong>Despesas &amp; Comprovantes</strong>
              <span>Anexos, categorias e ordenação automática por data</span>
            </div>
          </div>
          <div className="login-simple-highlight-card">
            <div className="login-simple-stat-icon">
              <FaWallet />
            </div>
            <div>
              <strong>Saldos &amp; Reembolsos</strong>
              <span>Prestação de contas e reembolsos extras por funcionário</span>
            </div>
          </div>
          <div className="login-simple-highlight-card">
            <div className="login-simple-stat-icon">
              <FaFilePdf />
            </div>
            <div>
              <strong>Relatórios PDF &amp; Excel</strong>
              <span>Exportação instantânea por período, equipe ou seleção</span>
            </div>
          </div>
        </div>

        <p className="login-simple-trust" role="note">
          <FaShieldAlt aria-hidden="true" />
          <span>
            Seguro, confiável e eficiente. Seus dados protegidos com tecnologia de ponta.
          </span>
        </p>
      </section>

      <section className="login-simple-aside" aria-labelledby="login-title">
        <div className="login-simple-card-panel">
          <div className="login-simple-card-header">
            <div className="login-simple-lock-badge" aria-hidden="true">
              <FaLock />
            </div>
            <span className="login-simple-eyebrow">Acesso seguro</span>
            <h2 id="login-title">{resetToken ? 'Nova senha' : 'Entrar no Sistema'}</h2>
            <p>{resetToken ? 'Defina uma nova senha para acessar o sistema.' : 'Use seu usuário ou e-mail para continuar.'}</p>
          </div>

          {resetToken ? (
          <form className="login-simple-form" onSubmit={handleResetPassword}>
            <div className="login-simple-field">
              <label htmlFor="new-password">Nova senha</label>
              <div className="login-simple-input-wrap">
                <FaLock aria-hidden="true" />
                <input
                  id="new-password"
                  className="login-simple-input"
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Digite a nova senha"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="login-simple-toggle-pw"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </div>
            <div className="login-simple-field">
              <label htmlFor="confirm-password">Confirmar senha</label>
              <div className="login-simple-input-wrap">
                <FaLock aria-hidden="true" />
                <input
                  id="confirm-password"
                  className="login-simple-input"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita a nova senha"
                  autoComplete="new-password"
                />
              </div>
            </div>
            {resetMessage && <div className="login-simple-success" role="status">{resetMessage}</div>}
            {error && <div className="login-simple-error" role="alert">{error}</div>}
            <button className="login-simple-submit" type="submit" disabled={loading || !newPassword || !confirmPassword}>
              <span>{loading ? 'Salvando...' : 'Redefinir senha'}</span>
              <FaArrowRight aria-hidden="true" />
            </button>
            <button type="button" className="login-simple-link-btn login-simple-back-login" onClick={() => { window.location.href = appPath('/login'); }}>
              Voltar ao login
            </button>
          </form>
          ) : (
          <form className="login-simple-form" onSubmit={handleLogin}>
            <div className="login-simple-field">
              <label htmlFor="username">Usuário ou e-mail</label>
              <div className="login-simple-input-wrap">
                <FaUser aria-hidden="true" />
                <input
                  id="username"
                  className="login-simple-input"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Digite seu usuário ou e-mail"
                  autoComplete="username"
                />
              </div>
            </div>

            <div className="login-simple-field">
              <label htmlFor="password">Senha</label>
              <div className="login-simple-input-wrap">
                <FaLock aria-hidden="true" />
                <input
                  id="password"
                  className="login-simple-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="login-simple-toggle-pw"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </div>

            <div className="login-simple-row-actions">
              <label className="login-simple-check">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Lembrar de mim</span>
              </label>
              <button
                type="button"
                className="login-simple-link-btn"
                onClick={() => setForgotOpen(true)}
              >
                Esqueci minha senha
              </button>
            </div>

            {error && (
              isLicenseError ? (
                <div className="login-simple-license-warning" role="alert">
                  <div className="login-simple-license-warning-header">
                    <FaExclamationTriangle className="login-simple-warning-icon" aria-hidden="true" />
                    <strong>Acesso Bloqueado por Licença</strong>
                  </div>
                  <p>{error}</p>
                  <small>O administrador deve realizar login com sua conta para renovar a licença no menu Configurações.</small>
                </div>
              ) : (
                <div className="login-simple-error" role="alert">
                  {error}
                </div>
              )
            )}

            <button
              className="login-simple-submit"
              type="submit"
              disabled={loading || !username || !password}
            >
              <span>{loading ? 'Entrando...' : 'Entrar'}</span>
              <FaArrowRight aria-hidden="true" />
            </button>
          </form>
          )}

          <ForgotPasswordModal isOpen={forgotOpen} onClose={() => setForgotOpen(false)} />

          <div className="login-simple-card-foot">Sistema de Controle de Viagens</div>
        </div>
      </section>

      <footer className="login-simple-page-footer">
        <span>© {year} Controle de Viagens. Todos os direitos reservados.</span>
        <span className="login-simple-page-footer-meta">
          {'  |  '}Desenvolvido por: {APP_DEVELOPER}
          {'  |  '}Versão {APP_VERSION}
        </span>
      </footer>

      <button
        type="button"
        className="login-simple-theme-fab"
        onClick={() => {
          const next = toggleTheme();
          setDarkMode(next === 'dark');
        }}
        aria-label={darkMode ? 'Modo claro' : 'Modo escuro'}
      >
        {darkMode ? <FaSun /> : <FaMoon />}
      </button>
    </div>
  );
};

export default LoginSimple;
