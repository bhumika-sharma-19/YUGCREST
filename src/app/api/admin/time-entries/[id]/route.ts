import { connection, NextResponse } from "next/server";
import { hasAnyPermission, requireApiSession } from "@/lib/auth/rbac";
import {
  deleteTimeEntry,
  TimeEntryServiceError,
} from "@/lib/time-entries/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (
    !hasAnyPermission(authResult.context, [
      "tasks.update",
      "projects.update",
      "tasks.manage",
      "projects.manage",
    ])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: insufficient permissions to delete time entry." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    await deleteTimeEntry(id, authResult.context, { ipAddress });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof TimeEntryServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to delete time entry:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to delete time entry." },
      { status: 500 }
    );
  }
}
