import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, NavLink, Outlet, Navigate } from 'react-router-dom';
import LoginForm from './components/LoginForm';
import LoginTenant from './components/LoginTenant';
import LoginSimple from './components/LoginSimple';
import ChangePasswordModal from './components/ChangePasswordModal';
import SidebarIcon from './components/SidebarIcon';
import PageLoader from './components/PageLoader';
import axios from 'axios';
import { API_ENDPOINTS, appPath, getAppBasename, normalizeAppPathname } from './config';
import { getErrorMessage } from './types/axios-error';
import { toast } from './components/ToastBus';
import { APP_VERSION, APP_COPYRIGHT, APP_DEVELOPER } from './constants';
import { FaBars } from 'react-icons/fa';
import { AppThemeContext } from './contexts/AppThemeContext';
import {
  LuLayoutDashboard,
  LuPlane,
  LuUsers,
  LuCar,
  LuSettings2,
  LuUserCog,
  LuShieldCheck,
  LuScrollText,
} from 'react-icons/lu';
import {
  hasPermission,
  hasAnyPermission,
  clearPermissionCache,
  canAccessVehicleCatalog,
  canAccessEmployeesPage,
} from './utils/permissions';
import { applyTheme, getStoredTheme, type AppTheme } from './utils/theme';
import UserProfileEditModal from './components/UserProfileEditModal';
import SidebarSupportMenu from './components/SidebarSupportMenu';
import SidebarProfileFooter from './components/layout/SidebarProfileFooter';
import LicenseExpiryBanner from './components/LicenseExpiryBanner';
import { APP_NAME } from './constants';
import './App.css';
import './components/layout/AppShell.css';
import './components/layout/ShellTheme.css';
import './components/layout/ShellGlobal.css';
import './components/layout/AppPageBody.css';
import './components/layout/KpiGrid.css';
import './styles/modern-theme.css';
import './styles/dark-theme.css';

const EmployeeForm = lazy(() => import('./components/EmployeeForm'));
const TravelForm = lazy(() => import('./components/TravelForm'));
const HeaderConfigForm = lazy(() => import('./components/HeaderConfigForm'));
const UserManagement = lazy(() => import('./components/UserManagement'));
const VehicleManagement = lazy(() => import('./components/VehicleManagement'));
const Dashboard = lazy(() => import('./components/Dashboard'));
const Novidades = lazy(() => import('./components/Novidades'));
const RolePermissionManagement = lazy(() => import('./components/RolePermissionManagement'));
const AuditLogs = lazy(() => import('./components/AuditLogs'));
const Manual = lazy(() => import('./components/Manual'));

/**
 * ===== INTERFACE DE CONFIGURAÇÃO =====
 * Define a estrutura dos dados de configuração da empresa
 * Inclui informações visuais e de branding
 */

interface Configuration {
  companyName: string;
  companyLogo?: string;
  reportLogo?: string;
  logoUrl: string;
  reportTitle: string;
  themeColor: string; // Adicionar campo de cor
  timeoutMinutes?: number; // timeout de logout em minutos
}

/**
 * ===== FUNÇÃO DE VERIFICAÇÃO DE PERMISSÕES =====
 * Verifica se o usuário atual possui uma permissão específica
 * 
 * @param perm - Nome da permissão a ser verificada (ex: 'employees:read')
 * @returns true se o usuário tem a permissão, false caso contrário
 * 
 * Lógica:
 * 1. Admin tem acesso total (bypass de todas as verificações)
 * 2. Busca permissões no localStorage
 * 3. Verifica se a permissão específica está na lista
 * 4. Inclui logs detalhados para debug
 */
/**
 * ===== COMPONENTE DE ROTA PRIVADA =====
 * Componente que protege rotas baseado em autenticação e permissões
 * 
 * @param requiredPermissions - Array de permissões necessárias para acessar a rota
 * @returns Outlet se autorizado, Navigate para login/home se não autorizado
 * 
 * Lógica de autorização:
 * 1. Verifica se existe token de autenticação
 * 2. Admin tem acesso total (bypass)
 * 3. Verifica se usuário tem pelo menos uma das permissões necessárias
 * 4. Redireciona para login se não autenticado
 * 5. Redireciona para home se não autorizado
 */
const PrivateRoute: React.FC<{
  requiredPermissions: string[];
  authorize?: () => boolean;
}> = ({ requiredPermissions, authorize }) => {
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
  const role = localStorage.getItem('role');

  if (!token) return <Navigate to="/login" replace />;
  if (role === 'admin' || role === 'Admin') return <Outlet />;
  if (
    role === 'manager' &&
    requiredPermissions.includes('user:manage')
  ) {
    return <Outlet />;
  }
  if (requiredPermissions.length === 0) return <Outlet />;
  if (hasAnyPermission(requiredPermissions)) {
    if (authorize && !authorize()) return <Navigate to="/" replace />;
    return <Outlet />;
  }
  return <Navigate to="/" replace />;
};

/**
 * ===== COMPONENTE PRINCIPAL DA APLICAÇÃO =====
 * Componente raiz que gerencia o estado global da aplicação
 * Responsável por:
 * - Gerenciar autenticação e estado de login
 * - Carregar configurações da empresa
 * - Aplicar temas personalizados
 * - Renderizar layout principal com sidebar e rotas
 */
function App() {
  // Estado de configuração da empresa (logo, cores, nome, etc.)
  const [config, setConfig] = useState<Configuration>({ 
    companyName: '', 
    companyLogo: '', 
    reportLogo: '', 
    logoUrl: '', 
    reportTitle: 'Controle de gastos de viagens', 
    themeColor: '#6879E3',
    timeoutMinutes: 1 // Padrão: 1 minuto
  });
  
  // Estado de autenticação baseado na presença do token
  const [isLoggedIn, setIsLoggedIn] = useState(!!(localStorage.getItem('accessToken') || localStorage.getItem('token')));
  
  // Estado para modal de troca de senha
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
  const [isProfileEditOpen, setIsProfileEditOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [approvalFlowEnabled, setApprovalFlowEnabled] = useState(true);

  // Busca se o fluxo de aprovação de viagens está habilitado
  useEffect(() => {
    if (!isLoggedIn) return;
    const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
    if (!token) return;
    const fetchApprovalEnabled = async () => {
      try {
        const res = await axios.get(API_ENDPOINTS.config, { headers: { Authorization: `Bearer ${token}` } });
        const enabled = res.data.travelApprovalEnabled ?? res.data.TravelApprovalEnabled ?? true;
        setApprovalFlowEnabled(enabled);
      } catch {}
    };
    fetchApprovalEnabled();
    window.addEventListener('config-updated', fetchApprovalEnabled);
    return () => window.removeEventListener('config-updated', fetchApprovalEnabled);
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const canApprove = hasPermission('travels:update');
    if (!canApprove) return;

    const fetchPendingCount = async () => {
      try {
        const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
        if (!token) return;
        const res = await axios.get(`${API_ENDPOINTS.travels}/pending-count`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setPendingCount(res.data.count || 0);
      } catch (e) {
        console.error('Error fetching pending count:', e);
      }
    };

    fetchPendingCount();

    // Eventos para atualizar a contagem
    window.addEventListener('travel-status-changed', fetchPendingCount);
    window.addEventListener('config-updated', fetchPendingCount);
    
    // Intervalo de polling simples a cada 30 segundos
    const interval = setInterval(fetchPendingCount, 30000);

    return () => {
      window.removeEventListener('travel-status-changed', fetchPendingCount);
      window.removeEventListener('config-updated', fetchPendingCount);
      clearInterval(interval);
    };
  }, [isLoggedIn]);
  const [appTheme, setAppTheme] = useState<AppTheme>(() => {
    const stored = getStoredTheme();
    applyTheme(stored);
    return stored;
  });

  const handleThemeChange = (theme: AppTheme) => {
    applyTheme(theme);
    setAppTheme(theme);
  };

  useEffect(() => {
    applyTheme(appTheme);
  }, [appTheme]);

  const themeContextValue = useMemo(
    () => ({ theme: appTheme, setTheme: handleThemeChange }),
    [appTheme]
  );
  
  // Estados para o aviso de inatividade
  const [showLogoutWarning, setShowLogoutWarning] = useState(false);
  const [logoutWarningSeconds, setLogoutWarningSeconds] = useState(60);


  // Corrige URL com /ControleViagens duplicado (ex.: após navigate com appPath dentro do Router)
  useEffect(() => {
    const path = window.location.pathname;
    const normalized = normalizeAppPathname(path);
    if (normalized !== path) {
      window.location.replace(`${normalized}${window.location.search}${window.location.hash}`);
    }
  }, []);

  // Verificar o status de login a cada renderização
  useEffect(() => {
    const checkLoginStatus = () => {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      setIsLoggedIn(!!token);
    };
    
    // Verificar imediatamente
    checkLoginStatus();
    
    // Configurar um listener para mudanças no localStorage
    window.addEventListener('storage', checkLoginStatus);
    
    // Verificar periodicamente (a cada 2 segundos)
    const interval = setInterval(checkLoginStatus, 2000);
    
    return () => {
      window.removeEventListener('storage', checkLoginStatus);
      clearInterval(interval);
    };
  }, []);

  // Gerenciar timeout de logout baseado no status de login
  useEffect(() => {
    if (!isLoggedIn) {
      // Resetar tempo de última atividade ao fazer logout
      lastActivityTimeRef.current = Date.now();
    }
  }, [isLoggedIn]);

  // Ref para manter o tempo de última atividade entre renders
  const lastActivityTimeRef = useRef<number>(Date.now());
  const timeoutMinutesRef = useRef<number>(config.timeoutMinutes || 1);

  // Resetar timeout em atividade do usuário
  useEffect(() => {
    // Atualizar ref quando o timeout mudar
    const newTimeout = config.timeoutMinutes ?? 1;
    if (timeoutMinutesRef.current !== newTimeout) {
      timeoutMinutesRef.current = newTimeout;
      console.log(`🔄 Timeout atualizado de ${timeoutMinutesRef.current} para ${newTimeout} minutos`);
      
      // Resetar tempo de última atividade quando o timeout mudar (para aplicar novo valor imediatamente)
      if (isLoggedIn) {
        lastActivityTimeRef.current = Date.now();
        console.log(`⏰ Tempo de atividade resetado - novo timeout: ${newTimeout} minutos`);
      }
    }
  }, [config.timeoutMinutes, isLoggedIn]);

  useEffect(() => {
    let activityCheckInterval: number | null = null;

    const resetOnActivity = () => {
      if (isLoggedIn) {
        lastActivityTimeRef.current = Date.now();
      }
    };

    const checkInactivity = () => {
      if (!isLoggedIn) return;
      
      const now = Date.now();
      const timeSinceLastActivity = now - lastActivityTimeRef.current;
      const currentTimeout = timeoutMinutesRef.current;
      const timeoutMs = currentTimeout * 60 * 1000;
      const elapsedSeconds = Math.round(timeSinceLastActivity / 1000);
      const elapsedMinutes = Math.round(elapsedSeconds / 60);
      
      // Log de debug a cada 30 segundos para diagnóstico
      if (elapsedSeconds > 0 && elapsedSeconds % 30 === 0) {
        console.log(`⏱️ [DEBUG] Tempo de inatividade: ${elapsedSeconds}s (${elapsedMinutes}m) | Timeout configurado: ${currentTimeout}m | Tempo restante: ${currentTimeout - elapsedMinutes}m`);
      }
      
      const WARNING_MS = 60 * 1000; // 60 segundos de aviso
      
      if (timeSinceLastActivity >= timeoutMs + WARNING_MS) {
        console.log(`⏰ [LOGOUT] Inatividade máxima atingida - fazendo logout automático`);
        setShowLogoutWarning(false);
        handleLogout();
      } else if (timeSinceLastActivity >= timeoutMs) {
        const remaining = Math.ceil(((timeoutMs + WARNING_MS) - timeSinceLastActivity) / 1000);
        setLogoutWarningSeconds(remaining);
        if (!showLogoutWarning) {
          setShowLogoutWarning(true);
        }
      } else {
        if (showLogoutWarning) {
          setShowLogoutWarning(false);
        }
      }
    };



    // Eventos que indicam atividade do usuário
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click', 'keydown'];
    
    events.forEach(event => {
      document.addEventListener(event, resetOnActivity, true);
    });

    // Inicializar tempo de última atividade quando logar
    if (isLoggedIn) {
      lastActivityTimeRef.current = Date.now();
      console.log(`✅ [SESSÃO] Sessão iniciada - timeout configurado: ${timeoutMinutesRef.current} minutos (config.timeoutMinutes: ${config.timeoutMinutes})`);
    }

    // Verificar inatividade a cada 5 segundos (mais preciso)
    if (isLoggedIn) {
      activityCheckInterval = window.setInterval(checkInactivity, 5000);
    }

    return () => {
      events.forEach(event => {
        document.removeEventListener(event, resetOnActivity, true);
      });
      if (activityCheckInterval) {
        clearInterval(activityCheckInterval);
      }
    };
  }, [isLoggedIn]);
  
  useEffect(() => {
    fetchConfiguration();
  }, [isLoggedIn]); // Re-executar quando isLoggedIn muda

  // Aplicar tema salvo no carregamento do app
  useEffect(() => {
    try {
      const themeVarsStr = localStorage.getItem('themeVars');
      if (themeVarsStr) {
        const vars = JSON.parse(themeVarsStr);
        const root = document.documentElement;
        root.style.setProperty('--theme-color', vars.themeColor);
        root.style.setProperty('--dark-theme-color', vars.darkThemeColor);
        root.style.setProperty('--theme-gradient-start', vars.gradientStart);
        root.style.setProperty('--theme-gradient-end', vars.gradientEnd);
        root.style.setProperty('--secondary-color', vars.secondary);
        root.style.setProperty('--secondary-dark-color', vars.secondaryDark);
      }
    } catch {}
  }, []);

  useEffect(() => {
    // Atualizar a variável CSS se a configuração de cor do tema mudar
    if (config.themeColor) {
      document.documentElement.style.setProperty('--theme-color', config.themeColor);
    }
  }, [config.themeColor]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const onConfigUpdated = () => {
      void fetchConfiguration();
    };
    window.addEventListener('config-updated', onConfigUpdated);
    return () => window.removeEventListener('config-updated', onConfigUpdated);
  }, [isLoggedIn]);

  const fetchConfiguration = async () => {
    // Definir configuração padrão
    const defaultConfig = { 
      companyName: 'SINO Consultoria e Informática Ltda.', 
      logoUrl: '', 
      reportTitle: 'Controle de gastos de viagens', 
      themeColor: '#6879E3',
      timeoutMinutes: 1 // Padrão: 1 minuto
    };
    
    // Definir configuração padrão imediatamente para evitar tela em branco
    setConfig(defaultConfig);
    
    const token = localStorage.getItem('token');
    if (!token) {
        // Se não houver token, já definimos a configuração padrão acima
        return;
    }
    
    try {
      const response = await axios.get<any>(API_ENDPOINTS.config, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 3000
      });
      if (response.data) {
        const data = response.data as any;
        const logo = data.companyLogo || data.CompanyLogo || data.logoUrl || '';
        const configData: Configuration = {
          companyName: data.companyName || data.CompanyName || defaultConfig.companyName,
          companyLogo: data.companyLogo || data.CompanyLogo || '',
          reportLogo: data.reportLogo || data.ReportLogo || '',
          logoUrl: logo,
          reportTitle: data.reportTitle || data.ReportTitle || defaultConfig.reportTitle,
          themeColor: data.primaryColor || data.PrimaryColor || data.themeColor || defaultConfig.themeColor,
          timeoutMinutes: data.timeoutMinutes ?? data.TimeoutMinutes ?? defaultConfig.timeoutMinutes
        };
        console.log(`📥 Configuração carregada (empresa): timeoutMinutes = ${configData.timeoutMinutes}`, data);
        setConfig(configData);
        const root = document.documentElement;
        if (configData.themeColor) {
          root.style.setProperty('--theme-color', configData.themeColor);
          root.style.setProperty('--theme-gradient-start', configData.themeColor);
        }
        if (data.secondaryColor || data.SecondaryColor) {
          root.style.setProperty('--secondary-color', data.secondaryColor || data.SecondaryColor);
          root.style.setProperty('--theme-gradient-end', data.secondaryColor || data.SecondaryColor);
        }
        timeoutMinutesRef.current = configData.timeoutMinutes || 1;
      }
    } catch (error: unknown) {
      console.error('Erro ao buscar configuração:', getErrorMessage(error, 'Erro ao buscar configuração'));
      toast('Aviso: Usando configurações padrão. Falha ao contatar o servidor.', 'error');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('tenantId');
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    localStorage.removeItem('userId');
    localStorage.removeItem('permissions');
    clearPermissionCache();
    setIsLoggedIn(false);
    window.location.href = appPath('/login');
  };

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 901px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 901px)');
    const onChange = () => {
      if (mq.matches) setSidebarOpen(true);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const menuAccess = useMemo(() => {
    const role = localStorage.getItem('role');
    return {
      travels: hasPermission('travels:read_all') || hasPermission('travels:read_own'),
      employees: canAccessEmployeesPage(),
      vehicles: canAccessVehicleCatalog(),
      config: hasPermission('config:read') || hasPermission('config:update'),
      users: hasPermission('user:manage') || role === 'manager' || role === 'admin',
      roles: hasPermission('role:manage') || role === 'admin',
      audit: role === 'admin' || hasPermission('root:access'),
    };
  }, [isLoggedIn]);

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const closeSidebar = () => {
    setSidebarOpen(false);
  };

  const sidebarLogoSrc = (() => {
    let srcBase = config.logoUrl;
    if (config.logoUrl && config.logoUrl.startsWith('/')) {
      const basePath = getAppBasename();
      srcBase = `${window.location.origin}${basePath}${config.logoUrl}`;
    } else if (config.logoUrl && !config.logoUrl.startsWith('http')) {
      srcBase = config.logoUrl;
    }
    const v = localStorage.getItem('logoVersion');
    return srcBase ? (v ? `${srcBase}?v=${v}` : srcBase) : '';
  })();

  const brandInitials = (config.companyName || APP_NAME)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'CV';

  return (
    <Router basename={getAppBasename() || undefined}>
      {isLoggedIn ? (
        <div className="app-container app-container--shell">
          {sidebarOpen && (
            <div
              className="app-sidebar-overlay"
              onClick={closeSidebar}
              aria-hidden
            />
          )}
          <aside className={`app-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
            <div className="app-sidebar-brand">
              {sidebarLogoSrc ? (
                <img src={sidebarLogoSrc} alt={config.companyName || APP_NAME} />
              ) : (
                <span className="app-sidebar-brand-fallback">{brandInitials}</span>
              )}
              <div className="app-sidebar-brand-text">
                <strong>{config.companyName || APP_NAME}</strong>
                <small>Controle de viagens</small>
              </div>
            </div>
            <nav className="app-sidebar-nav" aria-label="Menu principal">
              <ul className="app-sidebar-menu sidebar-menu">
                <li className="sidebar-item">
                  <NavLink
                    to="/"
                    onClick={closeSidebar}
                    end
                    className={({ isActive }) =>
                      isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                    }
                  >
                    <SidebarIcon variant="emerald">
                      <LuLayoutDashboard />
                    </SidebarIcon>
                    <span>Painel Geral</span>
                  </NavLink>
                </li>
                {menuAccess.travels && (
                  <li className="sidebar-item">
                    <NavLink
                      to="/travels"
                      onClick={closeSidebar}
                      className={({ isActive }) =>
                        isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                      }
                    >
                      <SidebarIcon variant="sky">
                        <LuPlane />
                      </SidebarIcon>
                      <span>Viagens</span>
                      {pendingCount > 0 && approvalFlowEnabled && (
                        <span 
                          className="badge-pending-count" 
                          style={{
                            backgroundColor: '#ea4335',
                            color: '#ffffff',
                            borderRadius: '10px',
                            padding: '2px 8px',
                            fontSize: '0.75rem',
                            fontWeight: 'bold',
                            marginLeft: 'auto'
                          }}
                        >
                          {pendingCount}
                        </span>
                      )}
                    </NavLink>
                  </li>
                )}
                {menuAccess.employees && (
                  <li className="sidebar-item">
                    <NavLink
                      to="/employees"
                      onClick={closeSidebar}
                      className={({ isActive }) =>
                        isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                      }
                    >
                      <SidebarIcon variant="emerald">
                        <LuUsers />
                      </SidebarIcon>
                      <span>Funcionários</span>
                    </NavLink>
                  </li>
                )}
                {menuAccess.vehicles && (
                  <li className="sidebar-item">
                    <NavLink
                      to="/vehicles"
                      onClick={closeSidebar}
                      className={({ isActive }) =>
                        isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                      }
                    >
                      <SidebarIcon variant="violet">
                        <LuCar />
                      </SidebarIcon>
                      <span>Veículos</span>
                    </NavLink>
                  </li>
                )}
                {menuAccess.users && (
                  <li className="sidebar-item">
                    <NavLink
                      to="/users"
                      onClick={closeSidebar}
                      className={({ isActive }) =>
                        isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                      }
                    >
                      <SidebarIcon variant="rose">
                        <LuUserCog />
                      </SidebarIcon>
                      <span>Usuários</span>
                    </NavLink>
                  </li>
                )}
                {menuAccess.roles && (
                  <li className="sidebar-item">
                    <NavLink
                      to="/roles"
                      onClick={closeSidebar}
                      className={({ isActive }) =>
                        isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                      }
                    >
                      <SidebarIcon variant="cyan">
                        <LuShieldCheck />
                      </SidebarIcon>
                      <span>Permissões</span>
                    </NavLink>
                  </li>
                )}
                {menuAccess.audit && (
                  <li className="sidebar-item">
                    <NavLink
                      to="/audit"
                      onClick={closeSidebar}
                      className={({ isActive }) =>
                        isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                      }
                    >
                      <SidebarIcon variant="slate">
                        <LuScrollText />
                      </SidebarIcon>
                      <span>Auditoria</span>
                    </NavLink>
                  </li>
                )}
                {menuAccess.config && (
                  <li className="sidebar-item">
                    <NavLink
                      to="/config"
                      onClick={closeSidebar}
                      className={({ isActive }) =>
                        isActive ? 'sidebar-link-with-icon active' : 'sidebar-link-with-icon'
                      }
                    >
                      <SidebarIcon variant="indigo">
                        <LuSettings2 />
                      </SidebarIcon>
                      <span>Configurações</span>
                    </NavLink>
                  </li>
                )}
                <SidebarSupportMenu onNavigate={closeSidebar} />
              </ul>
            </nav>
            <SidebarProfileFooter
              companyName={config.companyName}
              onLogout={handleLogout}
              onChangePassword={() => setIsChangePasswordModalOpen(true)}
              onEditProfile={() => setIsProfileEditOpen(true)}
            />
          </aside>
          <div className="app-main">
            <div className="app-mobile-topbar">
              <button
                type="button"
                className="app-mobile-menu-btn"
                onClick={toggleSidebar}
                aria-label="Abrir menu"
              >
                <FaBars />
              </button>
              <span>{config.companyName || APP_NAME}</span>
            </div>
            <div className="app-main-scroll">
              <LicenseExpiryBanner />
              <AppThemeContext.Provider value={themeContextValue}>
                <AppRoutes />
              </AppThemeContext.Provider>
            </div>
            <footer className="app-footer-shell">
              <p>
                {APP_COPYRIGHT} | Desenvolvido por: {APP_DEVELOPER} | Versão {APP_VERSION}
              </p>
            </footer>
          </div>
        </div>
      ) : (
        <div className="app-container app-container--public">
          <AppRoutes />
        </div>
      )}
      <ChangePasswordModal 
        isOpen={isChangePasswordModalOpen} 
        onClose={() => setIsChangePasswordModalOpen(false)} 
      />
      <UserProfileEditModal
        isOpen={isProfileEditOpen}
        onClose={() => setIsProfileEditOpen(false)}
      />
      {showLogoutWarning && (
        <div className="modal-overlay" style={{ zIndex: 9999 }}>
          <div className="modal-content">
            <h3>Aviso de Inatividade</h3>
            <p style={{ margin: '16px 0' }}>Sua sessão irá expirar em <strong>{logoutWarningSeconds}</strong> segundos por inatividade.</p>
            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button onClick={handleLogout} className="btn-secondary">Sair agora</button>
              <button onClick={() => {
                lastActivityTimeRef.current = Date.now();
                setShowLogoutWarning(false);
              }} className="btn-primary">Continuar Conectado</button>
            </div>
          </div>
        </div>
      )}
    </Router>
  );
}

const Home: React.FC = () => {
  const token = localStorage.getItem('accessToken') || localStorage.getItem('token');

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return <Dashboard token={token} />;
};

const AppRoutes: React.FC = () => (
    <Suspense fallback={<PageLoader />}>
      <div className="page-content">
        <Routes>
          <Route path="/login" element={<LoginSimple />} />
          <Route path="/login-old" element={<LoginForm />} />
          <Route path="/login-tenant" element={<LoginTenant />} />
          <Route path="/" element={<Home />} />
          <Route
            element={
              <PrivateRoute
                requiredPermissions={['employees:read', 'employees:read_own', 'employees:read_all']}
                authorize={canAccessEmployeesPage}
              />
            }
          >
            <Route path="/employees" element={<EmployeeForm />} />
          </Route>
          <Route element={<PrivateRoute requiredPermissions={['travels:read_all', 'travels:read_own']} />}>
            <Route path="/travels" element={<TravelForm />} />
          </Route>
          <Route
            element={
              <PrivateRoute
                requiredPermissions={['vehicles:read']}
                authorize={canAccessVehicleCatalog}
              />
            }
          >
            <Route path="/vehicles" element={<VehicleManagement />} />
          </Route>
          <Route element={<PrivateRoute requiredPermissions={['config:read', 'config:update']} />}>
            <Route path="/config" element={<HeaderConfigForm />} />
          </Route>
          <Route element={<PrivateRoute requiredPermissions={['user:manage']} />}>
            <Route path="/users" element={<UserManagement />} />
          </Route>
          <Route element={<PrivateRoute requiredPermissions={['role:manage']} />}>
            <Route path="/roles" element={<RolePermissionManagement />} />
          </Route>
          <Route element={<PrivateRoute requiredPermissions={['root:access']} />}>
            <Route path="/audit" element={<AuditLogs />} />
          </Route>
          <Route element={<PrivateRoute requiredPermissions={[]} />}>
            <Route path="/novidades" element={<Novidades />} />
            <Route path="/manual" element={<Manual />} />
          </Route>
        </Routes>
      </div>
    </Suspense>
);

export default App;
