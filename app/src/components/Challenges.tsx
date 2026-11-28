import { useEffect, useRef, useState } from 'react';
import type { ChallengeView, FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction } from '../hooks';
import { autoSolve } from '../lib/autosolve';
import { toast } from '../lib/toast';
import { Icon } from './Icon';
import { NetworkSteps } from './NetworkSteps';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo };

export function Challenges({ session, view, me }: Props) {
  const [openId, setOpenId] = useState<bigint | null>(null);
  const solved = new Set(me.solves.map((s) => s.challengeId));
  const earned = view.challenges.filter((c) => solved.has(c.id)).reduce((s, c) => s + c.points, 0n);
  const total = view.challenges.reduce((s, c) => s + c.points, 0n);
  const pct = view.challenges.length ? Math.round((solved.size / view.challenges.length) * 100) : 0;
  const open = view.challenges.find((c) => c.id === openId);

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Challenges</h2>
          <p className="dim">Find the flag hidden in each puzzle, then prove you have it, without ever sending it.</p>
        </div>
        <div className="stat-row">
          <div className="stat">
            <span className="stat-num">
              {solved.size}
              <small>/{view.challenges.length}</small>
            </span>
            <span className="stat-lbl">captured</span>
          </div>
          <div className="stat">
            <span className="stat-num">{earned.toString()}</span>
            <span className="stat-lbl">of {total.toString()} pts</span>
          </div>
          <div className="stat">
            <span className="stat-num">{view.totalSolves.toString()}</span>
            <span className="stat-lbl">solves by everyone</span>
          </div>
        </div>
      </div>
      <div className="progressbar" aria-label={`${pct}% captured`}>
        <span style={{ width: `${pct}%` }} />
      </div>

      {view.challenges.length === 0 ? (
        <div className="empty">
          <Icon name="flag" size={28} />
          <p>No challenges yet. The organizer can post the first one.</p>
        </div>
      ) : (
        <div className="grid">
          {view.challenges.map((c) => (
            <ChallengeTile key={c.id.toString()} c={c} solved={solved.has(c.id)} onOpen={() => setOpenId(c.id)} />
          ))}
        </div>
      )}

      {open && (
        <CaptureDialog
          c={open}
          solved={solved.has(open.id)}
          session={session}
          onClose={() => setOpenId(null)}
        />
      )}
    </section>
  );
}

function ChallengeTile({ c, solved, onOpen }: { c: ChallengeView; solved: boolean; onOpen: () => void }) {
  return (
    <button
      className={`tile challenge ${solved ? 'solved' : ''} ${c.open ? '' : 'closed'} ${c.hard ? 'hard' : ''}`}
      onClick={onOpen}
      data-title={c.title}
    >
      <div className="tile-top">
        <span className="cid">#{c.id.toString()}</span>
        <span className={`diff ${c.hard ? 'hard' : 'easy'}`}>{c.hard ? 'Hard' : 'Warm-up'}</span>
      </div>
      <h3>{c.title}</h3>
      <p className="tile-prompt">{c.prompt.split('\n')[0]}</p>
      <div className="tile-bottom">
        <span className="pts">
          {c.points.toString()} <small>pts</small>
        </span>
        {solved ? (
          <span className="stamp">
            <Icon name="check" size={14} /> Captured
          </span>
        ) : !c.open ? (
          <span className="pill">Closed</span>
        ) : (
          <span className="go">
            Capture <Icon name="arrow" size={14} />
          </span>
        )}
      </div>
    </button>
  );
}

function CaptureDialog({
  c,
  solved,
  session,
  onClose,
}: {
  c: ChallengeView;
  solved: boolean;
  session: Session;
  onClose: () => void;
}) {
  const [flag, setFlag] = useState('');
  const [ghost, setGhost] = useState(false);
  const [done, setDone] = useState(false);
  const act = useAction();
  const inputRef = useRef<HTMLInputElement>(null);
  const solution = session.mode === 'demo' ? autoSolve(c.title, c.prompt) : null;

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (done || !act.busy) && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act.busy, done, onClose]);

  const submit = () =>
    act.run(async () => {
      await session.claim(c.id, flag, !ghost);
      setDone(true);
      toast(
        'success',
        `Captured "${c.title}"`,
        ghost ? 'Ghost mode: counts for your credential, hidden from the scoreboard.' : `+${c.points} pts. The flag never left your device.`,
      );
    });

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !act.busy && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="cap-title">
        <header className="dialog-head">
          <div>
            <span className="cid">#{c.id.toString()}</span>
            <span className={`diff ${c.hard ? 'hard' : 'easy'}`}>{c.hard ? 'Hard' : 'Warm-up'}</span>
            <span className="pill">{c.points.toString()} pts</span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close" disabled={act.busy}>
            <Icon name="x" />
          </button>
        </header>
        <h2 id="cap-title">{c.title}</h2>

        <pre className="prompt">{c.prompt}</pre>
        <p className="fp mono">
          <Icon name="globe" size={13} /> public fingerprint {c.fingerprint.slice(0, 20)}… (this is all the chain knows)
        </p>

        {done || solved ? (
          <div className="captured">
            <div className="captured-badge">
              <Icon name="check" size={28} />
            </div>
            <div>
              <h3>Captured</h3>
              <p className="dim">
                A zero-knowledge proof showed you know the flag. The flag itself was never published. See the{' '}
                <strong>privacy receipt</strong> for exactly what went on-chain.
              </p>
            </div>
          </div>
        ) : null}
        {done || solved ? (
          <div className="dialog-actions">
            <button className="btn primary" onClick={onClose}>
              Back to challenges
            </button>
          </div>
        ) : !c.open ? (
          <p className="dim">This challenge is closed.</p>
        ) : (
          <>
            <div className="field">
              <span className="field-row">
                <label htmlFor="flag-input">Your flag</label>
                {solution && (
                  <button className="linkish" type="button" onClick={() => setFlag(solution)}>
                    <Icon name="wand" size={14} /> Auto-solve (demo)
                  </button>
                )}
              </span>
              <input
                id="flag-input"
                ref={inputRef}
                className="mono big"
                value={flag}
                onChange={(e) => setFlag(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && flag.trim() && !act.busy && submit()}
                placeholder="flag{…64 hex characters…}"
                spellCheck={false}
              />
            </div>

            <label className={`toggle ${ghost ? 'on' : ''}`}>
              <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} />
              <span className="toggle-track" aria-hidden="true">
                <span />
              </span>
              <span>
                <strong>
                  <Icon name="ghost" size={14} /> Ghost mode
                </strong>
                <span className="dim small"> keep your pseudonym off the scoreboard; still counts for your credential</span>
              </span>
            </label>

            {act.busy && session.mode === 'network' && <NetworkSteps compact />}
            {act.error && <p className="error">{act.error}</p>}

            <div className="dialog-actions">
              <button className="btn ghost" onClick={onClose} disabled={act.busy}>
                Cancel
              </button>
              <button className="btn primary" disabled={act.busy || !flag.trim()} onClick={submit}>
                {act.busy ? (
                  <>
                    <span className="spinner" /> {session.mode === 'network' ? 'Proving…' : 'Running circuit…'}
                  </>
                ) : (
                  <>
                    <Icon name="shield" size={16} /> Prove &amp; capture
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
