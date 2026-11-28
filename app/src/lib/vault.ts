import type { SolveNote } from '@flagless/contract/witnesses';
import { fromHex, generateSecretKey, toHex } from '@flagless/contract/flags';

/**
 * Everything private that must survive a page reload, kept only in this
 * browser's localStorage. Losing it means losing the ability to prove past
 * solves — so the UI offers an export.
 */
const K = {
  secret: 'flagless:secret-key',
  solves: (addr: string) => `flagless:solves:${addr.toLowerCase()}`,
  flags: (addr: string) => `flagless:organizer-flags:${addr.toLowerCase()}`,
  lastEvent: 'flagless:last-event',
};

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: state lives for this session only */
  }
};

export const vault = {
  /** The last event deployed or joined on this device, to prefill the join box. */
  lastEvent(): string {
    return read(K.lastEvent) ?? '';
  },

  saveLastEvent(addr: string): void {
    write(K.lastEvent, addr);
  },

  secretKey(): Uint8Array {
    const stored = read(K.secret);
    if (stored && /^[0-9a-f]{64}$/.test(stored)) return fromHex(stored);
    const sk = generateSecretKey();
    write(K.secret, toHex(sk));
    return sk;
  },

  solves(addr: string): SolveNote[] {
    try {
      const raw = JSON.parse(read(K.solves(addr)) ?? '[]') as { id: string; hard: boolean; leaf: string }[];
      return raw.map((s) => ({ challengeId: BigInt(s.id), hard: s.hard, leaf: fromHex(s.leaf) }));
    } catch {
      return [];
    }
  },

  saveSolves(addr: string, solves: SolveNote[]): void {
    write(
      K.solves(addr),
      JSON.stringify(solves.map((s) => ({ id: s.challengeId.toString(), hard: s.hard, leaf: toHex(s.leaf) }))),
    );
  },

  organizerFlags(addr: string): { id: bigint; flag: string }[] {
    try {
      const raw = JSON.parse(read(K.flags(addr)) ?? '[]') as { id: string; flag: string }[];
      return raw.map((f) => ({ id: BigInt(f.id), flag: f.flag }));
    } catch {
      return [];
    }
  },

  saveOrganizerFlags(addr: string, flags: { id: bigint; flag: string }[]): void {
    write(K.flags(addr), JSON.stringify(flags.map((f) => ({ id: f.id.toString(), flag: f.flag }))));
  },
};
