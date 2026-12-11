import { useContext, useEffect, useState } from 'react';
import { AppThemeContext } from '../contexts/AppThemeContext';
import { applyTheme, getStoredTheme, type AppTheme } from '../utils/theme';

export function useAppTheme() {
  const ctx = useContext(AppThemeContext);
  const [localTheme, setLocalTheme] = useState<AppTheme>(() => getStoredTheme());

  useEffect(() => {
    const sync = () => setLocalTheme(getStoredTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  const theme = ctx?.theme ?? localTheme;

  const setTheme = (next: AppTheme) => {
    applyTheme(next);
    setLocalTheme(next);
    ctx?.setTheme(next);
  };

  const toggleAppTheme = () => {
    const next: AppTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    return next;
  };

  return { theme, setTheme, toggleAppTheme };
}
