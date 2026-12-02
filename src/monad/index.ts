// ERC-8004 on Monad. Attestations on one network mean nothing on the other.

import { monad as monadChain, monadTestnet as monadTestnetChain } from 'viem/chains';

import { MAINNET_REGISTRIES, TESTNET_REGISTRIES, type Deployment } from '../core/deployment.ts';

export const monad: Deployment = {
  chain: monadChain,
  explorer: 'https://monadscan.com',
  registries: MAINNET_REGISTRIES,
};

// Monadscan on the testnet too: viem's default redirects to a host that fails its TLS handshake.
export const monadTestnet: Deployment = {
  chain: monadTestnetChain,
  explorer: 'https://testnet.monadscan.com',
  registries: TESTNET_REGISTRIES,
};
