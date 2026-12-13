import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateProjectSchema } from "@/lib/projects/schema";
import {
  getProjectDetail,
  ProjectServiceError,
  updateProject,
} from "@/lib/projects/service";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("projects.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const project = await getProjectDetail(id, authResult.context);
  if (!project) {
    return NextResponse.json(
      { ok: false, error: "Project not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, project });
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

  const parsed = parseInput(updateProjectSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "archive" || parsed.data.action === "restore"
      ? "projects.archive"
      : "projects.update";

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
    const project = await updateProject(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, project });
  } catch (error) {
    if (error instanceof ProjectServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update project:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update project." },
      { status: 500 }
    );
  }
}
