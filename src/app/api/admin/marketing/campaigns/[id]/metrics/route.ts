import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  CampaignServiceError,
  createCampaignMetric,
  getCampaignDetail,
} from "@/lib/marketing/campaigns";
import { createCampaignMetricSchema } from "@/lib/marketing/schema";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("marketing.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const campaign = await getCampaignDetail(id);
  if (!campaign) {
    return NextResponse.json(
      { ok: false, error: "Campaign not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    totals: campaign.totals,
    metrics: campaign.metrics,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("marketing.create");
  if (!authResult.ok) {
    return authResult.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(createCampaignMetricSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const metric = await createCampaignMetric(
      id,
      parsed.data,
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, metric }, { status: 201 });
  } catch (error) {
    if (error instanceof CampaignServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create campaign metric:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to record campaign metric." },
      { status: 500 }
    );
  }
}
