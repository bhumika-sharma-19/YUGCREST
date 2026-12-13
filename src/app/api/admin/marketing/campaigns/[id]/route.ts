import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import {
  CampaignServiceError,
  getCampaignSummary,
  updateCampaign,
} from "@/lib/marketing/campaigns";
import { updateCampaignSchema } from "@/lib/marketing/schema";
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
  const campaign = await getCampaignSummary(id);
  if (!campaign) {
    return NextResponse.json(
      { ok: false, error: "Campaign not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, campaign });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiSession();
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

  const parsed = parseInput(updateCampaignSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "archive" || parsed.data.action === "restore"
      ? "marketing.archive"
      : "marketing.update";

  if (!hasPermission(authResult.context, requiredPermission)) {
    return NextResponse.json(
      {
        ok: false,
        error: `Forbidden: missing permission '${requiredPermission}'`,
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const campaign = await updateCampaign(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, campaign });
  } catch (error) {
    if (error instanceof CampaignServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update campaign:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update campaign." },
      { status: 500 }
    );
  }
}
