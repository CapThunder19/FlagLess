import { useState } from 'react';
import type { Mode, TxRecord } from '../lib/session';

/** What each circuit publishes by design, regardless of the user's input. */
const ALWAYS_PUBLIC: Record<string, string[]> = {
  claim: ['nullifier', 'solve record (merkle leaf)'],
  proveHardSkill: ['skill nullifier', 'attestation +1'],
  createChallenge: ['title · puzzle · points', 'fingerprint H(id, flag)'],
  closeChallenge: ['challenge closed'],
  deploy: ['contract + 4 verifier keys', 'organizer key H(sk)'],
};

const time = (d: Date) => d.toLocaleTimeString([], { hour12: false });

/**
 * Bottom-docked console: one line per transaction with its privacy verdict,
 * and the latest one expanded into a receipt.
 */
export function Console({ history, mode }: { history: TxRecord[]; mode: Mode }) {
  const [open, setOpen] = useState(true);
  const [raw, setRaw] = useState(false);
  const last = history[history.length - 1];

  return (
    <div className={`console ${open ? 'open' : ''}`}>
      <button className="console-bar" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="console-title">
          <span className="blip" /> privacy console
        </span>
        <span className="dim">
          {history.length} tx · {mode === 'demo' ? 'transcripts checked byte-for-byte' : 'proved in your wallet'}
        </span>
        <span className="console-toggle">{open ? '▾ hide' : '▴ show'}</span>
      </button>

      {open && (
        <div className="console-body">
          {!last ? (
            <p className="line dim">
              <span className="prompt-sign">$</span> waiting for your first transaction…<span className="cursor" />
            </p>
          ) : (
            <div className="console-grid">
              <div className="console-log" aria-label="Transaction log">
                {history
                  .slice(-8)
                  .reverse()
                  .map((t, i) => {
                    const leaks = t.checks.filter((c) => c.present && !c.expected).length;
                    return (
                      <p key={`${t.at.getTime()}-${i}`} className={`line ${i === 0 ? 'latest' : 'dim'}`}>
                        <span className="dim">[{time(t.at)}]</span> {t.circuit}(){' '}
                        {t.checks.length ? (
                          leaks ? (
                            <span className="bad">LEAK×{leaks}</span>
                          ) : (
                            <span className="ok">no secrets leaked</span>
                          )
                        ) : (
                          <span className="ok">ok</span>
                        )}
                        {t.txId && <span className="dim"> · tx {t.txId.slice(0, 12)}…</span>}
                      </p>
                    );
                  })}
              </div>

              <div className="receipt" aria-label="Latest receipt">
                <p className="receipt-h">
                  receipt · {last.circuit}() <span className="dim">{time(last.at)}</span>
                </p>
                {last.checks
                  .filter((c) => !c.present)
                  .map((c) => (
                    <div key={c.label} className="rrow kept">
                      <span>{c.label.toLowerCase()}</span>
                      <span className="rdots" />
                      <span>stayed on device</span>
                    </div>
                  ))}
                {last.checks
                  .filter((c) => c.present)
                  .map((c) => (
                    <div key={c.label} className={`rrow ${c.expected ? 'pub' : 'leak'}`}>
                      <span>{c.label.toLowerCase()}</span>
                      <span className="rdots" />
                      <span>{c.expected ? 'public · opt-in' : 'LEAKED'}</span>
                    </div>
                  ))}
                {(ALWAYS_PUBLIC[last.circuit] ?? []).map((l) => (
                  <div key={l} className="rrow pub">
                    <span>{l}</span>
                    <span className="rdots" />
                    <span>public</span>
                  </div>
                ))}
                {last.publicData && (
                  <button className="tlink" onClick={() => setRaw(!raw)}>
                    {raw ? '[-] hide' : '[+] inspect'} raw public data ({Math.max(1, Math.round(last.publicData.length / 1024))}kb)
                  </button>
                )}
                {raw && last.publicData && <pre className="raw">{last.publicData.slice(0, 5000)}</pre>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
