import { NextRequest, NextResponse } from "next/server";
import { verifySingleTransactionRpc } from "@/lib/engine/investigation-engine";
import type { SolanaNetwork } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      signature?: string;
      network?: SolanaNetwork;
    };
    if (!body.signature?.trim()) {
      return NextResponse.json({ error: "signature is required" }, { status: 400 });
    }
    const result = await verifySingleTransactionRpc(
      body.signature.trim(),
      body.network ?? "mainnet-beta"
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 }
    );
  }
}
