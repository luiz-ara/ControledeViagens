import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuClock, LuMoon, LuPlus, LuSun } from 'react-icons/lu';
import type { AppTheme } from '../../utils/theme';
import type { AppPagePrimaryAction } from './AppPageLayout';
import NotificationsDropdown from './NotificationsDropdown';
import './PageHeader.css';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
  primaryAction?: AppPagePrimaryAction;
  extraActions?: React.ReactNode;
}

function formatDateTime(now: Date): string {
  const datePart = now.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
  });
  const timePart = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return `${datePart} - ${timePart}`;
}

const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  theme,
  onThemeChange,
  primaryAction,
  extraActions,
}) => {
  const [dateTime, setDateTime] = useState(() => formatDateTime(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      setDateTime(formatDateTime(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const showPrimary =
    primaryAction &&
    primaryAction.visible !== false &&
    (primaryAction.to || primaryAction.onClick);

  const handleThemeToggle = () => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    onThemeChange(next);
  };

  return (
    <header className="page-header">
      <div className="page-header-titles">
        <p className="page-header-eyebrow">{eyebrow}</p>
        <h1 className="page-header-title">{title}</h1>
      </div>
      <div className="page-header-actions">
        <div className="page-header-datetime" title="Data e hora">
          <LuClock aria-hidden />
          <span className="page-header-datetime-text">{dateTime}</span>
        </div>
        <button
          type="button"
          className="page-header-icon-btn"
          onClick={handleThemeToggle}
          aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
          title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
        >
          {theme === 'dark' ? <LuSun aria-hidden /> : <LuMoon aria-hidden />}
        </button>
        <NotificationsDropdown />
        {extraActions}
        {showPrimary && primaryAction && (
          primaryAction.to ? (
            <Link to={primaryAction.to} className="page-header-primary-btn">
              <LuPlus aria-hidden />
              {primaryAction.label}
            </Link>
          ) : (
            <button
              type="button"
              className="page-header-primary-btn"
              onClick={primaryAction.onClick}
            >
              <LuPlus aria-hidden />
              {primaryAction.label}
            </button>
          )
        )}
      </div>
    </header>
  );
};

export default PageHeader;
