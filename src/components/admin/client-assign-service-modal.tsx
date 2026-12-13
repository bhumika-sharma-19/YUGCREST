"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BILLING_FREQUENCY_VALUES,
  BILLING_TYPE_VALUES,
  CLIENT_SERVICE_STATUS_VALUES,
  SERVICE_CATEGORY_LABELS,
  type BillingFrequencyValue,
  type BillingTypeValue,
  type ClientServiceStatusValue,
} from "@/lib/clients/schema";
import type {
  ClientServiceRecord,
  ServiceCatalogOption,
} from "@/lib/clients/service";

interface ClientAssignServiceModalProps {
  open: boolean;
  clientId: string;
  companyName: string;
  services: ServiceCatalogOption[];
  onClose: () => void;
  onAssigned: (assignment: ClientServiceRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ClientAssignServiceModal({
  open,
  clientId,
  companyName,
  services,
  onClose,
  onAssigned,
}: ClientAssignServiceModalProps) {
  const defaultService = services[0];
  const [serviceId, setServiceId] = useState(defaultService?.id ?? "");
  const [packageId, setPackageId] = useState("");
  const [customName, setCustomName] = useState("");
  const [negotiatedPrice, setNegotiatedPrice] = useState(
    defaultService?.basePrice !== null && defaultService?.basePrice !== undefined
      ? String(defaultService.basePrice)
      : "0"
  );
  const [discountAmount, setDiscountAmount] = useState("0");
  const [additionalCharge, setAdditionalCharge] = useState("0");
  const [billingType, setBillingType] = useState<BillingTypeValue>(
    defaultService?.billingType ?? "RETAINER"
  );
  const [billingFrequency, setBillingFrequency] =
    useState<BillingFrequencyValue>("MONTHLY");
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<ClientServiceStatusValue>("ACTIVE");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const selectedService = services.find((s) => s.id === serviceId);
  const availablePackages = selectedService?.packages ?? [];

  function handleServiceChange(nextServiceId: string) {
    setServiceId(nextServiceId);
    setPackageId("");
    const svc = services.find((s) => s.id === nextServiceId);
    if (svc) {
      setBillingType(svc.billingType);
      setBillingFrequency(
        svc.billingType === "ONE_TIME" ? "ONE_TIME" : "MONTHLY"
      );
      if (svc.basePrice !== null) {
        setNegotiatedPrice(String(svc.basePrice));
      }
    }
  }

  function handlePackageChange(nextPkgId: string) {
    setPackageId(nextPkgId);
    const pkg = availablePackages.find((p) => p.id === nextPkgId);
    if (pkg) {
      setNegotiatedPrice(String(pkg.price));
      setBillingFrequency(pkg.billingFrequency);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`/api/admin/clients/${clientId}/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId,
          packageId: packageId || undefined,
          customName: customName || undefined,
          negotiatedPrice: Number(negotiatedPrice || 0),
          discountAmount: Number(discountAmount || 0),
          additionalCharge: Number(additionalCharge || 0),
          billingType,
          billingFrequency,
          startDate,
          endDate: endDate || undefined,
          status,
          notes: notes || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        clientService?: ClientServiceRecord;
      };

      if (!response.ok || !payload.ok || !payload.clientService) {
        setError(payload.error ?? "Unable to assign service.");
        return;
      }

      onAssigned(payload.clientService);
      onClose();
    } catch {
      setError("Network error while assigning service.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-service-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2
              id="assign-service-title"
              className="text-lg font-semibold text-foreground"
            >
              Assign Service to {companyName}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Attach a service or catalog package with negotiated pricing and
              billing cadence.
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

        {services.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
            No active services exist in the catalog yet. Seed or add active
            services in the Services catalog first.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Service *
                </label>
                <select
                  required
                  value={serviceId}
                  onChange={(e) => handleServiceChange(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name} (
                      {SERVICE_CATEGORY_LABELS[svc.category] ?? svc.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Package Tier (Optional)
                </label>
                <select
                  value={packageId}
                  onChange={(e) => handlePackageChange(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Custom / Service Default</option>
                  {availablePackages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} (₹{pkg.price})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Custom Engagement Label (Optional)
                </label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Q1 Growth Retainer — Paid Meta & Google"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Negotiated Price (INR) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="100"
                  value={negotiatedPrice}
                  onChange={(e) => setNegotiatedPrice(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Discount Amount (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Additional Charge (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={additionalCharge}
                  onChange={(e) => setAdditionalCharge(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as ClientServiceStatusValue)
                  }
                  className={INPUT_CLASS}
                >
                  {CLIENT_SERVICE_STATUS_VALUES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Billing Type *
                </label>
                <select
                  value={billingType}
                  onChange={(e) =>
                    setBillingType(e.target.value as BillingTypeValue)
                  }
                  className={INPUT_CLASS}
                >
                  {BILLING_TYPE_VALUES.map((bt) => (
                    <option key={bt} value={bt}>
                      {bt.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Billing Frequency *
                </label>
                <select
                  value={billingFrequency}
                  onChange={(e) =>
                    setBillingFrequency(e.target.value as BillingFrequencyValue)
                  }
                  className={INPUT_CLASS}
                >
                  {BILLING_FREQUENCY_VALUES.map((bf) => (
                    <option key={bf} value={bf}>
                      {bf.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Start Date *
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  End Date (Optional)
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Engagement Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Deliverable caveats, reporting cadence, or SLA reminders..."
                className={INPUT_CLASS}
              />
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
                {submitting ? "Assigning..." : "Assign Service"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
