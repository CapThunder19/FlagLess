import type { FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo } from '../lib/session';
import { short } from '../hooks';

export function Scoreboard({ view, me }: { view: FlaglessView; me: IdentityInfo }) {
  const ghosts = view.totalSolves;
  return (
    <section>
      <div className="section-head">
        <h2>Scoreboard</h2>
        <p className="dim">
          Players appear only as pseudonyms — and only if they opt in. {view.totalSolves.toString()} total solves.
        </p>
      </div>
      <div className="card">
        {view.scoreboard.length === 0 ? (
          <p className="dim">No public scores yet{ghosts > 0n ? ' — everyone so far is playing in ghost mode.' : '.'}</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th>#</th>
                <th>Pseudonym</th>
                <th className="num">Points</th>
              </tr>
            </thead>
            <tbody>
              {view.scoreboard.map((r, i) => (
                <tr key={r.pseudonym} className={r.pseudonym === me.pseudonym ? 'me' : ''}>
                  <td>{i + 1}</td>
                  <td className="mono" title={r.pseudonym}>
                    {short(r.pseudonym, 10)} {r.pseudonym === me.pseudonym && <span className="tag ok">you</span>}
                  </td>
                  <td className="num">{r.points.toString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
