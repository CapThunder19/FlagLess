import { describe, expect, it, beforeEach } from 'vitest';
import { LocalFlagless as FlaglessSimulator, type LocalPlayer as Player } from '../local.js';
import { generateFlag, toHex, formatFlag, parseFlag } from '../flags.js';
import { pureCircuits } from '../managed/flagless/contract/index.js';

const eq = (a: Uint8Array, b: Uint8Array) => toHex(a) === toHex(b);

describe('Flagless contract', () => {
  let sim: FlaglessSimulator;
  let org: Player;
  let alice: Player;
  let bob: Player;
  const flags = new Map<bigint, Uint8Array>();

  beforeEach(async () => {
    sim = await FlaglessSimulator.deploy({ adversarial: true });
    org = sim.organizer;
    alice = sim.newPlayer('alice');
    bob = sim.newPlayer('bob');
    flags.clear();
    // 1: easy, 2-4: hard
    for (const [id, pts, hard] of [[1n, 100n, false], [2n, 300n, true], [3n, 300n, true], [4n, 500n, true]] as const) {
      const f = generateFlag();
      flags.set(id, f);
      await org.createChallenge({ id, title: `Challenge ${id}`, prompt: "Find the flag", flag: f, points: pts, hard });
    }
  });

  describe('setup', () => {
    it('records the deployer as organizer', () => {
      expect(eq(sim.ledger().organizer, pureCircuits.organizerKey(org.privateState.secretKey))).toBe(true);
      expect(sim.ledger().challenges.size()).toBe(4n);
    });

    it('stores public challenge metadata on-chain', () => {
      const c = sim.ledger().challenges.lookup(2n);
      expect(c.title).toBe('Challenge 2');
      expect(c.prompt).toBe('Find the flag');
      expect(c.hard).toBe(true);
      expect(c.open).toBe(true);
    });

    it('rejects challenge creation by non-organizers', async () => {
      await expect(alice.createChallenge({ id: 9n, title: 't', prompt: 'p', flag: generateFlag(), points: 1n, hard: false })).rejects.toThrow(/Not the organizer/);
    });

    it('rejects duplicate challenge ids', async () => {
      await expect(org.createChallenge({ id: 1n, title: 't', prompt: 'p', flag: generateFlag(), points: 1n, hard: false })).rejects.toThrow(/already exists/);
    });
  });

  describe('claiming', () => {
    it('awards points for the correct flag', async () => {
      await alice.claim(2n, flags.get(2n)!);
      const l = sim.ledger();
      expect(l.scores.lookup(alice.pseudonym)).toBe(300n);
      expect(l.totalSolves).toBe(1n);
      expect(l.usedNullifiers.size()).toBe(1n);
    });

    it('accumulates score across challenges', async () => {
      await alice.claim(1n, flags.get(1n)!);
      await alice.claim(4n, flags.get(4n)!);
      expect(sim.ledger().scores.lookup(alice.pseudonym)).toBe(600n);
    });

    it('rejects a wrong flag', async () => {
      await expect(alice.claim(2n, generateFlag())).rejects.toThrow(/Wrong flag/);
      expect(sim.ledger().totalSolves).toBe(0n);
    });

    it("rejects one challenge's flag used on another challenge", async () => {
      await expect(alice.claim(3n, flags.get(2n)!)).rejects.toThrow(/Wrong flag/);
    });

    it('rejects a second claim by the same player', async () => {
      await alice.claim(2n, flags.get(2n)!);
      await expect(alice.claim(2n, flags.get(2n)!)).rejects.toThrow(/Already claimed/);
      expect(sim.ledger().scores.lookup(alice.pseudonym)).toBe(300n);
    });

    it('lets different players solve the same challenge independently', async () => {
      await alice.claim(2n, flags.get(2n)!);
      await bob.claim(2n, flags.get(2n)!);
      const l = sim.ledger();
      expect(l.scores.size()).toBe(2n);
      expect(l.totalSolves).toBe(2n);
    });

    it('rejects unknown challenges', async () => {
      await expect(alice.claim(77n, generateFlag())).rejects.toThrow(/Unknown challenge/);
    });

    it('rejects claims after the organizer closes a challenge', async () => {
      await org.closeChallenge(2n);
      await expect(alice.claim(2n, flags.get(2n)!)).rejects.toThrow(/closed/);
    });

    it('only the organizer can close a challenge', async () => {
      await expect(alice.closeChallenge(2n)).rejects.toThrow(/Not the organizer/);
    });

    it('ghost mode counts the solve but keeps the player off the scoreboard', async () => {
      await alice.claim(2n, flags.get(2n)!, false);
      const l = sim.ledger();
      expect(l.totalSolves).toBe(1n);
      expect(l.scores.member(alice.pseudonym)).toBe(false);
      expect(l.scores.size()).toBe(0n);
    });
  });

  describe('privacy', () => {
    // Compare on a 16-byte prefix so trailing-zero trimming in encodings can't hide a match.
    const seen = (haystack: string, bytes: Uint8Array) => haystack.includes(toHex(bytes).slice(0, 32));

    it('the claim transaction contains neither the flag nor the secret key', async () => {
      const flag = flags.get(2n)!;
      await alice.claim(2n, flag);
      const tx = sim.lastPublicTranscript;
      // Sanity: public values (the nullifier we just published) ARE visible in the tx data…
      const [nul] = [...sim.ledger().usedNullifiers];
      expect(seen(tx, nul)).toBe(true);
      // …but the flag and the player's secret key are not.
      expect(seen(tx, flag)).toBe(false);
      expect(seen(tx, alice.privateState.secretKey)).toBe(false);
    });

    it('a ghost-mode claim does not publish the pseudonym', async () => {
      await alice.claim(2n, flags.get(2n)!, false);
      expect(seen(sim.lastPublicTranscript, alice.pseudonym)).toBe(false);
    });

    it('a skill proof publishes neither pseudonym, secret key, nor solve leaves', async () => {
      for (const id of [2n, 3n, 4n]) await alice.claim(id, flags.get(id)!, true);
      await alice.proveHardSkill(generateFlag());
      const tx = sim.lastPublicTranscript;
      expect(seen(tx, alice.pseudonym)).toBe(false);
      expect(seen(tx, alice.privateState.secretKey)).toBe(false);
      for (const s of alice.privateState.solves) expect(seen(tx, s.leaf)).toBe(false);
    });

    it('a public claim does publish the pseudonym (scoreboard opt-in)', async () => {
      await alice.claim(2n, flags.get(2n)!, true);
      expect(seen(sim.lastPublicTranscript, alice.pseudonym)).toBe(true);
    });

    it('claim nullifiers do not reveal the pseudonym', async () => {
      await alice.claim(2n, flags.get(2n)!, false);
      const [nul] = [...sim.ledger().usedNullifiers];
      expect(eq(nul, alice.pseudonym)).toBe(false);
    });
  });

  describe('hard-skill proof (selective disclosure)', () => {
    const request = () => generateFlag(); // random 32-byte verifier request id

    const solveAllHard = async (p: Player) => {
      for (const id of [2n, 3n, 4n]) await p.claim(id, flags.get(id)!, false);
    };

    it('attests a player with 3 hard solves without revealing who', async () => {
      await solveAllHard(alice);
      const req = request();
      const before = sim.ledger().scores.size();
      await alice.proveHardSkill(req);
      const l = sim.ledger();
      expect(l.skillAttestations.lookup(req)).toBe(1n);
      expect(l.scores.size()).toBe(before);
      expect(sim.state.state.toString().toLowerCase().includes(toHex(alice.pseudonym))).toBe(false);
    });

    it('fails with only 2 hard solves', async () => {
      await alice.claim(2n, flags.get(2n)!);
      await alice.claim(3n, flags.get(3n)!);
      await expect(alice.proveHardSkill(request(), [2n, 3n, 4n])).rejects.toThrow(/Unknown solve record/);
    });

    it('does not accept an easy solve as a hard one', async () => {
      await alice.claim(1n, flags.get(1n)!);
      await alice.claim(2n, flags.get(2n)!);
      await alice.claim(3n, flags.get(3n)!);
      await expect(alice.proveHardSkill(request(), [1n, 2n, 3n])).rejects.toThrow(/Unknown solve record/);
    });

    it('does not let a player count the same solve twice', async () => {
      await solveAllHard(alice);
      await expect(alice.proveHardSkill(request(), [2n, 2n, 3n])).rejects.toThrow(/distinct/);
    });

    it("cannot use someone else's solves", async () => {
      await solveAllHard(alice);
      await expect(bob.proveHardSkill(request(), [2n, 3n, 4n])).rejects.toThrow(/Unknown solve record/);
    });

    it("rejects a real Merkle path that belongs to another player's solve", async () => {
      await solveAllHard(alice);
      // Bob hands the circuit Alice's genuine solve-record paths.
      sim.pathOverride = (i, l) => l.solveRecords.findPathForLeaf(alice.privateState.solves[i].leaf)!;
      await expect(bob.proveHardSkill(request(), [2n, 3n, 4n])).rejects.toThrow(/not your hard solve/);
      sim.pathOverride = undefined;
    });

    it('one attestation per player per request', async () => {
      await solveAllHard(alice);
      const req = request();
      await alice.proveHardSkill(req);
      await expect(alice.proveHardSkill(req)).rejects.toThrow(/Already attested/);
    });

    it('multiple qualified players can answer the same request', async () => {
      await solveAllHard(alice);
      await solveAllHard(bob);
      const req = request();
      await alice.proveHardSkill(req);
      await bob.proveHardSkill(req);
      expect(sim.ledger().skillAttestations.lookup(req)).toBe(2n);
    });
  });
});

describe('flag helpers', () => {
  it('round-trips flag formatting', () => {
    const f = generateFlag();
    expect(eq(parseFlag(formatFlag(f)), f)).toBe(true);
    expect(eq(parseFlag(toHex(f)), f)).toBe(true);
  });

  it('rejects short / low-entropy flags', () => {
    expect(() => parseFlag('flag{password}')).toThrow();
  });
});
