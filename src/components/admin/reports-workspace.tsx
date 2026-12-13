"use client";

import { useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckSquare,
  Download,
  Megaphone,
  Printer,
  Users,
  Wallet,
} from "lucide-react";
import { formatMinutesAsHours } from "@/components/admin/time-tracker-panel";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/format";
import {
  type AgencyReportData,
  type ReportRangeValue,
  type ReportSectionValue,
} from "@/lib/reports/service";

interface ReportsWorkspaceProps {
  initialReport: AgencyReportData;
  canExport: boolean;
}

const RANGE_OPTIONS: Array<{ value: ReportRangeValue; label: string }> = [
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "ytd", label: "Year to Date" },
  { value: "365d", label: "Last 12 Months" },
];

export function ReportsWorkspace({
  initialReport,
  canExport,
}: ReportsWorkspaceProps) {
  const [report, setReport] = useState<AgencyReportData>(initialReport);
  const [exportSection, setExportSection] =
    useState<ReportSectionValue>("overview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRangeChange(nextRange: ReportRangeValue) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/reports?range=${nextRange}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        report?: AgencyReportData;
      };
      if (!response.ok || !payload.ok || !payload.report) {
        setError(payload.error ?? "Unable to load report.");
        return;
      }
      setReport(payload.report);
    } catch {
      setError("Network error while loading report.");
    } finally {
      setLoading(false);
    }
  }

  const { visibility } = report;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Operational Analytics &amp; Reports
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Role-scoped cross-module executive summary ({report.rangeLabel} ·{" "}
            {report.fromDate.slice(0, 10)} → {report.toDate.slice(0, 10)}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Print Report
          </Button>

          {canExport ? (
            <div className="flex items-center gap-1.5">
              <select
                value={exportSection}
                onChange={(e) =>
                  setExportSection(e.target.value as ReportSectionValue)
                }
                aria-label="Export section"
                className="rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
              >
                <option value="overview">Full Overview CSV</option>
                {visibility.crm ? <option value="crm">CRM Funnel CSV</option> : null}
                {visibility.delivery ? (
                  <option value="delivery">Delivery &amp; Time CSV</option>
                ) : null}
                {visibility.finance ? (
                  <option value="finance">Finance P&amp;L CSV</option>
                ) : null}
                {visibility.marketing ? (
                  <option value="marketing">Marketing ROI CSV</option>
                ) : null}
              </select>
              <a
                href={`/api/admin/reports/export?range=${report.range}&section=${exportSection}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </a>
            </div>
          ) : null}
        </div>
      </div>

      {/* Period Selector Pills */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {RANGE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            disabled={loading}
            onClick={() => void handleRangeChange(opt.value)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              report.range === opt.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* CRM & Commercial Section */}
      {report.crm ? (
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Users className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-foreground">
              CRM Pipeline &amp; Commercial Conversion
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">New Leads</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {report.crm.totalLeads}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Won: {report.crm.wonLeads} ({report.crm.leadConversionRate}% win
                rate)
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Proposals Sent</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {report.crm.proposalsSent}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Accepted: {report.crm.proposalsAccepted} (
                {report.crm.proposalAcceptanceRate}%)
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Active Clients</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {report.crm.activeClients}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                +{report.crm.newClientsInPeriod} new · {report.crm.clientRetentionRate}% active
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Active Contracts</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {report.crm.activeContractsCount}
              </p>
            </div>
          </div>

          {report.crm.clientsByService.length > 0 ? (
            <div>
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Active Client Subscriptions by Service
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {report.crm.clientsByService.map((row) => (
                  <span
                    key={row.serviceName}
                    className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
                  >
                    <span className="text-muted-foreground">{row.serviceName}:</span>{" "}
                    <span className="font-semibold text-foreground">{row.count}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Leads by Stage
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {report.crm.leadsByStatus.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    No leads in selected period.
                  </span>
                ) : (
                  report.crm.leadsByStatus.map((row) => (
                    <span
                      key={row.status}
                      className="rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
                    >
                      {row.status.replaceAll("_", " ")}: {row.count}
                    </span>
                  ))
                )}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Leads by Source
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {report.crm.leadsBySource.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    No lead sources recorded.
                  </span>
                ) : (
                  report.crm.leadsBySource.map((row) => (
                    <span
                      key={row.source}
                      className="rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
                    >
                      {row.source.replaceAll("_", " ")}: {row.count}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Delivery & Utilization Section */}
      {report.delivery ? (
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <CheckSquare className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-foreground">
              Delivery Execution &amp; Team Utilization
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Active Projects</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {report.delivery.activeProjects}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Completed Tasks</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {report.delivery.completedTasksInPeriod}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Overdue Tasks</p>
              <p className="mt-1 text-2xl font-bold text-rose-600 dark:text-rose-400">
                {report.delivery.overdueOpenTasks}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Logged Time</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatMinutesAsHours(report.delivery.totalLoggedMinutes)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Billable: {formatMinutesAsHours(report.delivery.billableMinutes)}{" "}
                ({report.delivery.billablePercent}%)
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <p className="text-xs text-muted-foreground">Completed Projects</p>
              <p className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {report.delivery.completedProjects}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <p className="text-xs text-muted-foreground">Delayed Projects</p>
              <p className="mt-1 text-lg font-bold text-rose-600 dark:text-rose-400">
                {report.delivery.delayedProjects}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <p className="text-xs text-muted-foreground">Milestone Completion</p>
              <p className="mt-1 text-lg font-bold text-foreground">
                {report.delivery.milestoneCompletionRate}%
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-3.5">
              <p className="text-xs text-muted-foreground">Project Budget vs Cost</p>
              <p className="mt-1 text-sm font-bold text-foreground">
                {formatINR(report.delivery.projectBudgetTotal)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Direct Cost: {formatINR(report.delivery.projectDirectExpenseTotal)}
              </p>
            </div>
          </div>

          {report.delivery.topContributors.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground uppercase">
                    <th className="py-2 pr-4">Team Member</th>
                    <th className="py-2 px-3 text-right">Total Logged</th>
                    <th className="py-2 pl-3 text-right">Billable Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.delivery.topContributors.map((c) => (
                    <tr key={c.employeeId}>
                      <td className="py-2 pr-4 font-medium text-foreground">
                        {c.fullName}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {formatMinutesAsHours(c.loggedMinutes)}
                      </td>
                      <td className="py-2 pl-3 text-right font-semibold text-indigo-600 dark:text-indigo-400">
                        {formatMinutesAsHours(c.billableMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Finance Section */}
      {report.finance ? (
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Wallet className="h-4 w-4 text-emerald-600" />
            <h2 className="text-base font-semibold text-foreground">
              Agency Finance &amp; Cashflow Snapshot
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Invoiced</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {formatINR(report.finance.invoicedTotal)}
              </p>
              <p className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400">
                Collected: {formatINR(report.finance.collectedTotal)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Operating Expenses</p>
              <p className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
                {formatINR(report.finance.operatingExpensesTotal)}
              </p>
              {visibility.salaries ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Payroll Paid: {formatINR(report.finance.payrollPaidTotal)}
                </p>
              ) : null}
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Net Cash Surplus</p>
              <p
                className={`mt-1 text-xl font-bold ${
                  report.finance.netCashSurplus >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {formatINR(report.finance.netCashSurplus)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Open Receivables</p>
              <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
                {formatINR(report.finance.outstandingReceivables)}
              </p>
              <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400">
                Overdue: {formatINR(report.finance.overdueReceivables)}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Marketing Section */}
      {report.marketing ? (
        <section className="rounded-2xl border border-border bg-card p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-semibold text-foreground">
                Marketing Performance &amp; Client Media Spend
              </h2>
            </div>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Client Ad Spend</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {formatINR(report.marketing.clientAdSpend)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {report.marketing.activeCampaigns} active campaigns
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">
                Impressions &amp; Clicks
              </p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {report.marketing.impressions.toLocaleString("en-IN")}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Clicks: {report.marketing.clicks.toLocaleString("en-IN")}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Leads &amp; Avg CPL</p>
              <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {report.marketing.leadsGenerated.toLocaleString("en-IN")}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Avg CPL:{" "}
                {report.marketing.avgCpl !== null
                  ? formatINR(report.marketing.avgCpl)
                  : "—"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">
                Blended Client ROAS
              </p>
              <p className="mt-1 text-xl font-bold text-indigo-600 dark:text-indigo-400">
                {report.marketing.blendedRoas !== null
                  ? `${report.marketing.blendedRoas}x`
                  : "—"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Published Creatives: {report.marketing.creativesPublished} · Verified logs:{" "}
                {report.marketing.verifiedMetricsCount} / Manual:{" "}
                {report.marketing.manualMetricsCount}
              </p>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
