import { useState } from 'react';
import type { FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo, Session } from '../lib/session';
import { useAction } from '../hooks';

type Props = { session: Session; view: FlaglessView; me: IdentityInfo; isOrganizer: boolean };

export function Organizer({ session, view, me, isOrganizer }: Props) {
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [points, setPoints] = useState('300');
  const [hard, setHard] = useState(true);
  const [created, setCreated] = useState<{ id: bigint; flag: string } | null>(null);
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
    <section>
      <div className="section-head">
        <h2>Organizer</h2>
        <p className="dim">
          Only the event's organizer key can post or close challenges.
          {session.mode === 'demo' && !isOrganizer && ' Switch to "Organizer" at the top to try it.'}
        </p>
      </div>

      <div className="card">
        <h3>Post a challenge</h3>
        <p className="dim">
          Flagless generates a 256-bit random flag for you — short guessable flags could be brute-forced against the
          public fingerprint. Hide the flag inside your puzzle; only its fingerprint goes on-chain.
        </p>
        <label className="field">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Hidden in plain sight" />
        </label>
        <label className="field">
          <span>Puzzle (public)</span>
          <textarea
            rows={4}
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
          <label className="check">
            <input type="checkbox" checked={hard} onChange={(e) => setHard(e.target.checked)} /> Hard (counts toward skill
            proofs)
          </label>
        </div>
        <button className="btn primary" disabled={act.busy || !title.trim() || !prompt.trim() || !(Number(points) > 0)} onClick={create}>
          {act.busy ? 'Posting…' : 'Generate flag & post'}
        </button>
        {act.error && <p className="error">{act.error}</p>}
        {created && (
          <div className="secret">
            <p>
              <strong>Challenge #{created.id.toString()} posted.</strong> Its flag — saved only on this device:
            </p>
            <div className="copybox">
              <code className="mono">{created.flag}</code>
              <button className="btn tiny" onClick={() => navigator.clipboard?.writeText(created.flag)}>
                Copy
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Your challenges</h3>
        {view.challenges.length === 0 ? (
          <p className="dim">None yet.</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th>#</th>
                <th>Title</th>
                <th>Flag (only you see this)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {view.challenges.map((c) => {
                const f = me.organizerFlags.find((x) => x.id === c.id)?.flag;
                return (
                  <tr key={c.id.toString()}>
                    <td>{c.id.toString()}</td>
                    <td>
                      {c.title} {c.hard && <span className="tag hard">hard</span>}
                    </td>
                    <td className="mono dim flagcell" title={f}>
                      {f ? `${f.slice(0, 18)}…` : '—'}
                      {f && (
                        <button className="btn tiny ghost" onClick={() => navigator.clipboard?.writeText(f)}>
                          Copy
                        </button>
                      )}
                    </td>
                    <td className="num">
                      {c.open ? (
                        <button
                          className="btn tiny"
                          disabled={closeAct.busy}
                          onClick={() => closeAct.run(() => session.closeChallenge(c.id))}
                        >
                          Close
                        </button>
                      ) : (
                        <span className="tag">closed</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {closeAct.error && <p className="error">{closeAct.error}</p>}
      </div>
    </section>
  );
}
