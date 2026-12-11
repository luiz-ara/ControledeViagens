import React from 'react';
import './ManualScreenPreviews.css';

type FrameProps = {
  title: string;
  caption?: string;
  children: React.ReactNode;
};

export const ManualScreenFrame: React.FC<FrameProps> = ({ title, caption, children }) => (
  <figure className="manual-screen">
    <figcaption className="manual-screen-title">{title}</figcaption>
    <div className="manual-screen-canvas">{children}</div>
    {caption && <p className="manual-screen-caption">{caption}</p>}
  </figure>
);

const MockNavbar: React.FC = () => (
  <div className="mock-navbar">
    <span className="mock-tag">MENU</span>
    <div>{/* banner */}
      <div className="mock-banner" />
    </div>
  </div>
);

const MockSidebar: React.FC = () => (
  <>
    {['Dashboard', 'Viagens', 'Funcionários', 'Manual'].map((label) => (
      <div key={label} className="mock-menu-item">
        <span className="mock-icon-dot" />
        <span>{label}</span>
      </div>
    ))}
  </>
);

export const AppShellPreview: React.FC<{ children: React.ReactNode; caption?: string }> = ({
  children,
  caption,
}) => (
  <ManualScreenFrame title="Layout do sistema" caption={caption}>
    <div className="mock mock-app">
      <MockNavbar />
      <div className="mock-app-body">
        <div className="mock-sidebar">
          <MockSidebar />
        </div>
        <div className="mock-main">{children}</div>
      </div>
    </div>
  </ManualScreenFrame>
);

export const LoginScreenPreview: React.FC = () => (
  <ManualScreenFrame
    title="Tela de login"
    caption="Acesse com usuário ou e-mail e senha. Marque Lembrar de mim se desejar."
  >
    <div className="mock mock-login">
      <div className="mock-login-left">
        <div className="mock-pill mock-pill--indigo" />
        <div className="mock-line mock-line--lg" />
        <div className="mock-line mock-line--md" />
        <div className="mock-chart-box" />
      </div>
      <div className="mock-login-right">
        <div>{/* form */}
          <div>{/* title */}
            <div>{/* line */}
              <div className="mock-line mock-line--sm" />
            </div>
          </div>
          <div className="mock-input" />
          <div className="mock-input" />
          <div className="mock-btn mock-btn--primary">Entrar</div>
        </div>
      </div>
    </div>
  </ManualScreenFrame>
);

export const DashboardScreenPreview: React.FC = () => (
  <AppShellPreview caption="Resumo com cartões de indicadores e gráficos.">
    <div className="mock-line mock-line--md" />
    <div className="mock-cards-row">
      <div className="mock-stat-card" />
      <div className="mock-stat-card" />
      <div className="mock-stat-card" />
    </div>
    <div className="mock-chart-panel" />
  </AppShellPreview>
);

export const TravelsScreenPreview: React.FC = () => (
  <AppShellPreview caption="Filtros no topo, tabela de viagens e botões de ação.">
    <div className="mock-filters">
      <div className="mock-filter-chip" />
      <div className="mock-filter-chip" />
      <div className="mock-btn mock-btn--primary mock-btn--sm">Buscar</div>
    </div>
    <div className="mock-table">
      <div className="mock-table-head" />
      <div className="mock-table-row" />
      <div className="mock-table-row mock-table-row--alt" />
      <div>{/* row */}
        <div className="mock-table-row" />
      </div>
    </div>
  </AppShellPreview>
);

export const EmployeesScreenPreview: React.FC = () => (
  <AppShellPreview caption="Lista de funcionários com opções de editar e cadastrar.">
    <div className="mock-toolbar">
      <div className="mock-btn mock-btn--primary mock-btn--sm">+ Novo</div>
    </div>
    <div className="mock-table">
      <div className="mock-table-head" />
      <div className="mock-table-row" />
      <div className="mock-table-row mock-table-row--alt" />
    </div>
  </AppShellPreview>
);

export const ConfigScreenPreview: React.FC = () => (
  <AppShellPreview caption="Banner, logos, cores do tema e tempo de logout.">
    <div className="mock-form-grid">
      <div className="mock-input mock-input--wide" />
      <div className="mock-color-row">
        <span className="mock-swatch" />
        <span className="mock-swatch mock-swatch--secondary" />
      </div>
      <div className="mock-upload-box">Logo / Banner</div>
    </div>
  </AppShellPreview>
);

export const ProfileMenuPreview: React.FC = () => (
  <ManualScreenFrame
    title="Minha conta (menu lateral)"
    caption="Foto, editar usuário e trocar senha ficam no topo do menu."
  >
    <div className="mock mock-profile-menu">
      <div className="mock-profile-trigger">
        <span className="mock-avatar" />
        <div>{/* labels */}
          <div className="mock-line mock-line--xs" />
          <div className="mock-line mock-line--xxs" />
        </div>
      </div>
      <div className="mock-dropdown">
        <div className="mock-dropdown-item">Alterar foto</div>
        <div className="mock-dropdown-item mock-dropdown-item--active">Editar usuário</div>
        <div className="mock-dropdown-item">Trocar senha</div>
      </div>
    </div>
  </ManualScreenFrame>
);

