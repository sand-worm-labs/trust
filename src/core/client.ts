// The ERC-8004 registries on one chain: what any app needs to register an agent, ask for a
// validation, answer one and read the verdict. Nothing here reads the environment.

import {
  createPublicClient,
  createWalletClient,
  http,
  parseEventLogs,
  type Abi,
  type Address,
  type Chain,
  type Hex,
  type HttpTransport,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';

import { identityAbi } from './abi-identity.ts';
import { validationAbi } from './abi-validation.ts';
import { agentRegistry, type Deployment } from './deployment.ts';
import { TAG, buildReceipt, type ReceiptDraft } from './receipt.ts';

export const IDENTITY_ABI = identityAbi as unknown as Abi;
export const VALIDATION_ABI = validationAbi as unknown as Abi;

export type ValidationRequest = { validator: Address; agentId: bigint; requestURI: string; requestHash: Hex };
export type ValidationResponse = { requestHash: Hex; response: number; responseURI: string; responseHash: Hex; tag?: string };

export type TrustWallet = { account: PrivateKeyAccount; client: WalletClient<HttpTransport, Chain, PrivateKeyAccount> };

export type ValidationStatus = {
  validator: Address;
  agentId: bigint;
  response: number;
  responseHash: Hex;
  tag: string;
  lastUpdate: bigint;
};

// Written out rather than inferred, so the built declarations do not depend on viem's inner types
export type Trust = {
  deployment: Deployment;
  publicClient: PublicClient;
  agentRegistry: string;
  walletFrom: (key: string) => TrustWallet;
  register: (wallet: TrustWallet, agentURI: string) => Promise<{ agentId: bigint; hash: Hex }>;
  agentOwner: (agentId: bigint) => Promise<Address>;
  requestValidation: (wallet: TrustWallet, request: ValidationRequest) => Promise<{ hash: Hex; blockNumber: bigint }>;
  respondValidation: (wallet: TrustWallet, answer: ValidationResponse) => Promise<{ hash: Hex }>;
  validationStatus: (requestHash: Hex) => Promise<ValidationStatus>;
  validationRequests: (
    validator: Address,
    filter?: { requestHash?: Hex; fromBlock?: bigint },
  ) => Promise<{ agentId: bigint; requestURI: string; requestHash: Hex }[]>;
  buildReceipt: (draft: ReceiptDraft) => ReturnType<typeof buildReceipt>;
  txUrl: (hash: Hex) => string;
  addressUrl: (address: Address) => string;
  tokenUrl: (agentId: bigint) => string;
};

export function createTrust(deployment: Deployment, options: { rpcUrl?: string } = {}): Trust {
  const { chain, explorer, registries } = deployment;
  // With no rpcUrl, viem uses the chain's public one
  const transport = http(options.rpcUrl);
  const publicClient = createPublicClient({ chain, transport }) as PublicClient;

  const txUrl = (hash: Hex) => `${explorer}/tx/${hash}`;
  const addressUrl = (address: Address) => `${explorer}/address/${address}`;
  const tokenUrl = (agentId: bigint) => `${explorer}/token/${registries.identity}?a=${agentId}`;

  // A wallet from a private key. The key is never logged or written.
  const walletFrom = (key: string): TrustWallet => {
    const account = privateKeyToAccount((key.startsWith('0x') ? key : `0x${key}`) as Hex);
    return { account, client: createWalletClient({ account, chain, transport }) };
  };

  // Simulates, sends, then waits to be mined. A transaction that reverted is an error.
  // Nothing here queues: an app must not send two at once from one wallet, or they race for a nonce.
  async function send(wallet: TrustWallet, address: Address, abi: Abi, functionName: string, args: unknown[]) {
    const { request } = await publicClient.simulateContract({ account: wallet.account, address, abi, functionName, args });
    const hash = await wallet.client.writeContract(request as never);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Error(`Transaction reverted: ${txUrl(hash)}`);
    return { hash, receipt };
  }

  // ===== Identity =====
  async function register(wallet: TrustWallet, agentURI: string) {
    const { hash, receipt } = await send(wallet, registries.identity, IDENTITY_ABI, 'register', [agentURI]);
    const [registered] = parseEventLogs({ abi: IDENTITY_ABI, eventName: 'Registered', logs: receipt.logs });
    const agentId = (registered as { args?: { agentId?: bigint } } | undefined)?.args?.agentId;
    if (agentId === undefined) throw new Error(`No Registered event in ${txUrl(hash)}`);
    return { agentId, hash };
  }

  async function agentOwner(agentId: bigint): Promise<Address> {
    const owner = await publicClient.readContract({
      address: registries.identity,
      abi: IDENTITY_ABI,
      functionName: 'ownerOf',
      args: [agentId],
    });
    return owner as Address;
  }

  // ===== Validation =====
  // Only the agent's owner or operator can ask
  async function requestValidation(wallet: TrustWallet, request: ValidationRequest) {
    const { validator, agentId, requestURI, requestHash } = request;
    const args = [validator, agentId, requestURI, requestHash];
    const { hash, receipt } = await send(wallet, registries.validation, VALIDATION_ABI, 'validationRequest', args);
    return { hash, blockNumber: receipt.blockNumber };
  }

  // Only the validator the request named can answer
  async function respondValidation(wallet: TrustWallet, answer: ValidationResponse) {
    const { requestHash, response, responseURI, responseHash, tag = TAG } = answer;
    const args = [requestHash, response, responseURI, responseHash, tag];
    const { hash } = await send(wallet, registries.validation, VALIDATION_ABI, 'validationResponse', args);
    return { hash };
  }

  // The verdict the registry holds for a request. It reverts for a request it has never seen.
  async function validationStatus(requestHash: Hex) {
    const status = await publicClient.readContract({
      address: registries.validation,
      abi: VALIDATION_ABI,
      functionName: 'getValidationStatus',
      args: [requestHash],
    });
    const [validator, agentId, response, responseHash, tag, lastUpdate] = status as readonly [
      Address,
      bigint,
      number,
      Hex,
      string,
      bigint,
    ];
    return { validator, agentId, response: Number(response), responseHash, tag, lastUpdate };
  }

  // The requests made to a validator, oldest first, read from the chain's own events.
  // Public RPCs limit how far back one search can reach, so pass a recent fromBlock.
  async function validationRequests(validator: Address, filter: { requestHash?: Hex; fromBlock?: bigint } = {}) {
    const logs = await publicClient.getContractEvents({
      address: registries.validation,
      abi: VALIDATION_ABI,
      eventName: 'ValidationRequest',
      args: { validatorAddress: validator, ...(filter.requestHash ? { requestHash: filter.requestHash } : {}) },
      fromBlock: filter.fromBlock ?? 0n,
    });
    return logs.map(log => (log as unknown as { args: { agentId: bigint; requestURI: string; requestHash: Hex } }).args);
  }

  return {
    deployment,
    publicClient,
    agentRegistry: agentRegistry(deployment),
    walletFrom,
    register,
    agentOwner,
    requestValidation,
    respondValidation,
    validationStatus,
    validationRequests,
    buildReceipt: (draft: ReceiptDraft) => buildReceipt(draft, deployment),
    txUrl,
    addressUrl,
    tokenUrl,
  };
}
