// Step 5: print the links to show: the agent, the request and the response.

import type { Hex } from 'viem';

import { trust } from './env.ts';
import { loadState } from './state.ts';

// =====================================
// ⬢ Links
// =====================================
const state = loadState();
const { registries } = trust.deployment;

console.log(`Identity registry   ${trust.addressUrl(registries.identity)}`);
console.log(`Validation registry ${trust.addressUrl(registries.validation)}`);
if (state.agentId) console.log(`Agent ${state.agentId}             ${trust.tokenUrl(BigInt(state.agentId))}`);
if (state.registrationTx) console.log(`Registration tx     ${trust.txUrl(state.registrationTx as Hex)}`);
if (state.requestTx) console.log(`Validation request  ${trust.txUrl(state.requestTx as Hex)}`);
if (state.validationTx) console.log(`Validation response ${trust.txUrl(state.validationTx as Hex)}`);
console.log('Agent explorer      https://erc-8004.quicknode.com (search the agent id)');
