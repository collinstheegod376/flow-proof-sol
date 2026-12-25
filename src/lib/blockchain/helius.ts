import { logApiUsage } from "../db/local-store";
import type { SolanaNetwork } from "../types";

export interface HeliusEnhancedTransaction {
  signature: string;
  slot: number;
  timestamp: number;
  fee: number;
  feePayer: string;
  type?: string;
  source?: string;
  description?: string;
  transactionError: unknown;
  nativeTransfers?: Array<{
    fromUserAccount: string;
    toUserAccount: string;
    amount: number;
  }>;
  tokenTransfers?: Array<{
    fromUserAccount?: string;
    toUserAccount?: string;
    fromTokenAccount?: string;
    toTokenAccount?: string;
    tokenAmount: number;
    mint: string;
    tokenStandard?: string;
  }>;
  accountData?: Array<{
    account: string;
    nativeBalanceChange: number;
    tokenBalanceChanges?: Array<{
      mint: string;
      userAccount: string;
      rawTokenAmount: {
        tokenAmount: string;
        decimals: number;
      };
    }>;
  }>;
  instructions?: Array<{
    programId: string;
    accounts: string[];
  }>;
}

function getHeliusApiBase(network: SolanaNetwork): string {
  return network === "devnet"
    ? "https://api-devnet.helius-rpc.com"
    : "https://api.helius.xyz";
}

export async function fetchHeliusAddressTransactions(
  apiKey: string,
  address: string,
  network: SolanaNetwork,
  limit = 40
): Promise<HeliusEnhancedTransaction[]> {
  const start = Date.now();
  const base = getHeliusApiBase(network);
  const url = `${base}/v0/addresses/${encodeURIComponent(address)}/transactions?api-key=${encodeURIComponent(apiKey)}&limit=${Math.min(limit, 100)}`;

  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });

  logApiUsage("helius", "/v0/addresses/transactions", response.status, Date.now() - start);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Helius API HTTP ${response.status}: ${body.slice(0, 180) || response.statusText}`);
  }

  const data = (await response.json()) as HeliusEnhancedTransaction[];
  return Array.isArray(data) ? data : [];
}

export async function fetchHeliusTransactionsBySignatures(
  apiKey: string,
  signatures: string[],
  network: SolanaNetwork
): Promise<HeliusEnhancedTransaction[]> {
  const start = Date.now();
  const base = getHeliusApiBase(network);
  const url = `${base}/v0/transactions/?api-key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ transactions: signatures.slice(0, 100) }),
    signal: AbortSignal.timeout(15000),
  });

  logApiUsage("helius", "/v0/transactions", response.status, Date.now() - start);

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Helius API HTTP ${response.status}: ${body.slice(0, 180) || response.statusText}`);
  }

  const data = (await response.json()) as HeliusEnhancedTransaction[];
  return Array.isArray(data) ? data : [];
}

export async function testHeliusConnection(
  apiKey: string,
  network: SolanaNetwork = "mainnet-beta"
): Promise<{ ok: boolean; error?: string }> {
  if (!apiKey.trim()) {
    return { ok: false, error: "Helius API key is empty." };
  }
  try {
    // Query a well-known Solana system account with limit=1
    await fetchHeliusAddressTransactions(
      apiKey.trim(),
      "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
      network,
      1
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
