import { useEffect, useState } from 'react';
import { progress$ } from '../lib/progress';
import { useObservable } from '../hooks';

/** Live "what is happening right now" line for network transactions. */
export function ProgressNote() {
  const p = useObservable(progress$, null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!p) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [p]);
  if (!p) return null;
  const secs = Math.max(0, Math.floor((now - p.since) / 1000));
  const mm = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, '0');
  return (
    <div className="progress" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <div>
        <strong>{p.step}…</strong> <span className="mono dim">{mm}:{ss}</span>
        {p.detail && <div className="dim small">{p.detail}</div>}
      </div>
    </div>
  );
}
