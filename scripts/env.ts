// The scripts' settings, from .env. The library itself reads none of these.

import { createTrust, type Deployment } from '../src/index.ts';
import { base, baseSepolia } from '../src/base/index.ts';
import { monad, monadTestnet } from '../src/monad/index.ts';

export const optional = (name: string): string | undefined => process.env[name]?.trim() || undefined;

export function required(name: string): string {
  const value = optional(name);
  if (!value) throw new Error(`Set ${name} in .env (see .env.example)`);
  return value;
}

const DEPLOYMENTS: Record<string, Record<string, Deployment>> = {
  base: { mainnet: base, testnet: baseSepolia },
  monad: { mainnet: monad, testnet: monadTestnet },
};

// Base Sepolia unless told otherwise, so nothing spends real money by accident
function deployment(): Deployment {
  const chainName = optional('TRUST_CHAIN') ?? 'base';
  const network = optional('TRUST_NETWORK') ?? 'testnet';
  const found = DEPLOYMENTS[chainName]?.[network];
  if (!found) throw new Error(`TRUST_CHAIN must be base or monad, and TRUST_NETWORK testnet or mainnet, not "${chainName}" and "${network}"`);
  return found;
}

export const trust = createTrust(deployment(), { rpcUrl: optional('RPC_URL') });

export const wallet = (keyVar: 'AGENT_PRIVATE_KEY' | 'VALIDATOR_PRIVATE_KEY') => trust.walletFrom(required(keyVar));

export const pinning = { pinataJwt: optional('PINATA_JWT') };
export const gateway = { gateway: optional('IPFS_GATEWAY') };

export const sandwormApi = () => ({
  apiUrl: optional('SANDWORM_API_URL') ?? 'http://localhost:8003/api',
  token: required('SANDWORM_TOKEN'),
});
