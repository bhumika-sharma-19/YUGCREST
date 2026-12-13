"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  ExpenseCatalogData,
  ExpenseCategorySummary,
  ExpenseKpis,
  ExpenseRecord,
  ListExpensesResult,
} from "@/lib/expenses/service";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  PAYMENT_METHOD_META,
  PAYMENT_METHOD_VALUES,
  type PaymentMethodValue,
} from "@/lib/payments/schema";

interface ExpensesWorkspaceProps {
  initialData: ListExpensesResult;
  catalogs: ExpenseCatalogData;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

function ExpenseFormModal({
  catalogs,
  editingExpense,
  onClose,
  onSaved,
}: {
  catalogs: ExpenseCatalogData;
  editingExpense: ExpenseRecord | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [title, setTitle] = useState(editingExpense?.title ?? "");
  const [categoryId, setCategoryId] = useState(
    editingExpense?.categoryId ?? catalogs.categories[0]?.id ?? ""
  );
  const [clientId, setClientId] = useState(editingExpense?.clientId ?? "");
  const [projectId, setProjectId] = useState(editingExpense?.projectId ?? "");
  const [vendorName, setVendorName] = useState(
    editingExpense?.vendorName ?? ""
  );
  const [amount, setAmount] = useState(
    editingExpense ? String(editingExpense.amount) : ""
  );
  const [expenseDate, setExpenseDate] = useState(() =>
    editingExpense
      ? editingExpense.expenseDate.slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] = useState<string>(
    editingExpense?.paymentMethod ?? ""
  );
  const [referenceNumber, setReferenceNumber] = useState(
    editingExpense?.referenceNumber ?? ""
  );
  const [notes, setNotes] = useState(editingExpense?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleProjects = useMemo(
    () =>
      clientId
        ? catalogs.projects.filter((p) => p.clientId === clientId)
        : catalogs.projects,
    [catalogs.projects, clientId]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const url = editingExpense
        ? `/api/admin/expenses/${editingExpense.id}`
        : "/api/admin/expenses";
      const method = editingExpense ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          categoryId,
          clientId: clientId || (editingExpense ? null : undefined),
          projectId: projectId || (editingExpense ? null : undefined),
          vendorName:
            vendorName.trim() || (editingExpense ? null : undefined),
          amount: Number(amount),
          expenseDate,
          paymentMethod:
            paymentMethod || (editingExpense ? null : undefined),
          referenceNumber:
            referenceNumber.trim() || (editingExpense ? null : undefined),
          notes: notes.trim() || (editingExpense ? null : undefined),
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        expense?: ExpenseRecord;
      };

      if (!response.ok || !payload.ok || !payload.expense) {
        setError(payload.error ?? "Unable to save expense.");
        return;
      }

      onSaved(
        editingExpense
          ? `Updated expense '${payload.expense.title}'.`
          : `Recorded expense '${payload.expense.title}' (${formatINR(payload.expense.amount)}).`
      );
    } catch {
      setError("Network error while saving expense.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingExpense ? "Edit expense" : "Log expense"}
    >
      <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {editingExpense ? "Edit Expense" : "Log Agency Expense"}
            </h2>
            <p className="text-xs text-muted-foreground">
              Track overhead, software tools, contractors, or client-linked
              project costs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Vercel Pro & Neon Postgres Hosting"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Category *
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={INPUT_CLASS}
              >
                {catalogs.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Vendor / Payee
              </label>
              <input
                type="text"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                placeholder="e.g. Adobe, Vercel, Freelancer"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Amount (INR) *
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Expense Date *
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client Allocation (Optional)
              </label>
              <select
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setProjectId("");
                }}
                className={INPUT_CLASS}
              >
                <option value="">Agency Overhead (General)</option>
                {catalogs.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Project Allocation (Optional)
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">No specific project</option>
                {visibleProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Payment Mode
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Unspecified</option>
                {PAYMENT_METHOD_VALUES.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_META[m].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Reference / Invoice #
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="Bill # or UTR"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : editingExpense
                  ? "Save Expense"
                  : "Record Expense"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ExpensesWorkspace({
  initialData,
  catalogs,
  canCreate,
  canUpdate,
  canDelete,
}: ExpensesWorkspaceProps) {
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(initialData.items);
  const [kpis, setKpis] = useState<ExpenseKpis>(initialData.kpis);
  const [categoryBreakdown, setCategoryBreakdown] = useState<
    ExpenseCategorySummary[]
  >(initialData.categoryBreakdown);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchExpenses(overrides?: {
    search?: string;
    categoryId?: string;
    clientId?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qCat = overrides?.categoryId ?? categoryFilter;
    const qClient = overrides?.clientId ?? clientFilter;
    const qFrom = overrides?.fromDate ?? fromDate;
    const qTo = overrides?.toDate ?? toDate;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qCat) params.set("categoryId", qCat);
    if (qClient) params.set("clientId", qClient);
    if (qFrom) params.set("fromDate", qFrom);
    if (qTo) params.set("toDate", qTo);

    try {
      const response = await fetch(`/api/admin/expenses?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListExpensesResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load expenses.",
        });
        return;
      }

      setExpenses(payload.items);
      if (payload.kpis) setKpis(payload.kpis);
      if (payload.categoryBreakdown) {
        setCategoryBreakdown(payload.categoryBreakdown);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading expenses.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchExpenses();
  }

  async function handleDelete(exp: ExpenseRecord) {
    if (!window.confirm(`Delete expense '${exp.title}' (${formatINR(exp.amount)})?`)) {
      return;
    }

    setDeletingId(exp.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/expenses/${exp.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to delete expense.",
        });
        return;
      }
      setFeedback({ type: "success", text: `Deleted expense '${exp.title}'.` });
      await fetchExpenses();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while deleting expense.",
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
            Expenses &amp; Operating Spend
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track software, vendor, contractor, and client-allocated project
            expenses.
          </p>
        </div>

        {canCreate ? (
          <Button
            onClick={() => {
              setEditingExpense(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Log Expense
          </Button>
        ) : null}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Total Expenses (All Time)
          </p>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {formatINR(kpis.totalAllTime)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Current Month Spend
          </p>
          <p className="mt-1.5 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatINR(kpis.thisMonthTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Client / Project Allocated
          </p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
            {formatINR(kpis.clientAllocatedTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Top Spend Category
          </p>
          <p className="mt-1.5 truncate text-lg font-bold text-foreground">
            {kpis.topCategoryName ?? "—"}
          </p>
          {kpis.topCategoryName ? (
            <p className="text-xs text-muted-foreground">
              {formatINR(kpis.topCategoryAmount)}
            </p>
          ) : null}
        </div>
      </div>

      {/* Category Breakdown */}
      {categoryBreakdown.length > 0 ? (
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <TrendingDown className="h-4 w-4 text-rose-600" />
            <h2 className="text-sm font-semibold text-foreground">
              Category Spend Distribution
            </h2>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categoryBreakdown.map((cat) => {
              const pct =
                kpis.totalAllTime > 0
                  ? Math.round((cat.amount / kpis.totalAllTime) * 100)
                  : 0;
              return (
                <div key={cat.categoryId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      {cat.categoryName} ({cat.count})
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatINR(cat.amount)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-rose-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Filters */}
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
            placeholder="Search title, vendor, reference..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => {
            const val = e.target.value;
            setCategoryFilter(val);
            void fetchExpenses({ categoryId: val });
          }}
          className={INPUT_CLASS}
        >
          <option value="">All Categories</option>
          {catalogs.categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={clientFilter}
          onChange={(e) => {
            const val = e.target.value;
            setClientFilter(val);
            void fetchExpenses({ clientId: val });
          }}
          className={INPUT_CLASS}
        >
          <option value="">All Allocations</option>
          {catalogs.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.companyName}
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

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Expense &amp; Vendor</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Allocation</th>
                <th className="px-4 py-3">Payment / Ref</th>
                <th className="px-4 py-3 text-right">Amount</th>
                {canUpdate || canDelete ? (
                  <th className="px-4 py-3 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {expenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={canUpdate || canDelete ? 7 : 6}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No expenses recorded matching the current filters.
                  </td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 text-xs text-foreground">
                      {formatShortDate(exp.expenseDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{exp.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {exp.vendorName ?? "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                        {exp.categoryName}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {exp.clientId ? (
                        <div>
                          <Link
                            href={`/admin/clients/${exp.clientId}`}
                            className="font-medium text-foreground hover:underline"
                          >
                            {exp.clientName}
                          </Link>
                          {exp.projectId ? (
                            <p className="text-muted-foreground">
                              <Link
                                href={`/admin/projects/${exp.projectId}`}
                                className="hover:underline"
                              >
                                {exp.projectCode} · {exp.projectName}
                              </Link>
                            </p>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          Agency Overhead
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {exp.paymentMethod
                        ? PAYMENT_METHOD_META[
                            exp.paymentMethod as PaymentMethodValue
                          ].label
                        : "—"}
                      {exp.referenceNumber ? ` · ${exp.referenceNumber}` : ""}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-rose-600 dark:text-rose-400">
                      {formatINR(exp.amount)}
                    </td>
                    {canUpdate || canDelete ? (
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {canUpdate ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingExpense(exp);
                                setModalOpen(true);
                              }}
                              title="Edit expense"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={deletingId === exp.id}
                              onClick={() => void handleDelete(exp)}
                              title="Delete expense"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen ? (
        <ExpenseFormModal
          key={editingExpense?.id ?? "new"}
          catalogs={catalogs}
          editingExpense={editingExpense}
          onClose={() => {
            setModalOpen(false);
            setEditingExpense(null);
          }}
          onSaved={(msg) => {
            setModalOpen(false);
            setEditingExpense(null);
            setFeedback({ type: "success", text: msg });
            void fetchExpenses();
          }}
        />
      ) : null}
    </div>
  );
}
