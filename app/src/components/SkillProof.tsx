import { useState } from 'react';
import type { FlaglessView } from '@flagless/contract/view';
import { generateFlag, toHex } from '@flagless/contract/flags';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction } from '../hooks';
import { toast } from '../lib/toast';
import { Icon } from './Icon';
import { NetworkSteps } from './NetworkSteps';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo };

export function SkillProof({ session, view, me }: Props) {
  const hard = me.solves.filter((s) => s.hard).length;
  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Private skill credential</h2>
          <p className="dim">
            Prove <strong>"I solved at least 3 hard challenges"</strong> to a recruiter, a DAO or another event, without
            revealing your pseudonym, your score, or which challenges you solved.
          </p>
        </div>
      </div>
      <div className="flow">
        <Verifier view={view} />
        <div className="flow-arrow" aria-hidden="true">
          <Icon name="arrow" size={22} />
        </div>
        <Prover session={session} hard={hard} />
      </div>
    </section>
  );
}

function Verifier({ view }: { view: FlaglessView }) {
  const [request, setRequest] = useState<string | null>(null);
  const count = request ? (view.attestations.get(request) ?? 0n) : 0n;
  return (
    <div className="card step-card">
      <span className="step-num">1</span>
      <h3>Verifier asks</h3>
      <p className="dim">Create a one-time request code and send it privately to the candidate.</p>
      {!request ? (
        <button className="btn" onClick={() => setRequest(toHex(generateFlag()))}>
          <Icon name="plus" size={16} /> Create request code
        </button>
      ) : (
        <>
          <div className="copybox">
            <code className="mono">{request}</code>
            <button
              className="icon-btn"
              aria-label="Copy request code"
              onClick={() => {
                navigator.clipboard?.writeText(request);
                toast('info', 'Request code copied');
              }}
            >
              <Icon name="copy" size={16} />
            </button>
          </div>
          {count > 0n ? (
            <div className="credential verdict yes">
              <div className="credential-seal">
                <Icon name="badge" size={30} />
              </div>
              <div>
                <strong>Verified ✓</strong>
                <p className="small">
                  {count.toString()} player{count > 1n ? 's have' : ' has'} proved ≥ 3 hard solves for this request.
                </p>
                <ul className="credential-hidden small">
                  <li>
                    <Icon name="eyeOff" size={13} /> identity hidden
                  </li>
                  <li>
                    <Icon name="eyeOff" size={13} /> score hidden
                  </li>
                  <li>
                    <Icon name="eyeOff" size={13} /> challenges hidden
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="verdict waiting">
              <span className="spinner" /> Waiting for a proof…
            </div>
          )}
          <button className="linkish small" onClick={() => setRequest(null)}>
            New request
          </button>
        </>
      )}
    </div>
  );
}

function Prover({ session, hard }: { session: Session; hard: number }) {
  const [code, setCode] = useState('');
  const act = useAction();
  const ready = hard >= 3;
  const prove = () =>
    act.run(async () => {
      await session.proveHardSkill(code.trim().toLowerCase());
      setCode('');
      toast('success', 'Credential proved', 'The verifier sees "verified" and nothing else about you.');
    });
  return (
    <div className="card step-card">
      <span className="step-num">2</span>
      <h3>Player proves</h3>
      <div className="meter" aria-label={`${hard} of 3 hard solves`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={i < hard ? 'on' : ''} />
        ))}
        <span className="dim small">
          {Math.min(hard, 3)}/3 hard solves on this device{hard > 3 ? ` (${hard} total)` : ''}
        </span>
      </div>
      {!ready && <p className="dim small">Capture {3 - hard} more hard challenge{3 - hard === 1 ? '' : 's'} to qualify.</p>}
      <label className="field">
        <span>Request code from the verifier</span>
        <input
          className="mono"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="64 hex characters from the verifier"
          spellCheck={false}
        />
      </label>
      {act.busy && session.mode === 'network' && <NetworkSteps compact />}
      <button className="btn primary" disabled={act.busy || !ready || code.trim().length !== 64} onClick={prove}>
        {act.busy ? (
          <>
            <span className="spinner" /> Proving…
          </>
        ) : (
          <>
            <Icon name="shield" size={16} /> Prove privately
          </>
        )}
      </button>
      {act.error && <p className="error">{act.error}</p>}
    </div>
  );
}
