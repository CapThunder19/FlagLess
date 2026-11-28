import { useState } from 'react';
import type { FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction } from '../hooks';
import { toast } from '../lib/toast';
import { Icon } from './Icon';
import { NetworkSteps } from './NetworkSteps';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo; isOrganizer: boolean };

export function Organizer({ session, view, me, isOrganizer }: Props) {
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [points, setPoints] = useState('300');
  const [hard, setHard] = useState(true);
  const [created, setCreated] = useState<{ id: bigint; flag: string } | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const act = useAction();
  const closeAct = useAction();

  const create = () =>
    act.run(async () => {
      const r = await session.createChallenge({ title: title.trim(), prompt: prompt.trim(), points: BigInt(points), hard });
      setCreated(r);
      setTitle('');
      setPrompt('');
      toast('success', `Challenge #${r.id} posted`, 'Only its fingerprint went on-chain.');
    });

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text);
    toast('info', 'Copied');
  };

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Organizer</h2>
          <p className="dim">Post puzzles and keep their flags. Only the event's organizer key can post or close challenges.</p>
        </div>
        <span className={`role-chip ${isOrganizer ? 'ok' : ''}`}>
          <Icon name={isOrganizer ? 'check' : 'lock'} size={14} /> {isOrganizer ? 'You are the organizer' : 'Read-only'}
        </span>
      </div>

      {!isOrganizer && (
        <div className="notice">
          <Icon name="lock" />
          <div>
            <strong>Only the organizer can post here.</strong>
            <p className="dim small">
              {session.mode === 'demo'
                ? 'Switch "Playing as" to Organizer at the top to try it. If you post as a player, the contract rejects it.'
                : 'The organizer is whoever deployed this event. The contract checks their secret key inside a proof.'}
            </p>
          </div>
        </div>
      )}

      <div className="two-col">
        <div className="card">
          <h3>Post a challenge</h3>
          <label className="field">
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Hidden in plain sight" />
          </label>
          <label className="field">
            <span>Puzzle (public)</span>
            <textarea
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the challenge, link files, give hints…"
            />
          </label>
          <div className="row">
            <label className="field small">
              <span>Points</span>
              <input type="number" min={1} value={points} onChange={(e) => setPoints(e.target.value)} />
            </label>
            <div className="field">
              <span>Difficulty</span>
              <div className="segmented" role="radiogroup" aria-label="Difficulty">
                <button role="radio" aria-checked={!hard} className={!hard ? 'on' : ''} onClick={() => setHard(false)}>
                  Warm-up
                </button>
                <button role="radio" aria-checked={hard} className={hard ? 'on' : ''} onClick={() => setHard(true)}>
                  Hard
                </button>
              </div>
            </div>
          </div>
          <p className="dim small">
            <Icon name="bolt" size={13} /> Flagless generates a 256-bit random flag. Short flags could be brute-forced
            against the public fingerprint. Hard challenges count toward skill credentials.
          </p>
          {act.busy && session.mode === 'network' && <NetworkSteps compact />}
          <button
            className="btn primary"
            disabled={act.busy || !title.trim() || !prompt.trim() || !(Number(points) > 0)}
            onClick={create}
          >
            {act.busy ? (
              <>
                <span className="spinner" /> Posting…
              </>
            ) : (
              <>
                <Icon name="flag" size={16} /> Generate flag &amp; post
              </>
            )}
          </button>
          {act.error && <p className="error">{act.error}</p>}
          {created && (
            <div className="secret">
              <p>
                <Icon name="lock" size={14} /> <strong>Flag for #{created.id.toString()}</strong>. Saved only on this
                device. Hide it inside your puzzle.
              </p>
              <div className="copybox">
                <code className="mono">{created.flag}</code>
                <button className="icon-btn" aria-label="Copy flag" onClick={() => copy(created.flag)}>
                  <Icon name="copy" size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h3>Event challenges</h3>
          {view.challenges.length === 0 ? (
            <p className="dim">None yet.</p>
          ) : (
            <ul className="orglist">
              {view.challenges.map((c) => {
                const f = me.organizerFlags.find((x) => x.id === c.id)?.flag;
                const key = c.id.toString();
                const show = revealed.has(key);
                return (
                  <li key={key}>
                    <div className="orglist-main">
                      <span className="cid">#{key}</span>
                      <strong>{c.title}</strong>
                      <span className={`diff ${c.hard ? 'hard' : 'easy'}`}>{c.hard ? 'Hard' : 'Warm-up'}</span>
                      {!c.open && <span className="pill">closed</span>}
                    </div>
                    <div className="orglist-flag">
                      {f ? (
                        <>
                          <code className="mono small">{show ? f : 'flag{••••••••••••••••}'}</code>
                          <button
                            className="icon-btn"
                            aria-label={show ? 'Hide flag' : 'Show flag'}
                            onClick={() => {
                              const n = new Set(revealed);
                              if (show) n.delete(key);
                              else n.add(key);
                              setRevealed(n);
                            }}
                          >
                            <Icon name={show ? 'eyeOff' : 'eye'} size={15} />
                          </button>
                          <button className="icon-btn" aria-label="Copy flag" onClick={() => copy(f)}>
                            <Icon name="copy" size={15} />
                          </button>
                        </>
                      ) : (
                        <span className="dim small">flag not on this device</span>
                      )}
                      {c.open && isOrganizer && (
                        <button
                          className="btn tiny"
                          disabled={closeAct.busy}
                          onClick={() =>
                            closeAct.run(async () => {
                              await session.closeChallenge(c.id);
                              toast('info', `Challenge #${key} closed`);
                            })
                          }
                        >
                          Close
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {closeAct.error && <p className="error">{closeAct.error}</p>}
        </div>
      </div>
    </section>
  );
}
