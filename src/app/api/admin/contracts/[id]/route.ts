import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateContractSchema } from "@/lib/contracts/schema";
import {
  ContractServiceError,
  getContractDetail,
  updateContract,
} from "@/lib/contracts/service";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("contracts.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const contract = await getContractDetail(id, authResult.context);
  if (!contract) {
    return NextResponse.json(
      { ok: false, error: "Contract not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, contract });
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

  const parsed = parseInput(updateContractSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "archive" || parsed.data.action === "restore"
      ? "contracts.archive"
      : "contracts.update";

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
    const contract = await updateContract(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, contract });
  } catch (error) {
    if (error instanceof ContractServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update contract:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update contract." },
      { status: 500 }
    );
  }
}
