import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateClientSchema } from "@/lib/clients/schema";
import {
  ClientServiceError,
  getClientDetail,
  updateClient,
} from "@/lib/clients/service";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("clients.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const client = await getClientDetail(id, authResult.context);
  if (!client) {
    return NextResponse.json(
      { ok: false, error: "Client not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, client });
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

  const parsed = parseInput(updateClientSchema, body);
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
      ? "clients.archive"
      : "clients.update";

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
    const client = await updateClient(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, client });
  } catch (error) {
    if (error instanceof ClientServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update client:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update client." },
      { status: 500 }
    );
  }
}
