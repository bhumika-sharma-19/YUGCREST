import { connection, NextResponse } from "next/server";
import {
  hasPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateInvoiceSchema } from "@/lib/invoices/schema";
import {
  getInvoiceDetail,
  InvoiceServiceError,
  updateInvoice,
} from "@/lib/invoices/service";
import { parseInput } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("finance.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await context.params;
  const invoice = await getInvoiceDetail(id);
  if (!invoice) {
    return NextResponse.json(
      { ok: false, error: "Invoice not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, invoice });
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

  const parsed = parseInput(updateInvoiceSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const requiredPermission =
    parsed.data.action === "archive" || parsed.data.action === "restore"
      ? "finance.archive"
      : "finance.update";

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
    const invoice = await updateInvoice(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, invoice });
  } catch (error) {
    if (error instanceof InvoiceServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update invoice:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update invoice." },
      { status: 500 }
    );
  }
}
