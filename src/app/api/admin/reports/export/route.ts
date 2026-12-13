import { connection, NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth/rbac";
import {
  buildReportCsv,
  generateAgencyReport,
  REPORT_RANGE_VALUES,
  REPORT_SECTION_VALUES,
  type ReportRangeValue,
  type ReportSectionValue,
} from "@/lib/reports/service";

export async function GET(request: Request) {
  await connection();
  const authResult = await requireApiPermission("reports.export");
  if (!authResult.ok) {
    return authResult.response;
  }

  const { searchParams } = new URL(request.url);
  const rawRange = searchParams.get("range") ?? "30d";
  const rawSection = searchParams.get("section") ?? "overview";

  const range = (
    REPORT_RANGE_VALUES.includes(rawRange as ReportRangeValue)
      ? rawRange
      : "30d"
  ) as ReportRangeValue;

  const section = (
    REPORT_SECTION_VALUES.includes(rawSection as ReportSectionValue)
      ? rawSection
      : "overview"
  ) as ReportSectionValue;

  const report = await generateAgencyReport(authResult.context, range);
  const csv = buildReportCsv(report, section);

  const forwardedFor = request.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim() || undefined;
  await recordAuditLog({
    actorUserId: authResult.context.user.id,
    action: "report.exported",
    entityType: "Report",
    entityId: `${section}:${range}`,
    summary: `Exported ${section} report (${range}) as CSV`,
    metadata: { section, range },
    ipAddress,
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `yugcrest-${section}-${range}-${dateStamp}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
