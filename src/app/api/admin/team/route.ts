import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import { createTeamMemberSchema, teamQuerySchema } from "@/lib/team/schema";
import {
  createTeamMember,
  listTeamMembers,
  TeamServiceError,
} from "@/lib/team/service";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("team.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(teamQuerySchema, {
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
    search: searchParams.get("search") ?? undefined,
    departmentId: searchParams.get("departmentId") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    includeArchived: searchParams.get("includeArchived") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const data = await listTeamMembers(parsed.data);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiPermission("team.create");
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

  const parsed = parseInput(createTeamMemberSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const member = await createTeamMember(parsed.data, authResult.context, {
      origin,
      ipAddress,
    });
    return NextResponse.json({ ok: true, member }, { status: 201 });
  } catch (error) {
    if (error instanceof TeamServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create team member:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to create team member." },
      { status: 500 }
    );
  }
}
