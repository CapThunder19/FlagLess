import { useState } from 'react';
import type { Session } from './lib/session';
import { useAction, useObservable, short } from './hooks';
import { Challenges } from './components/Challenges';
import { Scoreboard } from './components/Scoreboard';
import { SkillProof } from './components/SkillProof';
import { Organizer } from './components/Organizer';
import { ChainInspector } from './components/ChainInspector';
import { Logo } from './components/Logo';
import { Icon, type IconName } from './components/Icon';
import { Identicon } from './components/Identicon';
import { NetworkSteps } from './components/NetworkSteps';
import { ProofFlow } from './components/ProofFlow';
import { Toaster } from './components/Toaster';
import { toast } from './lib/toast';

type Tab = 'challenges' | 'scoreboard' | 'skill' | 'organizer';

const REPO = 'https://github.com/CapThunder19/FlagLess';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  return (
    <>
      {session ? <Main session={session} onExit={() => setSession(null)} /> : <Landing onStart={setSession} />}
      <Toaster />
    </>
  );
}

// ------------------------------------------------------------------ landing ---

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
      const s = mode === 'deploy' ? await NetworkSession.deploy() : await NetworkSession.join(addr);
      toast('success', mode === 'deploy' ? 'Event deployed on Midnight' : 'Joined event');
      onStart(s);
    });

  return (
    <div className="landing">
      <nav className="landing-nav">
        <Logo />
        <div className="nav-links">
          <span className="pill">
            <Icon name="chain" size={13} /> Built on Midnight
          </span>
          <a className="icon-btn" href={REPO} target="_blank" rel="noreferrer" aria-label="Source on GitHub">
            <Icon name="github" />
          </a>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <Icon name="shield" size={14} /> Zero-knowledge capture-the-flag
          </span>
          <h1>
            Prove you captured the flag.
            <br />
            <span className="grad">Never reveal it.</span>
          </h1>
          <p className="lede">
            On a public blockchain, submitting an answer gives it away to every bot watching. Flagless proves you know
            it with a zero-knowledge proof, keeps you pseudonymous, and turns your solves into a private skill
            credential.
          </p>
          <div className="cta-row">
            <button className="btn primary lg" disabled={demo.busy} onClick={startDemo}>
              {demo.busy ? (
                <>
                  <span className="spinner" /> Loading circuits…
                </>
              ) : (
                <>
                  <Icon name="flag" /> Play the demo
                </>
              )}
            </button>
            <a className="btn lg ghost" href="#testnet">
              <Icon name="chain" /> Use Midnight testnet
            </a>
          </div>
          <p className="dim small">The demo runs the real compiled contract in your browser. No wallet needed.</p>
          {demo.error && <p className="error">{demo.error}</p>}
        </div>
        <ProofFlow />
      </section>

      <section className="compare">
        <div className="compare-col bad">
          <h3>
            <Icon name="x" /> Any transparent chain
          </h3>
          <ol>
            <li>You submit <code>flag{'{…}'}</code> to the contract</li>
            <li>A bot reads it from the pending transactions</li>
            <li>It resubmits with a higher fee and takes your reward</li>
          </ol>
        </div>
        <div className="compare-col good">
          <h3>
            <Icon name="check" /> Flagless on Midnight
          </h3>
          <ol>
            <li>Your device proves you know the flag behind a public fingerprint</li>
            <li>The chain sees a proof and a one-time nullifier, never the flag</li>
            <li>A copied transaction can only ever credit you, once</li>
          </ol>
        </div>
      </section>

      <section className="features">
        {(
          [
            ['lock', 'Answers stay secret', 'Only H(id, flag) is on-chain. Flags are 256-bit random, so they cannot be guessed.'],
            ['ghost', 'Play as a pseudonym', 'Your score is tied to a key-derived pseudonym, or to nothing at all in ghost mode.'],
            ['badge', 'Private credentials', 'Prove "≥ 3 hard solves" to a recruiter without revealing who you are or which ones.'],
            ['shield', 'Verifiable privacy', 'Every transaction gets a receipt that checks its public data for your secrets.'],
          ] as [IconName, string, string][]
        ).map(([icon, title, body]) => (
          <div className="feature" key={title}>
            <span className="feature-icon">
              <Icon name={icon} size={20} />
            </span>
            <h3>{title}</h3>
            <p>{body}</p>
          </div>
        ))}
      </section>

      <section className="card network-card" id="testnet">
        <div>
          <h2>
            <Icon name="chain" /> Play on Midnight testnet
          </h2>
          <p className="dim">
            Real transactions through the Lace wallet on Midnight Preview. Lace generates the proofs, so your flag
            never leaves this device. You need tNIGHT from the faucet with DUST generation turned on.
          </p>
        </div>
        <div className="network-actions">
          <label className="field">
            <span>Event contract address</span>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Paste an address to join an event"
              spellCheck={false}
              className="mono"
            />
          </label>
          <div className="row">
            <button className="btn primary" disabled={net.busy || !address.trim()} onClick={() => startNetwork('join')}>
              Join event
            </button>
            <button className="btn" disabled={net.busy} onClick={() => startNetwork('deploy')}>
              <Icon name="plus" size={16} /> Host a new event
            </button>
          </div>
          {net.busy && <NetworkSteps />}
          {net.error && <p className="error start-error">{net.error}</p>}
        </div>
      </section>

      <footer className="landing-foot dim small">
        Flagless · Midnight Buildathon, Wave 3 ·{' '}
        <a href={REPO} target="_blank" rel="noreferrer">
          source
        </a>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------- app ---

const ROLE_COLORS: Record<string, string> = { Organizer: 'amber', Alice: 'violet', Bob: 'teal', You: 'violet' };

function Main({ session, onExit }: { session: Session; onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('challenges');
  const view = useObservable(session.view$, undefined);
  const me = useObservable(session.identity$, undefined);
  const lastTx = useObservable(session.lastTx$, null);
  const isOrganizer = !!me?.isOrganizer;
  const solved = me?.solves.length ?? 0;

  const tabs: [Tab, string, IconName, string?][] = [
    ['challenges', 'Challenges', 'flag', view ? `${solved}/${view.challenges.length}` : undefined],
    ['scoreboard', 'Scoreboard', 'trophy', view ? String(view.scoreboard.length) : undefined],
    ['skill', 'Credential', 'badge'],
    ['organizer', 'Organizer', isOrganizer ? 'plus' : 'lock'],
  ];

  return (
    <div className="app">
      <header className="topbar">
        <button className="logo-btn" onClick={onExit} title="Back to start">
          <Logo />
        </button>
        <div className="event-chip">
          <span className={`live-dot ${session.mode}`} aria-hidden="true" />
          <span>{session.mode === 'demo' ? 'Demo event' : 'Midnight Preview'}</span>
          {session.mode === 'demo' ? (
            <span className="mono dim addr">local ledger</span>
          ) : (
            <button
              className="mono dim addr"
              title={`Event contract: ${session.address}`}
              onClick={() => {
                navigator.clipboard?.writeText(session.address);
                toast('info', 'Event address copied');
              }}
            >
              {short(session.address, 6)} <Icon name="copy" size={12} />
            </button>
          )}
        </div>

        <div className="who">
          {session.identities && session.switchIdentity ? (
            <div className="playing-as">
              <span className="dim small">Playing as</span>
              <div className="role-switch" role="radiogroup" aria-label="Playing as">
                {session.identities.map((n) => (
                  <button
                    key={n}
                    role="radio"
                    aria-checked={me?.name === n}
                    className={`${me?.name === n ? 'on' : ''} ${ROLE_COLORS[n] ?? ''}`}
                    onClick={() => session.switchIdentity!(n)}
                  >
                    <span className="role-avatar">{n[0]}</span>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {me && (
            <span className="me-chip" title={`Your pseudonym: ${me.pseudonym}`}>
              <Identicon hex={me.pseudonym} size={22} />
              <span className="mono small">{short(me.pseudonym, 5)}</span>
            </span>
          )}
        </div>
      </header>

      <nav className="tabs" role="tablist">
        {tabs.map(([t, label, icon, badge]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            <Icon name={icon} size={16} />
            {label}
            {badge !== undefined && <span className="tab-badge">{badge}</span>}
          </button>
        ))}
      </nav>

      <div className="layout">
        <main>
          {!view || !me ? (
            <div className="empty">
              <span className="spinner" /> Loading contract state…
            </div>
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
