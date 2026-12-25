import { NextRequest, NextResponse } from "next/server";
import { expandWalletInInvestigation } from "@/lib/engine/investigation-engine";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { walletAddress?: string; txLimit?: number };
    if (!body.walletAddress?.trim()) {
      return NextResponse.json(
        { error: "walletAddress is required" },
        { status: 400 }
      );
    }

    const result = await expandWalletInInvestigation(
      id,
      body.walletAddress.trim(),
      body.txLimit ?? 15
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to expand wallet" },
      { status: 500 }
    );
  }
}
