"use client";

import { useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  PAYMENT_METHOD_META,
  PAYMENT_METHOD_VALUES,
  type PaymentMethodValue,
} from "@/lib/payments/schema";
import type {
  OpenReceivableInvoice,
  PaymentRecord,
} from "@/lib/payments/service";

interface RecordPaymentModalProps {
  openInvoices: OpenReceivableInvoice[];
  defaultInvoiceId?: string;
  onClose: () => void;
  onRecorded: (payment: PaymentRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function RecordPaymentModal({
  openInvoices,
  defaultInvoiceId = "",
  onClose,
  onRecorded,
}: RecordPaymentModalProps) {
  const initialInvoice =
    openInvoices.find((inv) => inv.id === defaultInvoiceId) ?? openInvoices[0];

  const [invoiceId, setInvoiceId] = useState(initialInvoice?.id ?? "");
  const [amount, setAmount] = useState(
    initialInvoice ? String(initialInvoice.balanceDue) : ""
  );
  const [paymentDate, setPaymentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethodValue>("BANK_TRANSFER");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedInvoice = useMemo(
    () => openInvoices.find((inv) => inv.id === invoiceId) ?? null,
    [openInvoices, invoiceId]
  );

  function handleInvoiceChange(nextId: string) {
    setInvoiceId(nextId);
    const inv = openInvoices.find((i) => i.id === nextId);
    if (inv) {
      setAmount(String(inv.balanceDue));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId,
          amount: Number(amount),
          paymentDate,
          paymentMethod,
          referenceNumber: referenceNumber.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        payment?: PaymentRecord;
      };

      if (!response.ok || !payload.ok || !payload.payment) {
        setError(payload.error ?? "Unable to record payment.");
        return;
      }

      onRecorded(payload.payment);
    } catch {
      setError("Network error while recording payment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Record client payment"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Wallet className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Record Client Payment
              </h2>
              <p className="text-xs text-muted-foreground">
                Updates invoice balance due and settlement status automatically.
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

        {openInvoices.length === 0 ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-muted-foreground">
              There are no unpaid or partially paid invoices available for
              collection.
            </p>
            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Target Invoice *
              </label>
              <select
                required
                value={invoiceId}
                onChange={(e) => handleInvoiceChange(e.target.value)}
                className={INPUT_CLASS}
              >
                {openInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} — {inv.clientName} (Due{" "}
                    {formatINR(inv.balanceDue)})
                  </option>
                ))}
              </select>
              {selectedInvoice ? (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Total {formatINR(selectedInvoice.totalAmount)} · Paid{" "}
                  {formatINR(selectedInvoice.amountPaid)} · Balance{" "}
                  <strong className="text-foreground">
                    {formatINR(selectedInvoice.balanceDue)}
                  </strong>{" "}
                  · Due {formatShortDate(selectedInvoice.dueDate)}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Amount Received (INR) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={selectedInvoice?.balanceDue ?? undefined}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Payment Date *
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as PaymentMethodValue)
                  }
                  className={INPUT_CLASS}
                >
                  {PAYMENT_METHOD_VALUES.map((method) => (
                    <option key={method} value={method}>
                      {PAYMENT_METHOD_META[method].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  UTR / Reference #
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="e.g. UTR3298412345"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Settlement notes or TDS remarks..."
                className={INPUT_CLASS}
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Recording..." : "Record Payment"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
