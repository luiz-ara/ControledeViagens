import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import './FormModal.css';

export type FormModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

interface FormModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: FormModalSize;
  footer?: React.ReactNode;
}

const sizeClass: Record<FormModalSize, string> = {
  sm: '',
  md: 'form-modal-content--md',
  lg: 'form-modal-content--lg',
  xl: 'form-modal-content--xl',
  '2xl': 'form-modal-content--2xl',
};

const FormModal: React.FC<FormModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
  footer,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="form-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="form-modal-title"
      onClick={onClose}
    >
      <div
        className={`form-modal-content ${sizeClass[size]}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="form-modal-header">
          <h2 id="form-modal-title">{title}</h2>
          <button type="button" className="form-modal-close" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        </div>
        <div className="form-modal-body">{children}</div>
        {footer ? <div className="form-modal-footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
};

export default FormModal;
