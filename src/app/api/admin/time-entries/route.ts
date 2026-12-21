import { connection, NextResponse } from "next/server";
import { hasAnyPermission, requireApiSession } from "@/lib/auth/rbac";
import {
  createTimeEntrySchema,
  timeEntriesQuerySchema,
} from "@/lib/time-entries/schema";
import {
  createTimeEntry,
  listTimeEntries,
  TimeEntryServiceError,
} from "@/lib/time-entries/service";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (
    !hasAnyPermission(authResult.context, [
      "tasks.read",
      "projects.read",
      "team.read",
    ])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: delivery or team read permission required." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(timeEntriesQuerySchema, {
    taskId: searchParams.get("taskId") ?? undefined,
    projectId: searchParams.get("projectId") ?? undefined,
    employeeId: searchParams.get("employeeId") ?? undefined,
    billableOnly: searchParams.get("billableOnly") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const data = await listTimeEntries(parsed.data, authResult.context);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (
    !hasAnyPermission(authResult.context, [
      "tasks.update",
      "tasks.create",
      "projects.update",
    ])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: task or project write permission required." },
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

  const parsed = parseInput(createTimeEntrySchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const entry = await createTimeEntry(parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, entry }, { status: 201 });
  } catch (error) {
    if (error instanceof TimeEntryServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create time entry:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to record time entry." },
      { status: 500 }
    );
  }
}
