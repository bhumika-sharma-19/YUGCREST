"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Banknote,
  Building2,
  CreditCard,
  PieChart,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { FinanceSummaryResult } from "@/lib/finance/service";
import { formatINR } from "@/lib/format";

interface FinanceSummaryWorkspaceProps {
  initialSummary: FinanceSummaryResult;
}

export function FinanceSummaryWorkspace({
  initialSummary,
}: FinanceSummaryWorkspaceProps) {
  const [summary, setSummary] = useState<FinanceSummaryResult>(initialSummary);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxMonthlyVolume = useMemo(() => {
    let peak = 1;
    for (const row of summary.monthlyCashflow) {
      const outflow = row.expenses + row.payrollPaid;
      peak = Math.max(peak, row.collected, outflow);
    }
    return peak;
  }, [summary.monthlyCashflow]);

  async function handleYearChange(nextYear: number) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/finance?year=${nextYear}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        summary?: FinanceSummaryResult;
      };
      if (!response.ok || !payload.ok || !payload.summary) {
        setError(payload.error ?? "Unable to load financial summary.");
        return;
      }
      setSummary(payload.summary);
    } catch {
      setError("Network error while loading financial summary.");
    } finally {
      setLoading(false);
    }
  }

  const { kpis, visibility } = summary;
  const totalOutflow =
    kpis.operatingExpenses + (visibility.salaries ? kpis.payrollPaid : 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Finance &amp; Profit / Loss Summary
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Agency collections, operating expenses, payroll outflows, and net
            cash margin (kept strictly separate from client ad spend).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-muted-foreground">
            Fiscal Year:
          </label>
          <select
            value={summary.year}
            disabled={loading}
            onChange={(e) => void handleYearChange(Number(e.target.value))}
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm font-medium text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            {summary.availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick Module Shortcuts */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {visibility.finance ? (
          <>
            <Link
              href="/admin/invoices"
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/50"
            >
              <span className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-indigo-600" />
                Client Invoices
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
            <Link
              href="/admin/payments"
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/50"
            >
              <span className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-600" />
                Payments &amp; Aging
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
            <Link
              href="/admin/expenses"
              className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/50"
            >
              <span className="flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-rose-600" />
                Operating Expenses
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          </>
        ) : null}

        {visibility.salaries ? (
          <Link
            href="/admin/payroll"
            className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-xs font-medium text-foreground transition-colors hover:bg-muted/50"
          >
            <span className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-amber-600" />
              Payroll &amp; Salaries
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
          </Link>
        ) : null}
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Top P&L KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibility.finance ? (
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs font-medium text-muted-foreground">
              Collected Revenue ({summary.year})
            </p>
            <p className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatINR(kpis.totalCollected)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Invoiced: {formatINR(kpis.totalInvoiced)}
            </p>
          </div>
        ) : null}

        {visibility.finance ? (
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs font-medium text-muted-foreground">
              Operating Expenses ({summary.year})
            </p>
            <p className="mt-1.5 text-2xl font-bold text-rose-600 dark:text-rose-400">
              {formatINR(kpis.operatingExpenses)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Vendor, software &amp; project costs
            </p>
          </div>
        ) : null}

        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Payroll Disbursed ({summary.year})
          </p>
          {visibility.salaries ? (
            <>
              <p className="mt-1.5 text-2xl font-bold text-foreground">
                {formatINR(kpis.payrollPaid)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Pending payout: {formatINR(kpis.payrollPending)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Restricted — requires <code className="font-mono">salaries.read</code>
            </p>
          )}
        </div>

        {visibility.finance ? (
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs font-medium text-muted-foreground">
              {visibility.salaries
                ? `Net Cash Profit (${summary.year})`
                : `Operating Cash Surplus (${summary.year})`}
            </p>
            <p
              className={`mt-1.5 text-2xl font-bold ${
                kpis.netCashProfit >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatINR(kpis.netCashProfit)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cash Margin: {kpis.netMarginPercent}% · Total Outflow:{" "}
              {formatINR(totalOutflow)}
            </p>
          </div>
        ) : null}
      </div>

      {/* Live Receivables Strip */}
      {visibility.finance ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Open Receivables (All Active Invoices)
              </p>
              <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400">
                {formatINR(kpis.outstandingReceivables)}
              </p>
            </div>
            <Link
              href="/admin/payments"
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              View Aging →
            </Link>
          </div>
          <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Overdue Balance Requiring Follow-Up
              </p>
              <p className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">
                {formatINR(kpis.overdueReceivables)}
              </p>
            </div>
            <Link
              href="/admin/invoices?status=OVERDUE"
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            >
              Review Invoices →
            </Link>
          </div>
        </div>
      ) : null}

      {/* Monthly Cashflow & P&L Table */}
      <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Monthly Cashflow &amp; P&amp;L ({summary.year})
              </h2>
              <p className="text-xs text-muted-foreground">
                Month-by-month invoiced revenue, collections, operating
                expenses, and paid payroll.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Collected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Outflow
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground uppercase">
                <th className="py-2.5 pr-4">Month</th>
                <th className="py-2.5 px-3 w-44">Cashflow Bar</th>
                {visibility.finance ? (
                  <>
                    <th className="py-2.5 px-3 text-right">Invoiced</th>
                    <th className="py-2.5 px-3 text-right">Collected</th>
                    <th className="py-2.5 px-3 text-right">Expenses</th>
                  </>
                ) : null}
                {visibility.salaries ? (
                  <th className="py-2.5 px-3 text-right">Payroll Paid</th>
                ) : null}
                {visibility.finance ? (
                  <th className="py-2.5 pl-3 text-right">Net Cashflow</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {summary.monthlyCashflow.map((row) => {
                const outflow =
                  row.expenses + (visibility.salaries ? row.payrollPaid : 0);
                const collectedPct = Math.round(
                  (row.collected / maxMonthlyVolume) * 100
                );
                const outflowPct = Math.round(
                  (outflow / maxMonthlyVolume) * 100
                );
                return (
                  <tr key={row.month} className="hover:bg-muted/30">
                    <td className="py-2.5 pr-4 font-semibold text-foreground">
                      {row.label} {summary.year}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="space-y-1">
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${collectedPct}%` }}
                          />
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-rose-500"
                            style={{ width: `${outflowPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    {visibility.finance ? (
                      <>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          {formatINR(row.invoiced)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-emerald-600 dark:text-emerald-400">
                          {formatINR(row.collected)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-rose-600 dark:text-rose-400">
                          {formatINR(row.expenses)}
                        </td>
                      </>
                    ) : null}
                    {visibility.salaries ? (
                      <td className="py-2.5 px-3 text-right text-muted-foreground">
                        {formatINR(row.payrollPaid)}
                      </td>
                    ) : null}
                    {visibility.finance ? (
                      <td
                        className={`py-2.5 pl-3 text-right font-bold ${
                          row.netCashflow >= 0
                            ? "text-foreground"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {formatINR(row.netCashflow)}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Income Type Mix & Top Clients */}
      {visibility.finance ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded-2xl border border-border bg-card p-6 lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <PieChart className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-foreground">
                Billed Revenue by Income Type ({summary.year})
              </h2>
            </div>

            {summary.incomeMix.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No invoice items recorded in {summary.year} yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {summary.incomeMix.map((row) => (
                  <div key={row.incomeType} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {row.label} ({row.sharePercent}%)
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatINR(row.amount)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${row.sharePercent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-6 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-indigo-600" />
                <h2 className="text-sm font-semibold text-foreground">
                  Top Clients by Financial Activity ({summary.year})
                </h2>
              </div>
              <Wallet className="h-4 w-4 text-muted-foreground" />
            </div>

            {summary.topClients.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No client financial transactions recorded in {summary.year}.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground uppercase">
                      <th className="py-2 pr-3">Client</th>
                      <th className="py-2 px-3 text-right">Invoiced</th>
                      <th className="py-2 px-3 text-right">Collected</th>
                      <th className="py-2 px-3 text-right">Outstanding</th>
                      <th className="py-2 pl-3 text-right">Direct Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {summary.topClients.map((c) => (
                      <tr key={c.clientId} className="hover:bg-muted/30">
                        <td className="py-2.5 pr-3">
                          <Link
                            href={`/admin/clients/${c.clientId}`}
                            className="font-medium text-foreground hover:underline"
                          >
                            {c.companyName}
                          </Link>
                          <p className="text-[11px] text-muted-foreground">
                            {c.clientCode}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground">
                          {formatINR(c.invoiced)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatINR(c.collected)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-amber-600 dark:text-amber-400">
                          {formatINR(c.outstanding)}
                        </td>
                        <td className="py-2.5 pl-3 text-right text-rose-600 dark:text-rose-400">
                          {formatINR(c.directExpenses)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
