import { BehaviorSubject } from 'rxjs';

export type Toast = { id: number; kind: 'success' | 'error' | 'info'; title: string; body?: string };

export const toasts$ = new BehaviorSubject<Toast[]>([]);
let next = 1;

export const toast = (kind: Toast['kind'], title: string, body?: string): void => {
  const t = { id: next++, kind, title, body };
  toasts$.next([...toasts$.value, t].slice(-2));
  setTimeout(() => dismiss(t.id), kind === 'error' ? 9000 : 3500);
};

export const dismiss = (id: number): void => toasts$.next(toasts$.value.filter((t) => t.id !== id));
