import { NextRequest, NextResponse } from "next/server";
import { listInvestigations } from "@/lib/db/repositories";
import { runNewInvestigation } from "@/lib/engine/investigation-engine";
import type { SolanaNetwork } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? undefined;
    const status = searchParams.get("status") ?? undefined;
    const investigations = listInvestigations(search, status);
    return NextResponse.json({ investigations });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list investigations" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      seedInput?: string;
      network?: SolanaNetwork;
      title?: string;
      notes?: string;
      txLimit?: number;
    };

    if (!body.seedInput || !body.seedInput.trim()) {
      return NextResponse.json(
        { error: "Provide a Solana wallet address or transaction signature." },
        { status: 400 }
      );
    }

    const result = await runNewInvestigation({
      seedInput: body.seedInput,
      network: body.network ?? "mainnet-beta",
      title: body.title,
      notes: body.notes,
      txLimit: body.txLimit,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Investigation failed";
    const status = message.includes("Invalid Solana") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
