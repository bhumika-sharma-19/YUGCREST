import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  generateProjectMilestoneInvoice,
  InvoiceServiceError,
} from "@/lib/invoices/service";
import { parseInput } from "@/lib/validation";

const billMilestoneSchema = z.object({
  milestoneId: z.string().trim().min(1, "Milestone ID is required"),
  amount: z.coerce.number().positive().optional(),
  dueDate: z
    .string()
    .trim()
    .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Invalid due date")
    .optional(),
  taxRatePercent: z.coerce.number().min(0).max(100).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("finance.create");
  if (!authResult.ok) return authResult.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(billMilestoneSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

  try {
    const invoice = await generateProjectMilestoneInvoice(
      {
        projectId: id,
        milestoneId: parsed.data.milestoneId,
        amount: parsed.data.amount,
        dueDate: parsed.data.dueDate || undefined,
        taxRatePercent: parsed.data.taxRatePercent,
      },
      authResult.context,
      { ipAddress }
    );
    return NextResponse.json({ ok: true, invoice }, { status: 201 });
  } catch (error) {
    if (error instanceof InvoiceServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to generate milestone invoice:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to generate milestone invoice." },
      { status: 500 }
    );
  }
}
