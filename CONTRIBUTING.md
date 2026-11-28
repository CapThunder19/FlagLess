# Contributing to Flagless

Thanks for your interest in Flagless! Issues and pull requests are welcome.

## Development setup

1. Install Node.js 22 or 24.
2. Install the Compact toolchain **0.36.1** (Linux/macOS, or WSL on Windows):
   ```sh
   curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh
   compact update 0.36.1
   ```
3. Install and compile:
   ```sh
   npm install
   npm run compact
   ```
4. Start the app with `npm run dev` and open http://localhost:3000.

## Before opening a pull request

```sh
npm run typecheck
npm test
npm run e2e -w app   # with `npm run dev` running in another terminal
```

All three must pass. CI runs the same checks.

## Guidelines

- **Contract changes** (`contract/src/flagless.compact`): add or update tests in `contract/src/test/`. Prefer adversarial tests, where the witness lies, over honest-path tests, and add a transcript privacy check for any new value written to the ledger.
- **Privacy first.** Anything passed to a ledger operation is public. Use domain-separated `persistentHash` for identities and nullifiers, and never use `ownPublicKey()` for authorization.
- **Versions.** Midnight packages are pinned to Midnight's [support matrix](https://docs.midnight.network/relnotes/support-matrix). Upgrade them together, not one at a time.
- **UI.** Keep to the existing terminal theme: one typeface, the green/amber palette, square corners. Regenerate README screenshots with `npm run screenshots -w app` when the UI changes.
- **Commits.** Use clear, imperative commit messages ("Add per-player flags", not "changes").

## Reporting bugs

Open an issue with steps to reproduce, the expected and actual behaviour, and your browser and Lace versions if network mode is involved. For security issues, follow [SECURITY.md](SECURITY.md) instead.
