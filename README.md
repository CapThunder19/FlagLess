# Flagless

**Prove you captured the flag — without revealing it.**

Flagless is a zero-knowledge capture-the-flag platform on [Midnight](https://midnight.network). Players prove they know a challenge's answer, claim points, and build a **private skill credential**, without ever publishing the answer and without revealing who they are.

Built for the **Midnight Buildathon on AKINDO — Wave 3**.

---

## Live on Midnight Preview

**Demo event:** `31d7fcf89487a6ce2b5ab366d7c5f02287bc1d0be2b0f7c2347e1031bd20908d` (deployed at block 311632). It holds 3 hard challenges, all captured on-chain: 3 solves, 900 points on the pseudonymous scoreboard.

**Private credential, on-chain:** the same player then proved "≥ 3 hard solves" for a verifier's request code (`4272456b…`) in transaction `eddcd83c3d23b568e4a2194e9cb1af1f21447b19d8e43f1ca57a48af5bc443d5` (block 312522). The contract now shows that request attested once. The 9,424-byte transaction does **not** contain the player's scoreboard pseudonym, so the verifier learns the claim and nothing about who made it.

| First deployment | |
|---|---|
| Contract | `a4fa0777dfa162838057dab85029ab37bbed7ab86d11175fce584ca98f38540e` |
| Deploy transaction | `6640acd752fd073232485bb10a4b5edeebdeec6ec87036df11c8685c9d4b748e` (block 311410) |
| First private capture (`claim`) | `ac1bc6f8844534105a9cc3a4baf1e73e56aaffec950fe5025fa04f7d84731e0b` (block 311568) |

Both events were deployed from the Lace wallet with proofs generated locally in Lace (WASM prover). The full loop (deploy → post hard challenges → capture them with zero-knowledge proofs) has run on-chain. Decoding the live contract state from the Preview indexer shows challenge fingerprints, one nullifier per solve, and the solver's pseudonym, and **no flag anywhere**. To join an event, run the app, choose **connect lace**, and paste the contract address.

## The problem

Puzzle contests, CTFs and bounties are a natural fit for blockchains: a smart contract can't secretly change scores, leak answers to friends, or refuse to pay out. But on a transparent chain, **submitting an answer means giving it away**:

1. Alice solves the puzzle and submits `flag{…}` to the contract.
2. Her transaction sits in the public mempool.
3. A bot copies the flag and resubmits it with a higher fee. **Bob gets the reward.**

Even without bots, once the flag is on-chain every later player can copy it. Commit-reveal schemes need two transactions and still break when answers are guessable. This front-running is a well-documented attack (see [Prior art](#prior-art)).

## How Flagless solves it

| Step | What happens | What the chain sees |
|---|---|---|
| **Post** | The organizer generates a 256-bit random flag and posts a challenge | Title, puzzle, points, and `H("flagless:flag", id, flag)` |
| **Prove** | A player's device proves *"I know a flag whose fingerprint matches"* | A ZK proof, a one-time nullifier, and (optionally) a pseudonym |
| **Copy?** | Someone replays or copies the transaction | Nothing useful: the pseudonym is derived **inside the proof** from the player's secret key, and the nullifier blocks a second claim |
| **Credential** | Later, the player proves *"I solved ≥ 3 hard challenges"* to a verifier | Only *"someone proved it for request R"*, no pseudonym, no score, no challenge list |

### What is public vs private

| Data | Visibility |
|---|---|
| Flag | 🔒 Private: never leaves the solver's device; a private input to the proof |
| Player secret key | 🔒 Private: stored locally |
| Flag fingerprint `H("flagless:flag", id, flag)` | 🌐 Public. Flags are 256-bit random, so offline brute force is infeasible |
| Claim nullifier `H("flagless:nullifier", sk, id)` | 🌐 Public, unlinkable to the player |
| Pseudonym `H("flagless:player", sk)` | 🌐 Public **only if** the player joins the scoreboard (ghost mode keeps it off-chain) |
| Solve record `H("flagless:solve", sk, id, hard)` | 🔒 Hidden leaf in a Merkle tree |
| Skill proof | 🌐 Reveals only an attestation count for a verifier's request id |

Every hash uses a distinct, padded domain tag, following Midnight's [security guidance](https://docs.midnight.network/compact/smart-contract-security).

## Architecture

```
flagless/
├── contract/                 Compact contract + TypeScript bindings
│   ├── src/flagless.compact  the contract (4 proving circuits, 5 pure helpers)
│   ├── src/witnesses.ts      private-state shape + witness implementations
│   ├── src/local.ts          runs the compiled circuits in-memory (tests + demo)
│   ├── src/view.ts           ledger → display model
│   └── src/test/             29 contract tests
└── app/                      React + Vite web app
    ├── src/lib/demo.ts       demo mode: real circuits in-browser, 3 identities
    ├── src/lib/network.ts    network mode: Lace wallet + midnight-js 5
    ├── src/lib/vault.ts      local persistence of secret key & solve notes
    └── src/components/       Challenges · Scoreboard · Skill proof · Organizer · Chain inspector
```

### Contract

| Circuit | Who | What it checks |
|---|---|---|
| `createChallenge(id, title, prompt, fingerprint, points, hard)` | organizer | caller's secret key hashes to the stored organizer key; id unused |
| `closeChallenge(id)` | organizer | as above |
| `claim(id, showOnBoard)` | anyone | `H(id, flagGuess) == fingerprint`; nullifier unused; challenge open; then records the nullifier, a hidden solve leaf, and optionally the score |
| `proveHardSkill(request)` | anyone | three **distinct** challenge ids, each with a Merkle path to a historic root whose leaf equals `H(sk, id, hard=true)`; one attestation per player per request |

**A design choice worth noting:** Midnight reveals the *key* of any public `Map` lookup. If skill proofs had read the scoreboard map, they would leak the prover's pseudonym. So every solve is also inserted into a `HistoricMerkleTree` (membership proofs over it don't reveal the leaf), and skill proofs use Merkle paths instead.

Identity is derived from a secret-key witness via `persistentHash`, **not** `ownPublicKey()`, which the docs warn can't be trusted for authorization.

### Web app

- **Demo mode:** the same compiled contract runs in the browser against an in-memory ledger. Switch between *Organizer*, *Alice* and *Bob* to play every role. The **"What the chain saw"** panel inspects each transaction's actual public transcript and live-checks that the flag, secret key, and (when applicable) pseudonym are absent.
- **Network mode:** real transactions through the Lace wallet. Lace generates proofs locally, so the flag never leaves the device. Host a new event (deploy) or join one by contract address.

## Testing

```sh
npm install
npm run compact   # compile the contract (needs the Compact toolchain, see below)
npm test          # 29 contract tests + 2 end-to-end app tests
```

The contract tests run the real compiled circuits. The test harness's witnesses **behave adversarially**: they forge Merkle paths, reuse other players' genuine records, and repeat solves. That way the contract's own assertions are exercised, not the honest client's. Privacy tests inspect the exact public transcript of each transaction.

Covered:
- organizer auth, duplicate ids, closed challenges, on-chain metadata
- correct and incorrect flags, a flag reused across challenges, double claims, independent players
- ghost mode
- skill proofs: success, too few hard solves, an easy solve passed off as hard, a duplicated solve, another player's records (forged and genuine), replay per request, multiple provers per request
- transcript privacy: no flag, secret key, pseudonym (unless opted in) or solve leaves in public data

The app's end-to-end test **solves every demo puzzle from its public prompt**, then runs the full organizer → player → verifier flow and asserts every privacy check.

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) installs the Compact toolchain, compiles the contract, typechecks, tests, and builds the app on every push.

## Running locally

**Prerequisites**
- Node.js 22 or 24
- Compact toolchain **0.36.1**: Linux/macOS, or WSL on Windows (Windows isn't supported natively)

```sh
curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh
compact update 0.36.1

npm install
npm run compact
npm run dev        # http://localhost:3000 → "Start demo"
```

> **Windows:** run `npm test` from a shell whose working directory has an uppercase drive letter (e.g. PowerShell in `D:\…`). Vitest fails with `Cannot read properties of undefined (reading 'config')` when the drive letter is lowercase, as it can be in Git Bash.

### Network mode (Midnight Preview)

1. Install the [Lace wallet](https://chromewebstore.google.com/detail/lace/gafhhkghbfjjkeiendhlofajokpaflmk), and enable Midnight on the **Preview** network.
2. Fund the wallet from the [Preview faucet](https://faucet.preview.midnight.network/), then generate tDUST in Lace.
3. `npm run dev`, choose **Host a new event**, and approve in Lace. Share the contract address with players.

Set `VITE_NETWORK_ID` (`preview` by default) and `VITE_DEFAULT_CONTRACT` in `app/.env` as needed.

Toolchain versions follow Midnight's [support matrix](https://docs.midnight.network/relnotes/support-matrix): Compact 0.36.1 (language 0.28), compact-runtime 0.21.0, midnight-js 5.0.1, dapp-connector-api 4.1.0.

## Threat model & limitations

- **Out-of-band flag sharing.** Two players can share a flag over chat. No CTF platform, on-chain or off, can prevent this. *Roadmap:* per-player flags.
- **Guessable flags.** The fingerprint is public, so a low-entropy flag could be brute-forced. Flagless only generates 256-bit random flags and the UI explains why.
- **Organizer knowledge.** The organizer knows every flag, as in any CTF.
- **Anonymity set.** A skill proof hides *which* qualified player made it. Its anonymity set is the set of players with ≥ 3 hard solves.
- **Request codes.** A verifier should send a fresh request code privately to one candidate. Anyone holding the code who qualifies could answer it.
- **Local state.** Solve notes (needed for skill proofs) live in the player's browser storage. Clearing it loses the ability to prove past solves.

## Prior art

Zero-knowledge CTFs have been explored before. None runs on Midnight, and none hides the player's identity:

- **NIZKCTF** (Pwn2Win, 2017): flags as signing keys, with public team proofs on a Git log. [paper](https://arxiv.org/abs/1708.05844)
- **ZTF** (Tetration Lab): an on-chain CTF with a claimable bounty, using a zkVM. [repo](https://github.com/Tetration-Lab/ztf)
- **zk-MPSFV** (IEEE CSF 2026): multi-phase CTF with an on-chain ZK scoreboard on zkSync. [eprint 2026/718](https://eprint.iacr.org/2026/718)

Flagless adds **pseudonymous and ghost-mode players** and a **selective-disclosure skill credential**, using Midnight's private state and Merkle-tree membership.

## Roadmap

- Per-player flags, to defeat flag sharing
- Prize pools paid to the first N solvers, as shielded token transfers
- Multi-stage challenges (prove stage A to unlock stage B)
- Bug-bounty mode: prove you found the exploit before disclosing it
- Configurable skill thresholds (≥ N solves, ≥ X points) and credential portability across events

## License

[Apache-2.0](LICENSE). Wallet and provider wiring is adapted from [midnightntwrk/midnight-examples](https://github.com/midnightntwrk/midnight-examples) (Apache-2.0).
