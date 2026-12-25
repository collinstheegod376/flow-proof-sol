import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/local-store";
import {
  listAllWallets,
  listInvestigations,
  listReports,
} from "@/lib/db/repositories";
import { getStorageStats, readSettings } from "@/lib/db/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const investigations = listInvestigations();
    const wallets = listAllWallets(12);
    const reports = listReports().slice(0, 8);
    const storage = getStorageStats();
    const settings = readSettings();

    const db = getDb();
    const recentActivity = db
      .prepare(
        `SELECT id, entity_type, entity_id, action, details, created_at
         FROM audit_logs
         ORDER BY created_at DESC
         LIMIT 20`
      )
      .all() as Array<{
      id: string;
      entity_type: string;
      entity_id: string;
      action: string;
      details: string;
      created_at: string;
    }>;

    return NextResponse.json({
      kpis: {
        totalInvestigations: storage.counts.investigations,
        trackedWallets: storage.counts.wallets,
        verifiedTransactions: storage.counts.transactions,
        generatedReports: storage.counts.reports,
        evidenceItems: storage.counts.evidence,
      },
      investigations,
      wallets,
      reports,
      recentActivity: recentActivity.map((a) => ({
        id: a.id,
        entityType: a.entity_type,
        entityId: a.entity_id,
        action: a.action,
        details: a.details,
        createdAt: a.created_at,
      })),
      apiStatus: {
        heliusConfigured: Boolean(settings.heliusApiKey?.trim()),
        llmConfigured: Boolean(settings.llmApiKey?.trim()),
        rpcUrl: settings.solanaRpcUrl,
        dataDirectory: storage.dataDirectory,
        totalBytes: storage.totalBytes,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
