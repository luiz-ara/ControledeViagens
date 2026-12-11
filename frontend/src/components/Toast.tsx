import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import './Toast.css';
import { setToastEmitter } from './ToastBus';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  type: ToastType;
  message: string;
  durationMs?: number;
}

interface ToastContextValue {
  show: (message: string, type?: ToastType, durationMs?: number) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remove = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const show = useCallback((message: string, type: ToastType = 'info', durationMs = 3000) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const toast: Toast = { id, type, message, durationMs };
    setToasts(prev => [...prev, toast]);
    if (durationMs && durationMs > 0) {
      setTimeout(() => remove(id), durationMs);
    }
  }, [remove]);

  // Expor emissor global
  React.useEffect(() => {
    setToastEmitter((msg, type, dur) => show(msg, type, dur));
  }, [show]);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.type}`} role="status" aria-live="polite">
            <span className="toast-message">{t.message}</span>
            <button className="toast-close" onClick={() => remove(t.id)} aria-label="Fechar">×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
