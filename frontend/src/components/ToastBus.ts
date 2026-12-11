export type ToastType = 'success' | 'error' | 'info' | 'warning';
export type ToastEmit = (message: string, type?: ToastType, durationMs?: number) => void;

let emit: ToastEmit = () => {};

export const setToastEmitter = (fn: ToastEmit) => {
  emit = fn;
};

export const toast = (message: string, type: ToastType = 'info', durationMs = 3000) => {
  try {
    emit(message, type, durationMs);
  } catch {}
};
