import { connection, NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  generateAgencyReport,
  REPORT_RANGE_VALUES,
  type ReportRangeValue,
} from "@/lib/reports/service";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("reports.read");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const rawRange = searchParams.get("range") ?? "30d";
  const range = (
    REPORT_RANGE_VALUES.includes(rawRange as ReportRangeValue)
      ? rawRange
      : "30d"
  ) as ReportRangeValue;

  const report = await generateAgencyReport(authResult.context, range);
  return NextResponse.json({ ok: true, report });
}
