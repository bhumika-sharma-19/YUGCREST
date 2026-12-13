import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import { updateLeadActivitySchema } from "@/lib/leads/schema";
import {
  LeadServiceError,
  toggleLeadActivityCompletion,
} from "@/lib/leads/service";
import { parseInput } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; activityId: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("leads.update");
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

  const parsed = parseInput(updateLeadActivitySchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id, activityId } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const activity = await toggleLeadActivityCompletion(
      id,
      activityId,
      parsed.data.action === "complete",
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, activity });
  } catch (error) {
    if (error instanceof LeadServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update lead activity:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update lead activity." },
      { status: 500 }
    );
  }
}
