import { useEffect, useState } from 'react';
import { progress$ } from '../lib/progress';
import { useObservable } from '../hooks';
import { Icon } from './Icon';

const STEPS: { match: RegExp; label: string }[] = [
  { match: /Connecting|Reading wallet/, label: 'Connect Lace' },
  { match: /Preparing|Looking up/, label: 'Build transaction' },
  { match: /proof/i, label: 'Generate ZK proof' },
  { match: /DUST fee/, label: 'Pay fee in DUST' },
  { match: /Submitting/, label: 'Submit' },
  { match: /confirm/i, label: 'Confirm on-chain' },
];

/** Visual stepper for a network transaction, driven by progress$. */
export function NetworkSteps({ compact = false }: { compact?: boolean }) {
  const p = useObservable(progress$, null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!p) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [p]);
  if (!p) return null;
  const current = Math.max(0, STEPS.findIndex((s) => s.match.test(p.step)));
  const secs = Math.max(0, Math.floor((now - p.since) / 1000));
  const elapsed = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <div className={`netsteps ${compact ? 'compact' : ''}`} role="status" aria-live="polite">
      <ol>
        {STEPS.map((s, i) => (
          <li key={s.label} className={i < current ? 'done' : i === current ? 'now' : ''}>
            <span className="dot">{i < current ? <Icon name="check" size={12} /> : i + 1}</span>
            <span className="lbl">{s.label}</span>
          </li>
        ))}
      </ol>
      <p className="netsteps-now">
        <span className="spinner" aria-hidden="true" />
        <strong>{p.step}</strong>
        <span className="mono dim">{elapsed}</span>
      </p>
      {p.detail && <p className="dim small">{p.detail}</p>}
    </div>
  );
}
