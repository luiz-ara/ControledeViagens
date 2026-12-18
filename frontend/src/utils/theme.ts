export type AppTheme = 'light' | 'dark';
export type ThemePaletteId = 'corporate' | 'light' | 'executive' | 'dark' | 'graphite';

export interface ThemePalette {
  id: ThemePaletteId;
  label: string;
  description: string;
  base: AppTheme;
  swatch: [string, string, string];
}

export const THEME_PALETTES: ThemePalette[] = [
  { id: 'corporate', label: 'Clean Corporativo', description: 'Claro, limpo, verde', base: 'light', swatch: ['#f5f7fa', '#ffffff', '#059669'] },
  { id: 'executive', label: 'Azul Executivo', description: 'Claro, azul sóbrio', base: 'light', swatch: ['#f3f6fb', '#ffffff', '#1d4ed8'] },
  { id: 'light', label: 'Claro Clássico', description: 'Claro, índigo', base: 'light', swatch: ['#eef2f8', '#ffffff', '#6366f1'] },
  { id: 'dark', label: 'Escuro', description: 'Escuro, verde', base: 'dark', swatch: ['#0f1013', '#18191e', '#4ade80'] },
  { id: 'graphite', label: 'Grafite', description: 'Escuro neutro, verde-água', base: 'dark', swatch: ['#16181d', '#1e2128', '#2dd4bf'] },
];

export const PALETTE_CHANGED_EVENT = 'palette-changed';
const PALETTE_KEY = 'appPalette';
const LEGACY_THEME_KEY = 'appTheme';
const DEFAULT_PALETTE: ThemePaletteId = 'corporate';

function findPalette(id: string | null): ThemePalette | undefined {
  return THEME_PALETTES.find((p) => p.id === id);
}

export function getStoredPalette(): ThemePaletteId {
  try {
    const stored = findPalette(localStorage.getItem(PALETTE_KEY));
    if (stored) return stored.id;
    // Migração: quem tinha escolhido o modo escuro continua no escuro
    if (localStorage.getItem(LEGACY_THEME_KEY) === 'dark') return 'dark';
  } catch {
    /* ignore */
  }
  return DEFAULT_PALETTE;
}

export function getStoredTheme(): AppTheme {
  return findPalette(getStoredPalette())?.base ?? 'light';
}

export function applyPalette(id: ThemePaletteId): AppTheme {
  const palette = findPalette(id) ?? findPalette(DEFAULT_PALETTE)!;
  const root = document.documentElement;
  root.setAttribute('data-palette', palette.id);
  root.setAttribute('data-theme', palette.base);
  try {
    localStorage.setItem(PALETTE_KEY, palette.id);
    localStorage.setItem(LEGACY_THEME_KEY, palette.base);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(PALETTE_CHANGED_EVENT));
  return palette.base;
}

/** Aplica uma base clara/escura; mantém a paleta atual se ela já for dessa base. */
export function applyTheme(theme: AppTheme): void {
  const current = findPalette(getStoredPalette());
  if (current && current.base === theme) {
    applyPalette(current.id);
    return;
  }
  applyPalette(theme === 'dark' ? 'dark' : DEFAULT_PALETTE);
}

export function toggleTheme(): AppTheme {
  const next: AppTheme = getStoredTheme() === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  return next;
}

export function initTheme(): AppTheme {
  return applyPalette(getStoredPalette());
}
