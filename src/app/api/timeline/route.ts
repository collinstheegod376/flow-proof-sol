import { NextRequest, NextResponse } from "next/server";
import {
  listAllRecentTransfers,
  listInvestigationTransfers,
} from "@/lib/db/repositories";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const investigationId = searchParams.get("investigationId");
    const transfers = investigationId
      ? listInvestigationTransfers(investigationId)
      : listAllRecentTransfers(200);
    return NextResponse.json({ transfers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load timeline" },
      { status: 500 }
    );
  }
}
