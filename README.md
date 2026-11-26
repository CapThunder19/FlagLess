# Flagless

**Prove you captured the flag — without revealing it.**

On a transparent blockchain, submitting a puzzle or CTF answer means giving it away: anyone watching pending transactions can copy it and claim the reward first. Flagless uses Midnight's zero-knowledge proofs so players prove they know the answer, claim points, and keep the answer secret. Players stay pseudonymous, and their solves become a **private skill credential** they can prove to anyone ("I solved ≥ 3 hard challenges") without revealing who they are or which challenges they solved.

Built for the Midnight Buildathon on AKINDO (Wave 3).

## Status

- [x] Compact contract: challenges, private flag claims, nullifiers, pseudonymous scoreboard, ghost mode, hard-skill proof
- [x] Contract tests (28 passing: claims, nullifiers, organizer auth, ghost mode, skill proofs, adversarial Merkle paths, transaction-level privacy checks)
- [x] Web app: demo mode (real circuits in-browser, multi-identity, live leak inspector) + network mode (Lace wallet, midnight-js 5)
- [ ] Testnet deployment

## What is public vs private

| Data | Visibility |
|---|---|
| Flag | Private — never leaves the solver's machine |
| Flag fingerprint `H("flagless:flag", id, flag)` | Public (flags are 256-bit random, so brute force is infeasible) |
| Player secret key | Private (local) |
| Player pseudonym `H("flagless:player", sk)` | Public only if the player opts onto the scoreboard |
| Claim nullifier `H("flagless:nullifier", sk, id)` | Public, unlinkable to the player |
| Solve record `H("flagless:solve", sk, id, hard)` | Hidden leaf in a Merkle tree |
| Skill proof | Reveals only "someone proved ≥ 3 hard solves for request R" |

## Build

Requires the Compact toolchain 0.36.1 (Linux/macOS, or WSL on Windows):

```sh
curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh
compact update 0.36.1
cd contract && npm run compact
```

## Test

```sh
cd contract && npm install && npm test
```

Tests run the real compiled circuits locally against an in-memory ledger. Witnesses in the test simulator behave adversarially (forging Merkle paths, reusing other players' records) so the contract's own checks are exercised, and privacy tests inspect the exact public transcript each transaction would post.

> Windows note: run tests from a shell whose working directory uses an uppercase drive letter (e.g. PowerShell in `D:\...`); vitest fails with `Cannot read properties of undefined (reading 'config')` when the drive letter is lowercase.
