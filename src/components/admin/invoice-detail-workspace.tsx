"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  INCOME_TYPE_META,
  INCOME_TYPE_VALUES,
  INVOICE_STATUS_META,
  type IncomeTypeValue,
} from "@/lib/invoices/schema";
import type {
  InvoiceCatalogData,
  InvoiceDetailRecord,
} from "@/lib/invoices/service";
import { RecordPaymentModal } from "@/components/admin/record-payment-modal";

interface InvoiceDetailWorkspaceProps {
  initialInvoice: InvoiceDetailRecord;
  catalogs: InvoiceCatalogData;
  canUpdate: boolean;
  canArchive: boolean;
  canRecordPayment?: boolean;
}

interface EditableItem {
  clientServiceId: string;
  serviceId: string;
  incomeType: IncomeTypeValue;
  title: string;
  description: string;
  quantity: string;
  unitPrice: string;
  discount: string;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

function toEditableItems(invoice: InvoiceDetailRecord): EditableItem[] {
  return invoice.items.map((item) => ({
    clientServiceId: item.clientServiceId ?? "",
    serviceId: item.serviceId ?? "",
    incomeType: item.incomeType,
    title: item.title,
    description: item.description ?? "",
    quantity: String(item.quantity),
    unitPrice: String(item.unitPrice),
    discount: String(item.discount),
  }));
}

export function InvoiceDetailWorkspace({
  initialInvoice,
  catalogs,
  canUpdate,
  canArchive,
  canRecordPayment = false,
}: InvoiceDetailWorkspaceProps) {
  const router = useRouter();
  const [invoice, setInvoice] = useState<InvoiceDetailRecord>(initialInvoice);
  const [editing, setEditing] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const [contractId, setContractId] = useState(initialInvoice.contractId ?? "");
  const [invoiceDate, setInvoiceDate] = useState(
    initialInvoice.invoiceDate.slice(0, 10)
  );
  const [dueDate, setDueDate] = useState(initialInvoice.dueDate.slice(0, 10));
  const [discountAmount, setDiscountAmount] = useState(
    String(initialInvoice.discountAmount)
  );
  const [taxRatePercent, setTaxRatePercent] = useState(
    String(initialInvoice.taxRatePercent)
  );
  const [notes, setNotes] = useState(initialInvoice.notes ?? "");
  const [items, setItems] = useState<EditableItem[]>(() =>
    toEditableItems(initialInvoice)
  );

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isEditable =
    canUpdate &&
    !invoice.archivedAt &&
    invoice.status !== "PAID" &&
    invoice.status !== "CANCELLED";

  const clientContracts = useMemo(
    () => catalogs.contracts.filter((c) => c.clientId === invoice.clientId),
    [catalogs.contracts, invoice.clientId]
  );

  const editPreview = useMemo(() => {
    let subtotal = 0;
    for (const item of items) {
      const qty = Math.max(1, Math.trunc(Number(item.quantity) || 1));
      const price = Math.max(0, Number(item.unitPrice) || 0);
      const disc = Math.max(0, Number(item.discount) || 0);
      const gross = qty * price;
      subtotal += Math.max(0, gross - Math.min(gross, disc));
    }
    const invDiscount = Math.min(
      subtotal,
      Math.max(0, Number(discountAmount) || 0)
    );
    const taxable = Math.max(0, subtotal - invDiscount);
    const rate = Math.min(100, Math.max(0, Number(taxRatePercent) || 0));
    const taxAmount = Math.round(taxable * rate) / 100;
    const totalAmount = Math.round((taxable + taxAmount) * 100) / 100;
    return { subtotal, invDiscount, rate, taxAmount, totalAmount };
  }, [items, discountAmount, taxRatePercent]);

  function syncFromServer(next: InvoiceDetailRecord) {
    setInvoice(next);
    setContractId(next.contractId ?? "");
    setInvoiceDate(next.invoiceDate.slice(0, 10));
    setDueDate(next.dueDate.slice(0, 10));
    setDiscountAmount(String(next.discountAmount));
    setTaxRatePercent(String(next.taxRatePercent));
    setNotes(next.notes ?? "");
    setItems(toEditableItems(next));
  }

  async function patchInvoice(
    body: Record<string, unknown>,
    successText: string
  ) {
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        invoice?: InvoiceDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.invoice) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update invoice.",
        });
        return false;
      }

      syncFromServer(payload.invoice);
      setFeedback({ type: "success", text: successText });
      router.refresh();
      return true;
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating invoice.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function reloadInvoice(successMessage?: string) {
    const response = await fetch(`/api/admin/invoices/${invoice.id}`);
    const payload = (await response.json()) as {
      ok: boolean;
      invoice?: InvoiceDetailRecord;
    };
    if (response.ok && payload.ok && payload.invoice) {
      syncFromServer(payload.invoice);
      if (successMessage) {
        setFeedback({ type: "success", text: successMessage });
      }
      router.refresh();
    }
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await patchInvoice(
      {
        action: "update",
        contractId: contractId || null,
        invoiceDate,
        dueDate,
        discountAmount: Number(discountAmount || 0),
        taxRatePercent: Number(taxRatePercent || 0),
        notes: notes.trim() || null,
        items: items.map((item) => ({
          clientServiceId: item.clientServiceId || undefined,
          serviceId: item.serviceId || undefined,
          incomeType: item.incomeType,
          title: item.title,
          description: item.description.trim() || undefined,
          quantity: Number(item.quantity || 1),
          unitPrice: Number(item.unitPrice || 0),
          discount: Number(item.discount || 0),
        })),
      },
      `Saved updates to ${invoice.invoiceNumber}.`
    );
    if (ok) setEditing(false);
  }

  const statusMeta = INVOICE_STATUS_META[invoice.status];

  return (
    <div className="space-y-6">
      {/* Top Action Bar (hidden when printing) */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/invoices"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Invoices
          </Link>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
            {statusMeta.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Print / Save PDF
          </Button>

          {isEditable ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditing((v) => !v)}
            >
              <Edit3 className="mr-1.5 h-3.5 w-3.5" />
              {editing ? "Close Editor" : "Edit Invoice"}
            </Button>
          ) : null}

          {canUpdate &&
          !invoice.archivedAt &&
          (invoice.status === "UNPAID" ||
            invoice.status === "PARTIALLY_PAID") ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() =>
                void patchInvoice(
                  { action: "mark_overdue" },
                  `Marked ${invoice.invoiceNumber} as Overdue.`
                )
              }
            >
              <Clock className="mr-1.5 h-3.5 w-3.5 text-rose-600" />
              Mark Overdue
            </Button>
          ) : null}

          {canUpdate &&
          !invoice.archivedAt &&
          invoice.amountPaid === 0 &&
          invoice.status !== "CANCELLED" &&
          invoice.status !== "PAID" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() =>
                void patchInvoice(
                  { action: "cancel" },
                  `Cancelled invoice ${invoice.invoiceNumber}.`
                )
              }
            >
              <Ban className="mr-1.5 h-3.5 w-3.5" />
              Cancel Invoice
            </Button>
          ) : null}

          {canArchive ? (
            invoice.archivedAt ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() =>
                  void patchInvoice(
                    { action: "restore" },
                    `Restored invoice ${invoice.invoiceNumber}.`
                  )
                }
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Restore
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() =>
                  void patchInvoice(
                    { action: "archive" },
                    `Archived invoice ${invoice.invoiceNumber}.`
                  )
                }
              >
                <Archive className="mr-1.5 h-3.5 w-3.5" />
                Archive
              </Button>
            )
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm print:hidden ${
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

      {/* Inline Editor Panel */}
      {editing && isEditable ? (
        <form
          onSubmit={handleSaveEdit}
          className="space-y-5 rounded-2xl border border-indigo-500/30 bg-card p-6 print:hidden"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-base font-semibold text-foreground">
              Edit Invoice {invoice.invoiceNumber}
            </h2>
            <Button type="submit" size="sm" disabled={saving}>
              <Save className="mr-1.5 h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Linked Contract
              </label>
              <select
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">No linked contract</option>
                {clientContracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contractNumber} — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Invoice Date *
              </label>
              <input
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                GST Rate (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Line Items ({items.length})
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      clientServiceId: "",
                      serviceId: "",
                      incomeType: "RETAINER",
                      title: "",
                      description: "",
                      quantity: "1",
                      unitPrice: "0",
                      discount: "0",
                    },
                  ])
                }
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add Line
              </Button>
            </div>

            {items.map((item, idx) => (
              <div
                key={idx}
                className="grid gap-3 rounded-xl border border-border bg-muted/20 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    required
                    value={item.title}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, title: e.target.value } : r
                        )
                      )
                    }
                    placeholder="Line item title"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    value={item.incomeType}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? {
                                ...r,
                                incomeType: e.target.value as IncomeTypeValue,
                              }
                            : r
                        )
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    {INCOME_TYPE_VALUES.map((v) => (
                      <option key={v} value={v}>
                        {INCOME_TYPE_META[v]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-1">
                  <input
                    type="number"
                    min="1"
                    required
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, quantity: e.target.value } : r
                        )
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={item.unitPrice}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, unitPrice: e.target.value } : r
                        )
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-1">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={item.discount}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, discount: e.target.value } : r
                        )
                      )
                    }
                    title="Line discount"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex items-center justify-end sm:col-span-1">
                  <button
                    type="button"
                    disabled={items.length <= 1}
                    onClick={() =>
                      setItems((prev) =>
                        prev.length <= 1
                          ? prev
                          : prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="rounded p-2 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="sm:col-span-12">
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, description: e.target.value } : r
                        )
                      )
                    }
                    placeholder="Line description (optional)"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Overall Discount (INR)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-8">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Notes / Payment Terms
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <p className="text-right text-xs text-muted-foreground">
            Updated Preview: Subtotal {formatINR(editPreview.subtotal)} · Tax (
            {editPreview.rate}%) {formatINR(editPreview.taxAmount)} · Total{" "}
            <strong className="text-foreground">
              {formatINR(editPreview.totalAmount)}
            </strong>
          </p>
        </form>
      ) : null}

      {/* Printable GST Tax Invoice Sheet */}
      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 print:border-0 print:bg-white print:p-0 print:text-black">
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-border pb-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
                Y
              </span>
              <div>
                <p className="text-lg font-bold tracking-wider">YUGCREST</p>
                <p className="text-xs text-muted-foreground">
                  Performance Marketing &amp; Digital Growth Studio
                </p>
              </div>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              TAX INVOICE · Client Billing Statement
            </p>
          </div>

          <div className="text-left sm:text-right">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {invoice.invoiceNumber}
            </h1>
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              <p>
                Issue Date:{" "}
                <span className="font-medium text-foreground">
                  {formatShortDate(invoice.invoiceDate)}
                </span>
              </p>
              <p>
                Due Date:{" "}
                <span className="font-medium text-foreground">
                  {formatShortDate(invoice.dueDate)}
                </span>
              </p>
              {invoice.contractNumber ? (
                <p>
                  Contract:{" "}
                  <Link
                    href={`/admin/contracts/${invoice.contractId}`}
                    className="font-medium text-primary hover:underline print:text-black print:no-underline"
                  >
                    {invoice.contractNumber}
                  </Link>
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Bill To */}
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-muted/20 p-4">
            <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Bill To
            </p>
            <Link
              href={`/admin/clients/${invoice.client.id}`}
              className="mt-1 inline-flex items-center gap-1.5 text-base font-semibold text-foreground hover:underline print:no-underline"
            >
              <Building2 className="h-4 w-4 text-muted-foreground print:hidden" />
              {invoice.client.companyName}
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">
              Attn: {invoice.client.contactName} · {invoice.client.email}
            </p>
            {invoice.client.phone ? (
              <p className="text-xs text-muted-foreground">
                Phone: {invoice.client.phone}
              </p>
            ) : null}
            {invoice.client.address ? (
              <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                {invoice.client.address}
              </p>
            ) : null}
            {invoice.client.gstNumber ? (
              <p className="mt-1 text-xs font-medium text-foreground">
                GSTIN: {invoice.client.gstNumber}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-border bg-muted/20 p-4">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Payment Status
              </p>
              <p className="mt-1 text-lg font-bold text-foreground">
                {statusMeta.label}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-3 text-xs">
              <div>
                <p className="text-muted-foreground">Invoice Total</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {formatINR(invoice.totalAmount)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Paid</p>
                <p className="mt-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatINR(invoice.amountPaid)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Balance Due</p>
                <p className="mt-0.5 font-bold text-foreground">
                  {formatINR(invoice.balanceDue)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Itemized Line Items */}
        <div className="mt-6 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Service / Description</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Unit Price</th>
                <th className="px-4 py-3 text-right">Discount</th>
                <th className="px-4 py-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoice.items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {idx + 1}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{item.title}</p>
                    {item.description ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {INCOME_TYPE_META[item.incomeType]}
                  </td>
                  <td className="px-4 py-3 text-right text-xs">
                    {item.quantity}
                  </td>
                  <td className="px-4 py-3 text-right text-xs">
                    {formatINR(item.unitPrice)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                    {item.discount > 0 ? `-${formatINR(item.discount)}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-foreground">
                    {formatINR(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Notes */}
        <div className="mt-6 grid gap-6 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Terms &amp; Notes
            </p>
            <p className="mt-1.5 whitespace-pre-line text-xs text-muted-foreground">
              {invoice.notes || "No additional terms specified."}
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-4 text-sm sm:col-span-5">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Subtotal</span>
              <span className="font-medium text-foreground">
                {formatINR(invoice.subtotal)}
              </span>
            </div>
            {invoice.discountAmount > 0 ? (
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Discount</span>
                <span className="text-rose-600 dark:text-rose-400">
                  -{formatINR(invoice.discountAmount)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>GST / Tax ({invoice.taxRatePercent}%)</span>
              <span className="font-medium text-foreground">
                {formatINR(invoice.taxAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 font-semibold text-foreground">
              <span>Total Amount</span>
              <span>{formatINR(invoice.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-xs text-emerald-600 dark:text-emerald-400">
              <span>Amount Paid</span>
              <span>-{formatINR(invoice.amountPaid)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-foreground">
              <span>Balance Due</span>
              <span>{formatINR(invoice.balanceDue)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Recorded Payments History (screen view) */}
      <section className="rounded-2xl border border-border bg-card p-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-semibold text-foreground">
              Recorded Payments ({invoice.payments.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canRecordPayment &&
            !invoice.archivedAt &&
            invoice.status !== "CANCELLED" &&
            invoice.status !== "PAID" &&
            invoice.balanceDue > 0 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setShowPaymentModal(true)}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Record Payment
              </Button>
            ) : null}
            <Link
              href="/admin/payments"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              All Payments →
            </Link>
          </div>
        </div>

        {invoice.payments.length === 0 ? (
          <p className="mt-4 text-xs text-muted-foreground">
            No payments recorded against this invoice yet.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground uppercase">
                  <th className="py-2 pr-4">Payment #</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Method</th>
                  <th className="py-2 px-3">Reference</th>
                  <th className="py-2 pl-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invoice.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-medium text-foreground">
                      {p.paymentNumber}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">
                      {formatShortDate(p.paymentDate)}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">
                      {p.paymentMethod.replaceAll("_", " ")}
                    </td>
                    <td className="py-2.5 px-3 text-muted-foreground">
                      {p.referenceNumber ?? "—"}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showPaymentModal &&
      canRecordPayment &&
      !invoice.archivedAt &&
      invoice.status !== "CANCELLED" &&
      invoice.status !== "PAID" &&
      invoice.balanceDue > 0 ? (
        <RecordPaymentModal
          openInvoices={[
            {
              id: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              clientId: invoice.clientId,
              clientCode: invoice.clientCode,
              clientName: invoice.clientName,
              dueDate: invoice.dueDate,
              totalAmount: invoice.totalAmount,
              amountPaid: invoice.amountPaid,
              balanceDue: invoice.balanceDue,
              status: invoice.status,
              daysOverdue: 0,
            },
          ]}
          defaultInvoiceId={invoice.id}
          onClose={() => setShowPaymentModal(false)}
          onRecorded={(payment) => {
            setShowPaymentModal(false);
            void reloadInvoice(
              `Recorded ${payment.paymentNumber} (${formatINR(payment.amount)}).`
            );
          }}
        />
      ) : null}
    </div>
  );
}
