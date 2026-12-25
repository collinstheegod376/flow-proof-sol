import {
  getDb,
  newId,
  saveRawProviderResponse,
  logAudit,
} from "../db/local-store";
import { readSettings } from "../db/settings";
import {
  createInvestigationRecord,
  getInvestigationById,
  linkWalletToInvestigation,
  updateInvestigationRecord,
  upsertWallet,
} from "../db/repositories";
import {
  fetchHeliusAddressTransactions,
  fetchHeliusTransactionsBySignatures,
} from "../blockchain/helius";
import {
  getRpcSignaturesForAddress,
  getRpcTransaction,
  getRpcWalletBalances,
  resolveRpcEndpoint,
} from "../blockchain/solana-rpc";
import {
  normalizeHeliusTransaction,
  normalizeRpcTransaction,
  type NormalizedTransactionInput,
} from "../blockchain/normalizer";
import {
  addBigIntStrings,
  detectSeedType,
  getKnownProgramLabel,
  getSolscanTxUrl,
  shortenAddress,
} from "../blockchain/solana-utils";
import type {
  InvestigationRecord,
  RelationshipType,
  SolanaNetwork,
  WalletRole,
} from "../types";

export interface RunInvestigationInput {
  seedInput: string;
  network?: SolanaNetwork;
  title?: string;
  notes?: string;
  txLimit?: number;
}

export interface RunInvestigationResult {
  investigation: InvestigationRecord;
  txRetrieved: number;
  transfersExtracted: number;
  warnings: string[];
}

export async function runNewInvestigation(
  input: RunInvestigationInput
): Promise<RunInvestigationResult> {
  const seed = input.seedInput.trim();
  const seedType = detectSeedType(seed);
  if (!seedType) {
    throw new Error(
      "Invalid Solana input. Provide a valid Base58 wallet address (32–44 chars) or transaction signature (80–92 chars)."
    );
  }

  const settings = readSettings();
  const network: SolanaNetwork = input.network ?? settings.defaultNetwork ?? "mainnet-beta";
  const txLimit = Math.min(Math.max(input.txLimit ?? settings.defaultTxLimit ?? 30, 1), 100);
  const title =
    input.title?.trim() ||
    (seedType === "wallet"
      ? `Wallet Investigation · ${shortenAddress(seed, 6, 4)}`
      : `Transaction Trace · ${shortenAddress(seed, 6, 6)}`);

  const investigation = createInvestigationRecord({
    title,
    notes: input.notes ?? "",
    network,
    seedInput: seed,
    seedType,
    status: "running",
  });

  return ingestIntoInvestigation({
    investigationId: investigation.id,
    targetInput: seed,
    targetType: seedType,
    network,
    txLimit,
    isSeed: true,
  });
}

export async function expandWalletInInvestigation(
  investigationId: string,
  walletAddress: string,
  txLimit = 20
): Promise<RunInvestigationResult> {
  const inv = getInvestigationById(investigationId);
  if (!inv) {
    throw new Error("Investigation not found.");
  }
  return ingestIntoInvestigation({
    investigationId: inv.id,
    targetInput: walletAddress.trim(),
    targetType: "wallet",
    network: inv.network,
    txLimit: Math.min(Math.max(txLimit, 1), 50),
    isSeed: false,
  });
}

async function ingestIntoInvestigation(params: {
  investigationId: string;
  targetInput: string;
  targetType: "wallet" | "signature";
  network: SolanaNetwork;
  txLimit: number;
  isSeed: boolean;
}): Promise<RunInvestigationResult> {
  const settings = readSettings();
  const rpcEndpoint = resolveRpcEndpoint(params.network, settings.solanaRpcUrl);
  const heliusKey = settings.heliusApiKey?.trim() || "";
  const warnings: string[] = [];
  const normalizedTxs: NormalizedTransactionInput[] = [];

  // Stage 1 — Retrieve & Stage 2 — Normalize
  try {
    if (params.targetType === "signature") {
      let fetched = false;
      if (heliusKey) {
        try {
          const heliusTxs = await fetchHeliusTransactionsBySignatures(
            heliusKey,
            [params.targetInput],
            params.network
          );
          if (heliusTxs.length > 0) {
            const rawPath = saveRawProviderResponse(
              "helius",
              params.targetInput,
              heliusTxs[0]
            );
            normalizedTxs.push(
              normalizeHeliusTransaction(heliusTxs[0], params.network, rawPath)
            );
            fetched = true;
          }
        } catch (err) {
          warnings.push(
            `Helius lookup failed (${err instanceof Error ? err.message : String(err)}); falling back to Solana RPC.`
          );
        }
      }

      if (!fetched) {
        const rpcTx = await getRpcTransaction(rpcEndpoint, params.targetInput);
        if (rpcTx) {
          const rawPath = saveRawProviderResponse("solana-rpc", params.targetInput, rpcTx);
          normalizedTxs.push(
            normalizeRpcTransaction(
              rpcTx,
              params.targetInput,
              params.network,
              rawPath,
              "verified_rpc"
            )
          );
        } else {
          warnings.push(
            "Transaction signature was not found on the selected Solana RPC endpoint."
          );
        }
      }
    } else {
      // Wallet address investigation
      let usedHelius = false;
      if (heliusKey) {
        try {
          const heliusTxs = await fetchHeliusAddressTransactions(
            heliusKey,
            params.targetInput,
            params.network,
            params.txLimit
          );
          const rawPath = saveRawProviderResponse(
            "helius_addr",
            params.targetInput,
            heliusTxs
          );
          for (const htx of heliusTxs) {
            normalizedTxs.push(
              normalizeHeliusTransaction(htx, params.network, rawPath)
            );
          }
          usedHelius = true;
        } catch (err) {
          warnings.push(
            `Helius retrieval failed (${err instanceof Error ? err.message : String(err)}); falling back to Solana RPC.`
          );
        }
      } else {
        warnings.push(
          "No Helius API key configured in Settings. Using direct Solana RPC (rate-limited for large histories; add a Helius key in Settings for faster enhanced parsing)."
        );
      }

      if (!usedHelius) {
        const sigs = await getRpcSignaturesForAddress(
          rpcEndpoint,
          params.targetInput,
          Math.min(params.txLimit, 20)
        );
        if (sigs.length === 0) {
          warnings.push("No transaction signatures returned by Solana RPC for this address.");
        }

        // Fetch parsed transactions sequentially in small batches to respect public RPC rate limits
        const cap = Math.min(sigs.length, 15);
        if (sigs.length > cap) {
          warnings.push(
            `Public Solana RPC cap applied: fetched ${cap} of ${sigs.length} recent signatures to avoid rate-limit blocks.`
          );
        }

        let failedFetches = 0;
        for (let i = 0; i < cap; i++) {
          const sig = sigs[i];
          try {
            const rpcTx = await getRpcTransaction(rpcEndpoint, sig.signature);
            if (rpcTx) {
              const rawPath = saveRawProviderResponse(
                "solana-rpc",
                sig.signature,
                rpcTx
              );
              normalizedTxs.push(
                normalizeRpcTransaction(
                  rpcTx,
                  sig.signature,
                  params.network,
                  rawPath,
                  "verified_rpc"
                )
              );
            }
          } catch {
            failedFetches++;
          }
        }
        if (failedFetches > 0) {
          warnings.push(
            `${failedFetches} transaction(s) could not be fetched from Solana RPC due to rate limits or timeouts.`
          );
        }
      }
    }

    // Stage 3 — Optional RPC cross-check verification for top Helius transactions
    if (
      settings.autoVerifyRpc &&
      normalizedTxs.some((t) => t.verificationStatus === "provider_parsed")
    ) {
      const toVerify = normalizedTxs
        .filter((t) => t.verificationStatus === "provider_parsed")
        .slice(0, 5);
      for (const tx of toVerify) {
        try {
          const rpcCheck = await getRpcTransaction(rpcEndpoint, tx.signature);
          if (rpcCheck) {
            tx.verificationStatus = "verified_rpc";
            if (rpcCheck.slot) tx.slot = rpcCheck.slot;
          }
        } catch {
          // Keep as provider_parsed if RPC rate-limits cross-check
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    warnings.push(`Blockchain retrieval error: ${msg}`);
    const updated = updateInvestigationRecord(params.investigationId, {
      status: normalizedTxs.length > 0 ? "partial" : "failed",
      dataCutoffAt: new Date().toISOString(),
      incompleteReason: warnings.join(" "),
    })!;
    return {
      investigation: updated,
      txRetrieved: normalizedTxs.length,
      transfersExtracted: 0,
      warnings,
    };
  }

  // Persist transactions, transfers, wallets, relationships, events, and evidence
  const transfersExtracted = persistNormalizedData(
    params.investigationId,
    params.targetInput,
    params.targetType,
    params.network,
    normalizedTxs,
    params.isSeed
  );

  // Fetch current balance profile for the target wallet (if wallet)
  if (params.targetType === "wallet") {
    try {
      const balances = await getRpcWalletBalances(rpcEndpoint, params.targetInput);
      const knownProg = getKnownProgramLabel(params.targetInput);
      const wallet = upsertWallet({
        address: params.targetInput,
        network: params.network,
        label: knownProg?.label ?? null,
        labelSource: knownProg?.source ?? null,
        solBalanceLamports: balances.solBalanceLamports,
        tokenBalances: balances.tokenBalances,
        txCount: normalizedTxs.length,
      });
      linkWalletToInvestigation(
        params.investigationId,
        wallet.id,
        params.isSeed ? "seed" : "counterparty"
      );
    } catch {
      warnings.push("Current SOL/SPL wallet balance could not be retrieved from RPC.");
    }
  }

  const finalStatus =
    normalizedTxs.length === 0 && warnings.length > 0
      ? "partial"
      : warnings.length > 0
      ? "partial"
      : "completed";

  const updated = updateInvestigationRecord(params.investigationId, {
    status: finalStatus,
    dataCutoffAt: new Date().toISOString(),
    incompleteReason: warnings.length > 0 ? warnings.join(" ") : null,
  })!;

  logAudit(
    "investigation",
    params.investigationId,
    params.isSeed ? "ingested" : "expanded",
    `${normalizedTxs.length} txs, ${transfersExtracted} transfers, status=${finalStatus}`
  );

  return {
    investigation: updated,
    txRetrieved: normalizedTxs.length,
    transfersExtracted,
    warnings,
  };
}

export async function verifySingleTransactionRpc(
  signature: string,
  network: SolanaNetwork
): Promise<{ verified: boolean; status: string; message: string }> {
  const settings = readSettings();
  const rpcEndpoint = resolveRpcEndpoint(network, settings.solanaRpcUrl);
  const rpcTx = await getRpcTransaction(rpcEndpoint, signature);
  if (!rpcTx) {
    return {
      verified: false,
      status: "unverified",
      message: "Transaction not found on configured Solana RPC endpoint.",
    };
  }

  const db = getDb();
  const txStatus = rpcTx.meta?.err ? "failed" : "success";
  db.prepare(
    `UPDATE transactions
     SET verification_status = 'verified_rpc', status = ?, slot = ?
     WHERE signature = ? AND network = ?`
  ).run(txStatus, rpcTx.slot ?? 0, signature, network);

  db.prepare(
    `UPDATE evidence_items
     SET verification_status = 'verified_rpc'
     WHERE signature = ?`
  ).run(signature);

  return {
    verified: true,
    status: "verified_rpc",
    message: `Cross-checked against Solana RPC at slot ${rpcTx.slot}.`,
  };
}

function persistNormalizedData(
  investigationId: string,
  targetInput: string,
  targetType: "wallet" | "signature",
  network: SolanaNetwork,
  txs: NormalizedTransactionInput[],
  isSeed: boolean
): number {
  const db = getDb();
  let totalTransfers = 0;

  // Track wallet activity bounds
  const walletActivity = new Map<
    string,
    { first: string | null; last: string | null; count: number; role: WalletRole }
  >();

  const recordWalletActivity = (
    address: string,
    blockTime: string | null,
    role: WalletRole
  ) => {
    const existing = walletActivity.get(address);
    if (!existing) {
      walletActivity.set(address, {
        first: blockTime,
        last: blockTime,
        count: 1,
        role,
      });
      return;
    }
    existing.count += 1;
    if (blockTime) {
      if (!existing.first || blockTime < existing.first) existing.first = blockTime;
      if (!existing.last || blockTime > existing.last) existing.last = blockTime;
    }
    if (role === "seed") existing.role = "seed";
  };

  // Edge accumulator for typed relationship classification
  const pairStats = new Map<
    string,
    {
      source: string;
      target: string;
      solCount: number;
      splCount: number;
      totalSolLamports: string;
      assets: Set<string>;
      signatures: Set<string>;
      firstSeen: string | null;
      lastSeen: string | null;
    }
  >();

  for (const tx of txs) {
    // Upsert transaction
    const existingTx = db
      .prepare(`SELECT id FROM transactions WHERE network = ? AND signature = ?`)
      .get(network, tx.signature) as { id: string } | undefined;

    let txId: string;
    if (existingTx) {
      txId = existingTx.id;
      db.prepare(
        `UPDATE transactions SET verification_status = ?, retrieved_at = ? WHERE id = ?`
      ).run(tx.verificationStatus, tx.retrievedAt, txId);
    } else {
      txId = newId();
      db.prepare(
        `INSERT INTO transactions
          (id, network, signature, slot, block_time, status, fee_lamports, source_provider, verification_status, retrieved_at, raw_file_path)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        txId,
        network,
        tx.signature,
        tx.slot,
        tx.blockTime,
        tx.status,
        tx.feeLamports,
        tx.sourceProvider,
        tx.verificationStatus,
        tx.retrievedAt,
        tx.rawFilePath
      );
    }

    // Link transaction to investigation
    db.prepare(
      `INSERT OR IGNORE INTO investigation_transactions (investigation_id, transaction_id)
       VALUES (?, ?)`
    ).run(investigationId, txId);

    // Replace transfers for this transaction so re-runs don't duplicate
    db.prepare(`DELETE FROM transfers WHERE transaction_id = ?`).run(txId);

    for (const tr of tx.transfers) {
      totalTransfers++;
      db.prepare(
        `INSERT INTO transfers
          (id, transaction_id, signature, source_address, destination_address, asset_mint, asset_symbol, amount_raw, decimals, decimals_verified, amount_display, transfer_type, instruction_index, slot, block_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        txId,
        tx.signature,
        tr.sourceAddress,
        tr.destinationAddress,
        tr.assetMint,
        tr.assetSymbol,
        tr.amountRaw,
        tr.decimals,
        tr.decimalsVerified ? 1 : 0,
        tr.amountDisplay,
        tr.transferType,
        tr.instructionIndex,
        tr.slot,
        tr.blockTime
      );

      recordWalletActivity(
        tr.sourceAddress,
        tr.blockTime,
        isSeed && targetType === "wallet" && tr.sourceAddress === targetInput
          ? "seed"
          : "counterparty"
      );
      recordWalletActivity(
        tr.destinationAddress,
        tr.blockTime,
        isSeed && targetType === "wallet" && tr.destinationAddress === targetInput
          ? "seed"
          : "counterparty"
      );

      // Accumulate directed relationship
      const key = `${tr.sourceAddress}->${tr.destinationAddress}`;
      const stat = pairStats.get(key) ?? {
        source: tr.sourceAddress,
        target: tr.destinationAddress,
        solCount: 0,
        splCount: 0,
        totalSolLamports: "0",
        assets: new Set<string>(),
        signatures: new Set<string>(),
        firstSeen: tr.blockTime,
        lastSeen: tr.blockTime,
      };
      if (tr.transferType === "sol") {
        stat.solCount += 1;
        stat.totalSolLamports = addBigIntStrings(stat.totalSolLamports, tr.amountRaw);
      } else {
        stat.splCount += 1;
      }
      stat.assets.add(tr.assetSymbol);
      stat.signatures.add(tx.signature);
      if (tr.blockTime) {
        if (!stat.firstSeen || tr.blockTime < stat.firstSeen) stat.firstSeen = tr.blockTime;
        if (!stat.lastSeen || tr.blockTime > stat.lastSeen) stat.lastSeen = tr.blockTime;
      }
      pairStats.set(key, stat);

      // Timeline event
      db.prepare(
        `INSERT INTO investigation_events
          (id, investigation_id, transaction_id, signature, event_type, summary, occurred_at, details_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        investigationId,
        txId,
        tx.signature,
        tr.transferType === "sol" ? "sol_transfer" : "spl_transfer",
        `${shortenAddress(tr.sourceAddress)} → ${shortenAddress(tr.destinationAddress)} · ${tr.amountDisplay} ${tr.assetSymbol}`,
        tr.blockTime,
        JSON.stringify({
          source: tr.sourceAddress,
          destination: tr.destinationAddress,
          assetSymbol: tr.assetSymbol,
          assetMint: tr.assetMint,
          amountRaw: tr.amountRaw,
          amountDisplay: tr.amountDisplay,
          decimalsVerified: tr.decimalsVerified,
          status: tx.status,
        })
      );
    }

    // Program interactions (notable non-native programs)
    if (targetType === "wallet") {
      for (const progId of tx.involvedPrograms.slice(0, 3)) {
        const known = getKnownProgramLabel(progId);
        if (!known) continue;
        recordWalletActivity(progId, tx.blockTime, "program");
        upsertRelationship(db, {
          investigationId,
          sourceAddress: targetInput,
          targetAddress: progId,
          relationshipType: "program_interaction",
          txCount: 1,
          totalSolLamports: "0",
          assets: [known.label],
          evidenceSignatures: [tx.signature],
          firstSeenAt: tx.blockTime,
          lastSeenAt: tx.blockTime,
        });
      }
    }

    // Auto-record transaction evidence item
    const evExists = db
      .prepare(
        `SELECT id FROM evidence_items WHERE investigation_id = ? AND signature = ? AND evidence_type = 'transaction'`
      )
      .get(investigationId, tx.signature);

    if (!evExists) {
      const summaryLine =
        tx.transfers.length > 0
          ? tx.transfers
              .map(
                (t) =>
                  `${shortenAddress(t.sourceAddress)} → ${shortenAddress(t.destinationAddress)} (${t.amountDisplay} ${t.assetSymbol})`
              )
              .join("; ")
          : `Transaction with ${tx.involvedPrograms.length} program interaction(s), status: ${tx.status}`;

      db.prepare(
        `INSERT INTO evidence_items
          (id, investigation_id, transaction_id, signature, wallet_address, evidence_type, title, content, source_url, verification_status, collected_at)
         VALUES (?, ?, ?, ?, ?, 'transaction', ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        investigationId,
        txId,
        tx.signature,
        targetType === "wallet" ? targetInput : tx.transfers[0]?.sourceAddress ?? null,
        `Tx ${shortenAddress(tx.signature, 8, 6)}`,
        summaryLine,
        getSolscanTxUrl(tx.signature, network),
        tx.verificationStatus,
        tx.retrievedAt
      );
    }
  }

  // Persist wallets & links
  for (const [address, meta] of walletActivity.entries()) {
    const knownProg = getKnownProgramLabel(address);
    const wallet = upsertWallet({
      address,
      network,
      label: knownProg?.label ?? null,
      labelSource: knownProg?.source ?? null,
      firstObservedAt: meta.first,
      lastObservedAt: meta.last,
      txCount: meta.count,
    });
    linkWalletToInvestigation(investigationId, wallet.id, meta.role);
  }

  // Persist typed relationships
  for (const stat of pairStats.values()) {
    const sigCount = stat.signatures.size;
    let relType: RelationshipType = "direct_transfer";
    if (sigCount >= 2) {
      relType = "repeated_interaction";
    } else if (stat.splCount > 0 && stat.solCount === 0) {
      relType = "token_transfer";
    } else {
      relType = "direct_transfer";
    }

    upsertRelationship(db, {
      investigationId,
      sourceAddress: stat.source,
      targetAddress: stat.target,
      relationshipType: relType,
      txCount: sigCount,
      totalSolLamports: stat.totalSolLamports,
      assets: Array.from(stat.assets),
      evidenceSignatures: Array.from(stat.signatures),
      firstSeenAt: stat.firstSeen,
      lastSeenAt: stat.lastSeen,
    });
  }

  return totalTransfers;
}

function upsertRelationship(
  db: ReturnType<typeof getDb>,
  rel: {
    investigationId: string;
    sourceAddress: string;
    targetAddress: string;
    relationshipType: RelationshipType;
    txCount: number;
    totalSolLamports: string;
    assets: string[];
    evidenceSignatures: string[];
    firstSeenAt: string | null;
    lastSeenAt: string | null;
  }
): void {
  const existing = db
    .prepare(
      `SELECT * FROM relationships
       WHERE investigation_id = ? AND source_address = ? AND target_address = ? AND relationship_type = ?`
    )
    .get(
      rel.investigationId,
      rel.sourceAddress,
      rel.targetAddress,
      rel.relationshipType
    ) as Record<string, unknown> | undefined;

  if (existing) {
    const prevAssets = new Set<string>(JSON.parse(String(existing.assets_json ?? "[]")));
    for (const a of rel.assets) prevAssets.add(a);
    const prevSigs = new Set<string>(
      JSON.parse(String(existing.evidence_signatures_json ?? "[]"))
    );
    for (const s of rel.evidenceSignatures) prevSigs.add(s);

    db.prepare(
      `UPDATE relationships
       SET tx_count = ?, total_sol_lamports = ?, assets_json = ?, evidence_signatures_json = ?,
           first_seen_at = COALESCE(?, first_seen_at), last_seen_at = COALESCE(?, last_seen_at)
       WHERE id = ?`
    ).run(
      prevSigs.size,
      addBigIntStrings(String(existing.total_sol_lamports ?? "0"), rel.totalSolLamports),
      JSON.stringify(Array.from(prevAssets)),
      JSON.stringify(Array.from(prevSigs)),
      rel.firstSeenAt,
      rel.lastSeenAt,
      String(existing.id)
    );
    return;
  }

  db.prepare(
    `INSERT INTO relationships
      (id, investigation_id, source_address, target_address, relationship_type, tx_count, total_sol_lamports, assets_json, evidence_signatures_json, first_seen_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    rel.investigationId,
    rel.sourceAddress,
    rel.targetAddress,
    rel.relationshipType,
    rel.txCount,
    rel.totalSolLamports,
    JSON.stringify(rel.assets),
    JSON.stringify(rel.evidenceSignatures),
    rel.firstSeenAt,
    rel.lastSeenAt
  );
}

