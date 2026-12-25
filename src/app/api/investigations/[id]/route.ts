import { NextRequest, NextResponse } from "next/server";
import {
  deleteInvestigationRecord,
  getInvestigationById,
  listEvidenceItems,
  listInvestigationEvents,
  listInvestigationRelationships,
  listInvestigationTransactions,
  listInvestigationTransfers,
  listInvestigationWallets,
  listReports,
  updateInvestigationRecord,
} from "@/lib/db/repositories";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const investigation = getInvestigationById(id);
    if (!investigation) {
      return NextResponse.json({ error: "Investigation not found" }, { status: 404 });
    }

    return NextResponse.json({
      investigation,
      wallets: listInvestigationWallets(id),
      transactions: listInvestigationTransactions(id),
      transfers: listInvestigationTransfers(id),
      relationships: listInvestigationRelationships(id),
      events: listInvestigationEvents(id),
      evidence: listEvidenceItems({ investigationId: id }),
      reports: listReports(id),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load investigation" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      notes?: string;
      isPinned?: boolean;
    };
    const updated = updateInvestigationRecord(id, body);
    if (!updated) {
      return NextResponse.json({ error: "Investigation not found" }, { status: 404 });
    }
    return NextResponse.json({ investigation: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update investigation" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    deleteInvestigationRecord(id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete investigation" },
      { status: 500 }
    );
  }
}
