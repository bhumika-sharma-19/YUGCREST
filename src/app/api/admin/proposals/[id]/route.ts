import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateProposalSchema } from "@/lib/proposals/schema";
import {
  getProposalDetail,
  ProposalServiceError,
  updateProposal,
} from "@/lib/proposals/service";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("proposals.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const proposal = await getProposalDetail(id);
  if (!proposal) {
    return NextResponse.json(
      { ok: false, error: "Proposal not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, proposal });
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

  const parsed = parseInput(updateProposalSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "delete" ? "proposals.archive" : "proposals.update";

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
    const result = await updateProposal(id, parsed.data, authResult.context, {
      ipAddress,
    });
    if (result.deleted) {
      return NextResponse.json({ ok: true, deleted: true });
    }
    return NextResponse.json({
      ok: true,
      proposal: result.proposal,
      revisedProposalId: result.revisedProposalId,
    });
  } catch (error) {
    if (error instanceof ProposalServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update proposal:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update proposal." },
      { status: 500 }
    );
  }
}
