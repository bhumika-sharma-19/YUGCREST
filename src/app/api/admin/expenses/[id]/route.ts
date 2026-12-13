import { connection, NextResponse } from "next/server";
import {
  hasAnyPermission,
  requireApiPermission,
  requireApiSession,
} from "@/lib/auth/rbac";
import { updateExpenseSchema } from "@/lib/expenses/schema";
import {
  deleteExpense,
  ExpenseServiceError,
  updateExpense,
} from "@/lib/expenses/service";
import { parseInput } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const authResult = await requireApiPermission("finance.update");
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

  const parsed = parseInput(updateExpenseSchema, body);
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
    const expense = await updateExpense(id, parsed.data, authResult.context, {
      ipAddress,
    });
    return NextResponse.json({ ok: true, expense });
  } catch (error) {
    if (error instanceof ExpenseServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to update expense:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to update expense." },
      { status: 500 }
    );
  }
}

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
    !hasAnyPermission(authResult.context, ["finance.manage", "finance.archive"])
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Forbidden: finance.manage or finance.archive permission required.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;

  try {
    await deleteExpense(id, authResult.context, { ipAddress });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ExpenseServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to delete expense:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to delete expense." },
      { status: 500 }
    );
  }
}
