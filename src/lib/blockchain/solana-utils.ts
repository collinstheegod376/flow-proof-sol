import type { SolanaNetwork } from "../types";

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function isValidSolanaAddress(input: string): boolean {
  const trimmed = input.trim();
  return trimmed.length >= 32 && trimmed.length <= 44 && BASE58_REGEX.test(trimmed);
}

export function isValidSolanaSignature(input: string): boolean {
  const trimmed = input.trim();
  return trimmed.length >= 80 && trimmed.length <= 92 && BASE58_REGEX.test(trimmed);
}

export function detectSeedType(input: string): "wallet" | "signature" | null {
  const trimmed = input.trim();
  if (isValidSolanaSignature(trimmed)) return "signature";
  if (isValidSolanaAddress(trimmed)) return "wallet";
  return null;
}

export function shortenAddress(addr: string, start = 4, end = 4): string {
  if (!addr || addr.length <= start + end + 3) return addr;
  return `${addr.slice(0, start)}...${addr.slice(-end)}`;
}

/**
 * Exact BigInt base-unit formatting — avoids floating-point approximation for token amounts.
 */
export function formatBaseUnits(rawAmount: string, decimals: number | null): string {
  try {
    const clean = rawAmount.replace(/[^0-9-]/g, "");
    if (!clean) return "0";
    if (decimals === null || decimals < 0) return `${clean} (raw units)`;
    const negative = clean.startsWith("-");
    const digits = negative ? clean.slice(1) : clean;
    if (decimals === 0) return negative ? `-${digits}` : digits;

    const padded = digits.padStart(decimals + 1, "0");
    const whole = padded.slice(0, padded.length - decimals);
    const fracRaw = padded.slice(padded.length - decimals);
    const fracTrimmed = fracRaw.replace(/0+$/, "");
    const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const result = fracTrimmed ? `${formattedWhole}.${fracTrimmed}` : formattedWhole;
    return negative ? `-${result}` : result;
  } catch {
    return `${rawAmount} (raw)`;
  }
}

export function formatSol(lamports: string): string {
  return formatBaseUnits(lamports, 9);
}

export function addBigIntStrings(a: string, b: string): string {
  try {
    return (BigInt(a || "0") + BigInt(b || "0")).toString();
  } catch {
    return a || "0";
  }
}

export function getSolscanTxUrl(signature: string, network: SolanaNetwork): string {
  const cluster = network === "devnet" ? "?cluster=devnet" : "";
  return `https://solscan.io/tx/${signature}${cluster}`;
}

export function getSolscanAccountUrl(address: string, network: SolanaNetwork): string {
  const cluster = network === "devnet" ? "?cluster=devnet" : "";
  return `https://solscan.io/account/${address}${cluster}`;
}

export function getSolanaExplorerTxUrl(signature: string, network: SolanaNetwork): string {
  const cluster = network === "devnet" ? "?cluster=devnet" : "";
  return `https://explorer.solana.com/tx/${signature}${cluster}`;
}

export const KNOWN_SOLANA_MINTS: Record<
  string,
  { symbol: string; name: string; decimals: number }
> = {
  So11111111111111111111111111111111111111112: {
    symbol: "SOL",
    name: "Wrapped SOL",
    decimals: 9,
  },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: {
    symbol: "USDC",
    name: "USD Coin",
    decimals: 6,
  },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: {
    symbol: "USDT",
    name: "Tether USD",
    decimals: 6,
  },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: {
    symbol: "JUP",
    name: "Jupiter",
    decimals: 6,
  },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: {
    symbol: "BONK",
    name: "Bonk",
    decimals: 5,
  },
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: {
    symbol: "mSOL",
    name: "Marinade Staked SOL",
    decimals: 9,
  },
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: {
    symbol: "JitoSOL",
    name: "Jito Staked SOL",
    decimals: 9,
  },
};

export const KNOWN_SOLANA_PROGRAMS: Record<
  string,
  { label: string; source: string }
> = {
  "11111111111111111111111111111111": {
    label: "System Program",
    source: "Solana Native",
  },
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: {
    label: "SPL Token Program",
    source: "Solana Native",
  },
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: {
    label: "SPL Token-2022 Program",
    source: "Solana Native",
  },
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: {
    label: "Associated Token Program",
    source: "Solana Native",
  },
  ComputeBudget111111111111111111111111111111: {
    label: "Compute Budget Program",
    source: "Solana Native",
  },
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: {
    label: "Jupiter Aggregator v6",
    source: "Solana Registry",
  },
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: {
    label: "Orca Whirlpool",
    source: "Solana Registry",
  },
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": {
    label: "Raydium Liquidity Pool V4",
    source: "Solana Registry",
  },
  MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr: {
    label: "SPL Memo Program",
    source: "Solana Native",
  },
};

export function getKnownProgramLabel(
  address: string
): { label: string; source: string } | null {
  return KNOWN_SOLANA_PROGRAMS[address] ?? null;
}

export function getKnownMintInfo(
  mint: string
): { symbol: string; name: string; decimals: number } | null {
  return KNOWN_SOLANA_MINTS[mint] ?? null;
}
