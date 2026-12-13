"use client";

import { useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Plus, Sparkles, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/format";
import {
  INCOME_TYPE_META,
  INCOME_TYPE_VALUES,
  type IncomeTypeValue,
} from "@/lib/invoices/schema";
import type {
  InvoiceCatalogData,
  InvoiceDetailRecord,
} from "@/lib/invoices/service";

interface InvoiceBuilderModalProps {
  catalogs: InvoiceCatalogData;
  defaultClientId?: string;
  defaultContractId?: string;
  onClose: () => void;
  onCreated: (invoice: InvoiceDetailRecord) => void;
}

interface DraftLineItem {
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
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

function addDaysIso(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function mapBillingTypeToIncomeType(billingType: string): IncomeTypeValue {
  if (billingType === "RETAINER") return "RETAINER";
  if (billingType === "ONE_TIME") return "ONE_TIME_PROJECT";
  return "AGENCY_FEE";
}

function emptyLineItem(): DraftLineItem {
  return {
    clientServiceId: "",
    serviceId: "",
    incomeType: "RETAINER",
    title: "",
    description: "",
    quantity: "1",
    unitPrice: "0",
    discount: "0",
  };
}

export function InvoiceBuilderModal({
  catalogs,
  defaultClientId = "",
  defaultContractId = "",
  onClose,
  onCreated,
}: InvoiceBuilderModalProps) {
  const [clientId, setClientId] = useState(
    defaultClientId || catalogs.clients[0]?.id || ""
  );
  const [contractId, setContractId] = useState(defaultContractId);
  const [invoiceDate, setInvoiceDate] = useState(() => addDaysIso(0));
  const [dueDate, setDueDate] = useState(() => addDaysIso(15));
  const [discountAmount, setDiscountAmount] = useState("0");
  const [taxRatePercent, setTaxRatePercent] = useState("18");
  const [notes, setNotes] = useState(
    "Thank you for partnering with YUGCREST. Please remit payment by the due date."
  );
  const [items, setItems] = useState<DraftLineItem[]>([emptyLineItem()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientContracts = useMemo(
    () => catalogs.contracts.filter((c) => c.clientId === clientId),
    [catalogs.contracts, clientId]
  );

  const availableClientServices = useMemo(
    () =>
      catalogs.clientServices.filter(
        (cs) =>
          cs.clientId === clientId &&
          (!contractId || !cs.contractId || cs.contractId === contractId)
      ),
    [catalogs.clientServices, clientId, contractId]
  );

  const totals = useMemo(() => {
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
    return { subtotal, invDiscount, taxable, rate, taxAmount, totalAmount };
  }, [items, discountAmount, taxRatePercent]);

  function handleClientChange(nextClientId: string) {
    setClientId(nextClientId);
    setContractId("");
  }

  function handleImportClientServices() {
    if (availableClientServices.length === 0) return;
    setItems(
      availableClientServices.map((cs) => ({
        clientServiceId: cs.id,
        serviceId: cs.serviceId,
        incomeType: mapBillingTypeToIncomeType(cs.billingType),
        title: cs.customName || cs.serviceName,
        description: `${cs.serviceName} (${cs.billingType.toLowerCase()})`,
        quantity: "1",
        unitPrice: String(cs.effectivePrice),
        discount: "0",
      }))
    );
  }

  function updateItem(index: number, patch: Partial<DraftLineItem>) {
    setItems((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
  }

  function handleServiceSelect(index: number, serviceId: string) {
    const svc = catalogs.services.find((s) => s.id === serviceId);
    if (!svc) {
      updateItem(index, { serviceId: "" });
      return;
    }
    updateItem(index, {
      serviceId: svc.id,
      clientServiceId: "",
      incomeType: mapBillingTypeToIncomeType(svc.billingType),
      title: svc.name,
      unitPrice: svc.basePrice !== null ? String(svc.basePrice) : "0",
    });
  }

  function removeItem(index: number) {
    setItems((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          contractId: contractId || undefined,
          invoiceDate,
          dueDate,
          discountAmount: Number(discountAmount || 0),
          taxRatePercent: Number(taxRatePercent || 0),
          notes: notes.trim() || undefined,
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
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        invoice?: InvoiceDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.invoice) {
        setError(payload.error ?? "Unable to create invoice.");
        return;
      }

      onCreated(payload.invoice);
    } catch {
      setError("Network error while creating invoice.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Create new invoice"
    >
      <div className="my-4 w-full max-w-4xl rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              New Client Invoice
            </h2>
            <p className="text-xs text-muted-foreground">
              Generate a GST-ready invoice linked to a client and optional
              contract.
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client *
              </label>
              <select
                required
                value={clientId}
                onChange={(e) => handleClientChange(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select client...</option>
                {catalogs.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.clientCode} — {c.companyName}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Contract (Optional)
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
                GST / Tax Rate (%)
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

            <div>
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
          </div>

          {/* Line Items */}
          <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Invoice Line Items ({items.length})
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Add retainers, setup fees, or project milestones.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {availableClientServices.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleImportClientServices}
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5 text-indigo-600" />
                    Import {availableClientServices.length} Client Service
                    {availableClientServices.length === 1 ? "" : "s"}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setItems((prev) => [...prev, emptyLineItem()])}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add Line
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid gap-3 rounded-lg border border-border bg-card p-3 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Service Preset (Optional)
                    </label>
                    <select
                      value={item.serviceId}
                      onChange={(e) => handleServiceSelect(idx, e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Custom item...</option>
                      {catalogs.services.map((svc) => (
                        <option key={svc.id} value={svc.id}>
                          {svc.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={item.title}
                      onChange={(e) =>
                        updateItem(idx, { title: e.target.value })
                      }
                      placeholder="e.g. Monthly SEO & Content Retainer"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Income Type
                    </label>
                    <select
                      value={item.incomeType}
                      onChange={(e) =>
                        updateItem(idx, {
                          incomeType: e.target.value as IncomeTypeValue,
                        })
                      }
                      className={INPUT_CLASS}
                    >
                      {INCOME_TYPE_VALUES.map((val) => (
                        <option key={val} value={val}>
                          {INCOME_TYPE_META[val]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end justify-end sm:col-span-1">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => removeItem(idx)}
                      className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-40"
                      title="Remove line item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) =>
                        updateItem(idx, { description: e.target.value })
                      }
                      placeholder="Description / billing period notes (optional)"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Qty *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      required
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(idx, { quantity: e.target.value })
                      }
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Unit Price *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateItem(idx, { unitPrice: e.target.value })
                      }
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                      Line Discount
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={item.discount}
                      onChange={(e) =>
                        updateItem(idx, { discount: e.target.value })
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Payment Terms / Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5 rounded-xl border border-border bg-muted/30 p-4 text-xs sm:col-span-5">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-medium text-foreground">
                  {formatINR(totals.subtotal)}
                </span>
              </div>
              {totals.invDiscount > 0 ? (
                <div className="flex justify-between text-muted-foreground">
                  <span>Discount</span>
                  <span className="text-rose-600 dark:text-rose-400">
                    -{formatINR(totals.invDiscount)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between text-muted-foreground">
                <span>GST / Tax ({totals.rate}%)</span>
                <span className="font-medium text-foreground">
                  {formatINR(totals.taxAmount)}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-foreground">
                <span>Invoice Total</span>
                <span>{formatINR(totals.totalAmount)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating Invoice..." : "Create Invoice"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
