import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import { updateMilestoneSchema } from "@/lib/projects/schema";
import { ProjectServiceError, updateMilestone } from "@/lib/projects/service";
import { parseInput } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; milestoneId: string }> }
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

  const parsed = parseInput(updateMilestoneSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id, milestoneId } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const project = await updateMilestone(
      id,
      milestoneId,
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
    console.error("Failed to update milestone:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update milestone." },
      { status: 500 }
    );
  }
}
