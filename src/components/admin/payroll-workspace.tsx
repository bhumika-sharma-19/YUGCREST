"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  MONTH_NAMES,
  SALARY_PAYMENT_STATUS_VALUES,
  SALARY_STATUS_META,
  type SalaryPaymentStatusValue,
} from "@/lib/payroll/schema";
import type {
  ListPayrollResult,
  PayrollCatalogData,
  PayrollKpis,
  SalaryRecordItem,
} from "@/lib/payroll/service";

interface PayrollWorkspaceProps {
  initialData: ListPayrollResult;
  catalogs: PayrollCatalogData;
  canManage: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

function SalaryFormModal({
  catalogs,
  editingRecord,
  onClose,
  onSaved,
}: {
  catalogs: PayrollCatalogData;
  editingRecord: SalaryRecordItem | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [nowDefaults] = useState(() => {
    const d = new Date();
    return { month: d.getUTCMonth() + 1, year: d.getUTCFullYear() };
  });

  const [employeeId, setEmployeeId] = useState(
    editingRecord?.employeeId ?? catalogs.employees[0]?.id ?? ""
  );
  const [month, setMonth] = useState(
    String(editingRecord?.month ?? nowDefaults.month)
  );
  const [year, setYear] = useState(
    String(editingRecord?.year ?? nowDefaults.year)
  );
  const [baseSalary, setBaseSalary] = useState(
    editingRecord ? String(editingRecord.baseSalary) : "0"
  );
  const [allowances, setAllowances] = useState(
    editingRecord ? String(editingRecord.allowances) : "0"
  );
  const [deductions, setDeductions] = useState(
    editingRecord ? String(editingRecord.deductions) : "0"
  );
  const [paymentStatus, setPaymentStatus] = useState<SalaryPaymentStatusValue>(
    editingRecord?.paymentStatus ?? "PENDING"
  );
  const [notes, setNotes] = useState(editingRecord?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewNet = useMemo(() => {
    const b = Math.max(0, Number(baseSalary) || 0);
    const a = Math.max(0, Number(allowances) || 0);
    const d = Math.max(0, Number(deductions) || 0);
    return Math.max(0, Math.round((b + a - d) * 100) / 100);
  }, [baseSalary, allowances, deductions]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(
        editingRecord
          ? `/api/admin/payroll/${editingRecord.id}`
          : "/api/admin/payroll",
        {
          method: editingRecord ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            editingRecord
              ? {
                  action: "update",
                  baseSalary: Number(baseSalary || 0),
                  allowances: Number(allowances || 0),
                  deductions: Number(deductions || 0),
                  notes: notes.trim() || null,
                }
              : {
                  employeeId,
                  month: Number(month),
                  year: Number(year),
                  baseSalary: Number(baseSalary || 0),
                  allowances: Number(allowances || 0),
                  deductions: Number(deductions || 0),
                  paymentStatus,
                  notes: notes.trim() || undefined,
                }
          ),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        record?: SalaryRecordItem;
      };

      if (!response.ok || !payload.ok || !payload.record) {
        setError(payload.error ?? "Unable to save salary record.");
        return;
      }

      onSaved(
        editingRecord
          ? `Updated salary record for ${payload.record.employeeName}.`
          : `Added salary record for ${payload.record.employeeName} (${MONTH_NAMES[payload.record.month - 1]} ${payload.record.year}).`
      );
    } catch {
      setError("Network error while saving salary record.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingRecord ? "Edit salary record" : "Create salary record"}
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Banknote className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {editingRecord
                  ? `Edit Salary — ${editingRecord.employeeName}`
                  : "New Monthly Salary Record"}
              </h2>
              <p className="text-xs text-muted-foreground">
                Compute net monthly payout from base pay, allowances, and
                deductions.
              </p>
            </div>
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
          {!editingRecord ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Employee *
                </label>
                <select
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {catalogs.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.employeeCode} — {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Month *
                  </label>
                  <select
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={name} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Year *
                  </label>
                  <input
                    type="number"
                    min="2020"
                    max="2100"
                    required
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Initial Status
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) =>
                      setPaymentStatus(
                        e.target.value as SalaryPaymentStatusValue
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    {SALARY_PAYMENT_STATUS_VALUES.map((st) => (
                      <option key={st} value={st}>
                        {SALARY_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Base Salary (INR) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="100"
                value={baseSalary}
                onChange={(e) => setBaseSalary(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Allowances / Bonus
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={allowances}
                onChange={(e) => setAllowances(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Deductions / TDS
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={deductions}
                onChange={(e) => setDeductions(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm">
            <span className="font-medium text-muted-foreground">
              Computed Net Payout
            </span>
            <span className="text-lg font-bold text-foreground">
              {formatINR(previewNet)}
            </span>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Payroll Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Bonus breakdown, TDS adjustment, or bank ref..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : editingRecord
                  ? "Save Changes"
                  : "Create Record"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PayrollWorkspace({
  initialData,
  catalogs,
  canManage,
}: PayrollWorkspaceProps) {
  const [records, setRecords] = useState<SalaryRecordItem[]>(initialData.items);
  const [kpis, setKpis] = useState<PayrollKpis>(initialData.kpis);

  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SalaryRecordItem | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchPayroll(overrides?: {
    search?: string;
    month?: string;
    year?: string;
    paymentStatus?: string;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qMonth = overrides?.month ?? monthFilter;
    const qYear = overrides?.year ?? yearFilter;
    const qStatus = overrides?.paymentStatus ?? statusFilter;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qMonth) params.set("month", qMonth);
    if (qYear) params.set("year", qYear);
    if (qStatus) params.set("paymentStatus", qStatus);

    try {
      const response = await fetch(`/api/admin/payroll?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListPayrollResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load payroll records.",
        });
        return;
      }

      setRecords(payload.items);
      if (payload.kpis) setKpis(payload.kpis);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading payroll.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchPayroll();
  }

  async function handleStatusAction(
    rec: SalaryRecordItem,
    action: "mark_paid" | "mark_pending"
  ) {
    setBusyId(rec.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/payroll/${rec.id}`, {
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
          text: payload.error ?? "Unable to update payroll status.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text:
          action === "mark_paid"
            ? `Marked salary PAID for ${rec.employeeName}.`
            : `Reopened salary to Pending for ${rec.employeeName}.`,
      });
      await fetchPayroll();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating payroll.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(rec: SalaryRecordItem) {
    if (
      !window.confirm(
        `Delete pending salary record for ${rec.employeeName} (${MONTH_NAMES[rec.month - 1]} ${rec.year})?`
      )
    ) {
      return;
    }

    setBusyId(rec.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/payroll/${rec.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to delete salary record.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: `Deleted salary record for ${rec.employeeName}.`,
      });
      await fetchPayroll();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while deleting salary record.",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Payroll &amp; Salary Management
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Restricted finance view for monthly employee salary runs,
            allowances, deductions, and payout tracking.
          </p>
        </div>

        {canManage ? (
          <Button
            onClick={() => {
              setEditingRecord(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Salary Record
          </Button>
        ) : null}
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Total Net Payroll (Filtered)
          </p>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {formatINR(kpis.totalNetPayroll)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Disbursed (Paid)
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatINR(kpis.paidAmount)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Pending Payouts
          </p>
          <p className="mt-1.5 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {formatINR(kpis.pendingAmount)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">
            Staff Covered
          </p>
          <p className="mt-1.5 text-2xl font-bold text-foreground">
            {kpis.staffCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee name, code, or notes..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <select
          value={monthFilter}
          onChange={(e) => {
            const val = e.target.value;
            setMonthFilter(val);
            void fetchPayroll({ month: val });
          }}
          className={INPUT_CLASS}
        >
          <option value="">All Months</option>
          {MONTH_NAMES.map((name, idx) => (
            <option key={name} value={idx + 1}>
              {name}
            </option>
          ))}
        </select>

        <input
          type="number"
          min="2020"
          max="2100"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          placeholder="Year (e.g. 2026)"
          className={INPUT_CLASS}
        />

        <div className="flex gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              const val = e.target.value;
              setStatusFilter(val);
              void fetchPayroll({ paymentStatus: val });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Statuses</option>
            {SALARY_PAYMENT_STATUS_VALUES.map((st) => (
              <option key={st} value={st}>
                {SALARY_STATUS_META[st].label}
              </option>
            ))}
          </select>
          <Button type="submit" variant="secondary" disabled={loading}>
            {loading ? "..." : "Go"}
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

      {/* Payroll Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Period</th>
                <th className="px-4 py-3 text-right">Base</th>
                <th className="px-4 py-3 text-right">Allowances</th>
                <th className="px-4 py-3 text-right">Deductions</th>
                <th className="px-4 py-3 text-right">Net Payout</th>
                <th className="px-4 py-3">Status</th>
                {canManage ? (
                  <th className="px-4 py-3 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {records.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 8 : 7}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    No salary records found for the selected criteria.
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const meta = SALARY_STATUS_META[rec.paymentStatus];
                  const monthLabel =
                    MONTH_NAMES[rec.month - 1]?.slice(0, 3) ?? `M${rec.month}`;
                  return (
                    <tr key={rec.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {rec.employeeName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {rec.employeeCode} · {rec.designation} ·{" "}
                          {rec.departmentName}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-foreground">
                        {monthLabel} {rec.year}
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        {formatINR(rec.baseSalary)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-emerald-600 dark:text-emerald-400">
                        +{formatINR(rec.allowances)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-rose-600 dark:text-rose-400">
                        -{formatINR(rec.deductions)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-foreground">
                        {formatINR(rec.netSalary)}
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
                        {rec.paidAt ? (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatShortDate(rec.paidAt)}
                          </p>
                        ) : null}
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {rec.paymentStatus === "PENDING" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === rec.id}
                                onClick={() =>
                                  void handleStatusAction(rec, "mark_paid")
                                }
                              >
                                Mark Paid
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === rec.id}
                                onClick={() =>
                                  void handleStatusAction(rec, "mark_pending")
                                }
                                title="Reopen to Pending"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingRecord(rec);
                                setModalOpen(true);
                              }}
                              title="Edit salary record"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            {rec.paymentStatus === "PENDING" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === rec.id}
                                onClick={() => void handleDelete(rec)}
                                title="Delete pending salary"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                              </Button>
                            ) : null}
                          </div>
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
        <SalaryFormModal
          key={editingRecord?.id ?? "new"}
          catalogs={catalogs}
          editingRecord={editingRecord}
          onClose={() => {
            setModalOpen(false);
            setEditingRecord(null);
          }}
          onSaved={(msg) => {
            setModalOpen(false);
            setEditingRecord(null);
            setFeedback({ type: "success", text: msg });
            void fetchPayroll();
          }}
        />
      ) : null}
    </div>
  );
}
