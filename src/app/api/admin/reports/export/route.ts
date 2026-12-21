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

  if (!REPORT_RANGE_VALUES.includes(rawRange as ReportRangeValue)) {
    return NextResponse.json(
      { ok: false, error: `Invalid report range '${rawRange}'.` },
      { status: 400 }
    );
  }

  if (!REPORT_SECTION_VALUES.includes(rawSection as ReportSectionValue)) {
    return NextResponse.json(
      { ok: false, error: `Invalid report section '${rawSection}'.` },
      { status: 400 }
    );
  }

  const range = rawRange as ReportRangeValue;
  const section = rawSection as ReportSectionValue;

  const report = await generateAgencyReport(authResult.context, range);

  if (
    (section === "crm" && !report.visibility.crm) ||
    (section === "delivery" && !report.visibility.delivery) ||
    (section === "finance" && !report.visibility.finance) ||
    (section === "marketing" && !report.visibility.marketing)
  ) {
    return NextResponse.json(
      { ok: false, error: `Forbidden: missing permission to export '${section}' report.` },
      { status: 403 }
    );
  }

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
