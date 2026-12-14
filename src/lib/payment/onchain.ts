import {
  createPublicClient,
  decodeEventLog,
  getAddress,
  http,
  parseAbiItem,
  TransactionReceiptNotFoundError,
  type Hex,
} from "viem";
import { bsc, bscTestnet } from "viem/chains";
import { CHAIN_IDS, DEFAULT_RPC_URLS, STABLECOINS, type StablecoinSymbol } from "@/lib/constants";
import { AppError, ERROR_CODES } from "@/lib/errors";
import type { OnchainPayment, PaymentNetwork } from "@/lib/payment/types";

const TRANSFER = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);

export type OnchainTransfer = {
  token: StablecoinSymbol;
  from: `0x${string}`;
  to: `0x${string}`;
  value: bigint;
};

/** The accepted stablecoins on a network, by contract address. */
export function acceptedTokens(network: PaymentNetwork): Map<`0x${string}`, StablecoinSymbol> {
  const tokens = STABLECOINS[network];
  return new Map(
    (Object.keys(tokens) as StablecoinSymbol[]).map((symbol) => [getAddress(tokens[symbol]), symbol]),
  );
}

/** Transfers of an accepted stablecoin to the treasury, from a transaction's logs. */
export function parseStablecoinTransfersToTreasury(
  logs: readonly {
    address: `0x${string}`;
    topics: readonly Hex[] | Hex[];
    data: Hex;
  }[],
  tokens: Map<`0x${string}`, StablecoinSymbol>,
  treasury: `0x${string}`,
): OnchainTransfer[] {
  const treasuryAddr = getAddress(treasury);
  const transfers: OnchainTransfer[] = [];
  for (const log of logs) {
    const symbol = tokens.get(getAddress(log.address));
    if (!symbol) continue;
    try {
      const decoded = decodeEventLog({
        abi: [TRANSFER],
        data: log.data,
        topics: log.topics as [Hex, ...Hex[]],
      });
      if (decoded.eventName !== "Transfer") continue;
      const { from, to, value } = decoded.args;
      if (getAddress(to) === treasuryAddr && value > BigInt(0)) {
        transfers.push({ token: symbol, from, to, value });
      }
    } catch {
      continue;
    }
  }
  return transfers;
}

/**
 * One payment is one token: the amount is the total of a single stablecoin
 * sent to the treasury in the transaction (USDT and USDC are never added
 * together).
 */
export function summarizeTransfers(
  transfers: OnchainTransfer[],
  treasury: `0x${string}`,
  chainId: number,
  receiptFailed: boolean,
): OnchainPayment {
  const base = { found: true, pending: false, chainId, minedAt: null } as const;
  if (receiptFailed) {
    return { ...base, receiptFailed: true, sender: null, recipient: null, amountAtomic: null, token: null };
  }
  const first = transfers[0];
  if (!first) {
    return {
      ...base,
      receiptFailed: false,
      sender: null,
      recipient: getAddress(treasury),
      amountAtomic: BigInt(0),
      token: null,
    };
  }
  const same = transfers.filter((t) => t.token === first.token);
  const total = same.reduce((sum, t) => sum + t.value, BigInt(0));
  return {
    ...base,
    receiptFailed: false,
    sender: getAddress(first.from),
    recipient: getAddress(treasury),
    amountAtomic: total,
    token: first.token,
  };
}

/** Read the RPC's chain ID instead of trusting the locally configured chain. */
export async function checkedPaymentClient(
  network: PaymentNetwork,
  transportOptions?: Parameters<typeof http>[1],
) {
  const chain = network === "bsc" ? bsc : bscTestnet;
  const rpc = process.env.PAYMENT_RPC_URL || DEFAULT_RPC_URLS[network];
  const client = createPublicClient({ chain, transport: http(rpc, transportOptions) });
  let chainId: number;
  try {
    chainId = await client.getChainId();
  } catch {
    throw new AppError(ERROR_CODES.UNAVAILABLE, "The payment network is temporarily unavailable.", 503);
  }
  if (chainId !== CHAIN_IDS[network]) {
    throw new AppError(ERROR_CODES.UNAVAILABLE, "The payment network is temporarily unavailable.", 503);
  }
  return client;
}

/** Read a BSC transaction and what it paid the treasury. Never trusts the client. */
export async function loadOnchainStablecoinPayment(input: {
  paymentId: Hex;
  network: PaymentNetwork;
  treasury: `0x${string}`;
}): Promise<OnchainPayment> {
  const chainId = CHAIN_IDS[input.network];
  const client = await checkedPaymentClient(input.network);
  const pending: OnchainPayment = {
    found: false,
    pending: true,
    receiptFailed: false,
    chainId,
    sender: null,
    recipient: null,
    amountAtomic: null,
    minedAt: null,
    token: null,
  };
  let receipt;
  try {
    receipt = await client.getTransactionReceipt({ hash: input.paymentId });
  } catch (error) {
    if (error instanceof TransactionReceiptNotFoundError) return pending;
    throw new AppError(ERROR_CODES.UNAVAILABLE, "The payment receipt could not be read yet.", 503);
  }

  // Use the canonical, finalized block before publishing or touching a deposit.
  let block;
  try {
    const finalized = await client.getBlock({ blockTag: "finalized" });
    if (finalized.number < receipt.blockNumber) return pending;
    block = await client.getBlock({ blockNumber: receipt.blockNumber });
  } catch {
    throw new AppError(ERROR_CODES.UNAVAILABLE, "The payment block could not be checked yet.", 503);
  }
  if (block.hash !== receipt.blockHash) return pending;
  const failed = receipt.status !== "success";
  const transfers = failed
    ? []
    : parseStablecoinTransfersToTreasury(receipt.logs, acceptedTokens(input.network), input.treasury);
  const summary = summarizeTransfers(transfers, input.treasury, chainId, failed);
  return { ...summary, minedAt: Number(block.timestamp) };
}
