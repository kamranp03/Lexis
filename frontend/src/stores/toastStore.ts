import { create } from 'zustand';

export type ToastTone = 'error' | 'success' | 'info' | 'warning';
export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  detail?: string;
  action?: { label: string; run: () => void };
}

interface ToastState {
  toasts: Toast[];
  push: (t: Omit<Toast, 'id'>) => number;
  dismiss: (id: number) => void;
}

let nextId = 1;
const MAX = 4;
const DURATION: Record<ToastTone, number> = { success: 3500, info: 4500, warning: 6000, error: 7000 };

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    // The same message twice in a row (e.g. a retry loop) only shows once.
    const dup = get().toasts.find((x) => x.title === t.title && x.detail === t.detail);
    if (dup) return dup.id;
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts, { ...t, id }].slice(-MAX) }));
    setTimeout(() => get().dismiss(id), DURATION[t.tone]);
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

type Opts = { detail?: string; action?: Toast['action'] };
const show = (tone: ToastTone) => (title: string, opts: Opts | string = {}) =>
  useToastStore.getState().push({ tone, title, ...(typeof opts === 'string' ? { detail: opts } : opts) });

/** Light pop-up messages for the result of an action. Form validation stays inline (Notice). */
export const toast = {
  error: show('error'),
  success: show('success'),
  info: show('info'),
  warning: show('warning'),
};
