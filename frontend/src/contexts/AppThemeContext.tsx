import React from 'react';
import type { AppTheme } from '../utils/theme';

export const AppThemeContext = React.createContext<{
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
} | null>(null);
