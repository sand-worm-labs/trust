// Step 2: read the finding's notebook, commit to its inputs and run time, and publish the receipt.

import { publish } from '../src/index.ts';
import { extractInputs, loadNotebook, ranAt } from '../src/notebook/index.ts';
import { pinning, required, sandwormApi, trust } from './env.ts';
import { loadState, need, saveState } from './state.ts';

// =====================================
// ⬢ Build
// =====================================
async function main() {
  const agentId = need(loadState(), 'agentId', 'register-agent');
  const notebook = { workspaceId: required('WORKSPACE_ID'), notebookId: required('NOTEBOOK_ID') };
  const cellIds = required('CELL_IDS')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);

  const ydoc = await loadNotebook(sandwormApi(), notebook);
  const inputs = extractInputs(ydoc, cellIds);
  // The chain's block when the receipt was made: a timestamp anchor, not a data version.
  const blockNumber = (await trust.publicClient.getBlockNumber()).toString();

  const { receipt, bytes, requestHash } = trust.buildReceipt({
    agentId,
    finding: required('FINDING'),
    notebook,
    inputs,
    ranAt: ranAt(ydoc, cellIds),
    blockNumber,
  });
  const receiptURI = await publish(bytes, `sandworm-receipt-${requestHash.slice(2, 10)}.json`, pinning);

  saveState({ receiptURI, requestHash, inputHash: receipt.inputHash });
  console.log(`Receipt for agent ${agentId}: ${inputs.length} cell(s), ran at ${receipt.ranAt}`);
  console.log(`  inputHash   ${receipt.inputHash}`);
  console.log(`  requestHash ${requestHash}`);
  console.log(`  receiptURI  ${receiptURI.length > 100 ? `${receiptURI.slice(0, 60)}… (data URI)` : receiptURI}`);
}

await main();
