import { useEffect, useState } from 'react';
import type { Session, TxRecord } from './lib/session';
import { useAction, useCopy, useObservable, short } from './hooks';
import { Challenges } from './components/Challenges';
import { Scoreboard } from './components/Scoreboard';
import { SkillProof } from './components/SkillProof';
import { Organizer } from './components/Organizer';
import { Console } from './components/ChainInspector';
import { Logo } from './components/Logo';
import { Identicon } from './components/Identicon';
import { NetworkSteps } from './components/NetworkSteps';
import { Term } from './components/Term';
import { vault } from './lib/vault';

type Tab = 'challenges' | 'scoreboard' | 'credential' | 'organizer';
const TABS: Tab[] = ['challenges', 'scoreboard', 'credential', 'organizer'];
const REPO = 'https://github.com/CapThunder19/FlagLess';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  return (
    <div className="crt">
      {session ? <Main session={session} onExit={() => setSession(null)} /> : <Landing onStart={setSession} />}
    </div>
  );
}

// ------------------------------------------------------------------ landing ---

const HERO_LINES: [string, string][] = [
  ['cmd', '$ flagless capture --challenge 02'],
  ['dim', '  reading flag from local input ......... ok'],
  ['dim', '  generating zero-knowledge proof ....... ok'],
  ['dim', '  publishing to midnight ................ ok'],
  ['out', '  on-chain   proof ✓   nullifier 7c1e9a…'],
  ['out', '  flag       ████████████████  never sent'],
  ['ok', '[CAPTURED] +300pt · no secrets leaked'],
  ['bad', '$ bot --front-run   → nothing to copy'],
];

function Landing({ onStart }: { onStart: (s: Session) => void }) {
  const [address, setAddress] = useState(vault.lastEvent() || import.meta.env.VITE_DEFAULT_CONTRACT || '');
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
      if (mode === 'join' && !/^[0-9a-fA-F]{64,}$/.test(addr)) throw new Error('paste a contract address (hex)');
      onStart(mode === 'deploy' ? await NetworkSession.deploy() : await NetworkSession.join(addr));
    });

  return (
    <div className="landing">
      <nav className="topline">
        <Logo />
        <span className="dim hide-sm">zk capture-the-flag · midnight</span>
        <a className="tlink" href={REPO} target="_blank" rel="noreferrer">
          [source]
        </a>
      </nav>

      <section className="hero">
        <div className="hero-copy">
          <h1>
            capture the flag.
            <br />
            <span className="ok glow">reveal nothing.</span>
          </h1>
          <p className="hero-sub">
            On a public chain, submitting an answer hands it to every bot watching. Flagless proves you know it, with
            zero knowledge.
          </p>
          <div className="cta">
            <button className="tbtn primary big" disabled={demo.busy} onClick={startDemo}>
              {demo.busy ? 'loading circuits…' : '▶ play the demo'}
            </button>
            <a className="tbtn big" href="#testnet">
              connect lace →
            </a>
          </div>
          <p className="dim tiny">demo runs the real compiled contract in your browser · no wallet</p>
          {demo.error && <p className="terr">✗ {demo.error}</p>}
        </div>

        <Term title="flagless@midnight: ~" className="hero-term">
          {HERO_LINES.map(([kind, text], i) => (
            <p key={i} className={`tl ${kind}`} style={{ animationDelay: `${0.25 + i * 0.45}s` }}>
              {text}
            </p>
          ))}
          <p className="tl cmd" style={{ animationDelay: `${0.25 + HERO_LINES.length * 0.45}s` }}>
            $ <span className="cursor" />
          </p>
        </Term>
      </section>

      <section className="trio">
        <div>
          <p className="trio-h bad">01 · the attack</p>
          <p>Your answer sits in the mempool. A bot copies it, pays more gas, takes the prize.</p>
        </div>
        <div>
          <p className="trio-h ok">02 · the fix</p>
          <p>Only H(id, flag) is on-chain. You publish a proof bound to your key, never the flag.</p>
        </div>
        <div>
          <p className="trio-h warn">03 · the bonus</p>
          <p>Prove "≥ 3 hard solves" to a recruiter. Your identity and score stay hidden.</p>
        </div>
      </section>

      <div id="testnet">
        <Term title="midnight preview · lace wallet" right={<span className="dim">testnet</span>}>
          <p className="dim">needs tNIGHT from the faucet with DUST generation on. Lace generates the proofs.</p>
          <label className="prompt-line" htmlFor="addr">
            <span className="prompt-sign">$</span> join --event
          </label>
          <div className="input-row">
            <input
              id="addr"
              className="tinput"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="contract address"
              spellCheck={false}
              autoComplete="off"
            />
            <button className="tbtn" disabled={net.busy || !address.trim()} onClick={() => startNetwork('join')}>
              join
            </button>
          </div>
          <p className="or dim">— or —</p>
          <button className="tbtn primary" disabled={net.busy} onClick={() => startNetwork('deploy')}>
            ▶ host a new event
          </button>
          {net.busy && <NetworkSteps />}
          {net.error && <p className="terr start-error">✗ {net.error}</p>}
        </Term>
      </div>

      <footer className="foot dim tiny">flagless · midnight buildathon wave 3 · apache-2.0</footer>
    </div>
  );
}

// ---------------------------------------------------------------------- app ---

function Main({ session, onExit }: { session: Session; onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('challenges');
  const [history, setHistory] = useState<TxRecord[]>([]);
  const [copied, copy] = useCopy();
  const view = useObservable(session.view$, undefined);
  const me = useObservable(session.identity$, undefined);
  const isOrganizer = !!me?.isOrganizer;

  useEffect(() => {
    const sub = session.lastTx$.subscribe((t) => t && setHistory((h) => [...h, t]));
    return () => sub.unsubscribe();
  }, [session]);

  // 1-4 switch tabs (outside text inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < TABS.length) setTab(TABS[i]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <header className="topline">
        <button className="logo-btn" onClick={onExit} title="Back to start">
          <Logo />
        </button>
        <span className="status">
          <span className={`led ${session.mode}`} />
          {session.mode === 'demo' ? (
            <span>demo · local ledger</span>
          ) : (
            <button className="tlink" onClick={() => copy('addr', session.address)} title={session.address}>
              preview · {short(session.address, 6)} {copied === 'addr' ? '[copied]' : '[copy]'}
            </button>
          )}
        </span>
        <span className="who">
          {session.identities && session.switchIdentity && (
            <span className="seg" role="radiogroup" aria-label="Playing as">
              {session.identities.map((n) => (
                <button
                  key={n}
                  role="radio"
                  aria-checked={me?.name === n}
                  className={me?.name === n ? 'on' : ''}
                  onClick={() => session.switchIdentity!(n)}
                >
                  {n.toLowerCase()}
                </button>
              ))}
            </span>
          )}
          {me && (
            <span className="me-chip" title={`your pseudonym: ${me.pseudonym}`}>
              <Identicon hex={me.pseudonym} size={18} />
              {short(me.pseudonym, 4)}
            </span>
          )}
        </span>
      </header>

      <nav className="tabs" role="tablist">
        {TABS.map((t, i) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            <span className="dim">{i + 1}:</span>
            {t}
            {t === 'organizer' && !isOrganizer && <span className="dim"> (ro)</span>}
          </button>
        ))}
        <span className="tabs-hint dim hide-sm">press 1–4</span>
      </nav>

      <main className="main">
        {!view || !me ? (
          <p className="dim">
            loading contract state… <span className="cursor" />
          </p>
        ) : tab === 'challenges' ? (
          <Challenges session={session} view={view} me={me} />
        ) : tab === 'scoreboard' ? (
          <Scoreboard view={view} me={me} />
        ) : tab === 'credential' ? (
          <SkillProof session={session} view={view} me={me} />
        ) : (
          <Organizer session={session} view={view} me={me} isOrganizer={isOrganizer} />
        )}
      </main>

      <Console history={history} mode={session.mode} />
    </div>
  );
}
