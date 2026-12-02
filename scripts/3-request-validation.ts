// Step 3: from the agent's wallet, ask the validator to check the receipt.

import type { Address, Hex } from 'viem';

import { optional, trust, wallet } from './env.ts';
import { loadState, need, saveState } from './state.ts';

// =====================================
// ⬢ Validator address
// =====================================
// Only the address is needed here, so the validator's key can stay with the validator.
function validatorAddress(): Address {
  const address = optional('VALIDATOR_ADDRESS');
  if (address) return address as Address;
  return wallet('VALIDATOR_PRIVATE_KEY').account.address;
}

// =====================================
// ⬢ Request
// =====================================
async function main() {
  const state = loadState();
  const agentId = BigInt(need(state, 'agentId', 'register-agent'));
  const receiptURI = need(state, 'receiptURI', 'build-receipt');
  const requestHash = need(state, 'requestHash', 'build-receipt') as Hex;
  const validator = validatorAddress();

  const agent = wallet('AGENT_PRIVATE_KEY');
  const { hash, blockNumber } = await trust.requestValidation(agent, { validator, agentId, requestURI: receiptURI, requestHash });

  saveState({ requestTx: hash, requestBlock: blockNumber.toString() });
  console.log(`Validation requested from ${validator} for agent ${agentId}`);
  console.log(`  tx ${trust.txUrl(hash)}`);
}

await main();
