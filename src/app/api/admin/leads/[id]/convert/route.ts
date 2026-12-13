import { connection, NextResponse } from "next/server";
import { hasPermission, requireApiSession } from "@/lib/auth/rbac";
import { convertLeadToClientSchema } from "@/lib/clients/schema";
import { ClientServiceError, convertLeadToClient } from "@/lib/clients/service";
import { parseInput } from "@/lib/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (
    !hasPermission(authResult.context, "clients.create") ||
    !hasPermission(authResult.context, "leads.update")
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: both 'leads.update' and 'clients.create' permissions are required to convert a lead.",
      },
      { status: 403 }
    );
  }

  let body: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim().length > 0) {
      body = JSON.parse(raw);
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(convertLeadToClientSchema, body);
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
    const client = await convertLeadToClient(
      id,
      parsed.data,
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, client }, { status: 201 });
  } catch (error) {
    if (error instanceof ClientServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to convert lead to client:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to convert lead to client." },
      { status: 500 }
    );
  }
}
