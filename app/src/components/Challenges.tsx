import { useState } from 'react';
import type { FlaglessView, ChallengeView } from '@flagless/contract/view';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction } from '../hooks';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo };

export function Challenges({ session, view, me }: Props) {
  const solved = new Set(me.solves.map((s) => s.challengeId));
  const earned = view.challenges.filter((c) => solved.has(c.id)).reduce((s, c) => s + c.points, 0n);

  return (
    <section>
      <div className="section-head">
        <h2>Challenges</h2>
        <p className="dim">
          {solved.size}/{view.challenges.length} solved · {earned.toString()} pts · {view.totalSolves.toString()}{' '}
          {view.totalSolves === 1n ? 'solve' : 'solves'} by everyone
        </p>
      </div>
      {view.challenges.length === 0 && <div className="card dim">No challenges yet. The organizer can post some.</div>}
      <div className="stack">
        {view.challenges.map((c) => (
          <ChallengeCard key={c.id.toString()} c={c} solved={solved.has(c.id)} session={session} />
        ))}
      </div>
    </section>
  );
}

function ChallengeCard({ c, solved, session }: { c: ChallengeView; solved: boolean; session: Session }) {
  const [flag, setFlag] = useState('');
  const [ghost, setGhost] = useState(false);
  const act = useAction();

  const submit = () =>
    act.run(async () => {
      await session.claim(c.id, flag, !ghost);
      setFlag('');
      return ghost
        ? 'Captured in ghost mode — counted toward your skill, invisible on the scoreboard.'
        : `Captured! +${c.points} pts. The flag never left your device.`;
    });

  return (
    <article className={`card challenge ${solved ? 'solved' : ''} ${c.open ? '' : 'closed'}`}>
      <header>
        <div>
          <span className="cid">#{c.id.toString()}</span>
          <h3>{c.title}</h3>
        </div>
        <div className="tags">
          {c.hard && <span className="tag hard">hard</span>}
          <span className="tag">{c.points.toString()} pts</span>
          {!c.open && <span className="tag">closed</span>}
          {solved && <span className="tag ok">solved</span>}
        </div>
      </header>
      <pre className="prompt">{c.prompt}</pre>
      <p className="fp mono dim" title="Public fingerprint H(id, flag) — this is all the chain knows">
        fingerprint {c.fingerprint.slice(0, 24)}…
      </p>
      {!solved && c.open && (
        <div className="claim">
          <input
            className="mono"
            value={flag}
            onChange={(e) => setFlag(e.target.value)}
            placeholder="flag{…64 hex…}"
            spellCheck={false}
            aria-label={`Flag for challenge ${c.id}`}
          />
          <label className="check" title="Solve still counts toward skill proofs, but your pseudonym stays off the scoreboard">
            <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} /> ghost mode
          </label>
          <button className="btn primary" disabled={act.busy || !flag.trim()} onClick={submit}>
            {act.busy ? (session.mode === 'network' ? 'Proving…' : 'Checking…') : 'Prove & claim'}
          </button>
        </div>
      )}
      {act.error && <p className="error">{act.error}</p>}
      {act.ok && <p className="success">{act.ok}</p>}
    </article>
  );
}
