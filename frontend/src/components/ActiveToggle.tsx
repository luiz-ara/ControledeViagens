import React from 'react';
import './ActiveToggle.css';

interface ActiveToggleProps {
  active: boolean;
  onChange: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  compact?: boolean;
  showLabel?: boolean;
}

const ActiveToggle: React.FC<ActiveToggleProps> = ({
  active,
  onChange,
  disabled = false,
  ariaLabel,
  id,
  compact = false,
  showLabel = true,
}) => {
  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) onChange();
  };

  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={active}
      aria-label={ariaLabel || (active ? 'Desativar' : 'Ativar')}
      disabled={disabled}
      className={`active-toggle${active ? ' active-toggle--on' : ''}${disabled ? ' active-toggle--disabled' : ''}${compact ? ' active-toggle--compact' : ''}`}
      onClick={handleClick}
    >
      <span className="active-toggle-track" aria-hidden="true">
        <span className="active-toggle-thumb" />
      </span>
      {showLabel && (
        <span className="active-toggle-label">{active ? 'Ativo' : 'Inativo'}</span>
      )}
    </button>
  );
};

export default ActiveToggle;
