import { connection, NextResponse } from "next/server";
import { hasAnyPermission, requireApiSession } from "@/lib/auth/rbac";
import { deletePayment, PaymentServiceError } from "@/lib/payments/service";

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
    await deletePayment(id, authResult.context, { ipAddress });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof PaymentServiceError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.status }
      );
    }
    console.error("Failed to reverse payment:", error);
    return NextResponse.json(
      { ok: false, error: "Unable to reverse payment." },
      { status: 500 }
    );
  }
}
