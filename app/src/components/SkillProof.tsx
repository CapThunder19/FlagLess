import { useState } from 'react';
import type { FlaglessView } from '@flagless/contract/view';
import { generateFlag, toHex } from '@flagless/contract/flags';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction } from '../hooks';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo };

export function SkillProof({ session, view, me }: Props) {
  const hard = me.solves.filter((s) => s.hard).length;
  return (
    <section>
      <div className="section-head">
        <h2>Private skill proof</h2>
        <p className="dim">
          Prove "I solved at least 3 hard challenges" to a recruiter, a DAO, or another event — without revealing your
          pseudonym, your score, or which challenges you solved.
        </p>
      </div>
      <div className="two-col">
        <Verifier view={view} />
        <Prover session={session} hard={hard} />
      </div>
    </section>
  );
}

function Verifier({ view }: { view: FlaglessView }) {
  const [request, setRequest] = useState<string | null>(null);
  const count = request ? (view.attestations.get(request) ?? 0n) : 0n;
  return (
    <div className="card">
      <h3>1 · Verifier: ask for proof</h3>
      <p className="dim">
        Create a one-time request code and send it privately to the candidate. You'll learn only whether they proved it.
      </p>
      {!request ? (
        <button className="btn" onClick={() => setRequest(toHex(generateFlag()))}>
          Create request code
        </button>
      ) : (
        <>
          <div className="copybox">
            <code className="mono">{request}</code>
            <button className="btn tiny" onClick={() => navigator.clipboard?.writeText(request)}>
              Copy
            </button>
          </div>
          <div className={`verdict ${count > 0n ? 'yes' : ''}`}>
            {count > 0n ? (
              <>
                <strong>Verified ✓</strong> {count.toString()} player{count > 1n ? 's have' : ' has'} proved ≥ 3 hard
                solves for this request.
              </>
            ) : (
              <>Waiting for a proof…</>
            )}
          </div>
          <button className="btn tiny ghost" onClick={() => setRequest(null)}>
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
  const prove = () =>
    act.run(async () => {
      await session.proveHardSkill(code.trim().toLowerCase());
      setCode('');
      return 'Proof accepted. The verifier now sees "verified" — and nothing else about you.';
    });
  return (
    <div className="card">
      <h3>2 · Player: answer the request</h3>
      <p className="dim">
        You have <strong>{hard}</strong> hard solve{hard === 1 ? '' : 's'} recorded on this device
        {hard < 3 ? ` — solve ${3 - hard} more to qualify.` : '.'}
      </p>
      <label className="field">
        <span>Request code</span>
        <input
          className="mono"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="64 hex characters from the verifier"
          spellCheck={false}
        />
      </label>
      <button className="btn primary" disabled={act.busy || hard < 3 || code.trim().length !== 64} onClick={prove}>
        {act.busy ? 'Proving…' : 'Prove privately'}
      </button>
      {act.error && <p className="error">{act.error}</p>}
      {act.ok && <p className="success">{act.ok}</p>}
    </div>
  );
}
