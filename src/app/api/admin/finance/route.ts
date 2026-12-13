import { connection, NextResponse } from "next/server";
import { hasAnyPermission, hasPermission, requireApiSession } from "@/lib/auth/rbac";
import { getFinanceSummary } from "@/lib/finance/service";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  if (
    !hasAnyPermission(authResult.context, ["finance.read", "salaries.read"])
  ) {
    return NextResponse.json(
      { ok: false, error: "Forbidden: finance or payroll read permission required." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawYear = searchParams.get("year");
  const parsedYear = rawYear ? Number.parseInt(rawYear, 10) : undefined;
  if (
    rawYear &&
    (parsedYear === undefined ||
      Number.isNaN(parsedYear) ||
      parsedYear < 2020 ||
      parsedYear > 2100)
  ) {
    return NextResponse.json(
      { ok: false, error: "Year must be between 2020 and 2100." },
      { status: 400 }
    );
  }

  const summary = await getFinanceSummary({
    year: parsedYear,
    includeFinance: hasPermission(authResult.context, "finance.read"),
    includeSalaries: hasPermission(authResult.context, "salaries.read"),
  });

  return NextResponse.json({ ok: true, summary });
}
