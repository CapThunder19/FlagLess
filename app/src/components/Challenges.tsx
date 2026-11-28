import { useEffect, useRef, useState } from 'react';
import type { ChallengeView, FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction } from '../hooks';
import { autoSolve } from '../lib/autosolve';
import { NetworkSteps } from './NetworkSteps';
import { Kv, Term } from './Term';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo };

export function Challenges({ session, view, me }: Props) {
  const [selected, setSelected] = useState<bigint | null>(view.challenges[0]?.id ?? null);
  const solved = new Set(me.solves.map((s) => s.challengeId));
  const earned = view.challenges.filter((c) => solved.has(c.id)).reduce((s, c) => s + c.points, 0n);
  const total = view.challenges.reduce((s, c) => s + c.points, 0n);
  const current = view.challenges.find((c) => c.id === selected) ?? view.challenges[0];
  const width = 24;
  const filled = view.challenges.length ? Math.round((solved.size / view.challenges.length) * width) : 0;

  return (
    <div className="split">
      <Term
        title="~/challenges"
        right={
          <span>
            {solved.size}/{view.challenges.length} · {earned.toString()}/{total.toString()}pt
          </span>
        }
        className="list-pane"
      >
        <p className="bar-line" aria-label={`${solved.size} of ${view.challenges.length} captured`}>
          <span className="ok">{'█'.repeat(filled)}</span>
          <span className="dim">{'░'.repeat(width - filled)}</span>
        </p>
        {view.challenges.length === 0 ? (
          <p className="dim">no challenges yet.</p>
        ) : (
          <ul className="clist" role="listbox" aria-label="Challenges">
            {view.challenges.map((c) => (
              <li key={c.id.toString()}>
                <button
                  role="option"
                  aria-selected={current?.id === c.id}
                  className={`crow ${current?.id === c.id ? 'sel' : ''} ${solved.has(c.id) ? 'solved' : ''} ${c.open ? '' : 'closed'}`}
                  onClick={() => setSelected(c.id)}
                  data-title={c.title}
                >
                  <span className="crow-id">{String(c.id).padStart(2, '0')}</span>
                  <span className="crow-name">{c.title}</span>
                  <span className={c.hard ? 'warn' : 'dim'}>{c.hard ? 'HARD' : 'easy'}</span>
                  <span className="crow-pts">{c.points.toString()}</span>
                  <span className="crow-st">{solved.has(c.id) ? '[✓]' : c.open ? '[ ]' : '[x]'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="dim tiny">{view.totalSolves.toString()} {view.totalSolves === 1n ? "solve" : "solves"} across all players</p>
      </Term>

      {current && <Detail key={current.id.toString()} c={current} solved={solved.has(current.id)} session={session} />}
    </div>
  );
}

function Detail({ c, solved, session }: { c: ChallengeView; solved: boolean; session: Session }) {
  const [flag, setFlag] = useState('');
  const [ghost, setGhost] = useState(false);
  const [justCaptured, setJustCaptured] = useState(false);
  const act = useAction();
  const inputRef = useRef<HTMLInputElement>(null);
  const solution = session.mode === 'demo' ? autoSolve(c.title, c.prompt) : null;
  const done = solved || justCaptured;

  useEffect(() => {
    if (!done && c.open) inputRef.current?.focus();
  }, [done, c.open]);

  const submit = () =>
    act.run(async () => {
      await session.claim(c.id, flag, !ghost);
      setJustCaptured(true);
    });

  return (
    <Term
      title={`challenge_${String(c.id).padStart(2, '0')}`}
      right={<span className={c.hard ? 'warn' : 'dim'}>{c.hard ? 'HARD' : 'easy'} · {c.points.toString()}pt</span>}
      className="detail-pane"
      tone={done ? 'ok' : undefined}
    >
      <h2 className="detail-title">{c.title}</h2>
      <pre className="puzzle">{c.prompt}</pre>
      <Kv k="on-chain" v={<span className="dim">fingerprint {c.fingerprint.slice(0, 16)}…</span>} />

      {done ? (
        <div className="captured" role="status">
          <div className="dbox">✓&nbsp;&nbsp;FLAG CAPTURED</div>
          <p className="ok">flag proven · never transmitted · +{c.points.toString()}pt</p>
          <p className="dim">see the privacy console below for exactly what went on-chain.</p>
        </div>
      ) : !c.open ? (
        <p className="warn">this challenge is closed.</p>
      ) : (
        <div className="capture">
          <label className="prompt-line" htmlFor="flag-input">
            <span className="prompt-sign">$</span> capture --flag
          </label>
          <div className="input-row">
            <input
              id="flag-input"
              ref={inputRef}
              className="tinput"
              value={flag}
              onChange={(e) => setFlag(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && flag.trim() && !act.busy && submit()}
              placeholder="flag{…}"
              spellCheck={false}
              autoComplete="off"
            />
          </div>
          <div className="capture-opts">
            <label className="tcheck">
              <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} />
              <span>{ghost ? '[x]' : '[ ]'}</span> ghost mode <span className="dim">(stay off the scoreboard)</span>
            </label>
            {solution && (
              <button className="tlink" type="button" onClick={() => setFlag(solution)}>
                [auto-solve: demo]
              </button>
            )}
          </div>
          {act.busy && session.mode === 'network' && <NetworkSteps />}
          {act.error && <p className="terr">✗ {act.error}</p>}
          <button className="tbtn primary" disabled={act.busy || !flag.trim()} onClick={submit}>
            {act.busy ? (session.mode === 'network' ? 'proving…' : 'running circuit…') : '▶ prove & capture'}
          </button>
        </div>
      )}
    </Term>
  );
}
