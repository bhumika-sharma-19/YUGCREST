import { connection, NextResponse } from "next/server";
import { hasAnyPermission, requireApiSession } from "@/lib/auth/rbac";
import {
  meetingsQuerySchema,
  createMeetingSchema,
} from "@/lib/meetings/schema";
import {
  createMeeting,
  listMeetings,
  MeetingServiceError,
} from "@/lib/meetings/service";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) return authResult.response;

  if (
    !hasAnyPermission(authResult.context, [
      "leads.read",
      "clients.read",
    ])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden" },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const parsed = parseInput(
    meetingsQuerySchema,
    Object.fromEntries(url.searchParams.entries())
  );
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error },
      { status: 400 }
    );
  }

  const items = await listMeetings(parsed.data);
  return NextResponse.json({ ok: true, items });
}

export async function POST(request: Request) {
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

  const parsed = parseInput(createMeetingSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

  try {
    const meeting = await createMeeting(parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, meeting }, { status: 201 });
  } catch (error) {
    if (error instanceof MeetingServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create meeting:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to schedule meeting." },
      { status: 500 }
    );
  }
}
