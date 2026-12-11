import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BRAZILIAN_CITIES,
  CITY_SEPARATOR,
  joinCities,
  parseCities,
} from '../data/brazilianCities';
import './CityMultiSelect.css';

const MAX_SUGGESTIONS = 40;
const MAX_CITIES = 15;

interface CityMultiSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

const CityMultiSelect: React.FC<CityMultiSelectProps> = ({
  id,
  value,
  onChange,
  required,
  placeholder = 'Digite para buscar e adicionar cidades',
  className = '',
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => parseCities(value), [value]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const selectedSet = new Set(selected.map((c) => c.toLowerCase()));
    return BRAZILIAN_CITIES.filter(
      (city) =>
        !selectedSet.has(city.toLowerCase()) &&
        city.toLowerCase().includes(q)
    ).slice(0, MAX_SUGGESTIONS);
  }, [query, selected]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const addCity = (city: string) => {
    const trimmed = city.trim();
    if (!trimmed || selected.length >= MAX_CITIES) return;
    if (selected.some((c) => c.toLowerCase() === trimmed.toLowerCase())) return;
    onChange(joinCities([...selected, trimmed]));
    setQuery('');
    setOpen(false);
  };

  const removeCity = (city: string) => {
    onChange(joinCities(selected.filter((c) => c !== city)));
  };

  const tryAddFromQuery = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const exact = BRAZILIAN_CITIES.find(
      (c) => c.toLowerCase() === trimmed.toLowerCase()
    );
    addCity(exact || trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (suggestions.length > 0) addCity(suggestions[0]);
      else tryAddFromQuery();
    } else if (e.key === 'Backspace' && !query && selected.length > 0) {
      removeCity(selected[selected.length - 1]);
    }
  };

  return (
    <div
      ref={wrapRef}
      className={`city-multi-select ${className}`.trim()}
      id={id}
    >
      {selected.length > 0 && (
        <div className="city-multi-chips" role="list">
          {selected.map((city) => (
            <span key={city} className="city-chip" role="listitem">
              <span className="city-chip-label">{city}</span>
              <button
                type="button"
                className="city-chip-remove"
                onClick={() => removeCity(city)}
                aria-label={`Remover ${city}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="city-multi-input-wrap">
        <input
          type="text"
          className="city-multi-input"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={
            selected.length >= MAX_CITIES
              ? `Máximo de ${MAX_CITIES} cidades`
              : placeholder
          }
          disabled={selected.length >= MAX_CITIES}
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
        />
        {open && suggestions.length > 0 && (
          <ul className="city-multi-dropdown" role="listbox">
            {suggestions.map((city) => (
              <li key={city} role="option">
                <button type="button" onClick={() => addCity(city)}>
                  {city}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="city-multi-hint">
        {selected.length === 0
          ? 'Adicione uma ou mais cidades (Enter para confirmar).'
          : `${selected.length} cidade(s) — separador: "${CITY_SEPARATOR.trim()}"`}
      </p>

      {required && selected.length === 0 && (
        <input
          tabIndex={-1}
          className="city-multi-required-proxy"
          required
          value=""
          onChange={() => {}}
          aria-hidden
        />
      )}
    </div>
  );
};

export default CityMultiSelect;
