from pathlib import Path

content = """import React from 'react';
import './ManualScreenPreviews.css';

type FrameProps = {
  title: string;
  caption?: string;
  children: React.ReactNode;
};

export const ManualScreenFrame: React.FC<FrameProps> = ({ title, caption, children }) => (
  <figure className="manual-screen">
    <figcaption className="manual-screen-title">{title}</figcaption>
    <motion>{children}</motion>
    {caption && <p className="manual-screen-caption">{caption}</p>}
  </figure>
);

const MockNavbar: React.FC = () => (
  <div className="mock-navbar">
    <span className="mock-tag">MENU</span>
    <div className="mock-banner" />
  </div>
);

const MockSidebar: React.FC = () => (
  <motion>
    {['Dashboard', 'Viagens', 'Funcionários', 'Manual'].map((label) => (
      <div key={label} className="mock-menu-item">
        <span className="mock-icon-dot" />
        <span>{label}</span>
      </div>
    ))}
  </motion>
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
      </motion>
    </motion>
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
        <motion>
          <motion>
            <div className="mock-line mock-line--lg" />
            <div className="mock-line mock-line--md" />
          </motion>
        </motion>
        <div className="mock-chart-box" />
      </motion>
      <div className="mock-login-right">
        <div className="mock-line mock-line--sm" />
        <div className="mock-input" />
        <div className="mock-input" />
        <div className="mock-btn mock-btn--primary">Entrar</div>
      </motion>
    </motion>
  </ManualScreenFrame>
);

export const DashboardScreenPreview: React.FC = () => (
  <AppShellPreview caption="Resumo com cartões de indicadores e gráficos.">
    <div className="mock-line mock-line--md" />
    <div className="mock-cards-row">
      <div className="mock-stat-card" />
      <div className="mock-stat-card" />
      <div className="mock-stat-card" />
    </motion>
    <div className="mock-chart-panel" />
  </AppShellPreview>
);

export const TravelsScreenPreview: React.FC = () => (
  <AppShellPreview caption="Filtros no topo, tabela de viagens e botões de ação.">
    <div className="mock-filters">
      <div className="mock-filter-chip" />
      <motion>
        <div className="mock-filter-chip" />
      </motion>
      <div className="mock-btn mock-btn--primary mock-btn--sm">Buscar</div>
    </motion>
    <div className="mock-table">
      <div className="mock-table-head" />
      <div className="mock-table-row" />
      <div className="mock-table-row mock-table-row--alt" />
      <div className="mock-table-row" />
    </motion>
  </AppShellPreview>
);

export const EmployeesScreenPreview: React.FC = () => (
  <AppShellPreview caption="Lista de funcionários com opções de editar e cadastrar.">
    <div className="mock-toolbar">
      <div className="mock-btn mock-btn--primary mock-btn--sm">+ Novo</motion>
    </motion>
    <div className="mock-table">
      <div className="mock-table-head" />
      <div className="mock-table-row" />
      <div className="mock-table-row mock-table-row--alt" />
    </motion>
  </AppShellPreview>
);

export const ConfigScreenPreview: React.FC = () => (
  <AppShellPreview caption="Banner, logos, cores do tema e tempo de logout.">
    <div className="mock-form-grid">
      <div className="mock-input mock-input--wide" />
      <div className="mock-color-row">
        <span className="mock-swatch" />
        <span className="mock-swatch mock-swatch--secondary" />
      </motion>
      <div className="mock-upload-box">Logo / Banner</motion>
    </motion>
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
        <motion>
          <div className="mock-line mock-line--xs" />
          <div className="mock-line mock-line--xxs" />
        </motion>
      </motion>
      <div className="mock-dropdown">
        <div className="mock-dropdown-item">Alterar foto</motion>
        <motion>
          <motion>
            <div className="mock-dropdown-item mock-dropdown-item--active">Editar usuário</div>
          </motion>
        </motion>
        <div className="mock-dropdown-item">Trocar senha</motion>
      </motion>
    </motion>
  </ManualScreenFrame>
);
"""

# Fix accidental motion tags from template
content = content.replace("<motion>", "<div>").replace("</motion>", "</motion>")
content = content.replace("</motion>", "</div>")
content = content.replace("<motion>", "<div>")

Path(r"c:\Temp\Luiz_Prog\ControleViagens - Copia\frontend\src\components\ManualScreenPreviews.tsx").write_text(content, encoding="utf-8")
print("written")
