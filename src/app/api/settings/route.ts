import { NextRequest, NextResponse } from "next/server";
import {
  getRecentApiUsage,
  getStorageStats,
  maskSecret,
  readSettings,
  writeSettings,
} from "@/lib/db/settings";
import { wipeAllLocalData } from "@/lib/db/local-store";
import {
  listAllWallets,
  listEvidenceItems,
  listInvestigations,
  listReports,
} from "@/lib/db/repositories";
import { testHeliusConnection } from "@/lib/blockchain/helius";
import { testSolanaRpcConnection } from "@/lib/blockchain/solana-rpc";
import type { LocalSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = readSettings();
    const storage = getStorageStats();
    const apiUsage = getRecentApiUsage(40);

    return NextResponse.json({
      settings: {
        ...settings,
        heliusApiKey: maskSecret(settings.heliusApiKey),
        llmApiKey: maskSecret(settings.llmApiKey),
        hasHeliusKey: Boolean(settings.heliusApiKey),
        hasLlmKey: Boolean(settings.llmApiKey),
      },
      storage,
      apiUsage,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<LocalSettings>;
    const patch: Partial<LocalSettings> = { ...body };

    // Do not overwrite real API keys with masked placeholder strings
    if (typeof patch.heliusApiKey === "string" && patch.heliusApiKey.includes("••••")) {
      delete patch.heliusApiKey;
    }
    if (typeof patch.llmApiKey === "string" && patch.llmApiKey.includes("••••")) {
      delete patch.llmApiKey;
    }

    const updated = writeSettings(patch);
    return NextResponse.json({
      settings: {
        ...updated,
        heliusApiKey: maskSecret(updated.heliusApiKey),
        llmApiKey: maskSecret(updated.llmApiKey),
        hasHeliusKey: Boolean(updated.heliusApiKey),
        hasLlmKey: Boolean(updated.llmApiKey),
      },
      saved: true,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action: "test-helius" | "test-rpc" | "export-backup" | "wipe-data";
    };
    const settings = readSettings();

    if (body.action === "test-helius") {
      const result = await testHeliusConnection(
        settings.heliusApiKey,
        settings.defaultNetwork
      );
      return NextResponse.json(result);
    }

    if (body.action === "test-rpc") {
      const result = await testSolanaRpcConnection(settings.solanaRpcUrl);
      return NextResponse.json(result);
    }

    if (body.action === "export-backup") {
      const backup = {
        exportedAt: new Date().toISOString(),
        version: "1.0",
        investigations: listInvestigations(),
        wallets: listAllWallets(1000),
        evidence: listEvidenceItems(),
        reports: listReports(),
      };
      return NextResponse.json({ backup });
    }

    if (body.action === "wipe-data") {
      wipeAllLocalData();
      return NextResponse.json({ wiped: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Settings action failed" },
      { status: 500 }
    );
  }
}
