"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Clock,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";

const InvoiceBuilderModal = dynamic(() =>
  import("@/components/admin/invoice-builder-modal").then(
    (m) => m.InvoiceBuilderModal
  )
);
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  INVOICE_STATUS_META,
  INVOICE_STATUS_VALUES,
  type InvoiceStatusValue,
} from "@/lib/invoices/schema";
import type {
  InvoiceCatalogData,
  InvoiceDetailRecord,
  InvoiceKpis,
  InvoiceSummaryRecord,
  ListInvoicesResult,
} from "@/lib/invoices/service";

interface InvoicesWorkspaceProps {
  initialData: ListInvoicesResult;
  catalogs: InvoiceCatalogData;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function InvoicesWorkspace({
  initialData,
  catalogs,
  canCreate,
  canUpdate,
  canArchive,
}: InvoicesWorkspaceProps) {
  const router = useRouter();
  const [invoices, setInvoices] = useState<InvoiceSummaryRecord[]>(
    initialData.items
  );
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);
  const [kpis, setKpis] = useState<InvoiceKpis>(initialData.kpis);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchAbortRef = useRef<AbortController | null>(null);
  const lastFetchedSearchRef = useRef("");

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === lastFetchedSearchRef.current) return;
    const timer = setTimeout(() => {
      void fetchInvoices({ search });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function fetchInvoices(overrides?: {
    search?: string;
    status?: string;
    clientId?: string;
    includeArchived?: boolean;
  }) {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    lastFetchedSearchRef.current = qSearch.trim();
    const qStatus = overrides?.status ?? statusFilter;
    const qClient = overrides?.clientId ?? clientFilter;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);
    if (qClient) params.set("clientId", qClient);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/invoices?${params.toString()}`, {
        signal: controller.signal,
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListInvoicesResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load invoices.",
        });
        return;
      }

      setInvoices(payload.items);
      if (payload.statusCounts) setStatusCounts(payload.statusCounts);
      if (payload.kpis) setKpis(payload.kpis);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback({
        type: "error",
        text: "Network error while loading invoices.",
      });
    } finally {
      if (fetchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchInvoices();
  }

  async function handleQuickAction(
    invoice: InvoiceSummaryRecord,
    action: "mark_overdue" | "archive" | "restore"
  ) {
    setBusyId(invoice.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update invoice.",
        });
        return;
      }

      const labels: Record<typeof action, string> = {
        mark_overdue: `Marked ${invoice.invoiceNumber} as Overdue.`,
        archive: `Archived ${invoice.invoiceNumber}.`,
        restore: `Restored ${invoice.invoiceNumber}.`,
      };
      setFeedback({ type: "success", text: labels[action] });
      await fetchInvoices();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating invoice.",
      });
    } finally {
      setBusyId(null);
    }
  }

  function handleCreated(created: InvoiceDetailRecord) {
    setShowBuilder(false);
    setFeedback({
      type: "success",
      text: `Invoice ${created.invoiceNumber} created for ${created.clientName}.`,
    });
    void fetchInvoices();
    router.refresh();
  }

  const totalCount = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Invoices &amp; Client Billing
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create GST-ready client invoices, link contracted services, and
            monitor receivables.
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setShowBuilder(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Invoice
          </Button>
        ) : null}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Total Billed
          </p>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {formatINR(kpis.totalBilled)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Collected</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatINR(kpis.totalCollected)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Outstanding Balance
          </p>
          <p className="mt-1.5 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {formatINR(kpis.totalOutstanding)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Overdue Receivables
          </p>
          <p className="mt-1.5 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatINR(kpis.overdueBalance)}
          </p>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            void fetchInvoices({ status: "" });
          }}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            statusFilter === ""
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          All ({totalCount})
        </button>
        {INVOICE_STATUS_VALUES.map((st: InvoiceStatusValue) => {
          const meta = INVOICE_STATUS_META[st];
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                void fetchInvoices({ status: st });
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
              <span>
                {meta.label} ({statusCounts[st] ?? 0})
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, client name, or contract..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <div className="w-full sm:w-56">
          <select
            value={clientFilter}
            onChange={(e) => {
              const val = e.target.value;
              setClientFilter(val);
              void fetchInvoices({ clientId: val });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Clients</option>
            {catalogs.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              const checked = e.target.checked;
              setIncludeArchived(checked);
              void fetchInvoices({ includeArchived: checked });
            }}
            className="rounded border-input"
          />
          <span>Show archived</span>
        </label>

        <Button type="submit" variant="secondary" disabled={loading}>
          {loading ? "Filtering..." : "Search"}
        </Button>
      </form>

      {feedback ? (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Invoices Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Client / Contract</th>
                <th className="px-4 py-3">Issue / Due</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No invoices match the current filter.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => {
                  const meta = INVOICE_STATUS_META[inv.status];
                  const pastDue = inv.isPastDue;
                  return (
                    <tr
                      key={inv.id}
                      className={`hover:bg-muted/30 ${inv.archivedAt ? "opacity-60" : ""}`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/invoices/${inv.id}`}
                          className="font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {inv.invoiceNumber}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {inv.itemsCount} line item
                          {inv.itemsCount === 1 ? "" : "s"}
                          {inv.taxRatePercent > 0
                            ? ` · ${inv.taxRatePercent}% GST`
                            : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/clients/${inv.clientId}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {inv.clientName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {inv.contractNumber
                            ? `${inv.contractNumber}`
                            : inv.clientCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="text-foreground">
                          {formatShortDate(inv.invoiceDate)}
                        </p>
                        <p
                          className={
                            pastDue
                              ? "font-medium text-rose-600 dark:text-rose-400"
                              : "text-muted-foreground"
                          }
                        >
                          Due {formatShortDate(inv.dueDate)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-foreground">
                        {formatINR(inv.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-foreground">
                        {formatINR(inv.balanceDue)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                          />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/admin/invoices/${inv.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                          >
                            <span>View</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          {canUpdate &&
                          !inv.archivedAt &&
                          (inv.status === "UNPAID" ||
                            inv.status === "PARTIALLY_PAID") ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === inv.id}
                              onClick={() =>
                                void handleQuickAction(inv, "mark_overdue")
                              }
                              title="Flag as Overdue"
                            >
                              <Clock className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          ) : null}
                          {canArchive ? (
                            inv.archivedAt ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === inv.id}
                                onClick={() =>
                                  void handleQuickAction(inv, "restore")
                                }
                                title="Restore invoice"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === inv.id}
                                onClick={() =>
                                  void handleQuickAction(inv, "archive")
                                }
                                title="Archive invoice"
                              >
                                <Archive className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                            )
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showBuilder ? (
        <InvoiceBuilderModal
          catalogs={catalogs}
          onClose={() => setShowBuilder(false)}
          onCreated={handleCreated}
        />
      ) : null}
    </div>
  );
}
