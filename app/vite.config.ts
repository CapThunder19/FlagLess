import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Serve the Compact compiler output as static files. FetchZkConfigProvider
  // requests <origin>/keys/<circuit>.{prover,verifier}, <origin>/zkir/<circuit>.bzkir
  // and <origin>/compiler/contract-manifest.json. Run `npm run compact` first.
  publicDir: path.resolve(here, '../contract/src/managed/flagless'),
  build: {
    target: 'esnext',
    commonjsOptions: { transformMixedEsModules: true },
  },
  plugins: [react(), wasm()],
  optimizeDeps: {
    esbuildOptions: { target: 'esnext' },
    // WASM packages must not be pre-bundled by esbuild.
    exclude: [
      '@midnightntwrk/ledger-v9',
      '@midnightntwrk/onchain-runtime-v4',
      '@midnight-ntwrk/midnight-js-protocol',
      '@midnight-ntwrk/compact-runtime',
    ],
  },
  server: {
    port: 3000,
    fs: { allow: [path.resolve(here, '..')] },
  },
});
