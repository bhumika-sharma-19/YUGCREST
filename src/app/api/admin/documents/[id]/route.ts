import { connection, NextResponse } from "next/server";
import { hasAnyPermission, requireApiSession } from "@/lib/auth/rbac";
import { deleteDocument, DocumentServiceError } from "@/lib/documents/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (
    !hasAnyPermission(authResult.context, [
      "clients.read",
      "projects.read",
      "contracts.read",
      "tasks.read",
      "finance.read",
      "marketing.read",
      "settings.read",
    ])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: insufficient permissions." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    await deleteDocument(id, authResult.context, { ipAddress });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof DocumentServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to delete document:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to delete document." },
      { status: 500 }
    );
  }
}
