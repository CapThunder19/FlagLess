import { BehaviorSubject } from 'rxjs';

/** Which step of a network transaction is running, so the UI never just says "waiting". */
export type Progress = { step: string; detail?: string; since: number } | null;

export const progress$ = new BehaviorSubject<Progress>(null);

export const setProgress = (step: string, detail?: string): void => {
  console.info(`[flagless] ${step}${detail ? ` — ${detail}` : ''}`);
  progress$.next({ step, detail, since: Date.now() });
};

export const clearProgress = (): void => progress$.next(null);

/**
 * midnight-js redacts the wallet's own error message before it reaches us, so
 * the wallet call sites record the raw failure here first.
 */
let lastWalletError: string | null = null;

const deepDescribe = (e: unknown, depth = 0): string => {
  if (depth > 4 || e == null) return String(e);
  if (typeof e !== 'object') return String(e);
  const o = e as Record<string, unknown>;
  const keys = Array.from(new Set([...Object.getOwnPropertyNames(o), 'name', 'message', '_tag', 'type', 'code', 'reason', 'failure', 'defect', 'cause']));
  const parts: string[] = [];
  for (const k of keys) {
    const v = o[k];
    if (v === undefined || v === '' || k === 'stack' || typeof v === 'function') continue;
    parts.push(`${k}: ${typeof v === 'object' ? `{ ${deepDescribe(v, depth + 1)} }` : String(v)}`);
  }
  return parts.join(', ') || String(e);
};

export const noteWalletError = (where: string, e: unknown): void => {
  lastWalletError = `${where} → ${deepDescribe(e)}`;
  console.error(`[flagless] wallet error in ${where}`, e);
};

export const takeWalletError = (): string | null => {
  const e = lastWalletError;
  lastWalletError = null;
  return e;
};

/**
 * Wrap every method of a provider so calling it reports a step.
 * `label` maps a method name to a human step (or undefined to stay silent).
 */
export const traced = <T extends object>(target: T, label: (method: string) => string | undefined): T =>
  new Proxy(target, {
    get(obj, prop, receiver) {
      const value = Reflect.get(obj, prop, receiver);
      if (typeof value !== 'function' || typeof prop !== 'string') return value;
      const step = label(prop);
      if (!step) return value.bind(obj);
      return (...args: unknown[]) => {
        setProgress(step);
        return value.apply(obj, args);
      };
    },
  });
