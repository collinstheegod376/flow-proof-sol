import { NextRequest, NextResponse } from "next/server";
import {
  deleteReportRecord,
  getInvestigationById,
  getReportById,
  listInvestigationRelationships,
  listInvestigationTransactions,
  listInvestigationTransfers,
  listInvestigationWallets,
  updateReportRecord,
} from "@/lib/db/repositories";
import { saveReportFile } from "@/lib/db/local-store";
import { renderPrintableReportHtml } from "@/lib/reports/report-builder";
import type { ReportSectionConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const report = getReportById(id);
    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    if (searchParams.get("format") === "html") {
      const html = renderPrintableReportHtml(report);
      return new NextResponse(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": `inline; filename="${report.reportCode}.html"`,
        },
      });
    }

    const investigation = getInvestigationById(report.investigationId);
    const wallets = listInvestigationWallets(report.investigationId);
    const transactions = listInvestigationTransactions(report.investigationId);
    const transfers = listInvestigationTransfers(report.investigationId);
    const relationships = listInvestigationRelationships(report.investigationId);

    return NextResponse.json({
      report,
      investigation,
      wallets,
      transactions,
      transfers,
      relationships,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load report" },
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
    const existing = getReportById(id);
    if (!existing) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    const body = (await request.json()) as Partial<{
      title: string;
      caseName: string;
      clientName: string;
      analystName: string;
      matterId: string;
      templateType: string;
      sections: ReportSectionConfig[];
      isRevoked: boolean;
    }>;

    const updated = updateReportRecord(existing.id, body);
    if (updated) {
      const html = renderPrintableReportHtml(updated);
      const fileLocation = saveReportFile(updated.reportCode, html, "html");
      const withFile = updateReportRecord(updated.id, { fileLocation }) ?? updated;
      return NextResponse.json({ report: withFile });
    }

    return NextResponse.json({ report: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update report" },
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
    const existing = getReportById(id);
    if (existing) {
      deleteReportRecord(existing.id);
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete report" },
      { status: 500 }
    );
  }
}
