import { BehaviorSubject, map, type Observable } from 'rxjs';
import { LocalFlagless, type LocalPlayer } from '@flagless/contract/local';
import { deriveView, type FlaglessView } from '@flagless/contract/view';
import { formatFlag, generateFlag, parseFlag, toHex, fromHex } from '@flagless/contract/flags';
import { pureCircuits } from '@flagless/contract/generated';
import type { IdentityInfo, NewChallenge, PrivacyCheck, Session, TxRecord } from './session';
import { DEMO_CHALLENGES } from './demo-challenges';

const seen = (hay: string, bytes: Uint8Array) => hay.includes(toHex(bytes).slice(0, 32));

/**
 * Demo mode: the real compiled Flagless circuits run in the browser against an
 * in-memory ledger. No wallet, no proofs, no network — but the exact same
 * contract logic, and you can inspect what each transaction would publish.
 */
export class DemoSession implements Session {
  readonly mode = 'demo' as const;
  readonly address: string;
  readonly identities = ['Organizer', 'Alice', 'Bob'];

  private readonly players: Record<string, LocalPlayer>;
  private readonly orgFlags: { id: bigint; flag: string }[] = [];
  private readonly active = new BehaviorSubject('Alice');
  private readonly tick = new BehaviorSubject(0);
  private readonly last = new BehaviorSubject<TxRecord | null>(null);

  readonly view$: Observable<FlaglessView>;
  readonly identity$: Observable<IdentityInfo>;
  readonly lastTx$ = this.last.asObservable();

  private constructor(private readonly sim: LocalFlagless) {
    this.address = sim.address;
    this.players = {
      Organizer: sim.organizer,
      Alice: sim.newPlayer('Alice'),
      Bob: sim.newPlayer('Bob'),
    };
    this.view$ = this.tick.pipe(map(() => deriveView(this.sim.ledger())));
    this.identity$ = this.tick.pipe(map(() => this.identityInfo()));
    this.active.subscribe(() => this.tick.next(this.tick.value + 1));
  }

  static async start(): Promise<DemoSession> {
    const s = new DemoSession(await LocalFlagless.deploy());
    for (const c of DEMO_CHALLENGES) {
      const flag = generateFlag();
      await s.createChallenge({ ...c, prompt: c.prompt(flag) }, flag, 'Organizer');
    }
    s.last.next(null);
    return s;
  }

  switchIdentity(name: string): void {
    this.active.next(name);
  }

  private get me(): LocalPlayer {
    return this.players[this.active.value];
  }

  private identityInfo(): IdentityInfo {
    const p = this.me;
    return {
      name: this.active.value,
      pseudonym: toHex(p.pseudonym),
      isOrganizer: toHex(pureCircuits.organizerKey(p.privateState.secretKey)) === toHex(this.sim.ledger().organizer),
      solves: p.solves,
      organizerFlags: this.active.value === 'Organizer' ? this.orgFlags : [],
    };
  }

  private record(circuit: string, checks: PrivacyCheck[]): void {
    this.last.next({ circuit, at: new Date(), publicData: this.sim.lastPublicTranscript, checks });
    this.tick.next(this.tick.value + 1);
  }

  async createChallenge(c: NewChallenge, flag = generateFlag(), as?: string): Promise<{ id: bigint; flag: string }> {
    const who = as ? this.players[as] : this.me;
    const view = deriveView(this.sim.ledger());
    const id = view.challenges.reduce((m, ch) => (ch.id > m ? ch.id : m), 0n) + 1n;
    await who.createChallenge({ id, flag, ...c });
    const formatted = formatFlag(flag);
    this.orgFlags.push({ id, flag: formatted });
    const tx = this.sim.lastPublicTranscript;
    this.record('createChallenge', [{ label: 'Flag', present: seen(tx, flag), expected: false }]);
    return { id, flag: formatted };
  }

  async closeChallenge(id: bigint): Promise<void> {
    await this.me.closeChallenge(id);
    this.record('closeChallenge', []);
  }

  async claim(id: bigint, flagText: string, showOnBoard: boolean): Promise<void> {
    const flag = parseFlag(flagText);
    const p = this.me;
    await p.claim(id, flag, showOnBoard);
    const tx = this.sim.lastPublicTranscript;
    this.record('claim', [
      { label: 'Flag', present: seen(tx, flag), expected: false },
      { label: 'Secret key', present: seen(tx, p.privateState.secretKey), expected: false },
      { label: 'Pseudonym', present: seen(tx, p.pseudonym), expected: showOnBoard },
    ]);
  }

  async proveHardSkill(requestHex: string): Promise<void> {
    const p = this.me;
    await p.proveHardSkill(fromHex(requestHex));
    const tx = this.sim.lastPublicTranscript;
    this.record('proveHardSkill', [
      { label: 'Pseudonym', present: seen(tx, p.pseudonym), expected: false },
      { label: 'Secret key', present: seen(tx, p.privateState.secretKey), expected: false },
      { label: 'Which challenges', present: p.solves.some((s) => seen(tx, s.leaf)), expected: false },
    ]);
  }
}
