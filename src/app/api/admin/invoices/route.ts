import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  createInvoiceSchema,
  invoicesQuerySchema,
} from "@/lib/invoices/schema";
import {
  createInvoice,
  InvoiceServiceError,
  listInvoices,
} from "@/lib/invoices/service";
import { parseInput } from "@/lib/validation";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("finance.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseInput(invoicesQuerySchema, {
    search: searchParams.get("search") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    clientId: searchParams.get("clientId") ?? undefined,
    contractId: searchParams.get("contractId") ?? undefined,
    includeArchived: searchParams.get("includeArchived") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const data = await listInvoices(parsed.data);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiPermission("finance.create");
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

  const parsed = parseInput(createInvoiceSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    const invoice = await createInvoice(parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, invoice }, { status: 201 });
  } catch (error) {
    if (error instanceof InvoiceServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to create invoice:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to create invoice." },
      { status: 500 }
    );
  }
}
