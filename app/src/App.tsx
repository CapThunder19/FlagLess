import { useState } from 'react';
import type { Session } from './lib/session';
import { useAction, useObservable, short } from './hooks';
import { Challenges } from './components/Challenges';
import { Scoreboard } from './components/Scoreboard';
import { SkillProof } from './components/SkillProof';
import { Organizer } from './components/Organizer';
import { ChainInspector } from './components/ChainInspector';
import { Logo } from './components/Logo';
import { ProgressNote } from './components/ProgressNote';

type Tab = 'challenges' | 'scoreboard' | 'skill' | 'organizer';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  return session ? <Main session={session} onExit={() => setSession(null)} /> : <Landing onStart={setSession} />;
}

function Landing({ onStart }: { onStart: (s: Session) => void }) {
  const [address, setAddress] = useState(import.meta.env.VITE_DEFAULT_CONTRACT ?? '');
  const demo = useAction();
  const net = useAction();

  const startDemo = () =>
    demo.run(async () => {
      const { DemoSession } = await import('./lib/demo');
      onStart(await DemoSession.start());
    });

  const startNetwork = (mode: 'deploy' | 'join') =>
    net.run(async () => {
      const { NetworkSession } = await import('./lib/network');
      const addr = address.trim();
      if (mode === 'join' && !/^[0-9a-fA-F]{64,}$/.test(addr)) throw new Error('Paste a contract address (hex)');
      onStart(mode === 'deploy' ? await NetworkSession.deploy() : await NetworkSession.join(addr));
    });

  return (
    <div className="landing">
      <header className="landing-head">
        <Logo />
      </header>
      <section className="hero">
        <p className="eyebrow">Zero-knowledge CTF on Midnight</p>
        <h1>
          Prove you captured the flag.
          <br />
          <span className="muted">Without revealing it.</span>
        </h1>
        <p className="lede">
          On a transparent blockchain, submitting a puzzle answer means giving it away — anyone watching can copy it
          and claim your reward. Flagless lets you prove you know the answer with a zero-knowledge proof, stay
          pseudonymous, and turn your solves into a private skill credential.
        </p>
      </section>

      <section className="start-grid">
        <div className="card start">
          <h2>Try the demo</h2>
          <p>
            The real compiled contract runs in your browser. Switch between an organizer and two players, solve
            puzzles, and inspect exactly what each transaction would publish.
          </p>
          <button className="btn primary" disabled={demo.busy} onClick={startDemo}>
            {demo.busy ? 'Starting…' : 'Start demo'}
          </button>
          {demo.error && <p className="error">{demo.error}</p>}
        </div>

        <div className="card start">
          <h2>Use Midnight</h2>
          <p>
            Real transactions with the Lace wallet. Your wallet generates the proofs locally — the flag never leaves
            this device.
          </p>
          <label className="field">
            <span>Event contract address</span>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="paste to join an existing event"
              spellCheck={false}
            />
          </label>
          <div className="row">
            <button className="btn primary" disabled={net.busy || !address.trim()} onClick={() => startNetwork('join')}>
              Join event
            </button>
            <button className="btn" disabled={net.busy} onClick={() => startNetwork('deploy')}>
              Host a new event
            </button>
          </div>
          {net.busy && <ProgressNote />}
          {net.error && <p className="error">{net.error}</p>}
        </div>
      </section>

      <section className="how">
        <div>
          <span className="step">1</span>
          <h3>Organizer posts a fingerprint</h3>
          <p>Only H(id, flag) goes on-chain. The flag itself is never stored anywhere.</p>
        </div>
        <div>
          <span className="step">2</span>
          <h3>You prove, not reveal</h3>
          <p>Your device proves "I know the value behind this fingerprint". The chain sees a proof, not the flag.</p>
        </div>
        <div>
          <span className="step">3</span>
          <h3>Copying gets nothing</h3>
          <p>Proofs are bound to your secret key, and a nullifier stops anyone claiming twice.</p>
        </div>
        <div>
          <span className="step">4</span>
          <h3>Skill, privately</h3>
          <p>Prove "I solved 3 hard challenges" to anyone — without revealing who you are or which ones.</p>
        </div>
      </section>
    </div>
  );
}

function Main({ session, onExit }: { session: Session; onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('challenges');
  const view = useObservable(session.view$, undefined);
  const me = useObservable(session.identity$, undefined);
  const lastTx = useObservable(session.lastTx$, null);
  const isOrganizer = !!me?.isOrganizer;

  const tabs: [Tab, string][] = [
    ['challenges', 'Challenges'],
    ['scoreboard', 'Scoreboard'],
    ['skill', 'Skill proof'],
    ['organizer', 'Organizer'],
  ];

  return (
    <div className="app">
      <header className="topbar">
        <button className="logo-btn" onClick={onExit} title="Back to start">
          <Logo />
        </button>
        <div className="meta">
          <span className={`badge ${session.mode}`}>{session.mode === 'demo' ? 'Demo · in-browser' : 'Midnight network'}</span>
          <span className="mono dim" title={session.address}>
            event {short(session.address, 8)}
          </span>
          {session.mode === 'network' && (
            <button className="btn tiny" onClick={() => navigator.clipboard?.writeText(session.address)}>
              Copy address
            </button>
          )}
        </div>
        <div className="who">
          {session.identities && session.switchIdentity ? (
            <div className="segmented" role="tablist" aria-label="Play as">
              {session.identities.map((n) => (
                <button key={n} className={me?.name === n ? 'on' : ''} onClick={() => session.switchIdentity!(n)}>
                  {n}
                </button>
              ))}
            </div>
          ) : null}
          {me && (
            <span className="mono dim" title={`Your pseudonym: ${me.pseudonym}`}>
              you = {short(me.pseudonym)}
            </span>
          )}
        </div>
      </header>

      <nav className="tabs">
        {tabs.map(([t, label]) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {label}
          </button>
        ))}
      </nav>

      <ProgressNote />
      <div className="layout">
        <main>
          {!view || !me ? (
            <div className="card">Loading contract state…</div>
          ) : tab === 'challenges' ? (
            <Challenges session={session} view={view} me={me} />
          ) : tab === 'scoreboard' ? (
            <Scoreboard view={view} me={me} />
          ) : tab === 'skill' ? (
            <SkillProof session={session} view={view} me={me} />
          ) : (
            <Organizer session={session} view={view} me={me} isOrganizer={isOrganizer} />
          )}
        </main>
        <aside>
          <ChainInspector tx={lastTx} mode={session.mode} />
        </aside>
      </div>
    </div>
  );
}
