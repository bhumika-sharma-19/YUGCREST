import { connection, NextResponse } from "next/server";
import { hasPermission, requireApiSession } from "@/lib/auth/rbac";
import { updatePackageSchema } from "@/lib/catalog/schema";
import { CatalogServiceError, updatePackage } from "@/lib/catalog/service";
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

  const parsed = parseInput(updatePackageSchema, body);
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
      ? "packages.archive"
      : "packages.update";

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
    const pkg = await updatePackage(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, package: pkg });
  } catch (error) {
    if (error instanceof CatalogServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update package:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update package." },
      { status: 500 }
    );
  }
}
