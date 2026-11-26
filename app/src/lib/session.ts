import type { Observable } from 'rxjs';
import type { FlaglessView } from '@flagless/contract/view';
import type { SolveNote } from '@flagless/contract/witnesses';

export type Mode = 'demo' | 'network';

export type IdentityInfo = {
  name: string;
  pseudonym: string;
  /** organizerKey(secretKey) matches the contract's organizer. */
  isOrganizer: boolean;
  solves: SolveNote[];
  /** Flags this identity created as organizer (kept only on this device). */
  organizerFlags: { id: bigint; flag: string }[];
};

export type PrivacyCheck = { label: string; present: boolean; expected: boolean };

/** What the last transaction exposed publicly. */
export type TxRecord = {
  circuit: string;
  at: Date;
  txId?: string;
  /** Raw public inputs/outputs/transcript (demo mode only). */
  publicData?: string;
  checks: PrivacyCheck[];
};

export type NewChallenge = { title: string; prompt: string; points: bigint; hard: boolean };

export interface Session {
  readonly mode: Mode;
  readonly address: string;
  readonly view$: Observable<FlaglessView>;
  readonly identity$: Observable<IdentityInfo>;
  readonly lastTx$: Observable<TxRecord | null>;

  createChallenge(c: NewChallenge, flag?: Uint8Array): Promise<{ id: bigint; flag: string }>;
  closeChallenge(id: bigint): Promise<void>;
  claim(id: bigint, flagText: string, showOnBoard: boolean): Promise<void>;
  proveHardSkill(requestHex: string): Promise<void>;

  /** Demo mode lets one browser play every role. */
  readonly identities?: string[];
  switchIdentity?(name: string): void;
}

export const errorMessage = (e: unknown): string => {
  const raw = e instanceof Error ? e.message : String(e);
  // Compact assertion failures look like "failed assert: Wrong flag"
  const m = raw.match(/failed assert(?:ion)?:?\s*(.*)$/i);
  return m ? m[1] : raw;
};
