import React from 'react';
import { LuMoon, LuSun } from 'react-icons/lu';
import { toggleTheme, type AppTheme } from '../utils/theme';
import './ThemeFab.css';

interface ThemeFabProps {
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
}

const ThemeFab: React.FC<ThemeFabProps> = ({ theme, onThemeChange }) => (
  <button
    type="button"
    className="theme-fab"
    onClick={() => onThemeChange(toggleTheme())}
    aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
    title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
  >
    {theme === 'dark' ? <LuSun aria-hidden /> : <LuMoon aria-hidden />}
  </button>
);

export default ThemeFab;
