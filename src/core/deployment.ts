// Where the ERC-8004 registries are on one chain. The chain folders (base, monad) each fill this in.

import type { Address, Chain } from 'viem';

export type Deployment = {
  chain: Chain;
  explorer: string;
  registries: { identity: Address; reputation: Address; validation: Address };
};

// The registries sit at the same addresses on every mainnet, and at another set on every testnet.
export const MAINNET_REGISTRIES = {
  identity: '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432',
  reputation: '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63',
  validation: '0x8004Cc8439f36fd5F9F049D9fF86523Df6dAAB58',
} as const satisfies Deployment['registries'];

export const TESTNET_REGISTRIES = {
  identity: '0x8004A818BFB912233c491871b3d84c89A494BD9e',
  reputation: '0x8004B663056A597Dffe9eCcC1965A193B7388713',
  validation: '0x8004Cb1BF31DAf7788923b405b754f57acEB4272',
} as const satisfies Deployment['registries'];

// The CAIP-10 style id of the identity registry, as the registration file names it.
export const agentRegistry = ({ chain, registries }: Deployment) => `eip155:${chain.id}:${registries.identity}`;
