// Wallet + provider wiring adapted from midnightntwrk/midnight-examples (leaderboard UI), Apache-2.0.
import { type ContractAddress, ContractState, fromHex, toHex as rtToHex } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import * as ledgerV9 from '@midnight-ntwrk/midnight-js-protocol/v9';
import { deployContract, findDeployedContract, type FoundContract } from '@midnight-ntwrk/midnight-js-contracts';
import type { ConnectedAPI, InitialAPI } from '@midnight-ntwrk/dapp-connector-api';
import { FetchZkConfigProvider } from '@midnight-ntwrk/midnight-js-fetch-zk-config-provider';
import { dappConnectorProofProvider } from '@midnight-ntwrk/midnight-js-dapp-connector-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import {
  type ContractStateRead,
  type LedgerTransaction,
  type MidnightProviders,
  type NetworkId,
  createLedger9MidnightProvider,
  createLedger9WalletProvider,
} from '@midnight-ntwrk/midnight-js-types';
import semver from 'semver';
import {
  BehaviorSubject,
  catchError,
  combineLatest,
  concatMap,
  filter,
  firstValueFrom,
  interval,
  map,
  type Observable,
  shareReplay,
  take,
  throwError,
  timeout,
} from 'rxjs';
import {
  CompiledFlaglessContract,
  type Contract,
  type FlaglessPrivateState,
  type ImpureCircuits,
  type Ledger,
  deriveView,
  formatFlag,
  generateFlag,
  ledger,
  parseFlag,
  pureCircuits,
  toHex,
  fromHex as flagFromHex,
  type FlaglessView,
} from '@flagless/contract';
import { inMemoryPrivateStateProvider } from './in-memory-private-state-provider';
import { noteWalletError, setProgress, traced } from './progress';
import { vault } from './vault';
import type { IdentityInfo, NewChallenge, Session, TxRecord } from './session';

const PSID = 'flaglessPrivateState';
type PSI = typeof PSID;
type CircuitKeys = keyof ImpureCircuits<FlaglessPrivateState>;
type Providers = MidnightProviders<CircuitKeys, PSI, FlaglessPrivateState>;
type Deployed = FoundContract<Contract<FlaglessPrivateState>>;

const COMPATIBLE_CONNECTOR_API_VERSION = '4.x';
const TX_TTL_SECONDS = 3600;

export const NETWORK_ID = (import.meta.env.VITE_NETWORK_ID ?? 'preview') as NetworkId;

const decodeLedger = (read: ContractStateRead): Ledger => {
  if (read.contractState.era !== 'v9') throw new Error('Expected a Ledger 9 contract state');
  return ledger(read.contractState.deserialize({ v9: ContractState }).data);
};

/**
 * Network mode: real transactions on Midnight via the Lace wallet. Lace
 * generates the zero-knowledge proofs locally; the flag and secret key are
 * private inputs to the proof and never leave this device.
 */
export class NetworkSession implements Session {
  readonly mode = 'network' as const;
  readonly view$: Observable<FlaglessView>;
  readonly identity$: Observable<IdentityInfo>;
  readonly lastTx$: Observable<TxRecord | null>;

  private readonly last = new BehaviorSubject<TxRecord | null>(null);
  private readonly local = new BehaviorSubject(0);
  private latestLedger: Ledger | undefined;
  private readonly secretKey: Uint8Array;

  private constructor(
    private readonly providers: Providers,
    private readonly deployed: Deployed,
    readonly address: ContractAddress,
  ) {
    this.secretKey = vault.secretKey();
    this.lastTx$ = this.last.asObservable();
    const ledger$ = providers.publicDataProvider
      .contractStateObservable(address, { type: 'latest' })
      .pipe(
        map(({ value }) => decodeLedger(value)),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
    ledger$.subscribe((l) => (this.latestLedger = l));
    this.view$ = ledger$.pipe(map(deriveView));
    this.identity$ = combineLatest([this.local, this.view$]).pipe(
      map(([, v]) => ({
        name: 'You',
        pseudonym: toHex(pureCircuits.playerPseudonym(this.secretKey)),
        isOrganizer: toHex(pureCircuits.organizerKey(this.secretKey)) === v.organizer,
        solves: vault.solves(this.address),
        organizerFlags: vault.organizerFlags(this.address),
      })),
    );
  }

  static async deploy(): Promise<NetworkSession> {
    const providers = await getProviders();
    const sk = vault.secretKey();
    setProgress('Preparing deployment', 'building the deploy transaction with the 4 circuit verifier keys');
    const deployed = await deployContract(providers, {
      compiledContract: CompiledFlaglessContract,
      privateStateId: PSID,
      initialPrivateState: privateState(sk, ''),
    } as never);
    const d = deployed as unknown as Deployed;
    const s = new NetworkSession(providers, d, d.deployTxData.public.contractAddress);
    vault.saveLastEvent(s.address);
    s.record('deploy', deployed);
    return s;
  }

  static async join(address: ContractAddress): Promise<NetworkSession> {
    const providers = await getProviders();
    const sk = vault.secretKey();
    setProgress('Looking up the event on-chain');
    const found = await findDeployedContract(providers, {
      contractAddress: address,
      compiledContract: CompiledFlaglessContract,
      privateStateId: PSID,
      initialPrivateState: privateState(sk, address),
    } as never);
    vault.saveLastEvent(address);
    return new NetworkSession(providers, found as unknown as Deployed, address);
  }

  private async setPrivate(extra: Partial<FlaglessPrivateState>): Promise<void> {
    await this.providers.privateStateProvider
      .forContract(this.address)
      .set(PSID, { ...privateState(this.secretKey, this.address), ...extra });
  }

  record(circuit: string, result: unknown): void {
    const txId = (result as { public?: { txId?: string } })?.public?.txId;
    this.last.next({ circuit, at: new Date(), txId, checks: [] });
    this.local.next(this.local.value + 1);
  }

  async createChallenge(c: NewChallenge, flag = generateFlag()): Promise<{ id: bigint; flag: string }> {
    const view = this.latestLedger ? deriveView(this.latestLedger) : undefined;
    const id = (view?.challenges ?? []).reduce((m, ch) => (ch.id > m ? ch.id : m), 0n) + 1n;
    const fingerprint = pureCircuits.flagFingerprint(id, flag);
    await this.setPrivate({});
    // Save the flag before submitting so it is never lost if the tab closes mid-transaction.
    const formatted = formatFlag(flag);
    vault.saveOrganizerFlags(this.address, [...vault.organizerFlags(this.address), { id, flag: formatted }]);
    const r = await this.deployed.callTx.createChallenge(id, c.title, c.prompt, fingerprint, c.points, c.hard);
    this.record('createChallenge', r);
    return { id, flag: formatted };
  }

  async closeChallenge(id: bigint): Promise<void> {
    await this.setPrivate({});
    this.record('closeChallenge', await this.deployed.callTx.closeChallenge(id));
  }

  async claim(id: bigint, flagText: string, showOnBoard: boolean): Promise<void> {
    const flag = parseFlag(flagText);
    const hard = this.latestLedger?.challenges.member(id) ? this.latestLedger.challenges.lookup(id).hard : false;
    await this.setPrivate({ pendingFlag: flag });
    try {
      const r = await this.deployed.callTx.claim(id, showOnBoard);
      const leaf = pureCircuits.solveLeaf(this.secretKey, id, hard);
      vault.saveSolves(this.address, [...vault.solves(this.address), { challengeId: id, hard, leaf }]);
      this.record('claim', r);
    } finally {
      await this.setPrivate({});
    }
  }

  async proveHardSkill(requestHex: string): Promise<void> {
    const hardSolves = vault.solves(this.address).filter((s) => s.hard).slice(0, 3);
    if (hardSolves.length < 3) throw new Error('You need at least 3 hard solves on this device');
    await this.setPrivate({ skillSelection: hardSolves });
    try {
      this.record('proveHardSkill', await this.deployed.callTx.proveHardSkill(flagFromHex(requestHex)));
    } finally {
      await this.setPrivate({});
    }
  }
}

const privateState = (sk: Uint8Array, address: string): FlaglessPrivateState => ({
  secretKey: sk,
  solves: address ? vault.solves(address) : [],
});

// ------------------------------------------------------------- providers ---

let providersPromise: Promise<Providers> | undefined;
const getProviders = (): Promise<Providers> => {
  if (!providersPromise) {
    // Don't cache a failure: after the user unlocks or fixes Lace, a retry must reconnect.
    providersPromise = initializeProviders().catch((e) => {
      providersPromise = undefined;
      throw e;
    });
  }
  return providersPromise;
};

const isLockedError = (e: unknown): boolean => {
  const o = e as { reason?: unknown; message?: unknown };
  return /locked|unlock/i.test(String(o?.reason ?? o?.message ?? ''));
};

const UNLOCK_WAIT_MS = 120_000;

/**
 * Lace rejects connect() while locked instead of prompting, so wait for the
 * user to unlock it from the toolbar and retry, rather than failing outright.
 */
const connectWaitingForUnlock = async (networkId: string): Promise<ConnectedAPI> => {
  const deadline = Date.now() + UNLOCK_WAIT_MS;
  for (;;) {
    try {
      return await connectToWallet(networkId);
    } catch (e) {
      if (!isLockedError(e) || Date.now() > deadline) throw e;
      setProgress('Connecting to Lace', 'Lace is locked: click the Lace icon in the toolbar and enter your password. Retrying…');
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
};

/**
 * Lace may accept connect() while locked and then reject the *next* call
 * ("Wallet is locked"). Wrap every wallet method so a locked rejection at any
 * step waits for the user to unlock, then retries that same call.
 */
const unlockRetrying = (api: ConnectedAPI): ConnectedAPI =>
  new Proxy(api, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function') return value;
      return async (...args: unknown[]) => {
        const deadline = Date.now() + UNLOCK_WAIT_MS;
        for (;;) {
          try {
            return await value.apply(target, args);
          } catch (e) {
            if (!isLockedError(e) || Date.now() > deadline) {
              noteWalletError(`Lace ${String(prop)}`, e);
              throw e;
            }
            setProgress(
              'Waiting for you to unlock Lace',
              `Lace refused "${String(prop)}" because it is locked: click the Lace icon in Chrome's toolbar and enter your password. Retrying…`,
            );
            await new Promise((r) => setTimeout(r, 2500));
          }
        }
      };
    },
  });

/**
 * The indexer occasionally answers a state read with null for a contract that
 * exists (its block and contract fields can race), which midnight-js turns into
 * "No public state found". Re-ask a few times before giving up.
 */
const STATE_READS = new Set(['queryZSwapAndContractState', 'queryContractState', 'queryDeployContractState']);
const retryEmptyStateReads = <T extends object>(provider: T): T =>
  new Proxy(provider, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function' || !STATE_READS.has(String(prop))) return value;
      return async (...args: unknown[]) => {
        for (let attempt = 1; ; attempt++) {
          const result = await value.apply(target, args);
          if (result !== null && result !== undefined) return result;
          if (attempt >= 5) return result;
          console.info(`[flagless] indexer returned no state for ${String(prop)}, retrying (${attempt}/4)`);
          await new Promise((r) => setTimeout(r, 1500 * attempt));
        }
      };
    },
  });

const initializeProviders = async (): Promise<Providers> => {
  setProgress('Connecting to Lace', 'approve the connection in the Lace popup');
  const connectedAPI = unlockRetrying(await connectWaitingForUnlock(NETWORK_ID));
  setProgress('Reading wallet configuration');
  const config = await connectedAPI.getConfiguration();
  console.info('[flagless] wallet config', { networkId: config.networkId, indexer: config.indexerUri });
  if (config.networkId && config.networkId !== NETWORK_ID) {
    throw new Error(`Lace is on "${config.networkId}" but Flagless expects "${NETWORK_ID}". Switch Lace's Midnight network.`);
  }
  const shieldedAddresses = await connectedAPI.getShieldedAddresses();
  const zkConfigProvider = new FetchZkConfigProvider<CircuitKeys>(window.location.origin, {
    fetchFunc: fetch.bind(window),
  });
  // The wallet generates the proofs.
  const proofProvider = await dappConnectorProofProvider(
    connectedAPI,
    zkConfigProvider,
    ledgerV9.CostModel.initialCostModel(),
  );

  return {
    privateStateProvider: inMemoryPrivateStateProvider<PSI, FlaglessPrivateState>(),
    zkConfigProvider,
    proofProvider: traced(proofProvider, () => 'Generating zero-knowledge proof in Lace'),
    publicDataProvider: traced(
      retryEmptyStateReads(
        indexerPublicDataProvider(
          config.indexerUri,
          config.indexerWsUri,
          WebSocket as unknown as Parameters<typeof indexerPublicDataProvider>[2],
        ),
      ),
      (m) => (m.startsWith('watchFor') ? 'Waiting for the network to confirm' : undefined),
    ),
    walletProvider: createLedger9WalletProvider({
      getCoinPublicKey: () => shieldedAddresses.shieldedCoinPublicKey as ledgerV9.CoinPublicKey,
      getEncryptionPublicKey: () => shieldedAddresses.shieldedEncryptionPublicKey as ledgerV9.EncPublicKey,
      balanceTx: async (tx: LedgerTransaction<'Unbound', 'v9'>): Promise<ledgerV9.FinalizedTransaction> => {
        setProgress('Lace is adding the DUST fee', 'approve the transaction in the Lace popup if asked');
        let received: { tx: string };
        try {
          received = await connectedAPI.balanceUnsealedTransaction(rtToHex(tx.serialize()));
        } catch (e) {
          noteWalletError('Lace balanceUnsealedTransaction', e);
          throw e;
        }
        return ledgerV9.Transaction.deserialize('signature', 'proof', 'binding', fromHex(received.tx));
      },
    }),
    midnightProvider: createLedger9MidnightProvider(
      async (tx: LedgerTransaction<'Finalized', 'v9'>): Promise<ledgerV9.TransactionId> => {
        setProgress('Submitting transaction');
        const serialized = tx.serialize();
        try {
          await connectedAPI.submitTransaction(rtToHex(serialized));
        } catch (e) {
          noteWalletError('Lace submitTransaction', e);
          throw e;
        }
        const id = ledgerV9.Transaction.deserialize('signature', 'proof', 'binding', serialized).identifiers()[0];
        setProgress('Waiting for the network to confirm', `tx ${String(id).slice(0, 16)}…`);
        return id;
      },
    ),
    config: { networkId: NETWORK_ID, ttlSeconds: TX_TTL_SECONDS },
  } as Providers;
};

declare global {
  interface Window {
    midnight?: Record<string, unknown>;
  }
}

const isWallet = (w: unknown): w is InitialAPI =>
  !!w && typeof w === 'object' && typeof (w as InitialAPI).connect === 'function';

/** Prefer a wallet on the 4.x connector API; otherwise take any wallet that can connect. */
const getFirstCompatibleWallet = (): InitialAPI | undefined => {
  if (!window.midnight) return undefined;
  const wallets = Object.values(window.midnight).filter(isWallet);
  return (
    wallets.find((w) => {
      const v = semver.coerce(String(w.apiVersion ?? ''));
      return !!v && semver.satisfies(v, COMPATIBLE_CONNECTOR_API_VERSION);
    }) ?? wallets[0]
  );
};

const describeInjected = (): string => {
  const entries = Object.entries(window.midnight ?? {});
  if (entries.length === 0) return 'window.midnight is empty — is Lace enabled for this site? Try reloading the page.';
  return `Found: ${entries
    .map(([k, w]) => `${k} (name=${(w as InitialAPI)?.name ?? '?'}, api=${(w as InitialAPI)?.apiVersion ?? '?'}, connect=${typeof (w as InitialAPI)?.connect})`)
    .join('; ')}`;
};

const connectToWallet = (networkId: string): Promise<ConnectedAPI> =>
  firstValueFrom(
    interval(100).pipe(
      map(() => getFirstCompatibleWallet()),
      filter((api): api is InitialAPI => !!api),
      take(1),
      timeout({
        first: 10_000,
        with: () => throwError(() => new Error(`Could not find the Lace wallet extension. ${describeInjected()}`)),
      }),
      concatMap(async (initialAPI) => initialAPI.connect(networkId)),
      timeout({ first: 30_000, with: () => throwError(() => new Error('Lace wallet did not respond.')) }),
      catchError((error) => throwError(() => (error instanceof Error ? error : new Error('Wallet not authorized')))),
    ),
  );
