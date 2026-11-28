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
