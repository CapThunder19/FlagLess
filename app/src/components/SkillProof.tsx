import { useState } from 'react';
import type { FlaglessView } from '@flagless/contract/view';
import { generateFlag, toHex } from '@flagless/contract/flags';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction, useCopy } from '../hooks';
import { NetworkSteps } from './NetworkSteps';
import { Kv, Term } from './Term';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo };

export function SkillProof({ session, view, me }: Props) {
  const hard = me.solves.filter((s) => s.hard).length;
  return (
    <div className="stack">
      <p className="lead-line">
        <span className="prompt-sign">$</span> prove <span className="ok">"≥ 3 hard solves"</span> to anyone. reveal
        nothing else.
      </p>
      <div className="duo">
        <Verifier view={view} />
        <Prover session={session} hard={hard} />
      </div>
    </div>
  );
}

function Verifier({ view }: { view: FlaglessView }) {
  const [request, setRequest] = useState<string | null>(null);
  const [copied, copy] = useCopy();
  const count = request ? (view.attestations.get(request) ?? 0n) : 0n;
  return (
    <Term title="1 · verifier" right={<span className="dim">recruiter / dao / event</span>} tone={count > 0n ? 'ok' : undefined}>
      {!request ? (
        <>
          <p className="dim">generate a one-time code. send it privately to the candidate.</p>
          <button className="tbtn" onClick={() => setRequest(toHex(generateFlag()))}>
            ▶ create request code
          </button>
        </>
      ) : (
        <>
          <div className="codebox">
            <code>{request}</code>
            <button className="tlink" onClick={() => copy('req', request)}>
              {copied === 'req' ? '[copied]' : '[copy]'}
            </button>
          </div>
          {count > 0n ? (
            <div className="dbox cert" role="status">
              <span className="dbox-legend">credential</span>
              <Kv k="claim" v={<span className="ok">≥ 3 hard solves ✓</span>} />
              <Kv k="holders" v={count.toString()} />
              <Kv k="identity" v={<span className="dim">[redacted]</span>} />
              <Kv k="score" v={<span className="dim">[redacted]</span>} />
              <Kv k="solves" v={<span className="dim">[redacted]</span>} />
            </div>
          ) : (
            <p className="dim">
              <span className="blink">▌</span> waiting for a proof…
            </p>
          )}
          <button className="tlink" onClick={() => setRequest(null)}>
            [new request]
          </button>
        </>
      )}
    </Term>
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
      return 'proof accepted. the verifier sees "verified" — nothing else.';
    });
  return (
    <Term title="2 · player" right={<span className="dim">you</span>}>
      <p>
        hard solves{' '}
        <span className="warn">
          {'■'.repeat(Math.min(hard, 3))}
          <span className="dim">{'□'.repeat(Math.max(0, 3 - hard))}</span>
        </span>{' '}
        <span className="dim">
          {Math.min(hard, 3)}/3{!ready && ` · capture ${3 - hard} more`}
        </span>
      </p>
      <label className="prompt-line" htmlFor="req-input">
        <span className="prompt-sign">$</span> prove --request
      </label>
      <input
        id="req-input"
        className="tinput"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="64 hex characters from the verifier"
        spellCheck={false}
        autoComplete="off"
      />
      {act.busy && session.mode === 'network' && <NetworkSteps />}
      {act.error && <p className="terr">✗ {act.error}</p>}
      {act.ok && <p className="ok">✓ {act.ok}</p>}
      <button className="tbtn primary" disabled={act.busy || !ready || code.trim().length !== 64} onClick={prove}>
        {act.busy ? 'proving…' : '▶ prove privately'}
      </button>
    </Term>
  );
}
