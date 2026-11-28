<div align="center">

# ⚑ Flagless

### Prove you captured the flag. Reveal nothing.

A zero-knowledge capture-the-flag platform on [Midnight](https://midnight.network).<br/>
Players prove they know an answer without publishing it, stay pseudonymous,<br/>
and turn their solves into a **private skill credential**.

[![Live demo](https://img.shields.io/badge/live%20demo-flag--less--zeta.vercel.app-3dff8a?labelColor=0b110e)](https://flag-less-zeta.vercel.app/)
[![CI](https://github.com/CapThunder19/FlagLess/actions/workflows/ci.yml/badge.svg)](https://github.com/CapThunder19/FlagLess/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-3dff8a?labelColor=0b110e)](LICENSE)
[![Midnight Preview](https://img.shields.io/badge/live%20on-Midnight%20Preview-3dff8a?labelColor=0b110e)](#-live-on-midnight-preview)
[![Compact](https://img.shields.io/badge/Compact-0.36.1-ffb547?labelColor=0b110e)](https://docs.midnight.network/)
[![Tests](https://img.shields.io/badge/tests-36%20passing-3dff8a?labelColor=0b110e)](#-testing)

<br/>

**[▶ Play the live demo](https://flag-less-zeta.vercel.app/)** · no wallet needed

<img src="docs/images/landing.png" alt="Flagless landing page: a terminal session shows a flag captured with a zero-knowledge proof while the flag itself is never sent" width="880" />

</div>

---

## Contents

- [Why Flagless](#-why-flagless)
- [Features](#-features)
- [Screenshots](#-screenshots)
- [Live on Midnight Preview](#-live-on-midnight-preview)
- [Quick start](#-quick-start)
- [How it works](#-how-it-works)
- [Privacy model](#-privacy-model)
- [Smart contract](#-smart-contract)
- [Architecture](#-architecture)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [Threat model & limitations](#-threat-model--limitations)
- [Prior art](#-prior-art)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🧩 Why Flagless

Puzzle contests, CTFs and bounties suit blockchains well: a smart contract can't secretly change scores, leak answers to friends, or refuse to pay out. But on a transparent chain, **submitting an answer means giving it away.**

```text
1. Alice solves the puzzle and submits flag{…} to the contract
2. Her transaction waits in the public mempool
3. A bot copies the flag, pays a higher fee, and claims the reward first
```

Even without bots, once the flag is on-chain every later player can copy it. Commit-reveal schemes need two transactions and still fail when answers are guessable.

**Flagless fixes this with zero knowledge.** Only a fingerprint of the flag is ever on-chain. Players publish a *proof* that they know the value behind it, bound to their own secret key, so a copied transaction can only ever credit the original solver, and only once.

## ✨ Features

| | |
|---|---|
| 🔒 **Answers stay secret** | Only `H(id, flag)` is stored on-chain. Flags are 256-bit random, so they can't be guessed from the fingerprint. |
| 🛡️ **Front-running proof** | The solver's pseudonym is derived *inside* the proof. A copied transaction can't credit anyone else, and a nullifier blocks double claims. |
| 👤 **Pseudonymous players** | Scores belong to a key-derived pseudonym, never a wallet address. |
| 👻 **Ghost mode** | Solve without appearing on the scoreboard at all. Ghost solves still count toward credentials. |
| 🎓 **Private skill credential** | Prove "I solved ≥ 3 hard challenges" to a recruiter, a DAO or another event without revealing your pseudonym, score, or which challenges. |
| 🧾 **Verifiable privacy** | Every transaction gets a receipt that checks its public data for your secrets, byte for byte. |
| 🎮 **Playable demo** | The real compiled contract runs in the browser. Play as organizer and two players, with no wallet needed. |
| ⌨️ **Terminal UI** | Keyboard-driven (`1`–`4`), with a docked privacy console that logs every transaction. |

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/images/challenge.png" alt="Challenge browser with a selected hard challenge and the flag input" /><br/><sub><b>Challenge browser.</b> Pick a puzzle, find the flag, prove you have it.</sub></td>
    <td width="50%"><img src="docs/images/captured.png" alt="Flag captured, with the privacy console showing the flag and secret key stayed on the device" /><br/><sub><b>Captured.</b> The privacy console shows the flag and key stayed on the device.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/credential.png" alt="Verifier panel showing a credential box with identity, score and solves redacted" /><br/><sub><b>Private credential.</b> The verifier learns "≥ 3 hard solves ✓" and nothing else.</sub></td>
    <td width="50%"><img src="docs/images/scoreboard.png" alt="Pseudonymous scoreboard with two players" /><br/><sub><b>Scoreboard.</b> Pseudonyms only; ghost-mode players never appear.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/organizer.png" alt="Organizer view posting a challenge and showing its generated flag" /><br/><sub><b>Organizer.</b> Post a puzzle; the flag is generated and kept only on your device.</sub></td>
    <td width="50%" valign="top"><br/><b>Try it yourself</b><br/><br/>Open <a href="https://flag-less-zeta.vercel.app/">flag-less-zeta.vercel.app</a> (or run <code>npm run dev</code>) and choose <b>play the demo</b>. Switch between <code>organizer</code>, <code>alice</code> and <code>bob</code> at the top right, and use <code>[auto-solve: demo]</code> to move quickly.</td>
  </tr>
</table>

## 🌐 Live on Midnight Preview

Every feature has run on the public **Midnight Preview** testnet, from the Lace wallet with proofs generated locally in Lace (WASM prover). Each result below was checked independently by decoding the contract state from the Preview indexer.

| What | On-chain evidence |
|---|---|
| **Demo event** (3 hard challenges) | contract `31d7fcf89487a6ce2b5ab366d7c5f02287bc1d0be2b0f7c2347e1031bd20908d` · block 311632 |
| **3 private captures** | 3 solves, 3 nullifiers, 900 pts on the pseudonymous scoreboard, **no flag anywhere in contract state** |
| **Private credential** | tx `eddcd83c3d23b568e4a2194e9cb1af1f21447b19d8e43f1ca57a48af5bc443d5` · block 312522. The request is attested once, and the 9,424-byte transaction does **not** contain the player's pseudonym. |
| First deployment | contract `a4fa0777dfa162838057dab85029ab37bbed7ab86d11175fce584ca98f38540e` · tx `6640acd7…4b748e` · block 311410 |
| First private capture | tx `ac1bc6f8844534105a9cc3a4baf1e73e56aaffec950fe5025fa04f7d84731e0b` · block 311568 |

To join the demo event: open the [live app](https://flag-less-zeta.vercel.app/), choose **connect lace**, and the address is pre-filled. The hosted proving keys are byte-identical to the ones the events were deployed with.

## 🚀 Quick start

**Prerequisites:** Node.js 22 or 24, and the Compact toolchain **0.36.1** (Linux/macOS, or WSL on Windows).

```sh
# 1 · install the Compact toolchain
curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh
compact update 0.36.1

# 2 · install, compile, run
git clone https://github.com/CapThunder19/FlagLess.git && cd FlagLess
npm install
npm run compact      # compiles the contract: TypeScript bindings + ZK proving keys
npm run dev          # http://localhost:3000 → "play the demo"
```

### Play on the Midnight testnet

1. Install the [Lace wallet](https://chromewebstore.google.com/detail/lace/gafhhkghbfjjkeiendhlofajokpaflmk). In **Settings → Network**, choose **Testnet** and Midnight **Preview**.
2. Get tNIGHT from the [Preview faucet](https://faucet.preview.midnight.network/) using your `mn_addr_preview1…` address, then use **Generate tDUST** on your Midnight account card (fees are paid in DUST).
3. In **Settings → Midnight → Proof generator**, choose **Run in this app (WASM)** so proofs are generated on your device.
4. Unlock Lace, run `npm run dev`, then **host a new event** or **join** one by address.

| Variable | Default | Purpose |
|---|---|---|
| `VITE_NETWORK_ID` | `preview` | Midnight network to connect to |
| `VITE_DEFAULT_CONTRACT` | demo event | Address pre-filled in the join box |

## 🔍 How it works

```mermaid
sequenceDiagram
    autonumber
    actor O as Organizer
    actor P as Player
    participant W as Player's device<br/>(Lace prover)
    participant C as Flagless contract<br/>(Midnight)
    actor B as Front-running bot

    O->>C: createChallenge(id, puzzle, H(id, flag))
    Note over C: only the fingerprint is stored
    P->>P: solves the puzzle, finds flag
    P->>W: claim(id) with flag + secret key as private inputs
    W->>W: prove H(id, flag) = fingerprint<br/>derive nullifier and pseudonym
    W->>C: proof + nullifier (+ pseudonym if not in ghost mode)
    C->>C: verify proof · nullifier unused · record solve
    B-->>C: copies the transaction
    C--xB: rejected: nullifier already used,<br/>and the proof only credits the player
```

**The credential.** Each solve is also stored as a hidden leaf `H(sk, id, hard)` in a Merkle tree. To answer a verifier's request code, the player proves membership of **three distinct hard-solve leaves** derived from their own secret key. The contract records one attestation per player per request. It never learns which leaves were used, or who used them.

## 🔐 Privacy model

| Data | Visibility | Why |
|---|---|---|
| Flag | 🔒 private | private input to the proof; never leaves the device |
| Player secret key | 🔒 private | stored locally; identity is derived from it |
| Flag fingerprint `H("flagless:flag", id, flag)` | 🌐 public | 256-bit random flags make brute force infeasible |
| Claim nullifier `H("flagless:nullifier", sk, id)` | 🌐 public | unlinkable to the player; blocks double claims |
| Pseudonym `H("flagless:player", sk)` | 🌐 opt-in | only if the player joins the scoreboard |
| Solve record `H("flagless:solve", sk, id, hard)` | 🔒 hidden | a Merkle-tree leaf; membership proofs don't reveal it |
| Credential | 🌐 public | an attestation count for a request code, nothing else |

Every hash uses a distinct, padded domain tag, following Midnight's [smart contract security guidance](https://docs.midnight.network/compact/smart-contract-security).

## 📜 Smart contract

Source: [`contract/src/flagless.compact`](contract/src/flagless.compact) (Compact language 0.28).

| Circuit | Caller | Checks |
|---|---|---|
| `createChallenge(id, title, prompt, fingerprint, points, hard)` | organizer | caller's secret key hashes to the organizer key; id unused |
| `closeChallenge(id)` | organizer | as above |
| `claim(id, showOnBoard)` | anyone | `H(id, flag) == fingerprint` · nullifier unused · challenge open; records nullifier, solve leaf and (optionally) score |
| `proveHardSkill(request)` | anyone | 3 distinct challenge ids, each with a Merkle path to a historic root whose leaf is `H(sk, id, hard=true)`; one attestation per player per request |

**Design notes**
- **Merkle tree instead of a map lookup.** Midnight reveals the *key* of any public `Map` lookup, so reading the scoreboard inside a credential proof would leak the prover's pseudonym. Solves are also inserted into a `HistoricMerkleTree`, and credentials use Merkle paths.
- **No `ownPublicKey()` for auth.** Identity comes from a secret-key witness through `persistentHash`, as Midnight's docs recommend.
- **Challenge text on-chain.** Titles and puzzles are public by nature, so an event needs no server: deploy, post, play.

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["React UI<br/>terminal theme"]
        Demo["Demo session<br/>compiled circuits, in-memory ledger"]
        Net["Network session<br/>midnight-js 5"]
        Vault[("Local vault<br/>secret key · solve notes · flags")]
    end
    subgraph Lace["Lace wallet"]
        Prover["WASM prover"]
        Fees["DUST fees · signing"]
    end
    subgraph Midnight["Midnight Preview"]
        Contract["Flagless contract"]
        Indexer["Indexer"]
    end

    UI --> Demo
    UI --> Net
    Net <--> Vault
    Net -- "prove · balance · submit" --> Lace
    Lace --> Contract
    Indexer -- "contract state" --> Net
```

```text
flagless/
├── contract/                    Compact contract + TypeScript bindings
│   ├── src/flagless.compact     the contract (4 proving circuits, 5 pure helpers)
│   ├── src/witnesses.ts         private state + witness implementations
│   ├── src/local.ts             runs compiled circuits in memory (tests + demo)
│   ├── src/view.ts              ledger → display model
│   └── src/test/                contract test suite
├── app/                         React + Vite web app
│   ├── src/lib/demo.ts          demo mode: three identities, transcript privacy checks
│   ├── src/lib/network.ts       Lace + midnight-js providers, unlock & indexer retries
│   ├── src/lib/vault.ts         local persistence
│   ├── src/components/          challenges · scoreboard · credential · organizer · console
│   └── e2e/                     Playwright walkthrough + README screenshots
├── vercel.json                  hosted build: install Compact, compile, build
└── .github/workflows/ci.yml     compile · typecheck · test · build
```

**Stack:** Compact 0.36.1 · compact-runtime 0.21 · midnight-js 5.0.1 · DApp Connector API 4.1 · React 18 · Vite 6 · Vitest · Playwright, matching Midnight's [support matrix](https://docs.midnight.network/relnotes/support-matrix).

## 🧪 Testing

```sh
npm test            # 29 contract tests + 7 app tests
npm run e2e -w app  # browser walkthrough (needs `npm run dev` running)
```

- **Adversarial witnesses.** The contract test harness forges Merkle paths, reuses other players' genuine records and repeats solves, so the contract's own assertions are tested, not just the honest client's.
- **Transcript privacy.** Tests inspect the exact public transcript of each transaction and assert that no flag, secret key, solve leaf or (unless opted in) pseudonym appears in it.
- **End to end.** The app test solves every demo puzzle from its public prompt and runs organizer → player → verifier. A Playwright walkthrough drives the real UI on desktop and mobile.
- **CI.** [GitHub Actions](.github/workflows/ci.yml) installs the Compact toolchain, compiles, typechecks, tests and builds on every push.

<details>
<summary>What the contract tests cover</summary>

- organizer auth, duplicate ids, closed challenges, on-chain metadata
- correct and wrong flags, a flag reused across challenges, double claims, independent players
- ghost mode
- credentials: success, too few hard solves, an easy solve passed off as hard, a duplicated solve, another player's records (forged and genuine), replay per request, multiple provers per request
- transcript privacy for claims, ghost claims and credentials

</details>

> **Windows:** run tests from a shell whose working directory has an uppercase drive letter (e.g. PowerShell in `D:\…`). Vitest fails with `Cannot read properties of undefined (reading 'config')` when it is lowercase.

## ☁️ Deployment

The app is a static site. [`vercel.json`](vercel.json) and the root `vercel-build` npm script let Vercel build it from this repository: the build installs the Compact toolchain, compiles the contract to generate the proving keys, and serves them next to the app. The live instance is **[flag-less-zeta.vercel.app](https://flag-less-zeta.vercel.app/)**. Import the repository in Vercel and deploy with the default settings. It works whether the project's Root Directory is the repository root or `app/` (see [`app/vercel.json`](app/vercel.json)). Public settings live in [`app/.env.production`](app/.env.production).

## ⚠️ Threat model & limitations

- **Out-of-band flag sharing.** Players can share a flag over chat. No CTF platform, on-chain or off, prevents this. *Roadmap:* per-player flags.
- **Guessable flags.** The fingerprint is public, so Flagless only generates 256-bit random flags.
- **Organizer knowledge.** The organizer knows every flag, as in any CTF.
- **Anonymity set.** A credential hides *which* qualified player proved it. The set is all players with ≥ 3 hard solves.
- **Request codes.** Send a fresh code privately to one candidate. Anyone who holds it and qualifies could answer it.
- **Local state.** Solve notes live in the player's browser. Clearing site data loses the ability to prove past solves.

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## 📚 Prior art

Zero-knowledge CTFs have been explored before. None runs on Midnight, and none hides the player's identity:

- **NIZKCTF** (Pwn2Win, 2017): flags as signing keys, public team proofs on a Git log. [paper](https://arxiv.org/abs/1708.05844)
- **ZTF** (Tetration Lab): on-chain CTF with a claimable bounty, using a zkVM. [repo](https://github.com/Tetration-Lab/ztf)
- **zk-MPSFV** (IEEE CSF 2026): multi-phase CTF with an on-chain ZK scoreboard on zkSync. [eprint 2026/718](https://eprint.iacr.org/2026/718)

Flagless adds **pseudonymous and ghost-mode players** and a **selective-disclosure skill credential**, built on Midnight's private state and Merkle-tree membership.

## 🗺️ Roadmap

- [x] Private flag claims with nullifiers
- [x] Pseudonymous scoreboard and ghost mode
- [x] Private "≥ 3 hard solves" credential
- [x] Live on Midnight Preview with Lace
- [ ] Per-player flags to defeat flag sharing
- [ ] Prize pools paid to the first N solvers as shielded transfers
- [ ] Multi-stage challenges (prove stage A to unlock stage B)
- [ ] Bug-bounty mode: prove you found the exploit before disclosing it
- [ ] Configurable credential thresholds and portability across events

## 🤝 Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, conventions and how to run the checks.

## 📄 License

[Apache-2.0](LICENSE). Wallet and provider wiring is adapted from [midnightntwrk/midnight-examples](https://github.com/midnightntwrk/midnight-examples) (Apache-2.0).

<div align="center">
<sub>Built for the Midnight Buildathon on AKINDO · Wave 3</sub>
</div>
