import type { FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo } from '../lib/session';
import { short } from '../hooks';
import { Icon } from './Icon';
import { Identicon } from './Identicon';

export function Scoreboard({ view, me }: { view: FlaglessView; me: IdentityInfo }) {
  const rows = view.scoreboard;
  const podium = rows.slice(0, 3);
  const order = [1, 0, 2].filter((i) => podium[i]); // 2nd, 1st, 3rd

  return (
    <section>
      <div className="page-head">
        <div>
          <h2>Scoreboard</h2>
          <p className="dim">
            Players appear only as pseudonyms derived from a secret key, and only if they opt in. Ghost-mode solves count
            toward credentials but never show here.
          </p>
        </div>
        <div className="stat-row">
          <div className="stat">
            <span className="stat-num">{rows.length}</span>
            <span className="stat-lbl">public players</span>
          </div>
          <div className="stat">
            <span className="stat-num">{view.totalSolves.toString()}</span>
            <span className="stat-lbl">total solves</span>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <Icon name="ghost" size={28} />
          <p>{view.totalSolves > 0n ? 'Everyone so far is playing in ghost mode.' : 'No scores yet.'}</p>
        </div>
      ) : (
        <>
          <div className="podium">
            {order.map((i) => {
              const r = podium[i];
              return (
                <div key={r.pseudonym} className={`podium-spot p${i + 1} ${r.pseudonym === me.pseudonym ? 'me' : ''}`}>
                  <Identicon hex={r.pseudonym} size={i === 0 ? 56 : 44} />
                  <span className="mono small">{short(r.pseudonym, 6)}</span>
                  <strong>{r.points.toString()} pts</strong>
                  <div className="podium-block">{i === 0 ? <Icon name="trophy" size={22} /> : i + 1}</div>
                </div>
              );
            })}
          </div>

          <div className="card">
            <table className="board">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Player</th>
                  <th className="num">Points</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.pseudonym} className={r.pseudonym === me.pseudonym ? 'me' : ''}>
                    <td>{i + 1}</td>
                    <td>
                      <span className="player">
                        <Identicon hex={r.pseudonym} size={24} />
                        <span className="mono" title={r.pseudonym}>
                          {short(r.pseudonym, 10)}
                        </span>
                        {r.pseudonym === me.pseudonym && <span className="pill accent">you</span>}
                      </span>
                    </td>
                    <td className="num">{r.points.toString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
