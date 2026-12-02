// Step 4: from the validator's wallet, check a request and post the verdict.
// Needs a Sandworm token that can read, and re-run, the notebook.

import { keccak256, type Hex } from 'viem';

import { encode, fetchBytes, hashCode, inputHashIsConsistent, parseReceipt, publish, REPORT_TYPE, score, type Checks } from '../src/index.ts';
import { cellStates, extractInputs, loadNotebook, ranAt, rerunNotebook } from '../src/notebook/index.ts';
import { gateway, optional, pinning, sandwormApi, trust, wallet } from './env.ts';
import { loadState, saveState } from './state.ts';

// =====================================
// ⬢ Find the request
// =====================================
// From the chain, not from a file: the validator trusts nothing the agent hands over.
async function findRequest(validator: Hex, requestHash?: Hex) {
  const fromBlock = BigInt(loadState().requestBlock ?? optional('FROM_BLOCK') ?? '0');
  const latest = (await trust.validationRequests(validator, { requestHash, fromBlock })).at(-1);
  if (!latest) throw new Error('No validation request for this validator (set FROM_BLOCK if it is older)');
  return latest;
}

// =====================================
// ⬢ Checks
// =====================================
async function check(request: { requestURI: string; requestHash: Hex }) {
  const bytes = await fetchBytes(request.requestURI, gateway);
  const receipt = parseReceipt(bytes);
  const ids = receipt.inputs.map(input => input.cellId);

  // The notebook as it is now, before anything is re-run. Only the code is compared:
  // a notebook that has been run again is not an altered one.
  const api = sandwormApi();
  const live = hashCode(extractInputs(await loadNotebook(api, receipt.notebook), ids));
  const reran = await rerunNotebook(api, receipt.notebook);
  const states = cellStates(reran, ids);

  const checks: Checks = {
    receiptMatchesRequest: keccak256(bytes) === request.requestHash,
    inputHashConsistent: inputHashIsConsistent(receipt),
    notebookStillMatches: live === receipt.codeHash,
    reran: Object.values(states).every(state => state === 'success'),
  };
  return { receipt, checks, states, rerunAt: ranAt(reran, ids) };
}

// =====================================
// ⬢ Validate
// =====================================
async function main() {
  const validator = wallet('VALIDATOR_PRIVATE_KEY');
  const request = await findRequest(validator.account.address, process.argv[2] as Hex | undefined);
  const { receipt, checks, states, rerunAt } = await check(request);
  const response = score(checks);

  // What the validator saw, for information. The verdict rests on the checks only.
  const report = encode({
    type: REPORT_TYPE,
    requestHash: request.requestHash,
    agentId: request.agentId.toString(),
    inputHash: receipt.inputHash,
    checks,
    originalRanAt: receipt.ranAt,
    rerunAt,
    observed: states,
    validatedAt: new Date().toISOString(),
  });
  const responseURI = await publish(report.bytes, `sandworm-validation-${request.requestHash.slice(2, 10)}.json`, pinning);
  const { hash } = await trust.respondValidation(validator, {
    requestHash: request.requestHash,
    response,
    responseURI,
    responseHash: report.requestHash,
  });

  saveState({ validationTx: hash });
  console.log(`Checks: ${JSON.stringify(checks)}`);
  console.log(`Response ${response} posted by ${validator.account.address}`);
  console.log(`  tx ${trust.txUrl(hash)}`);
}

await main();
