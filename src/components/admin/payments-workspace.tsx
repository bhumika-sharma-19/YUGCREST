"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

const RecordPaymentModal = dynamic(() =>
  import("@/components/admin/record-payment-modal").then(
    (m) => m.RecordPaymentModal
  )
);
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import { INVOICE_STATUS_META } from "@/lib/invoices/schema";
import {
  PAYMENT_METHOD_META,
  PAYMENT_METHOD_VALUES,
  type PaymentMethodValue,
} from "@/lib/payments/schema";
import type {
  ListPaymentsResult,
  OpenReceivableInvoice,
  PaymentCatalogData,
  PaymentRecord,
  PaymentsKpis,
  ReceivablesAgingBucket,
} from "@/lib/payments/service";

interface PaymentsWorkspaceProps {
  initialData: ListPaymentsResult;
  catalogs: PaymentCatalogData;
  canCreate: boolean;
  canReverse: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function PaymentsWorkspace({
  initialData,
  catalogs,
  canCreate,
  canReverse,
}: PaymentsWorkspaceProps) {
  const router = useRouter();
  const [payments, setPayments] = useState<PaymentRecord[]>(initialData.items);
  const [kpis, setKpis] = useState<PaymentsKpis>(initialData.kpis);
  const [agingBuckets, setAgingBuckets] = useState<ReceivablesAgingBucket[]>(
    initialData.agingBuckets
  );
  const [openInvoices, setOpenInvoices] = useState<OpenReceivableInvoice[]>(
    initialData.openInvoices
  );

  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [modalInvoiceId, setModalInvoiceId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchPayments(overrides?: {
    search?: string;
    clientId?: string;
    paymentMethod?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qClient = overrides?.clientId ?? clientFilter;
    const qMethod = overrides?.paymentMethod ?? methodFilter;
    const qFrom = overrides?.fromDate ?? fromDate;
    const qTo = overrides?.toDate ?? toDate;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qClient) params.set("clientId", qClient);
    if (qMethod) params.set("paymentMethod", qMethod);
    if (qFrom) params.set("fromDate", qFrom);
    if (qTo) params.set("toDate", qTo);

    try {
      const response = await fetch(`/api/admin/payments?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListPaymentsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load payments.",
        });
        return;
      }

      setPayments(payload.items);
      if (payload.kpis) setKpis(payload.kpis);
      if (payload.agingBuckets) setAgingBuckets(payload.agingBuckets);
      if (payload.openInvoices) setOpenInvoices(payload.openInvoices);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading payments.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchPayments();
  }

  function openRecordModal(invoiceId?: string) {
    setModalInvoiceId(invoiceId ?? null);
    setModalOpen(true);
  }

  function handleRecorded(payment: PaymentRecord) {
    setModalOpen(false);
    setModalInvoiceId(null);
    setFeedback({
      type: "success",
      text: `Recorded ${payment.paymentNumber} (${formatINR(payment.amount)}) for ${payment.invoiceNumber}.`,
    });
    void fetchPayments();
    router.refresh();
  }

  async function handleReversePayment(payment: PaymentRecord) {
    if (
      !window.confirm(
        `Reverse payment ${payment.paymentNumber} (${formatINR(payment.amount)})? This will restore the balance on ${payment.invoiceNumber}.`
      )
    ) {
      return;
    }

    setDeletingId(payment.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/payments/${payment.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to reverse payment.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: `Reversed ${payment.paymentNumber} and restored invoice balance.`,
      });
      await fetchPayments();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while reversing payment.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Payments &amp; Receivables Tracking
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Record client collections, monitor aging buckets, and reconcile
            invoice settlements.
          </p>
        </div>

        {canCreate ? (
          <Button
            onClick={() => openRecordModal()}
            disabled={openInvoices.length === 0}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Record Payment
          </Button>
        ) : null}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Collected (All Time)
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatINR(kpis.totalCollectedAllTime)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Collected (Last 30 Days)
          </p>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {formatINR(kpis.collectedLast30Days)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Total Receivables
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
            {formatINR(kpis.overdueReceivables)}
          </p>
        </div>
      </div>

      {/* Receivables Aging + Open Collection Queue */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-border bg-card p-5 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Clock className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-foreground">
              Receivables Aging Breakdown
            </h2>
          </div>

          <div className="mt-4 space-y-3">
            {agingBuckets.map((bucket) => {
              const pct =
                kpis.totalOutstanding > 0
                  ? Math.round((bucket.amount / kpis.totalOutstanding) * 100)
                  : 0;
              return (
                <div key={bucket.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      {bucket.label} ({bucket.count})
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatINR(bucket.amount)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${
                        bucket.key === "current"
                          ? "bg-emerald-500"
                          : bucket.key === "1_30"
                            ? "bg-amber-500"
                            : "bg-rose-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-semibold text-foreground">
              Open Receivables Queue ({openInvoices.length})
            </h2>
            <Link
              href="/admin/invoices"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              View All Invoices →
            </Link>
          </div>

          {openInvoices.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              All active invoices are settled!
            </p>
          ) : (
            <div className="mt-3 max-h-60 overflow-y-auto divide-y divide-border pr-1">
              {openInvoices.map((inv) => {
                const statusMeta = INVOICE_STATUS_META[inv.status];
                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/admin/invoices/${inv.id}`}
                          className="text-xs font-semibold text-foreground hover:underline"
                        >
                          {inv.invoiceNumber}
                        </Link>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                        >
                          {inv.daysOverdue > 0
                            ? `${inv.daysOverdue}d overdue`
                            : statusMeta.label}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {inv.clientName} · Due {formatShortDate(inv.dueDate)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-bold text-foreground">
                        {formatINR(inv.balanceDue)}
                      </span>
                      {canCreate ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openRecordModal(inv.id)}
                        >
                          Collect
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Search & Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6"
      >
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search payment #, invoice #, UTR, client..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <select
          value={clientFilter}
          onChange={(e) => {
            const val = e.target.value;
            setClientFilter(val);
            void fetchPayments({ clientId: val });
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

        <select
          value={methodFilter}
          onChange={(e) => {
            const val = e.target.value;
            setMethodFilter(val);
            void fetchPayments({ paymentMethod: val });
          }}
          className={INPUT_CLASS}
        >
          <option value="">All Methods</option>
          {PAYMENT_METHOD_VALUES.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_METHOD_META[m].label}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
          className={INPUT_CLASS}
        />

        <div className="flex gap-2">
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className={INPUT_CLASS}
          />
          <Button type="submit" variant="secondary" disabled={loading}>
            {loading ? "..." : "Filter"}
          </Button>
        </div>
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

      {/* Payments Ledger Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <CreditCard className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-foreground">
            Payment Ledger ({payments.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Payment #</th>
                <th className="px-4 py-3">Client / Invoice</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Method &amp; Reference</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Recorded By</th>
                {canReverse ? (
                  <th className="px-4 py-3 text-right">Action</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.length === 0 ? (
                <tr>
                  <td
                    colSpan={canReverse ? 7 : 6}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No recorded payments match the current filters.
                  </td>
                </tr>
              ) : (
                payments.map((p) => {
                  const methodMeta =
                    PAYMENT_METHOD_META[p.paymentMethod as PaymentMethodValue];
                  return (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-semibold text-foreground">
                        {p.paymentNumber}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/clients/${p.clientId}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {p.clientName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          <Link
                            href={`/admin/invoices/${p.invoiceId}`}
                            className="text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {p.invoiceNumber}
                          </Link>{" "}
                          · Bal {formatINR(p.invoiceBalanceDue)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-foreground">
                        {formatShortDate(p.paymentDate)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${methodMeta.badgeClass}`}
                        >
                          {methodMeta.label}
                        </span>
                        {p.referenceNumber ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Ref: {p.referenceNumber}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatINR(p.amount)}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {p.recordedByUserName ?? "System"}
                      </td>
                      {canReverse ? (
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={deletingId === p.id}
                            onClick={() => void handleReversePayment(p)}
                            title="Reverse payment"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen ? (
        <RecordPaymentModal
          openInvoices={openInvoices}
          defaultInvoiceId={modalInvoiceId ?? undefined}
          onClose={() => {
            setModalOpen(false);
            setModalInvoiceId(null);
          }}
          onRecorded={handleRecorded}
        />
      ) : null}
    </div>
  );
}
