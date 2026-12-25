import { NextResponse } from "next/server";
import { listAllWallets } from "@/lib/db/repositories";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const wallets = listAllWallets(200);
    return NextResponse.json({ wallets });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list wallets" },
      { status: 500 }
    );
  }
}
