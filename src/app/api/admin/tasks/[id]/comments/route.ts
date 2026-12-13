import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import { createTaskCommentSchema } from "@/lib/tasks/schema";
import { addTaskComment, TaskServiceError } from "@/lib/tasks/service";
import { parseInput } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("tasks.update");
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

  const parsed = parseInput(createTaskCommentSchema, body);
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
    const comment = await addTaskComment(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, comment }, { status: 201 });
  } catch (error) {
    if (error instanceof TaskServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to add task comment:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to add task comment." },
      { status: 500 }
    );
  }
}
