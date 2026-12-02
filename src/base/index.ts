// ERC-8004 on Base. Attestations on one network mean nothing on the other.

import { base as baseChain, baseSepolia as baseSepoliaChain } from 'viem/chains';

import { MAINNET_REGISTRIES, TESTNET_REGISTRIES, type Deployment } from '../core/deployment.ts';

export const base: Deployment = {
  chain: baseChain,
  explorer: 'https://basescan.org',
  registries: MAINNET_REGISTRIES,
};

export const baseSepolia: Deployment = {
  chain: baseSepoliaChain,
  explorer: 'https://sepolia.basescan.org',
  registries: TESTNET_REGISTRIES,
};
