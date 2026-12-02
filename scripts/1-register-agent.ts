// Step 1: register the app's agent as an ERC-8004 agent and save its agentId.

import { encode, publish } from '../src/index.ts';
import { optional, pinning, required, trust, wallet } from './env.ts';
import { loadState, saveState } from './state.ts';

// =====================================
// ⬢ Registration file
// =====================================
const registrationFile = () => ({
  type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
  name: optional('AGENT_NAME') ?? 'Sandworm',
  description:
    'Sandworm builds onchain analytics notebooks with AI. Each published finding carries a receipt of its exact inputs, which a second wallet can re-run and attest.',
  services: [{ name: 'MCP', endpoint: required('AGENT_MCP_ENDPOINT'), version: '2025-06-18' }],
  x402Support: false,
  active: true,
});

// =====================================
// ⬢ Register
// =====================================
async function main() {
  const existing = loadState();
  if (existing.agentId && !process.argv.includes('--force')) {
    console.log(`Already registered as agent ${existing.agentId}. Pass --force to register another.`);
    return;
  }

  const { bytes } = encode(registrationFile());
  const agentURI = await publish(bytes, 'sandworm-agent.json', pinning);
  const agent = wallet('AGENT_PRIVATE_KEY');
  const { agentId, hash } = await trust.register(agent, agentURI);

  saveState({ agentId: agentId.toString(), registrationTx: hash, agentURI });
  console.log(`Agent ${agentId} registered by ${agent.account.address}`);
  console.log(`  tx    ${trust.txUrl(hash)}`);
  console.log(`  agent ${trust.tokenUrl(agentId)}`);
}

await main();
