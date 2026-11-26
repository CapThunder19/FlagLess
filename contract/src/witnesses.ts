import type { WitnessContext } from '@midnight-ntwrk/compact-runtime';
import type { Ledger } from './managed/flagless/contract/index.js';

/** A solve the player remembers locally so they can later build skill proofs. */
export type SolveNote = {
  challengeId: bigint;
  hard: boolean;
  leaf: Uint8Array;
};

/** Everything here stays on the player's machine. */
export type FlaglessPrivateState = {
  secretKey: Uint8Array;
  /** Flag the player is currently trying to claim (set right before `claim`). */
  pendingFlag?: Uint8Array;
  /** Hard solves selected for the next `proveHardSkill` call (exactly 3). */
  skillSelection?: SolveNote[];
  solves: SolveNote[];
};

export const createPrivateState = (secretKey: Uint8Array): FlaglessPrivateState => ({
  secretKey,
  solves: [],
});

type Ctx = WitnessContext<Ledger, FlaglessPrivateState>;

const ZERO32 = new Uint8Array(32);

export const witnesses = {
  localSecretKey: ({ privateState }: Ctx): [FlaglessPrivateState, Uint8Array] => [
    privateState,
    privateState.secretKey,
  ],

  flagGuess: ({ privateState }: Ctx): [FlaglessPrivateState, Uint8Array] => [
    privateState,
    privateState.pendingFlag ?? ZERO32,
  ],

  solveChallengeId: ({ privateState }: Ctx, index: bigint): [FlaglessPrivateState, bigint] => {
    const note = privateState.skillSelection?.[Number(index)];
    if (!note) throw new Error(`No solve selected at index ${index}`);
    return [privateState, note.challengeId];
  },

  solvePath: ({ privateState, ledger }: Ctx, index: bigint) => {
    const note = privateState.skillSelection?.[Number(index)];
    if (!note) throw new Error(`No solve selected at index ${index}`);
    const path = ledger.solveRecords.findPathForLeaf(note.leaf);
    if (!path) throw new Error('Solve record not found on-chain');
    return [privateState, path] as [FlaglessPrivateState, typeof path];
  },
};
