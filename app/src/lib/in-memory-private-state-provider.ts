// Adapted from midnightntwrk/midnight-examples (leaderboard UI), Apache-2.0.
import type { ContractAddress, SigningKey } from '@midnight-ntwrk/midnight-js-protocol/v9/compact-runtime';
import type { ContractPrivateStates, PrivateStateId, PrivateStateProvider } from '@midnight-ntwrk/midnight-js-types';
import { assertIsContractAddress } from '@midnight-ntwrk/midnight-js-utils';

/**
 * Private state lives in memory for the session. Flagless persists what must
 * survive a reload (secret key, solve notes, organizer flags) in its own vault.
 */
export const inMemoryPrivateStateProvider = <PSI extends PrivateStateId, PS = unknown>(): PrivateStateProvider<PSI, PS> => {
  const states = new Map<ContractAddress, Map<PSI, PS>>();
  const signingKeys = new Map<ContractAddress, SigningKey>();
  const unsupported = (method: string) => async (): Promise<never> => {
    throw new Error(`${method} is not supported by the in-memory provider`);
  };

  const forContract = (address: ContractAddress): ContractPrivateStates<PSI, PS> => {
    assertIsContractAddress(address);
    const contractAddress = address.toLowerCase();
    const scoped = (): Map<PSI, PS> => {
      let m = states.get(contractAddress);
      if (m === undefined) states.set(contractAddress, (m = new Map()));
      return m;
    };
    return {
      contractAddress,
      async set(id: PSI, state: PS) {
        scoped().set(id, state);
      },
      async get(id: PSI) {
        return states.get(contractAddress)?.get(id) ?? null;
      },
      async remove(id: PSI) {
        states.get(contractAddress)?.delete(id);
      },
      async clear() {
        states.delete(contractAddress);
      },
      exportPrivateStates: unsupported('exportPrivateStates'),
      importPrivateStates: unsupported('importPrivateStates'),
    };
  };

  return {
    forContract,
    async clearAll() {
      states.clear();
    },
    async setSigningKey(address: ContractAddress, signingKey: SigningKey) {
      signingKeys.set(address, signingKey);
    },
    async getSigningKey(address: ContractAddress) {
      return signingKeys.get(address) ?? null;
    },
    async removeSigningKey(address: ContractAddress) {
      signingKeys.delete(address);
    },
    async clearSigningKeys() {
      signingKeys.clear();
    },
    exportSigningKeys: unsupported('exportSigningKeys'),
    importSigningKeys: unsupported('importSigningKeys'),
  };
};
