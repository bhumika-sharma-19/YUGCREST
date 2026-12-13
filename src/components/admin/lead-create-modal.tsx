"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  LEAD_STATUS_META,
  LEAD_STATUS_VALUES,
  PREFERRED_CONTACT_METHOD_VALUES,
  type LeadStatusValue,
} from "@/lib/leads/schema";
import type { LeadCatalogData, LeadRecord } from "@/lib/leads/service";

interface LeadCreateModalProps {
  open: boolean;
  catalogs: LeadCatalogData;
  onClose: () => void;
  onCreated: (lead: LeadRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

const CREATABLE_STATUSES = LEAD_STATUS_VALUES.filter((s) => s !== "LOST");

export function LeadCreateModal({
  open,
  catalogs,
  onClose,
  onCreated,
}: LeadCreateModalProps) {
  const [fullName, setFullName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [interestedServiceId, setInterestedServiceId] = useState("");
  const [interestedServiceText, setInterestedServiceText] = useState("");
  const [estimatedBudget, setEstimatedBudget] = useState("");
  const [budgetLabel, setBudgetLabel] = useState("");
  const [preferredContactMethod, setPreferredContactMethod] = useState("");
  const [source, setSource] = useState("Manual");
  const [assignedToId, setAssignedToId] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [status, setStatus] = useState<LeadStatusValue>("NEW_ENQUIRY");
  const [projectDescription, setProjectDescription] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function resetForm() {
    setFullName("");
    setBusinessName("");
    setEmail("");
    setPhone("");
    setInterestedServiceId("");
    setInterestedServiceText("");
    setEstimatedBudget("");
    setBudgetLabel("");
    setPreferredContactMethod("");
    setSource("Manual");
    setAssignedToId("");
    setFollowUpDate("");
    setStatus("NEW_ENQUIRY");
    setProjectDescription("");
    setNotes("");
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          businessName,
          email,
          phone,
          interestedServiceId: interestedServiceId || undefined,
          interestedServiceText: interestedServiceText || undefined,
          estimatedBudget: estimatedBudget || undefined,
          budgetLabel: budgetLabel || undefined,
          preferredContactMethod: preferredContactMethod || undefined,
          source,
          assignedToId: assignedToId || undefined,
          followUpDate: followUpDate || undefined,
          status,
          projectDescription: projectDescription || undefined,
          notes: notes || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        lead?: LeadRecord;
      };

      if (!response.ok || !payload.ok || !payload.lead) {
        setError(payload.error ?? "Unable to create lead.");
        return;
      }

      onCreated(payload.lead);
      resetForm();
      onClose();
    } catch {
      setError("Network error while saving lead.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-lead-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2
              id="create-lead-title"
              className="text-lg font-semibold text-foreground"
            >
              Add New Lead
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Record a qualified prospect or inbound enquiry directly into the
              CRM pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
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
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Mehta"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Business / Company
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Crest Retail Pvt Ltd"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Phone / WhatsApp
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Lead Source *
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className={INPUT_CLASS}
              >
                {catalogs.sources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Initial Pipeline Stage
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LeadStatusValue)}
                className={INPUT_CLASS}
              >
                {CREATABLE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {LEAD_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Interested Service (Catalog)
              </label>
              <select
                value={interestedServiceId}
                onChange={(e) => setInterestedServiceId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select catalog service (optional)</option>
                {catalogs.services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Service Summary / Custom Requirement
              </label>
              <input
                type="text"
                value={interestedServiceText}
                onChange={(e) => setInterestedServiceText(e.target.value)}
                placeholder="e.g. Performance Marketing + CRM"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Estimated Budget (INR)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={estimatedBudget}
                onChange={(e) => setEstimatedBudget(e.target.value)}
                placeholder="75000"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Budget Range Label
              </label>
              <input
                type="text"
                value={budgetLabel}
                onChange={(e) => setBudgetLabel(e.target.value)}
                placeholder="e.g. ₹50k – ₹1L / month"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Assign To (Owner)
              </label>
              <select
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Unassigned</option>
                {catalogs.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.designation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Next Follow-Up Date
              </label>
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Preferred Contact Method
              </label>
              <select
                value={preferredContactMethod}
                onChange={(e) => setPreferredContactMethod(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Not specified</option>
                {PREFERRED_CONTACT_METHOD_VALUES.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Project Description / Goals
            </label>
            <textarea
              rows={2}
              value={projectDescription}
              onChange={(e) => setProjectDescription(e.target.value)}
              placeholder="Client objectives, timeline, or scope context..."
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
              placeholder="Qualifying notes for the sales team..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Create Lead"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
