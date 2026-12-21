import { connection, NextResponse } from "next/server";
import { hasPermission, requireApiSession } from "@/lib/auth/rbac";
import { updateServiceSchema } from "@/lib/catalog/schema";
import { CatalogServiceError, updateService } from "@/lib/catalog/service";
import { parseInput } from "@/lib/validation";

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

  const parsed = parseInput(updateServiceSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "archive" ||
    parsed.data.action === "restore" ||
    (parsed.data.action === "update" && parsed.data.status === "ARCHIVED")
      ? "services.archive"
      : "services.update";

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
    const service = await updateService(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, service });
  } catch (error) {
    if (error instanceof CatalogServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update service:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update service." },
      { status: 500 }
    );
  }
}
