import { logApiUsage } from "../db/local-store";
import type { SolanaNetwork, TokenBalance } from "../types";
import { formatBaseUnits, getKnownMintInfo } from "./solana-utils";

export interface RpcSignatureInfo {
  signature: string;
  slot: number;
  err: unknown;
  memo: string | null;
  blockTime: number | null;
}

export interface RpcParsedTransaction {
  slot: number;
  blockTime: number | null;
  meta: {
    err: unknown;
    fee: number;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: Array<{
      accountIndex: number;
      mint: string;
      owner?: string;
      uiTokenAmount: {
        amount: string;
        decimals: number;
        uiAmountString?: string;
      };
    }>;
    postTokenBalances?: Array<{
      accountIndex: number;
      mint: string;
      owner?: string;
      uiTokenAmount: {
        amount: string;
        decimals: number;
        uiAmountString?: string;
      };
    }>;
    innerInstructions?: Array<{
      index: number;
      instructions: Array<RpcInstruction>;
    }>;
  } | null;
  transaction: {
    signatures: string[];
    message: {
      accountKeys: Array<string | { pubkey: string; signer?: boolean; writable?: boolean }>;
      instructions: Array<RpcInstruction>;
    };
  };
}

export interface RpcInstruction {
  program?: string;
  programId: string;
  parsed?: {
    type?: string;
    info?: Record<string, unknown>;
  };
  accounts?: string[];
  data?: string;
}

export function resolveRpcEndpoint(
  network: SolanaNetwork,
  configuredRpcUrl?: string
): string {
  if (network === "devnet") {
    return "https://api.devnet.solana.com";
  }
  if (configuredRpcUrl && configuredRpcUrl.trim().length > 0) {
    return configuredRpcUrl.trim();
  }
  return "https://api.mainnet-beta.solana.com";
}

async function rpcCall<T>(
  endpoint: string,
  method: string,
  params: unknown[],
  retries = 2
): Promise<T> {
  const start = Date.now();
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: `fp-${Date.now()}`,
          method,
          params,
        }),
        signal: AbortSignal.timeout(15000),
      });

      const duration = Date.now() - start;
      logApiUsage("solana-rpc", method, response.status, duration);

      if (response.status === 429 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }

      if (!response.ok) {
        throw new Error(`Solana RPC HTTP ${response.status}: ${response.statusText}`);
      }

      const json = (await response.json()) as {
        result?: T;
        error?: { code: number; message: string };
      };

      if (json.error) {
        throw new Error(`Solana RPC error ${json.error.code}: ${json.error.message}`);
      }

      return json.result as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }

  throw lastError ?? new Error("Solana RPC request failed");
}

export async function getRpcSignaturesForAddress(
  endpoint: string,
  address: string,
  limit = 25
): Promise<RpcSignatureInfo[]> {
  const res = await rpcCall<RpcSignatureInfo[]>(endpoint, "getSignaturesForAddress", [
    address,
    { limit: Math.min(Math.max(limit, 1), 100) },
  ]);
  return res ?? [];
}

export async function getRpcTransaction(
  endpoint: string,
  signature: string
): Promise<RpcParsedTransaction | null> {
  return rpcCall<RpcParsedTransaction | null>(endpoint, "getTransaction", [
    signature,
    {
      encoding: "jsonParsed",
      maxSupportedTransactionVersion: 0,
      commitment: "confirmed",
    },
  ]);
}

export async function getRpcWalletBalances(
  endpoint: string,
  address: string
): Promise<{
  solBalanceLamports: string;
  tokenBalances: TokenBalance[];
}> {
  const [balanceRes, tokenRes] = await Promise.allSettled([
    rpcCall<{ value: number }>(endpoint, "getBalance", [address, { commitment: "confirmed" }]),
    rpcCall<{
      value: Array<{
        pubkey: string;
        account: {
          data: {
            parsed?: {
              info?: {
                mint?: string;
                tokenAmount?: {
                  amount?: string;
                  decimals?: number;
                  uiAmountString?: string;
                };
              };
            };
          };
        };
      }>;
    }>(endpoint, "getTokenAccountsByOwner", [
      address,
      { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
      { encoding: "jsonParsed", commitment: "confirmed" },
    ]),
  ]);

  const solBalanceLamports =
    balanceRes.status === "fulfilled" && balanceRes.value
      ? String(balanceRes.value.value ?? 0)
      : "0";

  const tokenBalances: TokenBalance[] = [];
  if (tokenRes.status === "fulfilled" && tokenRes.value?.value) {
    for (const item of tokenRes.value.value) {
      const info = item.account?.data?.parsed?.info;
      const mint = info?.mint;
      const amountRaw = info?.tokenAmount?.amount ?? "0";
      const decimals = info?.tokenAmount?.decimals;
      if (!mint || amountRaw === "0") continue;
      const known = getKnownMintInfo(mint);
      const dec = typeof decimals === "number" ? decimals : known?.decimals ?? 0;
      tokenBalances.push({
        mint,
        symbol: known?.symbol ?? `${mint.slice(0, 4)}...${mint.slice(-3)}`,
        name: known?.name,
        amountRaw,
        decimals: dec,
        decimalsVerified: typeof decimals === "number",
        amountDisplay: formatBaseUnits(amountRaw, dec),
      });
    }
  }

  return { solBalanceLamports, tokenBalances };
}

export async function testSolanaRpcConnection(endpoint: string): Promise<{
  ok: boolean;
  slot?: number;
  version?: string;
  error?: string;
}> {
  try {
    const [slot, version] = await Promise.all([
      rpcCall<number>(endpoint, "getSlot", [], 0),
      rpcCall<{ "solana-core"?: string }>(endpoint, "getVersion", [], 0),
    ]);
    return {
      ok: true,
      slot,
      version: version?.["solana-core"] ?? "unknown",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
