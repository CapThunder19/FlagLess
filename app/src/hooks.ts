import { useEffect, useState } from 'react';
import type { Observable } from 'rxjs';

export function useObservable<T>(obs: Observable<T> | undefined, initial: T): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    if (!obs) return;
    const sub = obs.subscribe({ next: setValue, error: (e) => console.error(e) });
    return () => sub.unsubscribe();
  }, [obs]);
  return value;
}

/** Run an async action with busy/error/success state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const msg = await fn();
      if (msg) setOk(msg);
    } catch (e) {
      const { errorMessage } = await import('./lib/session');
      setError(errorMessage(e));
    } finally {
      (await import('./lib/progress')).clearProgress();
      setBusy(false);
    }
  };
  return { busy, error, ok, run, setError, setOk };
}

export const short = (hex: string, n = 6) => (hex.length > 2 * n ? `${hex.slice(0, n)}…${hex.slice(-4)}` : hex);
