import { NextRequest, NextResponse } from "next/server";
import {
  createEvidenceItem,
  deleteEvidenceItem,
  listEvidenceItems,
} from "@/lib/db/repositories";
import type { EvidenceType, VerificationStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const items = listEvidenceItems({
      investigationId: searchParams.get("investigationId") ?? undefined,
      evidenceType: searchParams.get("type") ?? undefined,
      search: searchParams.get("search") ?? undefined,
    });
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list evidence" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      investigationId?: string;
      transactionId?: string | null;
      signature?: string | null;
      walletAddress?: string | null;
      evidenceType?: EvidenceType;
      title?: string;
      content?: string;
      sourceUrl?: string | null;
      verificationStatus?: VerificationStatus;
    };

    if (!body.investigationId || !body.title?.trim()) {
      return NextResponse.json(
        { error: "investigationId and title are required" },
        { status: 400 }
      );
    }

    const item = createEvidenceItem({
      investigationId: body.investigationId,
      transactionId: body.transactionId,
      signature: body.signature,
      walletAddress: body.walletAddress,
      evidenceType: body.evidenceType ?? "note",
      title: body.title.trim(),
      content: body.content ?? "",
      sourceUrl: body.sourceUrl,
      verificationStatus: body.verificationStatus ?? "provider_parsed",
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save evidence" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }
    deleteEvidenceItem(id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete evidence" },
      { status: 500 }
    );
  }
}
