import { NextRequest, NextResponse } from "next/server";
import { generateGroundedExplanation } from "@/lib/ai/grounding";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { question?: string };
    const question =
      body.question?.trim() ||
      "Summarize the observed asset movements, key wallet relationships, and evidence limitations in this investigation.";

    const response = await generateGroundedExplanation(id, question);
    return NextResponse.json(response);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI analysis failed" },
      { status: 500 }
    );
  }
}
