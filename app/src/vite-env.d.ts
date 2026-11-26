/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** preview | preprod | undeployed */
  readonly VITE_NETWORK_ID?: string;
  /** Pre-filled contract address to join in network mode. */
  readonly VITE_DEFAULT_CONTRACT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
