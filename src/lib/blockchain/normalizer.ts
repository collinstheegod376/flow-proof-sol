import type { HeliusEnhancedTransaction } from "./helius";
import type { RpcInstruction, RpcParsedTransaction } from "./solana-rpc";
import type { SolanaNetwork, VerificationStatus } from "../types";
import { formatBaseUnits, getKnownMintInfo, getKnownProgramLabel } from "./solana-utils";

export interface NormalizedTransferInput {
  signature: string;
  sourceAddress: string;
  destinationAddress: string;
  assetMint: string;
  assetSymbol: string;
  amountRaw: string;
  decimals: number | null;
  decimalsVerified: boolean;
  amountDisplay: string;
  transferType: "sol" | "spl" | "program";
  instructionIndex: number;
  slot: number;
  blockTime: string | null;
}

export interface NormalizedTransactionInput {
  network: SolanaNetwork;
  signature: string;
  slot: number;
  blockTime: string | null;
  status: "success" | "failed";
  feeLamports: string;
  sourceProvider: string;
  verificationStatus: VerificationStatus;
  retrievedAt: string;
  rawFilePath: string | null;
  transfers: NormalizedTransferInput[];
  involvedPrograms: string[];
  participantAddresses: string[];
}

const SOL_MINT = "So11111111111111111111111111111111111111112";

export function normalizeHeliusTransaction(
  tx: HeliusEnhancedTransaction,
  network: SolanaNetwork,
  rawFilePath: string | null
): NormalizedTransactionInput {
  const retrievedAt = new Date().toISOString();
  const blockTime = tx.timestamp ? new Date(tx.timestamp * 1000).toISOString() : null;
  const status: "success" | "failed" = tx.transactionError ? "failed" : "success";
  const transfers: NormalizedTransferInput[] = [];
  const participants = new Set<string>();
  const programs = new Set<string>();

  if (tx.feePayer) participants.add(tx.feePayer);

  // Build decimals lookup from accountData tokenBalanceChanges when available
  const mintDecimals = new Map<string, number>();
  for (const acct of tx.accountData ?? []) {
    if (acct.account) participants.add(acct.account);
    for (const tbc of acct.tokenBalanceChanges ?? []) {
      if (tbc.mint && typeof tbc.rawTokenAmount?.decimals === "number") {
        mintDecimals.set(tbc.mint, tbc.rawTokenAmount.decimals);
      }
    }
  }

  let idx = 0;
  for (const nt of tx.nativeTransfers ?? []) {
    if (!nt.fromUserAccount || !nt.toUserAccount || !nt.amount) continue;
    if (nt.fromUserAccount === nt.toUserAccount) continue;
    const raw = BigInt(Math.round(nt.amount)).toString();
    participants.add(nt.fromUserAccount);
    participants.add(nt.toUserAccount);
    transfers.push({
      signature: tx.signature,
      sourceAddress: nt.fromUserAccount,
      destinationAddress: nt.toUserAccount,
      assetMint: SOL_MINT,
      assetSymbol: "SOL",
      amountRaw: raw,
      decimals: 9,
      decimalsVerified: true,
      amountDisplay: formatBaseUnits(raw, 9),
      transferType: "sol",
      instructionIndex: idx++,
      slot: tx.slot ?? 0,
      blockTime,
    });
  }

  for (const tt of tx.tokenTransfers ?? []) {
    const src = tt.fromUserAccount || tt.fromTokenAccount;
    const dst = tt.toUserAccount || tt.toTokenAccount;
    if (!src || !dst || src === dst || !tt.mint) continue;

    const known = getKnownMintInfo(tt.mint);
    const verifiedDecimals = mintDecimals.get(tt.mint) ?? known?.decimals ?? null;
    const decimalsVerified = verifiedDecimals !== null;

    // Convert numeric tokenAmount to exact base-unit integer string if decimals known
    let amountRaw = "0";
    let amountDisplay = String(tt.tokenAmount ?? 0);
    if (verifiedDecimals !== null && Number.isFinite(tt.tokenAmount)) {
      const scaled = Math.round(tt.tokenAmount * Math.pow(10, verifiedDecimals));
      amountRaw = BigInt(scaled).toString();
      amountDisplay = formatBaseUnits(amountRaw, verifiedDecimals);
    } else {
      amountRaw = String(tt.tokenAmount ?? "0");
    }

    participants.add(src);
    participants.add(dst);
    transfers.push({
      signature: tx.signature,
      sourceAddress: src,
      destinationAddress: dst,
      assetMint: tt.mint,
      assetSymbol: known?.symbol ?? `${tt.mint.slice(0, 4)}...${tt.mint.slice(-3)}`,
      amountRaw,
      decimals: verifiedDecimals,
      decimalsVerified,
      amountDisplay,
      transferType: "spl",
      instructionIndex: idx++,
      slot: tx.slot ?? 0,
      blockTime,
    });
  }

  for (const ix of tx.instructions ?? []) {
    if (ix.programId) {
      programs.add(ix.programId);
    }
  }

  return {
    network,
    signature: tx.signature,
    slot: tx.slot ?? 0,
    blockTime,
    status,
    feeLamports: String(tx.fee ?? 0),
    sourceProvider: "helius",
    verificationStatus: "provider_parsed",
    retrievedAt,
    rawFilePath,
    transfers,
    involvedPrograms: Array.from(programs),
    participantAddresses: Array.from(participants),
  };
}

/**
 * Instruction-level normalization for Solana JSON-RPC `jsonParsed` transactions.
 * Does NOT naively connect every account in accountKeys — only extracts transfers
 * supported by parsed instructions (System transfer, SPL transfer / transferChecked).
 */
export function normalizeRpcTransaction(
  tx: RpcParsedTransaction,
  signature: string,
  network: SolanaNetwork,
  rawFilePath: string | null,
  verificationStatus: VerificationStatus = "verified_rpc"
): NormalizedTransactionInput {
  const retrievedAt = new Date().toISOString();
  const blockTime = tx.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null;
  const status: "success" | "failed" = tx.meta?.err ? "failed" : "success";
  const transfers: NormalizedTransferInput[] = [];
  const participants = new Set<string>();
  const programs = new Set<string>();

  const accountKeys = (tx.transaction?.message?.accountKeys ?? []).map((k) =>
    typeof k === "string" ? k : k.pubkey
  );

  // Map token account pubkey -> owner + mint + decimals from pre/post token balances
  const tokenAccountMeta = new Map<
    string,
    { owner?: string; mint: string; decimals: number }
  >();
  for (const tb of [
    ...(tx.meta?.preTokenBalances ?? []),
    ...(tx.meta?.postTokenBalances ?? []),
  ]) {
    const pubkey = accountKeys[tb.accountIndex];
    if (pubkey) {
      tokenAccountMeta.set(pubkey, {
        owner: tb.owner,
        mint: tb.mint,
        decimals: tb.uiTokenAmount.decimals,
      });
    }
  }

  // Collect top-level + inner instructions
  const allInstructions: RpcInstruction[] = [
    ...(tx.transaction?.message?.instructions ?? []),
  ];
  for (const inner of tx.meta?.innerInstructions ?? []) {
    for (const ix of inner.instructions ?? []) {
      allInstructions.push(ix);
    }
  }

  let idx = 0;
  for (const ix of allInstructions) {
    if (ix.programId) {
      programs.add(ix.programId);
    }

    const parsedType = ix.parsed?.type;
    const info = ix.parsed?.info ?? {};

    // Native SOL transfer
    if (
      (ix.program === "system" || ix.programId === "11111111111111111111111111111111") &&
      (parsedType === "transfer" || parsedType === "transferWithSeed")
    ) {
      const source = String(info.source ?? "");
      const destination = String(info.destination ?? "");
      const lamports = info.lamports !== undefined ? String(info.lamports) : "0";
      if (source && destination && source !== destination && lamports !== "0") {
        participants.add(source);
        participants.add(destination);
        transfers.push({
          signature,
          sourceAddress: source,
          destinationAddress: destination,
          assetMint: SOL_MINT,
          assetSymbol: "SOL",
          amountRaw: lamports,
          decimals: 9,
          decimalsVerified: true,
          amountDisplay: formatBaseUnits(lamports, 9),
          transferType: "sol",
          instructionIndex: idx++,
          slot: tx.slot ?? 0,
          blockTime,
        });
      }
      continue;
    }

    // SPL Token transfer or transferChecked
    if (
      (ix.program === "spl-token" ||
        ix.programId === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" ||
        ix.programId === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb") &&
      (parsedType === "transfer" || parsedType === "transferChecked")
    ) {
      const srcAcct = String(info.source ?? "");
      const dstAcct = String(info.destination ?? "");
      const srcMeta = tokenAccountMeta.get(srcAcct);
      const dstMeta = tokenAccountMeta.get(dstAcct);

      const source = String(info.authority ?? srcMeta?.owner ?? srcAcct);
      const destination = String(dstMeta?.owner ?? dstAcct);
      const mint = String(info.mint ?? srcMeta?.mint ?? dstMeta?.mint ?? "UNKNOWN_MINT");

      const tokenAmountObj = info.tokenAmount as
        | { amount?: string; decimals?: number }
        | undefined;
      const rawAmount = String(tokenAmountObj?.amount ?? info.amount ?? "0");

      const known = getKnownMintInfo(mint);
      const decimals =
        typeof tokenAmountObj?.decimals === "number"
          ? tokenAmountObj.decimals
          : srcMeta?.decimals ?? dstMeta?.decimals ?? known?.decimals ?? null;

      if (source && destination && source !== destination && rawAmount !== "0") {
        participants.add(source);
        participants.add(destination);
        transfers.push({
          signature,
          sourceAddress: source,
          destinationAddress: destination,
          assetMint: mint,
          assetSymbol: known?.symbol ?? (mint === "UNKNOWN_MINT" ? "SPL" : `${mint.slice(0, 4)}...${mint.slice(-3)}`),
          amountRaw: rawAmount,
          decimals,
          decimalsVerified: decimals !== null,
          amountDisplay: formatBaseUnits(rawAmount, decimals),
          transferType: "spl",
          instructionIndex: idx++,
          slot: tx.slot ?? 0,
          blockTime,
        });
      }
    }
  }

  // Filter out pure native system programs from notable program interactions
  const notablePrograms = Array.from(programs).filter((p) => {
    const known = getKnownProgramLabel(p);
    return !known || known.source !== "Solana Native";
  });

  return {
    network,
    signature,
    slot: tx.slot ?? 0,
    blockTime,
    status,
    feeLamports: String(tx.meta?.fee ?? 0),
    sourceProvider: "solana-rpc",
    verificationStatus,
    retrievedAt,
    rawFilePath,
    transfers,
    involvedPrograms: notablePrograms,
    participantAddresses: Array.from(participants),
  };
}
