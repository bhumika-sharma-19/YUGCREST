"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  ContractCatalogData,
  ContractDetailRecord,
} from "@/lib/contracts/service";

interface ContractCreateModalProps {
  open: boolean;
  catalogs: ContractCatalogData;
  onClose: () => void;
  onCreated: (contract: ContractDetailRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ContractCreateModal({
  open,
  catalogs,
  onClose,
  onCreated,
}: ContractCreateModalProps) {
  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState(catalogs.clients[0]?.id ?? "");
  const [proposalId, setProposalId] = useState("");
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState("");
  const [totalValue, setTotalValue] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE">("ACTIVE");
  const [agreedTerms, setAgreedTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [activateServices, setActivateServices] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function handleSelectProposal(nextProposalId: string) {
    setProposalId(nextProposalId);
    const prop = catalogs.proposals.find((p) => p.id === nextProposalId);
    if (prop) {
      if (!title.trim()) setTitle(prop.title);
      if (prop.clientId) setClientId(prop.clientId);
      setTotalValue(String(prop.totalAmount));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/contracts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          clientId,
          proposalId: proposalId || undefined,
          startDate,
          endDate: endDate || undefined,
          totalValue: totalValue === "" ? undefined : Number(totalValue),
          status,
          agreedTerms: agreedTerms || undefined,
          notes: notes || undefined,
          activateServices,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        contract?: ContractDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.contract) {
        setError(payload.error ?? "Unable to create contract.");
        return;
      }

      onCreated(payload.contract);
      onClose();
    } catch {
      setError("Network error while creating contract.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-contract-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2
              id="create-contract-title"
              className="text-lg font-semibold text-foreground"
            >
              Create New Contract
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Establish an active client agreement and optionally provision
              services from an accepted proposal.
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
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Contract Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annual Digital Retainer Agreement"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Client *
              </label>
              <select
                required
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Client...</option>
                {catalogs.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} ({c.clientCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Link Proposal (Optional)
              </label>
              <select
                value={proposalId}
                onChange={(e) => handleSelectProposal(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Standalone agreement</option>
                {catalogs.proposals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.proposalNumber} · {p.title}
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

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Contract Value (INR)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={totalValue}
                onChange={(e) => setTotalValue(e.target.value)}
                placeholder="150000"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "ACTIVE" | "DRAFT")
                }
                className={INPUT_CLASS}
              >
                <option value="ACTIVE">Signed &amp; Active</option>
                <option value="DRAFT">Draft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Agreed Terms &amp; Deliverables Summary
            </label>
            <textarea
              rows={3}
              value={agreedTerms}
              onChange={(e) => setAgreedTerms(e.target.value)}
              placeholder="Payment terms, SLA, notice period, and deliverable milestones..."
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
              className={INPUT_CLASS}
            />
          </div>

          {proposalId ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
              <input
                type="checkbox"
                checked={activateServices}
                onChange={(e) => setActivateServices(e.target.checked)}
                className="rounded border-input"
              />
              <span>
                Provision service line items from the linked proposal onto the
                Client profile
              </span>
            </label>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || catalogs.clients.length === 0}
            >
              {submitting ? "Creating..." : "Create Contract"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
