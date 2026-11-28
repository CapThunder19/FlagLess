import { useState } from 'react';
import type { FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction, useCopy } from '../hooks';
import { NetworkSteps } from './NetworkSteps';
import { Term } from './Term';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo; isOrganizer: boolean };

export function Organizer({ session, view, me, isOrganizer }: Props) {
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [points, setPoints] = useState('300');
  const [hard, setHard] = useState(true);
  const [created, setCreated] = useState<{ id: bigint; flag: string } | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [copied, copy] = useCopy();
  const act = useAction();
  const closeAct = useAction();

  const create = () =>
    act.run(async () => {
      const r = await session.createChallenge({ title: title.trim(), prompt: prompt.trim(), points: BigInt(points), hard });
      setCreated(r);
      setTitle('');
      setPrompt('');
    });

  return (
    <div className="stack">
      {!isOrganizer && (
        <p className="banner warn">
          ⚠ read-only · only the organizer key can post.{' '}
          {session.mode === 'demo' ? 'switch to [organizer] at the top right.' : 'the organizer is whoever deployed this event.'}
        </p>
      )}
      <div className="duo">
        <Term title="new challenge" right={<span className="dim">flag is generated for you</span>}>
          <label className="prompt-line" htmlFor="t-title">
            <span className="prompt-sign">$</span> title
          </label>
          <input
            id="t-title"
            className="tinput"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Hidden in plain sight"
          />
          <label className="prompt-line" htmlFor="t-prompt">
            <span className="prompt-sign">$</span> puzzle <span className="dim">(public)</span>
          </label>
          <textarea
            id="t-prompt"
            className="tinput"
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the challenge, link files, give hints…"
          />
          <div className="opts-row">
            <label className="prompt-line inline" htmlFor="t-points">
              <span className="prompt-sign">$</span> points
            </label>
            <input
              id="t-points"
              className="tinput pts-in"
              type="number"
              min={1}
              value={points}
              onChange={(e) => setPoints(e.target.value)}
            />
            <span className="seg" role="radiogroup" aria-label="Difficulty">
              <button role="radio" aria-checked={!hard} className={!hard ? 'on' : ''} onClick={() => setHard(false)}>
                easy
              </button>
              <button role="radio" aria-checked={hard} className={hard ? 'on hard' : ''} onClick={() => setHard(true)}>
                hard
              </button>
            </span>
          </div>
          <p className="dim tiny">256-bit random flag · only H(id, flag) goes on-chain · hard counts toward credentials</p>
          {act.busy && session.mode === 'network' && <NetworkSteps />}
          {act.error && <p className="terr">✗ {act.error}</p>}
          <button
            className="tbtn primary"
            disabled={act.busy || !title.trim() || !prompt.trim() || !(Number(points) > 0)}
            onClick={create}
          >
            {act.busy ? 'posting…' : '▶ generate flag & post'}
          </button>
          {created && (
            <div className="secret">
              <p className="warn">
                ⚠ flag for #{created.id.toString()} · stored only on this device · hide it in your puzzle
              </p>
              <div className="codebox">
                <code>{created.flag}</code>
                <button className="tlink" onClick={() => copy('new', created.flag)}>
                  {copied === 'new' ? '[copied]' : '[copy]'}
                </button>
              </div>
            </div>
          )}
        </Term>

        <Term title="event challenges" right={<span className="dim">{view.challenges.length} posted</span>}>
          {view.challenges.length === 0 ? (
            <p className="dim">none yet.</p>
          ) : (
            <ul className="olist">
              {view.challenges.map((c) => {
                const f = me.organizerFlags.find((x) => x.id === c.id)?.flag;
                const key = c.id.toString();
                const show = revealed.has(key);
                return (
                  <li key={key}>
                    <div className="olist-top">
                      <span className="dim">{key.padStart(2, '0')}</span>
                      <span>{c.title}</span>
                      <span className={c.hard ? 'warn' : 'dim'}>{c.hard ? 'HARD' : 'easy'}</span>
                      {!c.open && <span className="dim">[closed]</span>}
                    </div>
                    <div className="olist-flag">
                      {f ? (
                        <>
                          <code>{show ? f : 'flag{' + '•'.repeat(16) + '}'}</code>
                          <button
                            className="tlink"
                            onClick={() => {
                              const n = new Set(revealed);
                              if (show) n.delete(key);
                              else n.add(key);
                              setRevealed(n);
                            }}
                          >
                            {show ? '[hide]' : '[show]'}
                          </button>
                          <button className="tlink" onClick={() => copy(key, f)}>
                            {copied === key ? '[copied]' : '[copy]'}
                          </button>
                        </>
                      ) : (
                        <span className="dim">flag not on this device</span>
                      )}
                      {c.open && isOrganizer && (
                        <button
                          className="tlink warn"
                          disabled={closeAct.busy}
                          onClick={() => closeAct.run(() => session.closeChallenge(c.id))}
                        >
                          [close]
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {closeAct.error && <p className="terr">✗ {closeAct.error}</p>}
        </Term>
      </div>
    </div>
  );
}
