import type { FlaglessView } from '@flagless/contract/view';
import type { IdentityInfo } from '../lib/session';
import { short } from '../hooks';
import { Identicon } from './Identicon';
import { Term } from './Term';

export function Scoreboard({ view, me }: { view: FlaglessView; me: IdentityInfo }) {
  const rows = view.scoreboard;
  const top = rows[0]?.points ?? 1n;
  const W = 20;

  return (
    <Term
      title="~/scoreboard"
      right={
        <span>
          {rows.length} public · {view.totalSolves.toString()} solves
        </span>
      }
    >
      <p className="dim">pseudonyms only · ghost-mode players never appear here</p>
      {rows.length === 0 ? (
        <p className="dim">{view.totalSolves > 0n ? '> everyone is playing in ghost mode.' : '> no scores yet.'}</p>
      ) : (
        <table className="ttable">
          <thead>
            <tr>
              <th>rank</th>
              <th>player</th>
              <th className="hide-sm">score</th>
              <th className="num">pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const n = Math.max(1, Math.round((Number(r.points) / Number(top)) * W));
              const mine = r.pseudonym === me.pseudonym;
              return (
                <tr key={r.pseudonym} className={mine ? 'me' : ''}>
                  <td className={i === 0 ? 'warn' : 'dim'}>{i === 0 ? '#1 ★' : `#${i + 1}`}</td>
                  <td>
                    <span className="player">
                      <Identicon hex={r.pseudonym} size={20} />
                      <span title={r.pseudonym}>{short(r.pseudonym, 8)}</span>
                      {mine && <span className="ok">← you</span>}
                    </span>
                  </td>
                  <td className="hide-sm">
                    <span className="ok">{'█'.repeat(n)}</span>
                    <span className="dim">{'░'.repeat(W - n)}</span>
                  </td>
                  <td className="num">{r.points.toString()}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Term>
  );
}
