# @sand-worm-labs/trust

[ERC-8004](https://github.com/erc-8004/erc-8004-contracts) identity and validation for any app, on **Base** and **Monad**. It uses the registries
that are already deployed: there is no Solidity here.

An agent publishes a finding together with a receipt of **exactly what it ran**. A second wallet re-checks the receipt and attests onchain.

## Use it in an app

```ts
import { createTrust } from '@sand-worm-labs/trust'
import { baseSepolia } from '@sand-worm-labs/trust/base'

const trust = createTrust(baseSepolia, { rpcUrl: process.env.RPC_URL })

const agent = trust.walletFrom(agentKey)
const { agentId } = await trust.register(agent, agentURI)
await trust.requestValidation(agent, { validator, agentId, requestURI, requestHash })

const validatorWallet = trust.walletFrom(validatorKey)
await trust.respondValidation(validatorWallet, { requestHash, response: 100, responseURI, responseHash })

const { response } = await trust.validationStatus(requestHash)
```

The library reads no environment variables: everything is passed in.

| Import | What is in it | Needs |
| --- | --- | --- |
| `@sand-worm-labs/trust` | `createTrust`, receipts, hashing, IPFS, the ABIs | `viem` |
| `@sand-worm-labs/trust/base` | `base`, `baseSepolia` | |
| `@sand-worm-labs/trust/monad` | `monad`, `monadTestnet` | |
| `@sand-worm-labs/trust/notebook` | Reading and re-running a Sandworm notebook | `@sandworm/editor`, `yjs` |

The notebook part is optional. An app that wants it installs the two itself:
`pnpm add yjs @sandworm/editor@npm:@sand-worm-labs/editor` (the editor is on GitHub Packages and needs a GitHub token).

## Layout

```
src/core       the same on every chain
src/base       Base's deployments
src/monad      Monad's deployments
src/notebook   Sandworm notebooks
scripts        the whole flow by hand, with your own wallets
```

## What it proves

- **Who made it.** The finding is tied to one agent identity (an ERC-8004 agent id), and only
  that agent's wallet can ask for it to be validated.
- **Exactly what was run.** The receipt holds the cells' code, data source and parameters, and
  the time they ran. Its hash is recorded onchain. Editing the notebook afterwards no longer matches it.
- **That it was checked by someone else.** A separate validator wallet re-ran the notebook and
  posted a verdict onchain, with a report of what it saw.

## What it does not prove

- **That the logic is correct.** A receipt says what was run, not whether it was the right thing to run.
- **That the data source is honest.** The receipt names it; it cannot vouch for it.
- **That the numbers today equal the numbers then.** Output is deliberately not hashed: row counts
  and values change as the data does. The receipt commits to the inputs and to *when* they ran, so a
  later difference in results is explained by time, and tells you nothing about tampering unless the code differs.

The validator's verdict is 100 when every check passes, otherwise 0:

| Check | Meaning |
| --- | --- |
| `receiptMatchesRequest` | The receipt fetched from the URI hashes to the `requestHash` onchain |
| `inputHashConsistent` | The cells inside the receipt hash to the hashes it states |
| `notebookStillMatches` | The notebook's cells today have the same code as the receipt (a re-run does not count as a change) |
| `reran` | Re-running the notebook completes with every chosen cell successful |

## Addresses

| Registry | Mainnets (Base 8453, Monad 143) | Testnets (Base Sepolia 84532, Monad 10143) |
| --- | --- | --- |
| Identity | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| Reputation (not used yet) | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |
| Validation | `0x8004Cc8439f36fd5F9F049D9fF86523Df6dAAB58` | `0x8004Cb1BF31DAf7788923b405b754f57acEB4272` |

**The Validation registry on Base is not in the official list.** The official
[contracts README](https://github.com/erc-8004/erc-8004-contracts) lists only Identity and Reputation for Base, and says the validation part of the
spec is still being changed. On 2 December 2026 the Validation addresses above, on Base and Base Sepolia, ran the same implementation (version
2.0.0) as on Monad, were wired to the official Identity registry and had the same owner. They are upgradeable proxies, so check again before relying
on them for anything that matters.

ABIs are copied from erc-8004/erc-8004-contracts (`abis/`).

## Run the flow by hand

```bash
cp .env.example .env     # fill in the two private keys, the notebook, the token
pnpm install             # needs a GitHub token for @sand-worm-labs/editor

pnpm register-agent      # 1. mint the agent identity, saves the agentId
pnpm build-receipt       # 2. read the notebook, hash its inputs and run time, pin the receipt
pnpm request-validation  # 3. the agent asks the validator to check it
pnpm validate            # 4. the validator re-checks and posts its verdict
pnpm links               # 5. print the explorer links
```

`pnpm sample` does the whole flow with a notebook built in memory: only the two keys are needed (after `pnpm register-agent`).

State is kept in `out/state-<chain id>.json`. Keys come from the environment only and are never written down. Use two different wallets: the agent's
wallet owns the agent id, the validator's does not.

- Without `PINATA_JWT` the files travel as `data:` URIs, which are just as checkable (the hash is onchain) but not on IPFS.
- The notebook should have been **run** before step 2: a cell that never ran has no run time, and the script refuses to build a receipt without one.
- Public RPCs limit how far back an event search reaches. Set `FROM_BLOCK` for step 4 when the request was not made from this machine.
- `pnpm test` checks hashing, receipts and the cell reader without a network.

## Moving from Monad to Base

Nothing onchain moves. An agent id belongs to one chain's Identity registry, so the agent is registered again on Base, and attestations already made
on Monad stay valid there only. The receipt format and its hashes are unchanged.

## The receipt

`sandworm-input-receipt/v1`, canonical JSON (sorted keys): `agentId`, `finding`, `notebook`,
`inputs` (per cell: id, kind, source, dataSource, dataframe), `ranAt`, `codeHash` (code only),
`inputHash` (code and run time), `blockNumber` (a block of the chain as a time anchor), `chainId`, `createdAt`.
`requestHash = keccak256(receipt bytes)`, and the bytes are pinned exactly as hashed.

## Roadmap

Reputation feedback, validator staking, publishing automatically from a Sandworm notebook,
several validators, and checking the output against a data version.
