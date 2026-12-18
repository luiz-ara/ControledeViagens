import React, { useEffect, useRef, useState } from 'react';
import { LuCheck, LuPalette } from 'react-icons/lu';
import {
  applyPalette,
  getStoredPalette,
  THEME_PALETTES,
  type AppTheme,
  type ThemePaletteId,
} from '../../utils/theme';

interface ThemePickerProps {
  onThemeChange: (theme: AppTheme) => void;
}

const ThemePicker: React.FC<ThemePickerProps> = ({ onThemeChange }) => {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<ThemePaletteId>(() => getStoredPalette());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (id: ThemePaletteId) => {
    const base = applyPalette(id);
    setCurrent(id);
    onThemeChange(base);
    setOpen(false);
  };

  return (
    <div className="theme-picker" ref={rootRef}>
      <button
        type="button"
        className="page-header-icon-btn"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Escolher tema"
        title="Tema"
      >
        <LuPalette aria-hidden />
      </button>
      {open && (
        <div className="theme-picker-menu" role="menu">
          <div className="theme-picker-title">Tema</div>
          {THEME_PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={current === p.id}
              className={`theme-picker-item${current === p.id ? ' is-active' : ''}`}
              onClick={() => choose(p.id)}
            >
              <span className="theme-picker-swatch" aria-hidden>
                {p.swatch.map((c) => (
                  <span key={c} style={{ background: c }} />
                ))}
              </span>
              <span className="theme-picker-label">
                {p.label}
                <small>{p.description}</small>
              </span>
              {current === p.id && <LuCheck className="theme-picker-check" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ThemePicker;
