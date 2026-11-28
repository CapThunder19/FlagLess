#!/usr/bin/env bash
# Vercel build: install the Compact toolchain, compile the contract (generates the
# TypeScript bindings and the ZK proving keys the app serves), then build the app.
set -euo pipefail

if ! command -v compact >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh
fi
export PATH="$HOME/.local/bin:$PATH"
compact update 0.36.1
npm run compact
npm run build --workspace app
