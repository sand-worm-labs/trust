// A sample of the whole flow with nothing to fill in but the two keys: the notebook is
// built here, in memory, so it needs no Sandworm API, token or notebook id. The receipt,
// the request and the verdict are real, and go onchain on the chain in TRUST_CHAIN and TRUST_NETWORK.
// Run `pnpm register-agent` first.

import { addBlockGroup, BlockType, getBlocks, getLayout } from '@sandworm/editor';
import { keccak256 } from 'viem';
import * as Y from 'yjs';

import { encode, fetchBytes, hashCode, inputHashIsConsistent, parseReceipt, publish, REPORT_TYPE, score, type Checks } from '../src/index.ts';
import { extractInputs, ranAt } from '../src/notebook/index.ts';
import { gateway, pinning, trust, wallet } from './env.ts';
import { loadState, need, saveState } from './state.ts';

const NOTEBOOK = { workspaceId: '00000000-0000-4000-8000-000000000000', notebookId: '00000000-0000-4000-8000-000000000001' };
const CELL_ID = '11111111-1111-4111-8111-111111111111';
const SOURCE = "import pandas as pd\ndf = pd.DataFrame({'chain': ['base'], 'tps': [100]})\ndf";
const FINDING = 'Sample finding: a one-cell notebook, attested end to end';

// =====================================
// ⬢ The sample notebook
// =====================================
// One Python cell that has just run, built the way the editor builds one.
function sampleNotebook(): Y.Doc {
  const ydoc = new Y.Doc();
  const blocks = getBlocks(ydoc);
  const block = { type: BlockType.Python, title: 'Sample', source: SOURCE };
  const id = addBlockGroup(getLayout(ydoc), blocks, block as never, 0, false, CELL_ID);
  blocks.get(id)!.setAttribute('lastQueryTime' as never, new Date().toISOString() as never);
  return ydoc;
}

// =====================================
// ⬢ Run
// =====================================
async function main() {
  const agentId = need(loadState(), 'agentId', 'register-agent');
  const agent = wallet('AGENT_PRIVATE_KEY');
  const validator = wallet('VALIDATOR_PRIVATE_KEY');
  const ydoc = sampleNotebook();

  // The agent: receipt, then the request.
  const inputs = extractInputs(ydoc, [CELL_ID]);
  const blockNumber = (await trust.publicClient.getBlockNumber()).toString();
  const built = trust.buildReceipt({ agentId, finding: FINDING, notebook: NOTEBOOK, inputs, ranAt: ranAt(ydoc, [CELL_ID]), blockNumber });
  const receiptURI = await publish(built.bytes, `sandworm-receipt-${built.requestHash.slice(2, 10)}.json`, pinning);
  console.log(`1. Receipt   ${receiptURI}`);
  console.log(`   requestHash ${built.requestHash}`);

  const requested = await trust.requestValidation(agent, {
    validator: validator.account.address,
    agentId: BigInt(agentId),
    requestURI: receiptURI,
    requestHash: built.requestHash,
  });
  console.log(`2. Requested ${trust.txUrl(requested.hash)}`);

  // The validator: fetch what was published and check it against the notebook.
  const bytes = await fetchBytes(receiptURI, gateway);
  const receipt = parseReceipt(bytes);
  const checks: Checks = {
    receiptMatchesRequest: keccak256(bytes) === built.requestHash,
    inputHashConsistent: inputHashIsConsistent(receipt),
    notebookStillMatches: hashCode(extractInputs(ydoc, [CELL_ID])) === receipt.codeHash,
    // Not a real re-run: this notebook exists only here. `pnpm validate` re-runs a real one.
    reran: true,
  };
  const report = encode({
    type: REPORT_TYPE,
    sample: true,
    requestHash: built.requestHash,
    agentId,
    inputHash: receipt.inputHash,
    checks,
    originalRanAt: receipt.ranAt,
    validatedAt: new Date().toISOString(),
  });
  const responseURI = await publish(report.bytes, `sandworm-validation-${built.requestHash.slice(2, 10)}.json`, pinning);

  const answered = await trust.respondValidation(validator, {
    requestHash: built.requestHash,
    response: score(checks),
    responseURI,
    responseHash: report.requestHash,
  });
  console.log(`3. Verdict ${score(checks)}  ${trust.txUrl(answered.hash)}`);
  console.log(`   checks ${JSON.stringify(checks)}`);

  saveState({
    receiptURI,
    requestHash: built.requestHash,
    inputHash: receipt.inputHash,
    requestTx: requested.hash,
    requestBlock: requested.blockNumber.toString(),
    validationTx: answered.hash,
  });
}

await main();
