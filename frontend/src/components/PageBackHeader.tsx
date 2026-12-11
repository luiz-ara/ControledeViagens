import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';

interface PageBackHeaderProps {
  title: string;
  backLabel?: string;
  showBack?: boolean;
  /** Rota interna do React Router (ex.: "/") se não houver histórico */
  fallbackTo?: string;
}

const PageBackHeader: React.FC<PageBackHeaderProps> = ({
  title,
  backLabel = 'Voltar',
  showBack = true,
  fallbackTo = '/',
}) => {
  const navigate = useNavigate();

  const handleBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) {
      navigate(-1);
      return;
    }
    navigate(fallbackTo);
  };

  return (
    <div className="page-back-header">
      {showBack && (
        <button type="button" className="page-back-btn" onClick={handleBack} aria-label={backLabel}>
          <LuArrowLeft aria-hidden />
        </button>
      )}
      <h2 className="page-back-title">{title}</h2>
    </div>
  );
};

export default PageBackHeader;
