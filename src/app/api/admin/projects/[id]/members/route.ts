import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import { projectMemberSchema } from "@/lib/projects/schema";
import {
  manageProjectMember,
  ProjectServiceError,
} from "@/lib/projects/service";
import { parseInput } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("projects.update");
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

  const parsed = parseInput(projectMemberSchema, body);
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
    const project = await manageProjectMember(
      id,
      parsed.data,
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, project });
  } catch (error) {
    if (error instanceof ProjectServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update project member:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update project team member." },
      { status: 500 }
    );
  }
}
