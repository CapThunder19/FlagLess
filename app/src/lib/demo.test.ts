import { describe, expect, it } from 'vitest';
import { firstValueFrom } from 'rxjs';
import { formatFlag, generateFlag, toHex, fromHex } from '@flagless/contract/flags';
import { DemoSession } from './demo';
import type { TxRecord } from './session';

/** Solve each demo puzzle exactly as a player would, from its public prompt. */
const solve = (title: string, prompt: string): string => {
  const body = prompt.split('\n\n')[1].trim();
  switch (title) {
    case 'Warm-up: Base64':
      return atob(body);
    case 'Mirror, mirror':
      return `flag{${body.split('').reverse().join('')}}`;
    case 'Single-byte XOR':
      return formatFlag(fromHex(body).map((b) => b ^ 0x5a));
    case 'Big number':
      return `flag{${BigInt(body).toString(16).padStart(64, '0')}}`;
    default:
      throw new Error(`unknown puzzle ${title}`);
  }
};

const allChecksPass = (tx: TxRecord | null) => {
  expect(tx).not.toBeNull();
  for (const c of tx!.checks) expect({ label: c.label, present: c.present }).toEqual({ label: c.label, present: c.expected });
};

describe('demo session end-to-end', () => {
  it('runs the full organizer → player → verifier flow with no leaks', async () => {
    const s = await DemoSession.start();
    let view = await firstValueFrom(s.view$);
    expect(view.challenges).toHaveLength(4);

    // Organizer identity is recognized; players are not.
    s.switchIdentity('Organizer');
    expect((await firstValueFrom(s.identity$)).isOrganizer).toBe(true);
    expect((await firstValueFrom(s.identity$)).organizerFlags).toHaveLength(4);
    s.switchIdentity('Alice');
    expect((await firstValueFrom(s.identity$)).isOrganizer).toBe(false);

    // Alice solves every puzzle from its prompt; one in ghost mode.
    for (const c of view.challenges) {
      await s.claim(c.id, solve(c.title, c.prompt), c.id !== 3n);
      allChecksPass(await firstValueFrom(s.lastTx$));
    }
    view = await firstValueFrom(s.view$);
    expect(view.totalSolves).toBe(4n);
    const alice = await firstValueFrom(s.identity$);
    expect(view.scoreboard).toEqual([{ pseudonym: alice.pseudonym, points: 900n }]); // 100 + 300 + 500, #3 was ghost

    // Wrong flag and double claim are rejected.
    await expect(s.claim(1n, formatFlag(generateFlag()), true)).rejects.toThrow(/Already claimed|Wrong flag/);
    s.switchIdentity('Bob');
    await expect(s.claim(2n, formatFlag(generateFlag()), true)).rejects.toThrow(/Wrong flag/);

    // Bob (verifier) issues a request; Bob cannot answer it himself.
    const request = toHex(generateFlag());
    await expect(s.proveHardSkill(request)).rejects.toThrow(/3 hard solves/);

    // Alice answers it privately.
    s.switchIdentity('Alice');
    await s.proveHardSkill(request);
    allChecksPass(await firstValueFrom(s.lastTx$));
    view = await firstValueFrom(s.view$);
    expect(view.attestations.get(request)).toBe(1n);
    await expect(s.proveHardSkill(request)).rejects.toThrow(/Already attested/);
  });

  it('only the organizer can post challenges', async () => {
    const s = await DemoSession.start();
    s.switchIdentity('Alice');
    await expect(s.createChallenge({ title: 't', prompt: 'p', points: 1n, hard: false })).rejects.toThrow(/Not the organizer/);
    s.switchIdentity('Organizer');
    const r = await s.createChallenge({ title: 'New one', prompt: 'p', points: 50n, hard: false });
    expect(r.id).toBe(5n);
    expect(r.flag).toMatch(/^flag\{[0-9a-f]{64}\}$/);
    allChecksPass(await firstValueFrom(s.lastTx$));
  });
});
