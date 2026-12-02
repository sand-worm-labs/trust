import assert from 'node:assert/strict';
import { test } from 'node:test';

import { base, baseSepolia } from '../base/index.ts';
import { buildReceipt, inputHashIsConsistent, parseReceipt } from '../core/receipt.ts';
import { monad, monadTestnet } from '../monad/index.ts';

// Recorded from the package before it was split by chain. A receipt that differs from this would not match what is already onchain.
const RECORDED = {"type":"sandworm-input-receipt/v1","agentRegistry":"eip155:143:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432","agentId":"7","finding":"f","notebook":{"workspaceId":"w","notebookId":"n"},"inputs":[{"cellId":"a","kind":"sql","source":"select 1","dataSource":null,"dataframe":"df"}],"ranAt":"2026-10-13T10:00:00.000Z","blockNumber":"123","codeHash":"0xb5cb41e3c9f759a927a1bd7146316720c0d72f2ad23236736755a524a887c455","inputHash":"0xf24c413f15841263947b4e5c28c0d19b77a7fc24f488c2c57239178d5b052c34","chainId":143,"commitsTo":"inputs","note":"This receipt commits to the notebook cells that produce the finding (code, data source, parameters) and to the time they ran. It does not hash their output, which changes as the data does: a later difference in results is expected unless the code differs. It does not prove the logic is correct."};

const DRAFT = {
  agentId: RECORDED.agentId,
  finding: RECORDED.finding,
  notebook: RECORDED.notebook,
  inputs: RECORDED.inputs,
  ranAt: RECORDED.ranAt,
  blockNumber: RECORDED.blockNumber,
};

test('a Monad receipt is the same as before the split', () => {
  const { receipt } = buildReceipt(DRAFT, monad);
  const { createdAt, ...stable } = receipt;
  assert.ok(createdAt);
  assert.deepEqual(stable, RECORDED);
});

test('a receipt names the chain it was made for', () => {
  const { receipt, bytes } = buildReceipt(DRAFT, baseSepolia);
  assert.equal(receipt.chainId, 84532);
  assert.equal(receipt.agentRegistry, `eip155:84532:${baseSepolia.registries.identity}`);
  assert.equal(inputHashIsConsistent(parseReceipt(bytes)), true);
});

test('each deployment is on its own chain', () => {
  assert.deepEqual(
    [base, baseSepolia, monad, monadTestnet].map(({ chain }) => chain.id),
    [8453, 84532, 143, 10143],
  );
});
