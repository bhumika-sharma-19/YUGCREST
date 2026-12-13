import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import { updateClientServiceSchema } from "@/lib/clients/schema";
import { ClientServiceError, updateClientService } from "@/lib/clients/service";
import { parseInput } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; assignmentId: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("clients.update");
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

  const parsed = parseInput(updateClientServiceSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id, assignmentId } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const clientService = await updateClientService(
      id,
      assignmentId,
      parsed.data,
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, clientService });
  } catch (error) {
    if (error instanceof ClientServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update client service assignment:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update service assignment." },
      { status: 500 }
    );
  }
}
