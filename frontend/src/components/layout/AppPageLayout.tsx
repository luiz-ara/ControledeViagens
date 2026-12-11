import React from 'react';
import { APP_NAME } from '../../constants';
import { useAppTheme } from '../../hooks/useAppTheme';
import PageHeader from './PageHeader';
import './AppPageBody.css';

export interface AppPagePrimaryAction {
  label: string;
  to?: string;
  onClick?: () => void;
  visible?: boolean;
}

interface AppPageLayoutProps {
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  className?: string;
  primaryAction?: AppPagePrimaryAction;
  extraActions?: React.ReactNode;
}

const AppPageLayout: React.FC<AppPageLayoutProps> = ({
  title,
  eyebrow = APP_NAME.toUpperCase(),
  children,
  className = '',
  primaryAction,
  extraActions,
}) => {
  const { theme, setTheme } = useAppTheme();

  return (
    <div className={`app-page ${className}`.trim()}>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        theme={theme}
        onThemeChange={setTheme}
        primaryAction={primaryAction}
        extraActions={extraActions}
      />
      <div className="app-page-body">{children}</div>
    </div>
  );
};

export default AppPageLayout;
