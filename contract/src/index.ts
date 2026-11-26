import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-js';
import { Contract } from './managed/flagless/contract/index.js';
import { witnesses } from './witnesses.js';

export {
  Contract,
  ledger,
  pureCircuits,
  type Challenge,
  type Ledger,
  type ImpureCircuits,
  type Witnesses,
} from './managed/flagless/contract/index.js';
export * from './witnesses.js';
export * from './flags.js';
export * from './view.js';

/** The Flagless contract packaged for midnight-js (deployContract / findDeployedContract). */
export const CompiledFlaglessContract = CompiledContract.make('flagless', Contract).pipe(
  CompiledContract.withWitnesses(witnesses),
  CompiledContract.withCompiledFileAssets('./managed/flagless'),
);
