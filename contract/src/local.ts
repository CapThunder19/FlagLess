import {
  type CircuitContext,
  type ChargedState,
  type MerkleTreePath,
  type WitnessContext,
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
} from '@midnight-ntwrk/compact-runtime';
import { Contract, type Ledger, ledger, pureCircuits } from './managed/flagless/contract/index.js';
import { createPrivateState, type FlaglessPrivateState, type SolveNote, witnesses } from './witnesses.js';
import { generateSecretKey, toHex } from './flags.js';

const COIN_PK = '00'.repeat(32);

type Ctx = WitnessContext<Ledger, FlaglessPrivateState>;
type Path = MerkleTreePath<Uint8Array>;

export type ChallengeInput = {
  id: bigint;
  title: string;
  prompt: string;
  flag: Uint8Array;
  points: bigint;
  hard: boolean;
};

/**
 * Runs the real compiled Flagless circuits locally against an in-memory ledger
 * (no proofs, no network). Used by the test suite and by the web app's demo mode.
 *
 * With `adversarial: true`, witnesses forge Merkle paths instead of refusing when
 * asked for a solve record that does not exist — so tests exercise the
 * contract's own checks rather than the honest client's.
 */
export class LocalFlagless {
  readonly address = dummyContractAddress();
  state!: ChargedState;
  readonly organizer: LocalPlayer;
  /** Public data of the last transaction (what would be posted on-chain). */
  lastPublicTranscript = '';
  /** Optional hook to hand the circuit an arbitrary path (adversarial tests). */
  pathOverride?: (index: number, ledger: Ledger) => Path;

  readonly contract: Contract<FlaglessPrivateState>;

  private constructor(readonly adversarial: boolean, organizerKey?: Uint8Array) {
    this.contract = new Contract<FlaglessPrivateState>({
      ...witnesses,
      solvePath: (ctx: Ctx, index: bigint) => {
        const i = Number(index);
        if (this.pathOverride) return [ctx.privateState, this.pathOverride(i, ctx.ledger)];
        try {
          return witnesses.solvePath(ctx, index);
        } catch (e) {
          if (!this.adversarial) throw e;
          const note = ctx.privateState.skillSelection![i];
          return [ctx.privateState, forgePath(ctx.ledger, note.leaf)];
        }
      },
    });
    this.organizer = new LocalPlayer(this, 'organizer', organizerKey);
  }

  static async deploy(opts: { adversarial?: boolean; organizerKey?: Uint8Array } = {}): Promise<LocalFlagless> {
    const sim = new LocalFlagless(opts.adversarial ?? false, opts.organizerKey);
    const { currentContractState } = await sim.contract.initialState(
      createConstructorContext(sim.organizer.privateState, COIN_PK),
    );
    sim.state = currentContractState.data;
    return sim;
  }

  ledger(): Ledger {
    return ledger(this.state);
  }

  newPlayer(name: string, secretKey?: Uint8Array): LocalPlayer {
    return new LocalPlayer(this, name, secretKey);
  }
}

/** A syntactically valid path for `leaf` that does not lead to any real root. */
const forgePath = (l: Ledger, leaf: Uint8Array): Path => {
  const template = l.solveRecords.pathForLeaf(0n, leaf);
  return { ...template, leaf };
};

/** Serialize public proof data (inputs, outputs, public transcript) as hex text. */
const publicDataOf = (ctx: CircuitContext<FlaglessPrivateState>): string =>
  JSON.stringify(
    ctx.callProofDataTrace.map((p) => ({ input: p.input, output: p.output, publicTranscript: p.publicTranscript })),
    (_k, v) => (typeof v === 'bigint' ? v.toString(16) : v instanceof Uint8Array ? toHex(v) : v),
  ).toLowerCase();

export class LocalPlayer {
  privateState: FlaglessPrivateState;

  constructor(
    private readonly sim: LocalFlagless,
    readonly name: string,
    secretKey?: Uint8Array,
  ) {
    this.privateState = createPrivateState(secretKey ?? generateSecretKey());
  }

  get pseudonym(): Uint8Array {
    return pureCircuits.playerPseudonym(this.privateState.secretKey);
  }

  get solves(): SolveNote[] {
    return this.privateState.solves;
  }

  private context(circuitId: string): CircuitContext<FlaglessPrivateState> {
    return createCircuitContext({
      circuitId,
      contractAddress: this.sim.address,
      coinPublicKeyOrZswapState: COIN_PK,
      contractState: this.sim.state,
      privateState: this.privateState,
    });
  }

  private commit(ctx: CircuitContext<FlaglessPrivateState>): void {
    this.sim.state = ctx.callContext.currentQueryContext.state;
    this.privateState = ctx.callContext.currentPrivateState ?? this.privateState;
    this.sim.lastPublicTranscript = publicDataOf(ctx);
  }

  async createChallenge(c: ChallengeInput): Promise<void> {
    const fingerprint = pureCircuits.flagFingerprint(c.id, c.flag);
    const r = await this.sim.contract.impureCircuits.createChallenge(
      this.context('createChallenge'), c.id, c.title, c.prompt, fingerprint, c.points, c.hard);
    this.commit(r.context);
  }

  async closeChallenge(id: bigint): Promise<void> {
    const r = await this.sim.contract.impureCircuits.closeChallenge(this.context('closeChallenge'), id);
    this.commit(r.context);
  }

  async claim(id: bigint, flag: Uint8Array, showOnBoard = true): Promise<void> {
    this.privateState = { ...this.privateState, pendingFlag: flag };
    try {
      const r = await this.sim.contract.impureCircuits.claim(this.context('claim'), id, showOnBoard);
      this.commit(r.context);
      const hard = this.sim.ledger().challenges.lookup(id).hard;
      const leaf = pureCircuits.solveLeaf(this.privateState.secretKey, id, hard);
      this.privateState = {
        ...this.privateState,
        solves: [...this.privateState.solves, { challengeId: id, hard, leaf }],
      };
    } finally {
      this.privateState = { ...this.privateState, pendingFlag: undefined };
    }
  }

  /**
   * Prove 3 hard solves. With `selection`, the player *claims* those challenge
   * ids are hard solves of theirs — whether or not that is true.
   */
  async proveHardSkill(request: Uint8Array, selection?: bigint[]): Promise<void> {
    const ids = selection ?? this.privateState.solves.filter((s) => s.hard).slice(0, 3).map((s) => s.challengeId);
    if (ids.length < 3) throw new Error('You need at least 3 hard solves');
    const notes = ids.map((challengeId) => ({
      challengeId,
      hard: true,
      leaf: pureCircuits.solveLeaf(this.privateState.secretKey, challengeId, true),
    }));
    this.privateState = { ...this.privateState, skillSelection: notes };
    try {
      const r = await this.sim.contract.impureCircuits.proveHardSkill(this.context('proveHardSkill'), request);
      this.commit(r.context);
    } finally {
      this.privateState = { ...this.privateState, skillSelection: undefined };
    }
  }
}
