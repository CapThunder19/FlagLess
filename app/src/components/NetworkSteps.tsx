import { useEffect, useState } from 'react';
import { progress$ } from '../lib/progress';
import { useObservable } from '../hooks';

const STEPS: { match: RegExp; label: string }[] = [
  { match: /Connecting|Reading wallet|unlock/, label: 'connect lace' },
  { match: /Preparing|Looking up/, label: 'build transaction' },
  { match: /proof/i, label: 'generate zk proof' },
  { match: /DUST fee/, label: 'pay fee (dust)' },
  { match: /Submitting/, label: 'submit' },
  { match: /confirm/i, label: 'confirm on-chain' },
];

const SPIN = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

/** Terminal-style step log for a network transaction, driven by progress$. */
export function NetworkSteps() {
  const p = useObservable(progress$, null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!p) return;
    const t = setInterval(() => setTick((x) => x + 1), 100);
    return () => clearInterval(t);
  }, [p]);
  if (!p) return null;
  const current = Math.max(0, STEPS.findIndex((s) => s.match.test(p.step)));
  const secs = Math.max(0, Math.floor((Date.now() - p.since) / 1000));
  const elapsed = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <div className="steps" role="status" aria-live="polite">
      {STEPS.map((s, i) => (
        <div key={s.label} className={`step ${i < current ? 'done' : i === current ? 'now' : 'todo'}`}>
          <span className="step-mark">{i < current ? '[ ok ]' : i === current ? `[ ${SPIN[tick % SPIN.length]}  ]` : '[    ]'}</span>
          <span>{s.label}</span>
          {i === current && <span className="step-time">{elapsed}</span>}
        </div>
      ))}
      {p.detail && <div className="step-hint">↳ {p.detail}</div>}
      {secs > 240 && (
        <div className="step-hint">
          ↳ taking unusually long. click the Lace icon in Chrome's toolbar: it may be waiting for your approval. if
          Lace is frozen or blank, its prover ran out of memory: close Chrome fully, reopen, and retry.
        </div>
      )}
    </div>
  );
}
