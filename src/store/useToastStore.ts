import { create } from 'zustand';
import { createId } from '../domain/formatters';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastState {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = createId('toast');
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }].slice(-5) }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export function toastSuccess(title: string, message?: string) {
  useToastStore.getState().push({ type: 'success', title, message });
}
export function toastError(title: string, message?: string) {
  useToastStore.getState().push({ type: 'error', title, message });
}
export function toastInfo(title: string, message?: string) {
  useToastStore.getState().push({ type: 'info', title, message });
}
export function toastWarning(title: string, message?: string) {
  useToastStore.getState().push({ type: 'warning', title, message });
}
