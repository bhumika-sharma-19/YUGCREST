import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateTaskSchema } from "@/lib/tasks/schema";
import {
  getTaskDetail,
  TaskServiceError,
  updateTask,
} from "@/lib/tasks/service";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("tasks.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const task = await getTaskDetail(id);
  if (!task) {
    return NextResponse.json(
      { ok: false, error: "Task not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, task });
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

  const parsed = parseInput(updateTaskSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "archive" || parsed.data.action === "restore"
      ? "tasks.archive"
      : "tasks.update";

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
    const result = await updateTask(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof TaskServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update task:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update task." },
      { status: 500 }
    );
  }
}
