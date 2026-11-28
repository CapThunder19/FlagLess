import type { Observable } from 'rxjs';
import type { FlaglessView } from '@flagless/contract/view';
import { takeWalletError } from './progress';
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

/**
 * Turn anything thrown by Compact, midnight-js or the wallet into a readable
 * message. Shapes seen in practice (see midnight-examples battleship/ui errors.ts):
 *  - Compact asserts: "failed assert: Wrong flag"
 *  - DApp Connector errors: plain objects { type: "DAppConnectorAPIError", code, reason }
 *  - Wallet (Effect) failures from balanceUnsealedTransaction: FiberFailure with an
 *    empty message; the reason is in cause.failure (e.g. Wallet.InsufficientFunds)
 *  - midnight-js errors wrapping any of the above in `cause`
 */
const dig = (err: unknown, depth: number): string | null => {
  if (depth > 6 || err == null) return null;
  if (typeof err === 'string') return err.length > 0 ? err : null;
  if (typeof err !== 'object') return String(err);
  const e = err as {
    type?: unknown; code?: unknown; reason?: unknown; message?: unknown;
    _tag?: unknown; failure?: unknown; defect?: unknown; cause?: unknown;
  };
  if (e.type === 'DAppConnectorAPIError' && typeof e.reason === 'string') {
    return withHint(typeof e.code === 'string' ? `${e.reason} (${e.code})` : e.reason);
  }
  const inner = dig(e.failure, depth + 1) ?? dig(e.defect, depth + 1);
  if (inner) return inner;
  if (typeof e.message === 'string' && e.message.length > 0) {
    const tag = typeof e._tag === 'string' ? `${e._tag}: ` : '';
    return withHint(tag + e.message);
  }
  return dig(e.cause, depth + 1);
};

const withHint = (m: string): string =>
  /InsufficientFunds|could not balance dust/i.test(m)
    ? `${m} — the wallet needs more DUST for fees. Wait a few minutes for DUST to accrue, then retry.`
    : /wallet is locked|unlock the wallet/i.test(m)
      ? `${m}\n→ Click the Lace icon in Chrome's toolbar, enter your password, then try again.`
      : m;

export const errorMessage = (e: unknown): string => {
  console.error('[flagless]', e);
  const top = dig(e, 0) ?? 'Unknown error';
  const assert = top.match(/failed assert(?:ion)?:?\s*(.*)$/i);
  if (assert) return assert[1];
  // midnight-js puts its own summary on top and the provider's failure in `cause`.
  const cause = (e as { cause?: unknown })?.cause !== undefined ? dig((e as { cause?: unknown }).cause, 0) : null;
  const wallet = takeWalletError();
  if (wallet) return `${withHint(wallet)}\n\n(${top})`;
  return cause && cause !== top ? `${top}\n\nCause: ${cause}` : top;
};
