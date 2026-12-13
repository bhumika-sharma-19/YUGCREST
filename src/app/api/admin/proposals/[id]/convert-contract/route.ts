import { connection, NextResponse } from "next/server";
import { hasPermission, requireApiSession } from "@/lib/auth/rbac";
import { convertProposalToContractSchema } from "@/lib/contracts/schema";
import {
  ContractServiceError,
  convertProposalToContract,
} from "@/lib/contracts/service";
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
    !hasPermission(authResult.context, "contracts.create") ||
    !hasPermission(authResult.context, "proposals.update")
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Forbidden: both 'proposals.update' and 'contracts.create' permissions are required.",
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

  const parsed = parseInput(convertProposalToContractSchema, body);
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
    const contract = await convertProposalToContract(
      id,
      parsed.data,
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, contract }, { status: 201 });
  } catch (error) {
    if (error instanceof ContractServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to convert proposal to contract:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to convert proposal into a contract." },
      { status: 500 }
    );
  }
}
