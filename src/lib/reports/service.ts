import { hasAnyPermission, hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { round2 } from "@/lib/format";

export const REPORT_RANGE_VALUES = ["30d", "90d", "ytd", "365d"] as const;
export type ReportRangeValue = (typeof REPORT_RANGE_VALUES)[number];

export const REPORT_SECTION_VALUES = [
  "overview",
  "crm",
  "delivery",
  "finance",
  "marketing",
] as const;
export type ReportSectionValue = (typeof REPORT_SECTION_VALUES)[number];

export interface ReportVisibility {
  crm: boolean;
  delivery: boolean;
  finance: boolean;
  salaries: boolean;
  marketing: boolean;
}

export interface AgencyReportData {
  range: ReportRangeValue;
  rangeLabel: string;
  fromDate: string;
  toDate: string;
  generatedAt: string;
  visibility: ReportVisibility;
  crm: {
    totalLeads: number;
    wonLeads: number;
    lostLeads: number;
    leadConversionRate: number;
    activeClients: number;
    newClientsInPeriod: number;
    clientRetentionRate: number;
    clientsByService: Array<{ serviceName: string; count: number }>;
    proposalsSent: number;
    proposalsAccepted: number;
    proposalAcceptanceRate: number;
    activeContractsCount: number;
    leadsByStatus: Array<{ status: string; count: number }>;
    leadsBySource: Array<{ source: string; count: number }>;
  } | null;
  delivery: {
    activeProjects: number;
    completedProjects: number;
    delayedProjects: number;
    milestoneCompletionRate: number;
    projectBudgetTotal: number;
    projectDirectExpenseTotal: number;
    completedTasksInPeriod: number;
    overdueOpenTasks: number;
    totalLoggedMinutes: number;
    billableMinutes: number;
    billablePercent: number;
    topContributors: Array<{
      employeeId: string;
      fullName: string;
      loggedMinutes: number;
      billableMinutes: number;
    }>;
  } | null;
  finance: {
    invoicedTotal: number;
    collectedTotal: number;
    operatingExpensesTotal: number;
    payrollPaidTotal: number;
    netCashSurplus: number;
    outstandingReceivables: number;
    overdueReceivables: number;
  } | null;
  marketing: {
    activeCampaigns: number;
    clientAdSpend: number;
    impressions: number;
    clicks: number;
    leadsGenerated: number;
    conversions: number;
    avgCpl: number | null;
    clientRevenueAttributed: number;
    blendedRoas: number | null;
    creativesPublished: number;
    manualMetricsCount: number;
    verifiedMetricsCount: number;
  } | null;
}

export function resolveReportRange(range: ReportRangeValue = "30d"): {
  range: ReportRangeValue;
  label: string;
  from: Date;
  to: Date;
} {
  const now = new Date();
  const to = new Date(now);
  let from: Date;
  let label: string;

  if (range === "90d") {
    from = new Date(now.getTime() - 90 * 86_400_000);
    label = "Last 90 Days";
  } else if (range === "365d") {
    from = new Date(now.getTime() - 365 * 86_400_000);
    label = "Last 12 Months";
  } else if (range === "ytd") {
    from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    label = `Year to Date (${now.getUTCFullYear()})`;
  } else {
    from = new Date(now.getTime() - 30 * 86_400_000);
    label = "Last 30 Days";
  }

  return { range, label, from, to };
}

interface ReportClientStatsRow {
  total_clients: number;
  active_clients: number;
  new_clients: number;
}

interface ReportClientServiceRow {
  service_name: string;
  count: number;
}

interface ReportProjectStatsRow {
  active_projects: number;
  completed_projects: number;
  delayed_projects: number;
  project_budget_total: number;
}

interface ReportTaskStatsRow {
  completed_in_period: number;
  overdue_open: number;
}

interface ReportMilestoneStatsRow {
  total_milestones: number;
  completed_milestones: number;
}

interface ReportTimeSummaryRow {
  total_minutes: number;
  billable_minutes: number;
}

interface ReportTimeContributorRow {
  employee_id: string;
  full_name: string;
  logged_minutes: number;
  billable_minutes: number;
}

interface ReportInvoiceStatsRow {
  invoiced_total: number;
  outstanding_receivables: number;
  overdue_receivables: number;
}

export async function generateAgencyReport(
  actor: InternalSessionContext,
  range: ReportRangeValue = "30d"
): Promise<AgencyReportData> {
  const { label, from, to } = resolveReportRange(range);
  const now = new Date();

  const visibility: ReportVisibility = {
    crm: hasAnyPermission(actor, ["leads.read", "clients.read"]),
    delivery: hasAnyPermission(actor, ["projects.read", "tasks.read"]),
    finance: hasPermission(actor, "finance.read"),
    salaries: hasPermission(actor, "salaries.read"),
    marketing: hasPermission(actor, "marketing.read"),
  };

  // CRM
  const crmPromise = visibility.crm
    ? Promise.all([
        db.lead.groupBy({
          by: ["status"],
          where: { archivedAt: null, createdAt: { gte: from, lte: to } },
          _count: { _all: true },
        }),
        db.lead.groupBy({
          by: ["source"],
          where: { archivedAt: null, createdAt: { gte: from, lte: to } },
          _count: { _all: true },
        }),
        db.$queryRaw<ReportClientStatsRow[]>`
          SELECT
            COUNT(*)::int AS total_clients,
            COUNT(*) FILTER (WHERE "status"::text = 'ACTIVE')::int AS active_clients,
            COUNT(*) FILTER (
              WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
            )::int AS new_clients
          FROM "clients"
          WHERE "archivedAt" IS NULL
        `,
        db.proposal.groupBy({
          by: ["status"],
          where: {
            createdAt: { gte: from, lte: to },
            status: { in: ["SENT", "VIEWED", "ACCEPTED", "REJECTED", "EXPIRED"] },
          },
          _count: { _all: true },
        }),
        db.contract.count({
          where: { archivedAt: null, status: "ACTIVE" },
        }),
        db.$queryRaw<ReportClientServiceRow[]>`
          SELECT
            COALESCE(s."name", 'Custom Service') AS service_name,
            COUNT(*)::int AS count
          FROM "client_services" cs
          INNER JOIN "clients" c ON c."id" = cs."clientId"
          LEFT JOIN "services" s ON s."id" = cs."serviceId"
          WHERE cs."status"::text = 'ACTIVE'
            AND c."archivedAt" IS NULL
          GROUP BY COALESCE(s."name", 'Custom Service')
          ORDER BY COUNT(*) DESC
          LIMIT 8
        `,
      ]).then(
        ([
          byStatus,
          bySource,
          clientStatsRows,
          proposalGroups,
          activeContractsCount,
          clientServicesRows,
        ]) => {
          let totalLeads = 0;
          let wonLeads = 0;
          let lostLeads = 0;
          for (const row of byStatus) {
            totalLeads += row._count._all;
            if (row.status === "WON") wonLeads += row._count._all;
            if (row.status === "LOST") lostLeads += row._count._all;
          }

          let proposalsSent = 0;
          let proposalsAccepted = 0;
          for (const row of proposalGroups) {
            proposalsSent += row._count._all;
            if (row.status === "ACCEPTED") proposalsAccepted += row._count._all;
          }

          const clientStats = clientStatsRows[0] ?? {
            total_clients: 0,
            active_clients: 0,
            new_clients: 0,
          };

          return {
            totalLeads,
            wonLeads,
            lostLeads,
            leadConversionRate:
              totalLeads > 0
                ? Math.round((wonLeads / totalLeads) * 1000) / 10
                : 0,
            activeClients: clientStats.active_clients,
            newClientsInPeriod: clientStats.new_clients,
            clientRetentionRate:
              clientStats.total_clients > 0
                ? round2(
                    (clientStats.active_clients / clientStats.total_clients) *
                      100
                  )
                : 0,
            clientsByService: clientServicesRows.map((row) => ({
              serviceName: row.service_name,
              count: row.count,
            })),
            proposalsSent,
            proposalsAccepted,
            proposalAcceptanceRate:
              proposalsSent > 0
                ? Math.round((proposalsAccepted / proposalsSent) * 1000) / 10
                : 0,
            activeContractsCount,
            leadsByStatus: byStatus
              .map((r) => ({ status: r.status, count: r._count._all }))
              .sort((a, b) => b.count - a.count),
            leadsBySource: bySource
              .map((r) => ({ source: r.source, count: r._count._all }))
              .sort((a, b) => b.count - a.count),
          };
        }
      )
    : Promise.resolve(null);

  // Delivery
  const deliveryPromise = visibility.delivery
    ? Promise.all([
        db.$queryRaw<ReportProjectStatsRow[]>`
          SELECT
            COUNT(*) FILTER (
              WHERE "status"::text IN ('NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD')
            )::int AS active_projects,
            COUNT(*) FILTER (
              WHERE "status"::text = 'COMPLETED'
            )::int AS completed_projects,
            COUNT(*) FILTER (
              WHERE "status"::text NOT IN ('COMPLETED', 'CANCELLED')
                AND "dueDate" < ${now}
            )::int AS delayed_projects,
            COALESCE(
              SUM("budget") FILTER (WHERE "status"::text <> 'CANCELLED'),
              0
            )::double precision AS project_budget_total
          FROM "projects"
          WHERE "archivedAt" IS NULL
        `,
        db.$queryRaw<ReportTaskStatsRow[]>`
          SELECT
            COUNT(*) FILTER (
              WHERE "status"::text = 'COMPLETED'
                AND "completedAt" >= ${from}
                AND "completedAt" <= ${to}
            )::int AS completed_in_period,
            COUNT(*) FILTER (
              WHERE "status"::text <> 'COMPLETED' AND "dueDate" < ${to}
            )::int AS overdue_open
          FROM "tasks"
          WHERE "archivedAt" IS NULL
        `,
        db.$queryRaw<ReportMilestoneStatsRow[]>`
          SELECT
            COUNT(*)::int AS total_milestones,
            COUNT(*) FILTER (
              WHERE pm."status"::text = 'COMPLETED'
            )::int AS completed_milestones
          FROM "project_milestones" pm
          INNER JOIN "projects" p ON p."id" = pm."projectId"
          WHERE p."archivedAt" IS NULL
        `,
        db.expense.aggregate({
          where: { projectId: { not: null } },
          _sum: { amount: true },
        }),
        db.$queryRaw<ReportTimeSummaryRow[]>`
          SELECT
            COALESCE(SUM("durationMinutes"), 0)::int AS total_minutes,
            COALESCE(
              SUM("durationMinutes") FILTER (WHERE "isBillable" = true),
              0
            )::int AS billable_minutes
          FROM "time_entries"
          WHERE "workDate" >= ${from} AND "workDate" <= ${to}
        `,
        db.$queryRaw<ReportTimeContributorRow[]>`
          SELECT
            te."employeeId" AS employee_id,
            COALESCE(e."fullName", 'Employee') AS full_name,
            COALESCE(SUM(te."durationMinutes"), 0)::int AS logged_minutes,
            COALESCE(
              SUM(te."durationMinutes") FILTER (WHERE te."isBillable" = true),
              0
            )::int AS billable_minutes
          FROM "time_entries" te
          LEFT JOIN "employees" e ON e."id" = te."employeeId"
          WHERE te."workDate" >= ${from} AND te."workDate" <= ${to}
          GROUP BY te."employeeId", e."fullName"
          ORDER BY logged_minutes DESC
          LIMIT 8
        `,
      ]).then(
        ([
          projectStatsRows,
          taskStatsRows,
          milestoneStatsRows,
          projectExpenseAgg,
          timeSummaryRows,
          contributorRows,
        ]) => {
          const projectStats = projectStatsRows[0] ?? {
            active_projects: 0,
            completed_projects: 0,
            delayed_projects: 0,
            project_budget_total: 0,
          };
          const taskStats = taskStatsRows[0] ?? {
            completed_in_period: 0,
            overdue_open: 0,
          };
          const milestoneStats = milestoneStatsRows[0] ?? {
            total_milestones: 0,
            completed_milestones: 0,
          };
          const timeSummary = timeSummaryRows[0] ?? {
            total_minutes: 0,
            billable_minutes: 0,
          };

          const totalLoggedMinutes = timeSummary.total_minutes;
          const billableMinutes = timeSummary.billable_minutes;

          return {
            activeProjects: projectStats.active_projects,
            completedProjects: projectStats.completed_projects,
            delayedProjects: projectStats.delayed_projects,
            milestoneCompletionRate:
              milestoneStats.total_milestones > 0
                ? round2(
                    (milestoneStats.completed_milestones /
                      milestoneStats.total_milestones) *
                      100
                  )
                : 0,
            projectBudgetTotal: round2(projectStats.project_budget_total),
            projectDirectExpenseTotal: round2(
              Number(projectExpenseAgg._sum?.amount ?? 0)
            ),
            completedTasksInPeriod: taskStats.completed_in_period,
            overdueOpenTasks: taskStats.overdue_open,
            totalLoggedMinutes,
            billableMinutes,
            billablePercent:
              totalLoggedMinutes > 0
                ? Math.round((billableMinutes / totalLoggedMinutes) * 1000) / 10
                : 0,
            topContributors: contributorRows.map((row) => ({
              employeeId: row.employee_id,
              fullName: row.full_name,
              loggedMinutes: row.logged_minutes,
              billableMinutes: row.billable_minutes,
            })),
          };
        }
      )
    : Promise.resolve(null);

  // Finance
  const financePromise = visibility.finance
    ? Promise.all([
        db.$queryRaw<ReportInvoiceStatsRow[]>`
          SELECT
            COALESCE(
              SUM("totalAmount") FILTER (
                WHERE "status"::text NOT IN ('CANCELLED', 'DRAFT')
                  AND "invoiceDate" >= ${from}
                  AND "invoiceDate" <= ${to}
              ),
              0
            )::double precision AS invoiced_total,
            COALESCE(
              SUM("balanceDue") FILTER (
                WHERE "status"::text IN ('ISSUED', 'UNPAID', 'PARTIALLY_PAID', 'OVERDUE')
              ),
              0
            )::double precision AS outstanding_receivables,
            COALESCE(
              SUM("balanceDue") FILTER (WHERE "status"::text = 'OVERDUE'),
              0
            )::double precision AS overdue_receivables
          FROM "invoices"
          WHERE "archivedAt" IS NULL
        `,
        db.payment.aggregate({
          where: { paymentDate: { gte: from, lte: to } },
          _sum: { amount: true },
        }),
        db.expense.aggregate({
          where: { expenseDate: { gte: from, lte: to } },
          _sum: { amount: true },
        }),
        visibility.salaries
          ? db.salaryRecord.aggregate({
              where: {
                paymentStatus: "PAID",
                paidAt: { gte: from, lte: to },
              },
              _sum: { netSalary: true },
            })
          : Promise.resolve({ _sum: { netSalary: null } }),
      ]).then(([invStatsRows, payAgg, expAgg, salAgg]) => {
        const invStats = invStatsRows[0] ?? {
          invoiced_total: 0,
          outstanding_receivables: 0,
          overdue_receivables: 0,
        };
        const invoicedTotal = round2(invStats.invoiced_total);
        const collectedTotal = round2(Number(payAgg._sum.amount ?? 0));
        const operatingExpensesTotal = round2(
          Number(expAgg._sum.amount ?? 0)
        );
        const payrollPaidTotal = visibility.salaries
          ? round2(Number(salAgg._sum.netSalary ?? 0))
          : 0;
        const netCashSurplus = round2(
          collectedTotal - operatingExpensesTotal - payrollPaidTotal
        );

        return {
          invoicedTotal,
          collectedTotal,
          operatingExpensesTotal,
          payrollPaidTotal,
          netCashSurplus,
          outstandingReceivables: round2(invStats.outstanding_receivables),
          overdueReceivables: round2(invStats.overdue_receivables),
        };
      })
    : Promise.resolve(null);

  // Marketing
  const marketingPromise = visibility.marketing
    ? Promise.all([
        db.campaign.count({
          where: { archivedAt: null, status: "ACTIVE" },
        }),
        db.campaignMetric.aggregate({
          where: {
            campaign: { archivedAt: null },
            reportingDate: { gte: from, lte: to },
          },
          _sum: {
            adSpend: true,
            impressions: true,
            clicks: true,
            leadsCount: true,
            conversions: true,
            revenueAttributed: true,
          },
        }),
        db.creative.count({
          where: {
            status: "PUBLISHED",
            updatedAt: { gte: from, lte: to },
          },
        }),
        db.campaignMetric.groupBy({
          by: ["dataSource"],
          where: { reportingDate: { gte: from, lte: to } },
          _count: { _all: true },
        }),
      ]).then(
        ([
          activeCampaigns,
          metricAgg,
          creativesPublished,
          metricSourceGrouped,
        ]) => {
          const clientAdSpend = round2(Number(metricAgg._sum.adSpend ?? 0));
          const impressions = metricAgg._sum.impressions ?? 0;
          const clicks = metricAgg._sum.clicks ?? 0;
          const leadsGenerated = metricAgg._sum.leadsCount ?? 0;
          const conversions = metricAgg._sum.conversions ?? 0;
          const clientRevenueAttributed = round2(
            Number(metricAgg._sum.revenueAttributed ?? 0)
          );

          let manualMetricsCount = 0;
          let verifiedMetricsCount = 0;
          for (const grp of metricSourceGrouped) {
            if (grp.dataSource === "PLATFORM_INTEGRATION") {
              verifiedMetricsCount += grp._count._all;
            } else {
              manualMetricsCount += grp._count._all;
            }
          }

          return {
            activeCampaigns,
            clientAdSpend,
            impressions,
            clicks,
            leadsGenerated,
            conversions,
            avgCpl:
              leadsGenerated > 0 ? round2(clientAdSpend / leadsGenerated) : null,
            clientRevenueAttributed,
            blendedRoas:
              clientAdSpend > 0 && clientRevenueAttributed > 0
                ? round2(clientRevenueAttributed / clientAdSpend)
                : null,
            creativesPublished,
            manualMetricsCount,
            verifiedMetricsCount,
          };
        }
      )
    : Promise.resolve(null);

  const [crm, delivery, finance, marketing] = await Promise.all([
    crmPromise,
    deliveryPromise,
    financePromise,
    marketingPromise,
  ]);

  return {
    range,
    rangeLabel: label,
    fromDate: from.toISOString(),
    toDate: to.toISOString(),
    generatedAt: new Date().toISOString(),
    visibility,
    crm,
    delivery,
    finance,
    marketing,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  let str = String(value);
  // Neutralize Excel/Sheets formula injection on exported string cells (including leading whitespace).
  if (/^[\s\u000b\u000c]*[=+\-@]/.test(str) || /^[\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildReportCsv(
  report: AgencyReportData,
  section: ReportSectionValue = "overview"
): string {
  const rows: Array<Array<string | number | null>> = [
    ["YUGCREST Operational Report", report.rangeLabel],
    ["From Date", report.fromDate.slice(0, 10)],
    ["To Date", report.toDate.slice(0, 10)],
    ["Generated At", report.generatedAt],
    [],
    ["Section", "Metric", "Value"],
  ];

  const includeAll = section === "overview";

  if ((includeAll || section === "crm") && report.crm) {
    rows.push(["CRM", "Total Leads (Period)", report.crm.totalLeads]);
    rows.push(["CRM", "Won Leads", report.crm.wonLeads]);
    rows.push(["CRM", "Lead Conversion Rate (%)", report.crm.leadConversionRate]);
    rows.push(["CRM", "Active Clients", report.crm.activeClients]);
    rows.push(["CRM", "New Clients (Period)", report.crm.newClientsInPeriod]);
    rows.push(["CRM", "Client Retention Rate (%)", report.crm.clientRetentionRate]);
    rows.push(["CRM", "Proposals Sent", report.crm.proposalsSent]);
    rows.push(["CRM", "Proposals Accepted", report.crm.proposalsAccepted]);
    rows.push(["CRM", "Active Contracts", report.crm.activeContractsCount]);
  }

  if ((includeAll || section === "delivery") && report.delivery) {
    rows.push(["Delivery", "Active Projects", report.delivery.activeProjects]);
    rows.push(["Delivery", "Completed Projects", report.delivery.completedProjects]);
    rows.push(["Delivery", "Delayed Projects", report.delivery.delayedProjects]);
    rows.push([
      "Delivery",
      "Milestone Completion Rate (%)",
      report.delivery.milestoneCompletionRate,
    ]);
    rows.push(["Delivery", "Project Budget Total (INR)", report.delivery.projectBudgetTotal]);
    rows.push([
      "Delivery",
      "Project Direct Expenses (INR)",
      report.delivery.projectDirectExpenseTotal,
    ]);
    rows.push([
      "Delivery",
      "Completed Tasks (Period)",
      report.delivery.completedTasksInPeriod,
    ]);
    rows.push([
      "Delivery",
      "Overdue Open Tasks",
      report.delivery.overdueOpenTasks,
    ]);
    rows.push([
      "Delivery",
      "Total Logged Hours",
      round2(report.delivery.totalLoggedMinutes / 60),
    ]);
    rows.push([
      "Delivery",
      "Billable Hours",
      round2(report.delivery.billableMinutes / 60),
    ]);
    rows.push([
      "Delivery",
      "Billable Utilization (%)",
      report.delivery.billablePercent,
    ]);
  }

  if ((includeAll || section === "finance") && report.finance) {
    rows.push(["Finance", "Invoiced (INR)", report.finance.invoicedTotal]);
    rows.push(["Finance", "Collected (INR)", report.finance.collectedTotal]);
    rows.push([
      "Finance",
      "Operating Expenses (INR)",
      report.finance.operatingExpensesTotal,
    ]);
    if (report.visibility.salaries) {
      rows.push([
        "Finance",
        "Payroll Disbursed (INR)",
        report.finance.payrollPaidTotal,
      ]);
    }
    rows.push([
      "Finance",
      "Net Cash Surplus (INR)",
      report.finance.netCashSurplus,
    ]);
    rows.push([
      "Finance",
      "Outstanding Receivables (INR)",
      report.finance.outstandingReceivables,
    ]);
    rows.push([
      "Finance",
      "Overdue Receivables (INR)",
      report.finance.overdueReceivables,
    ]);
  }

  if ((includeAll || section === "marketing") && report.marketing) {
    rows.push([
      "Marketing",
      "Active Campaigns",
      report.marketing.activeCampaigns,
    ]);
    rows.push([
      "Marketing",
      "Client Ad Spend (INR)",
      report.marketing.clientAdSpend,
    ]);
    rows.push(["Marketing", "Impressions", report.marketing.impressions]);
    rows.push(["Marketing", "Clicks", report.marketing.clicks]);
    rows.push([
      "Marketing",
      "Leads Generated",
      report.marketing.leadsGenerated,
    ]);
    rows.push(["Marketing", "Conversions", report.marketing.conversions]);
    rows.push(["Marketing", "Avg CPL (INR)", report.marketing.avgCpl ?? ""]);
    rows.push([
      "Marketing",
      "Client Attributed Revenue (INR)",
      report.marketing.clientRevenueAttributed,
    ]);
    rows.push([
      "Marketing",
      "Blended ROAS",
      report.marketing.blendedRoas ?? "",
    ]);
    rows.push([
      "Marketing",
      "Creatives Published",
      report.marketing.creativesPublished,
    ]);
  }

  return rows
    .map((line) => line.map((cell) => escapeCsvCell(cell)).join(","))
    .join("\r\n");
}
