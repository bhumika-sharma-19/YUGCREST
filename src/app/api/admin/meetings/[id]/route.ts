import { connection, NextResponse } from "next/server";
import { hasAnyPermission, requireApiSession } from "@/lib/auth/rbac";
import { updateMeetingSchema } from "@/lib/meetings/schema";
import { MeetingServiceError, updateMeeting } from "@/lib/meetings/service";
import { parseInput } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) return authResult.response;

  if (
    !hasAnyPermission(authResult.context, [
      "leads.update",
      "clients.update",
      "leads.manage",
    ])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden" },
      { status: 403 }
    );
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

  const parsed = parseInput(updateMeetingSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

  try {
    const result = await updateMeeting(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof MeetingServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update meeting:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update meeting." },
      { status: 500 }
    );
  }
}
