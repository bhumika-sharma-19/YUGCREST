import { hasAnyPermission, hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";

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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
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

export async function generateAgencyReport(
  actor: InternalSessionContext,
  range: ReportRangeValue = "30d"
): Promise<AgencyReportData> {
  const { label, from, to } = resolveReportRange(range);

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
        db.client.count({
          where: { archivedAt: null, status: "ACTIVE" },
        }),
        db.proposal.count({
          where: {
            createdAt: { gte: from, lte: to },
            status: { in: ["SENT", "VIEWED", "ACCEPTED", "REJECTED", "EXPIRED"] },
          },
        }),
        db.proposal.count({
          where: {
            createdAt: { gte: from, lte: to },
            status: "ACCEPTED",
          },
        }),
        db.contract.count({
          where: { archivedAt: null, status: "ACTIVE" },
        }),
      ]).then(
        ([
          byStatus,
          bySource,
          activeClients,
          proposalsSent,
          proposalsAccepted,
          activeContractsCount,
        ]) => {
          let totalLeads = 0;
          let wonLeads = 0;
          let lostLeads = 0;
          for (const row of byStatus) {
            totalLeads += row._count._all;
            if (row.status === "WON") wonLeads += row._count._all;
            if (row.status === "LOST") lostLeads += row._count._all;
          }
          return {
            totalLeads,
            wonLeads,
            lostLeads,
            leadConversionRate:
              totalLeads > 0
                ? Math.round((wonLeads / totalLeads) * 1000) / 10
                : 0,
            activeClients,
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
        db.project.count({
          where: {
            archivedAt: null,
            status: { in: ["NOT_STARTED", "IN_PROGRESS", "ON_HOLD"] },
          },
        }),
        db.task.count({
          where: {
            archivedAt: null,
            status: "COMPLETED",
            completedAt: { gte: from, lte: to },
          },
        }),
        db.task.count({
          where: {
            archivedAt: null,
            status: { not: "COMPLETED" },
            dueDate: { lt: to },
          },
        }),
        db.timeEntry.aggregate({
          where: { workDate: { gte: from, lte: to } },
          _sum: { durationMinutes: true },
        }),
        db.timeEntry.aggregate({
          where: { workDate: { gte: from, lte: to }, isBillable: true },
          _sum: { durationMinutes: true },
        }),
        db.timeEntry.groupBy({
          by: ["employeeId"],
          where: { workDate: { gte: from, lte: to } },
          _sum: { durationMinutes: true },
        }),
        db.timeEntry.groupBy({
          by: ["employeeId"],
          where: { workDate: { gte: from, lte: to }, isBillable: true },
          _sum: { durationMinutes: true },
        }),
        db.employee.findMany({
          where: { archivedAt: null },
          select: { id: true, fullName: true },
        }),
      ]).then(
        ([
          activeProjects,
          completedTasksInPeriod,
          overdueOpenTasks,
          totalTimeAgg,
          billableTimeAgg,
          groupedTotal,
          groupedBillable,
          employees,
        ]) => {
          const totalLoggedMinutes = totalTimeAgg._sum.durationMinutes ?? 0;
          const billableMinutes = billableTimeAgg._sum.durationMinutes ?? 0;
          const empNameMap = new Map(employees.map((e) => [e.id, e.fullName]));
          const billableMap = new Map(
            groupedBillable.map((r) => [
              r.employeeId,
              r._sum.durationMinutes ?? 0,
            ])
          );

          const topContributors = groupedTotal
            .map((r) => ({
              employeeId: r.employeeId,
              fullName: empNameMap.get(r.employeeId) ?? "Employee",
              loggedMinutes: r._sum.durationMinutes ?? 0,
              billableMinutes: billableMap.get(r.employeeId) ?? 0,
            }))
            .sort((a, b) => b.loggedMinutes - a.loggedMinutes)
            .slice(0, 8);

          return {
            activeProjects,
            completedTasksInPeriod,
            overdueOpenTasks,
            totalLoggedMinutes,
            billableMinutes,
            billablePercent:
              totalLoggedMinutes > 0
                ? Math.round((billableMinutes / totalLoggedMinutes) * 1000) / 10
                : 0,
            topContributors,
          };
        }
      )
    : Promise.resolve(null);

  // Finance
  const financePromise = visibility.finance
    ? Promise.all([
        db.invoice.aggregate({
          where: {
            archivedAt: null,
            status: { notIn: ["CANCELLED", "DRAFT"] },
            invoiceDate: { gte: from, lte: to },
          },
          _sum: { totalAmount: true },
        }),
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
        db.invoice.aggregate({
          where: {
            archivedAt: null,
            status: { in: ["ISSUED", "UNPAID", "PARTIALLY_PAID", "OVERDUE"] },
          },
          _sum: { balanceDue: true },
        }),
        db.invoice.aggregate({
          where: { archivedAt: null, status: "OVERDUE" },
          _sum: { balanceDue: true },
        }),
      ]).then(
        ([
          invAgg,
          payAgg,
          expAgg,
          salAgg,
          outstandingAgg,
          overdueAgg,
        ]) => {
          const invoicedTotal = round2(Number(invAgg._sum.totalAmount ?? 0));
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
            outstandingReceivables: round2(
              Number(outstandingAgg._sum.balanceDue ?? 0)
            ),
            overdueReceivables: round2(
              Number(overdueAgg._sum.balanceDue ?? 0)
            ),
          };
        }
      )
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
      ]).then(([activeCampaigns, metricAgg, creativesPublished]) => {
        const clientAdSpend = round2(Number(metricAgg._sum.adSpend ?? 0));
        const impressions = metricAgg._sum.impressions ?? 0;
        const clicks = metricAgg._sum.clicks ?? 0;
        const leadsGenerated = metricAgg._sum.leadsCount ?? 0;
        const conversions = metricAgg._sum.conversions ?? 0;
        const clientRevenueAttributed = round2(
          Number(metricAgg._sum.revenueAttributed ?? 0)
        );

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
        };
      })
    : Promise.resolve(null);

  const [crmBase, deliveryBase, finance, marketingBase] = await Promise.all([
    crmPromise,
    deliveryPromise,
    financePromise,
    marketingPromise,
  ]);

  const now = new Date();
  const [
    newClientsInPeriod,
    totalNonArchivedClients,
    clientServicesRaw,
    completedProjects,
    delayedProjects,
    totalMilestones,
    completedMilestones,
    projectBudgetAgg,
    projectExpenseAgg,
    metricSourceGrouped,
  ] = await Promise.all([
    crmBase
      ? db.client.count({
          where: { archivedAt: null, createdAt: { gte: from, lte: to } },
        })
      : Promise.resolve(0),
    crmBase
      ? db.client.count({ where: { archivedAt: null } })
      : Promise.resolve(0),
    crmBase
      ? db.clientService.findMany({
          where: { status: "ACTIVE", client: { archivedAt: null } },
          select: { service: { select: { name: true } } },
        })
      : Promise.resolve([]),
    deliveryBase
      ? db.project.count({ where: { archivedAt: null, status: "COMPLETED" } })
      : Promise.resolve(0),
    deliveryBase
      ? db.project.count({
          where: {
            archivedAt: null,
            status: { notIn: ["COMPLETED", "CANCELLED"] },
            dueDate: { lt: now },
          },
        })
      : Promise.resolve(0),
    deliveryBase
      ? db.projectMilestone.count({ where: { project: { archivedAt: null } } })
      : Promise.resolve(0),
    deliveryBase
      ? db.projectMilestone.count({
          where: { project: { archivedAt: null }, status: "COMPLETED" },
        })
      : Promise.resolve(0),
    deliveryBase
      ? db.project.aggregate({
          where: { archivedAt: null, status: { not: "CANCELLED" } },
          _sum: { budget: true },
        })
      : Promise.resolve({ _sum: { budget: null } }),
    deliveryBase
      ? db.expense.aggregate({
          where: { projectId: { not: null } },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: null } }),
    marketingBase
      ? db.campaignMetric.groupBy({
          by: ["dataSource"],
          where: { reportingDate: { gte: from, lte: to } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ]);

  const serviceCountMap = new Map<string, number>();
  for (const row of clientServicesRaw) {
    const svcName = row.service?.name ?? "Custom Service";
    serviceCountMap.set(svcName, (serviceCountMap.get(svcName) ?? 0) + 1);
  }

  const crm = crmBase
    ? {
        ...crmBase,
        newClientsInPeriod,
        clientRetentionRate:
          totalNonArchivedClients > 0
            ? round2((crmBase.activeClients / totalNonArchivedClients) * 100)
            : 100,
        clientsByService: Array.from(serviceCountMap.entries())
          .map(([serviceName, count]) => ({ serviceName, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
      }
    : null;

  const delivery = deliveryBase
    ? {
        ...deliveryBase,
        completedProjects,
        delayedProjects,
        milestoneCompletionRate:
          totalMilestones > 0
            ? round2((completedMilestones / totalMilestones) * 100)
            : 0,
        projectBudgetTotal: round2(Number(projectBudgetAgg._sum?.budget ?? 0)),
        projectDirectExpenseTotal: round2(Number(projectExpenseAgg._sum?.amount ?? 0)),
      }
    : null;

  let manualMetricsCount = 0;
  let verifiedMetricsCount = 0;
  for (const grp of metricSourceGrouped) {
    if (grp.dataSource === "PLATFORM_INTEGRATION") verifiedMetricsCount += grp._count._all;
    else manualMetricsCount += grp._count._all;
  }

  const marketing = marketingBase
    ? {
        ...marketingBase,
        manualMetricsCount,
        verifiedMetricsCount,
      }
    : null;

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
  let str = String(value);
  // Neutralize Excel/Sheets formula injection on exported CSV cells
  if (/^[=+\-@\t\r]/.test(str)) {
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
