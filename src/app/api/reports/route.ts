import { NextRequest, NextResponse } from "next/server";
import {
  createReportRecord,
  getInvestigationById,
  listReports,
  updateReportRecord,
} from "@/lib/db/repositories";
import { readSettings } from "@/lib/db/settings";
import { saveReportFile } from "@/lib/db/local-store";
import {
  buildDefaultReportSections,
  renderPrintableReportHtml,
} from "@/lib/reports/report-builder";
import type { ReportSectionConfig } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const investigationId = searchParams.get("investigationId") ?? undefined;
    const reports = listReports(investigationId);
    return NextResponse.json({ reports });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list reports" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      investigationId?: string;
      title?: string;
      caseName?: string;
      clientName?: string;
      analystName?: string;
      matterId?: string;
      templateType?: string;
      sections?: ReportSectionConfig[];
    };

    if (!body.investigationId) {
      return NextResponse.json(
        { error: "investigationId is required" },
        { status: 400 }
      );
    }

    const inv = getInvestigationById(body.investigationId);
    if (!inv) {
      return NextResponse.json(
        { error: "Investigation not found" },
        { status: 404 }
      );
    }

    const settings = readSettings();
    const sections =
      body.sections && body.sections.length > 0
        ? body.sections
        : buildDefaultReportSections(inv.id);

    const created = createReportRecord({
      investigationId: inv.id,
      title: body.title?.trim() || `${inv.title} — Investigation Report`,
      caseName: body.caseName?.trim() || inv.title,
      clientName: body.clientName?.trim() || settings.organization,
      analystName: body.analystName?.trim() || settings.analystName,
      matterId: body.matterId?.trim() || `MATTER-${inv.id.slice(0, 6).toUpperCase()}`,
      templateType: body.templateType?.trim() || "Investigative Memorandum",
      sections,
      dataCutoffAt: inv.dataCutoffAt ?? new Date().toISOString(),
    });

    const html = renderPrintableReportHtml(created);
    const fileLocation = saveReportFile(created.reportCode, html, "html");
    const finalReport = updateReportRecord(created.id, { fileLocation }) ?? created;

    return NextResponse.json({ report: finalReport }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create report" },
      { status: 500 }
    );
  }
}
