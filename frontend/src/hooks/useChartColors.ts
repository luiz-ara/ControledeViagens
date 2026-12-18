import { useEffect, useState } from 'react';
import { PALETTE_CHANGED_EVENT } from '../utils/theme';

export interface ChartColors {
  accent: string;
  accentFill: string;
  accentA70: string;
  text: string;
  grid: string;
}

function readCssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function computeChartColors(): ChartColors {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const accentRgb = readCssVar('--accent-rgb', '99, 102, 241');
  return {
    accent: `rgb(${accentRgb})`,
    accentFill: `rgba(${accentRgb}, 0.12)`,
    accentA70: `rgba(${accentRgb}, 0.7)`,
    text: readCssVar('--text-muted', isDark ? '#a1a1aa' : '#64748b'),
    grid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)',
  };
}

/** Cores dos gráficos derivadas do tema ativo; atualiza ao trocar de tema. */
export function useChartColors(): ChartColors {
  const [colors, setColors] = useState<ChartColors>(() => computeChartColors());

  useEffect(() => {
    const update = () => setColors(computeChartColors());
    window.addEventListener(PALETTE_CHANGED_EVENT, update);
    return () => window.removeEventListener(PALETTE_CHANGED_EVENT, update);
  }, []);

  return colors;
}
