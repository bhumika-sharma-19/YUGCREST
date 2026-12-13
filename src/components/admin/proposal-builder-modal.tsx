"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CATALOG_BILLING_FREQUENCY_VALUES,
  CATALOG_BILLING_TYPE_VALUES,
} from "@/lib/catalog/schema";
import { formatINR } from "@/lib/format";
import type {
  ProposalCatalogData,
  ProposalDetailRecord,
} from "@/lib/proposals/service";

interface LineItemDraft {
  key: string;
  serviceId: string;
  packageId: string;
  title: string;
  description: string;
  billingType: "RETAINER" | "ONE_TIME" | "CUSTOM";
  billingFrequency:
    | "MONTHLY"
    | "QUARTERLY"
    | "YEARLY"
    | "ONE_TIME"
    | "CUSTOM";
  quantity: string;
  unitPrice: string;
  discount: string;
}

interface ProposalBuilderModalProps {
  open: boolean;
  catalogs: ProposalCatalogData;
  initialProposal?: ProposalDetailRecord | null;
  onClose: () => void;
  onSaved: (proposal: ProposalDetailRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

function defaultValidUntilDate(): string {
  const d = new Date(Date.now() + 14 * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function makeEmptyItem(index: number): LineItemDraft {
  return {
    key: `item-${Date.now()}-${index}`,
    serviceId: "",
    packageId: "",
    title: "",
    description: "",
    billingType: "RETAINER",
    billingFrequency: "MONTHLY",
    quantity: "1",
    unitPrice: "0",
    discount: "0",
  };
}

function initialItemsFromProposal(
  proposal?: ProposalDetailRecord | null
): LineItemDraft[] {
  if (!proposal || proposal.items.length === 0) {
    return [makeEmptyItem(0)];
  }
  return proposal.items.map((item, idx) => ({
    key: item.id || `item-${idx}`,
    serviceId: item.serviceId ?? "",
    packageId: item.packageId ?? "",
    title: item.title,
    description: item.description ?? "",
    billingType: item.billingType,
    billingFrequency: item.billingFrequency,
    quantity: String(item.quantity),
    unitPrice: String(item.unitPrice),
    discount: String(item.discount),
  }));
}

export function ProposalBuilderModal({
  open,
  catalogs,
  initialProposal,
  onClose,
  onSaved,
}: ProposalBuilderModalProps) {
  const isEdit = Boolean(initialProposal);

  const [title, setTitle] = useState(initialProposal?.title ?? "");
  const [leadId, setLeadId] = useState(initialProposal?.leadId ?? "");
  const [clientId, setClientId] = useState(initialProposal?.clientId ?? "");
  const [validUntil, setValidUntil] = useState(
    initialProposal
      ? initialProposal.validUntil.slice(0, 10)
      : defaultValidUntilDate()
  );
  const [status, setStatus] = useState<"DRAFT" | "SENT">(
    initialProposal?.status === "SENT" ? "SENT" : "DRAFT"
  );
  const [scopeSummary, setScopeSummary] = useState(
    initialProposal?.scopeSummary ?? ""
  );
  const [paymentTerms, setPaymentTerms] = useState(
    initialProposal?.paymentTerms ?? ""
  );
  const [termsAndConditions, setTermsAndConditions] = useState(
    initialProposal?.termsAndConditions ?? ""
  );
  const [notes, setNotes] = useState(initialProposal?.notes ?? "");
  const [discountAmount, setDiscountAmount] = useState(
    initialProposal ? String(initialProposal.discountAmount) : "0"
  );
  const [taxAmount, setTaxAmount] = useState(
    initialProposal ? String(initialProposal.taxAmount) : "0"
  );
  const [items, setItems] = useState<LineItemDraft[]>(() =>
    initialItemsFromProposal(initialProposal)
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const computedLineTotals = items.map((item) => {
    const qty = Math.max(1, Number(item.quantity || 1));
    const unit = Math.max(0, Number(item.unitPrice || 0));
    const disc = Math.max(0, Number(item.discount || 0));
    return Math.max(0, qty * unit - disc);
  });

  const subtotal = computedLineTotals.reduce((sum, val) => sum + val, 0);
  const clampedDiscount = Math.min(
    subtotal,
    Math.max(0, Number(discountAmount || 0))
  );
  const netBeforeTax = Math.max(0, subtotal - clampedDiscount);
  const parsedTax = Math.max(0, Number(taxAmount || 0));
  const grandTotal = netBeforeTax + parsedTax;

  function updateItem(index: number, patch: Partial<LineItemDraft>) {
    setItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function handleSelectService(index: number, serviceId: string) {
    const svc = catalogs.services.find((s) => s.id === serviceId);
    if (!svc) {
      updateItem(index, { serviceId: "", packageId: "" });
      return;
    }
    updateItem(index, {
      serviceId: svc.id,
      packageId: "",
      title: svc.name,
      billingType: svc.billingType,
      billingFrequency:
        svc.billingType === "ONE_TIME" ? "ONE_TIME" : "MONTHLY",
      unitPrice: svc.basePrice !== null ? String(svc.basePrice) : "0",
    });
  }

  function handleSelectPackage(
    index: number,
    serviceId: string,
    packageId: string
  ) {
    const svc = catalogs.services.find((s) => s.id === serviceId);
    const pkg = svc?.packages.find((p) => p.id === packageId);
    if (!pkg || !svc) {
      updateItem(index, { packageId: "" });
      return;
    }
    updateItem(index, {
      packageId: pkg.id,
      title: `${svc.name} — ${pkg.name}`,
      billingFrequency: pkg.billingFrequency,
      unitPrice: String(pkg.price),
    });
  }

  function applyGst18() {
    const gst = Math.round(netBeforeTax * 0.18 * 100) / 100;
    setTaxAmount(String(gst));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payloadBody = {
        ...(isEdit ? { action: "update" } : { status }),
        title,
        leadId: leadId || (isEdit ? null : undefined),
        clientId: clientId || (isEdit ? null : undefined),
        scopeSummary: scopeSummary || (isEdit ? null : undefined),
        paymentTerms: paymentTerms || (isEdit ? null : undefined),
        termsAndConditions: termsAndConditions || (isEdit ? null : undefined),
        discountAmount: Number(discountAmount || 0),
        taxAmount: Number(taxAmount || 0),
        validUntil,
        notes: notes || (isEdit ? null : undefined),
        items: items.map((item) => ({
          serviceId: item.serviceId || undefined,
          packageId: item.packageId || undefined,
          title: item.title,
          description: item.description || undefined,
          billingType: item.billingType,
          billingFrequency: item.billingFrequency,
          quantity: Number(item.quantity || 1),
          unitPrice: Number(item.unitPrice || 0),
          discount: Number(item.discount || 0),
        })),
      };

      const url = isEdit
        ? `/api/admin/proposals/${initialProposal!.id}`
        : "/api/admin/proposals";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        proposal?: ProposalDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.proposal) {
        setError(payload.error ?? "Unable to save proposal.");
        return;
      }

      onSaved(payload.proposal);
      onClose();
    } catch {
      setError("Network error while saving proposal.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proposal-builder-title"
    >
      <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2
              id="proposal-builder-title"
              className="text-lg font-semibold text-foreground"
            >
              {isEdit
                ? `Edit Proposal ${initialProposal!.proposalNumber}`
                : "Create Proposal & Quote"}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Combine catalog services, packages, discounts, and GST into a
              structured commercial proposal.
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-6">
          {/* Header Metadata */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Proposal Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Q1 Growth Marketing & Web Revamp Proposal"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-1 lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Target Lead (CRM)
              </label>
              <select
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">No lead selected</option>
                {catalogs.leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.fullName}
                    {lead.businessName ? ` (${lead.businessName})` : ""} ·{" "}
                    {lead.leadCode}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-1 lg:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Target Client (Optional)
              </label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">No client selected</option>
                {catalogs.clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.companyName} · {client.clientCode}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Valid Until *
              </label>
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {!isEdit ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Initial Status
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as "DRAFT" | "SENT")
                  }
                  className={INPUT_CLASS}
                >
                  <option value="DRAFT">Draft</option>
                  <option value="SENT">Send Immediately</option>
                </select>
              </div>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Scope Summary / Executive Overview
            </label>
            <textarea
              rows={2}
              value={scopeSummary}
              onChange={(e) => setScopeSummary(e.target.value)}
              placeholder="Summarize objectives, timeline, and key outcomes..."
              className={INPUT_CLASS}
            />
          </div>

          {/* Line Items Builder */}
          <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Line Items ({items.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Pick from active Services &amp; Packages or customize items.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setItems((prev) => [...prev, makeEmptyItem(prev.length)])
                }
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Add Line Item
              </Button>
            </div>

            <div className="space-y-3">
              {items.map((item, idx) => {
                const svc = catalogs.services.find(
                  (s) => s.id === item.serviceId
                );
                const packages = svc?.packages ?? [];
                const lineTotal = computedLineTotals[idx] ?? 0;

                return (
                  <div
                    key={item.key}
                    className="space-y-3 rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">
                        Item #{idx + 1}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold text-foreground">
                          Line Total: {formatINR(lineTotal)}
                        </span>
                        {items.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setItems((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="lg:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                          Catalog Service (Optional)
                        </label>
                        <select
                          value={item.serviceId}
                          onChange={(e) =>
                            handleSelectService(idx, e.target.value)
                          }
                          className={INPUT_CLASS}
                        >
                          <option value="">Custom line item</option>
                          {catalogs.services.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                          Package Tier (Optional)
                        </label>
                        <select
                          value={item.packageId}
                          disabled={!item.serviceId || packages.length === 0}
                          onChange={(e) =>
                            handleSelectPackage(
                              idx,
                              item.serviceId,
                              e.target.value
                            )
                          }
                          className={INPUT_CLASS}
                        >
                          <option value="">None / Custom pricing</option>
                          {packages.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (₹{p.price})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-medium text-foreground">
                          Item Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={item.title}
                          onChange={(e) =>
                            updateItem(idx, { title: e.target.value })
                          }
                          placeholder="e.g. SEO & Content Retainer"
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-foreground">
                          Billing Type
                        </label>
                        <select
                          value={item.billingType}
                          onChange={(e) =>
                            updateItem(idx, {
                              billingType: e.target.value as
                                | "RETAINER"
                                | "ONE_TIME"
                                | "CUSTOM",
                            })
                          }
                          className={INPUT_CLASS}
                        >
                          {CATALOG_BILLING_TYPE_VALUES.map((bt) => (
                            <option key={bt} value={bt}>
                              {bt.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-foreground">
                          Frequency
                        </label>
                        <select
                          value={item.billingFrequency}
                          onChange={(e) =>
                            updateItem(idx, {
                              billingFrequency: e.target.value as
                                | "MONTHLY"
                                | "QUARTERLY"
                                | "YEARLY"
                                | "ONE_TIME"
                                | "CUSTOM",
                            })
                          }
                          className={INPUT_CLASS}
                        >
                          {CATALOG_BILLING_FREQUENCY_VALUES.map((bf) => (
                            <option key={bf} value={bf}>
                              {bf.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-foreground">
                          Quantity *
                        </label>
                        <input
                          type="number"
                          required
                          min="1"
                          max="1000"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(idx, { quantity: e.target.value })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-foreground">
                          Unit Price (INR) *
                        </label>
                        <input
                          type="number"
                          required
                          min="0"
                          step="100"
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateItem(idx, { unitPrice: e.target.value })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-foreground">
                          Line Discount (INR)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={item.discount}
                          onChange={(e) =>
                            updateItem(idx, { discount: e.target.value })
                          }
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                          Notes / Description
                        </label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) =>
                            updateItem(idx, { description: e.target.value })
                          }
                          placeholder="Optional scope detail"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Discounts, Tax & Grand Total */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Payment Terms
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="e.g., 50% advance, 50% on UAT sign-off (Net 14)"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Terms &amp; Conditions
                </label>
                <textarea
                  rows={2}
                  value={termsAndConditions}
                  onChange={(e) => setTermsAndConditions(e.target.value)}
                  placeholder="Revisions limit, third-party ad spend exclusion, handover terms..."
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Internal Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Internal commercial assumptions or team notes..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Subtotal</span>
                <span className="font-semibold text-foreground">
                  {formatINR(subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <label className="text-xs text-muted-foreground">
                  Overall Discount (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="w-36 rounded-lg border border-input bg-background px-2.5 py-1.5 text-right text-xs text-foreground"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-muted-foreground">
                    Tax / GST (INR)
                  </label>
                  <button
                    type="button"
                    onClick={applyGst18}
                    className="rounded border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-indigo-600 hover:bg-muted"
                  >
                    18% GST
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={taxAmount}
                  onChange={(e) => setTaxAmount(e.target.value)}
                  className="w-36 rounded-lg border border-input bg-background px-2.5 py-1.5 text-right text-xs text-foreground"
                />
              </div>

              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-sm font-semibold text-foreground">
                  Proposal Total
                </span>
                <span className="text-lg font-bold text-indigo-600">
                  {formatINR(grandTotal)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : isEdit
                  ? "Save Proposal Changes"
                  : "Create Proposal"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
