import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateLeadSchema } from "@/lib/leads/schema";
import {
  getLeadDetail,
  LeadServiceError,
  updateLead,
} from "@/lib/leads/service";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("leads.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const lead = await getLeadDetail(id);
  if (!lead) {
    return NextResponse.json(
      { ok: false, error: "Lead not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, lead });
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

  const parsed = parseInput(updateLeadSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "archive" || parsed.data.action === "restore"
      ? "leads.archive"
      : "leads.update";

  if (!hasPermission(authResult.context, requiredPermission)) {
    return NextResponse.json(
      {
        ok: false,
        error: `Forbidden: missing permission '${requiredPermission}'`,
      },
      { status: 403 }
    );
  }

  if (
    parsed.data.action === "update" &&
    parsed.data.status === "WON" &&
    !hasPermission(authResult.context, "clients.create")
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: missing permission 'clients.create' to mark a lead WON.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const lead = await updateLead(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, lead });
  } catch (error) {
    if (error instanceof LeadServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update lead:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update lead." },
      { status: 500 }
    );
  }
}
