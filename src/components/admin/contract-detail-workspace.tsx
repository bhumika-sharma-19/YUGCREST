"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileText,
  Layers,
  Receipt,
  RotateCcw,
  Save,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SERVICE_CATEGORY_LABELS } from "@/lib/clients/schema";
import {
  CONTRACT_STATUS_META,
  CONTRACT_STATUS_VALUES,
  type ContractStatusValue,
} from "@/lib/contracts/schema";
import type { ContractDetailRecord } from "@/lib/contracts/service";
import { formatINR, formatShortDate } from "@/lib/format";

interface ContractDetailWorkspaceProps {
  initialContract: ContractDetailRecord;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

export function ContractDetailWorkspace({
  initialContract,
  canUpdate,
  canArchive,
}: ContractDetailWorkspaceProps) {
  const router = useRouter();
  const [contract, setContract] =
    useState<ContractDetailRecord>(initialContract);

  const [title, setTitle] = useState(initialContract.title);
  const [startDate, setStartDate] = useState(
    initialContract.startDate.slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    initialContract.endDate ? initialContract.endDate.slice(0, 10) : ""
  );
  const [totalValue, setTotalValue] = useState(
    initialContract.totalValue !== null
      ? String(initialContract.totalValue)
      : ""
  );
  const [agreedTerms, setAgreedTerms] = useState(
    initialContract.agreedTerms ?? ""
  );
  const [paymentTerms, setPaymentTerms] = useState(
    initialContract.paymentTerms ?? ""
  );
  const [renewalTerms, setRenewalTerms] = useState(
    initialContract.renewalTerms ?? ""
  );
  const [autoRenew, setAutoRenew] = useState(initialContract.autoRenew);
  const [signedDocumentUrl, setSignedDocumentUrl] = useState(
    initialContract.signedDocumentUrl ?? ""
  );
  const [notes, setNotes] = useState(initialContract.notes ?? "");

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function patchContract(
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/contracts/${contract.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        contract?: ContractDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.contract) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update contract.",
        });
        return;
      }

      setContract(payload.contract);
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating contract.",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSaveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void patchContract(
      {
        action: "update",
        title,
        startDate,
        endDate: endDate || null,
        totalValue: totalValue === "" ? null : Number(totalValue),
        agreedTerms: agreedTerms || null,
        paymentTerms: paymentTerms || null,
        renewalTerms: renewalTerms || null,
        autoRenew,
        signedDocumentUrl: signedDocumentUrl || null,
        notes: notes || null,
      },
      "Contract details saved."
    );
  }

  const statusMeta = CONTRACT_STATUS_META[contract.status];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/contracts"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Contracts
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {canUpdate && contract.status === "DRAFT" ? (
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() =>
                  void patchContract(
                    {
                      action: "update",
                      status: "ACTIVE",
                      activateLinkedServices: true,
                    },
                    "Contract signed & activated; linked services enabled."
                  )
                }
              >
                Sign &amp; Activate
              </Button>
            ) : null}

            {canUpdate ? (
              <select
                aria-label="Contract status"
                value={contract.status}
                disabled={saving}
                onChange={(e) => {
                  const next = e.target.value as ContractStatusValue;
                  if (next !== contract.status) {
                    void patchContract(
                      { action: "update", status: next },
                      `Marked contract ${CONTRACT_STATUS_META[next].label}.`
                    );
                  }
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none ${statusMeta.badgeClass}`}
              >
                {CONTRACT_STATUS_VALUES.map((st) => (
                  <option
                    key={st}
                    value={st}
                    className="bg-card text-foreground"
                  >
                    {CONTRACT_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            ) : (
              <span
                className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            )}

            {canArchive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() =>
                  void patchContract(
                    { action: contract.archivedAt ? "restore" : "archive" },
                    contract.archivedAt
                      ? "Contract restored."
                      : "Contract archived."
                  )
                }
              >
                {contract.archivedAt ? (
                  <>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="mr-1.5 h-3.5 w-3.5" />
                    Archive
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                {contract.contractNumber}
              </span>
              <Link
                href={`/admin/clients/${contract.clientId}`}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300"
              >
                <Building2 className="h-3 w-3" />
                {contract.clientName} ({contract.clientCode})
              </Link>
              {contract.proposal ? (
                <Link
                  href={`/admin/proposals/${contract.proposal.id}`}
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  <FileText className="h-3 w-3" />
                  {contract.proposal.proposalNumber}
                </Link>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              {contract.title}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Term: {formatShortDate(contract.startDate)}
              {contract.endDate
                ? ` – ${formatShortDate(contract.endDate)}`
                : " (Ongoing)"}
              {contract.signedAt
                ? ` · Signed ${formatShortDate(contract.signedAt)}`
                : " · Pending signature"}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-muted-foreground">Contract Value</p>
            <p className="text-2xl font-bold text-indigo-600">
              {contract.totalValue !== null
                ? formatINR(contract.totalValue)
                : "—"}
            </p>
          </div>
        </div>
      </div>

      {/* Feedback */}
      {feedback ? (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Main 2-Column Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Contract Details & Terms */}
        <form
          onSubmit={handleSaveDetails}
          className="space-y-4 rounded-2xl border border-border bg-card p-6 lg:col-span-6"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Agreement Terms &amp; Schedule
              </h2>
              <p className="text-xs text-muted-foreground">
                Manage effective dates, value, and commercial terms.
              </p>
            </div>
            {canUpdate ? (
              <Button type="submit" size="sm" disabled={saving}>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save"}
              </Button>
            ) : null}
          </div>

          <fieldset disabled={!canUpdate} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Contract Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={INPUT_CLASS}
              />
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
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Total Value (INR)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={totalValue}
                onChange={(e) => setTotalValue(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Agreed Terms &amp; Deliverables
              </label>
              <textarea
                rows={4}
                value={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Payment Terms
              </label>
              <input
                type="text"
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                placeholder="e.g. 50% advance, 50% on deployment"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Renewal Terms
              </label>
              <input
                type="text"
                value={renewalTerms}
                onChange={(e) => setRenewalTerms(e.target.value)}
                placeholder="e.g. Annual auto-renewal with 30-day notice"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Signed Document URL
              </label>
              <input
                type="text"
                value={signedDocumentUrl}
                onChange={(e) => setSignedDocumentUrl(e.target.value)}
                placeholder="https://... or Vault reference"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                  className="rounded border-input"
                />
                <span>Contract enabled for auto-renewal</span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Internal Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </fieldset>
        </form>

        {/* Right: Provisioned Client Services & Invoices */}
        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-foreground">
                  Provisioned Client Services ({contract.clientServices.length})
                </h2>
              </div>
              <Link
                href={`/admin/clients/${contract.clientId}`}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Open Client →
              </Link>
            </div>

            {contract.clientServices.length > 0 ? (
              <div className="mt-4 space-y-3">
                {contract.clientServices.map((cs) => (
                  <div
                    key={cs.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border bg-background/60 p-3.5"
                  >
                    <div className="min-w-0">
                      <span className="rounded bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                        {SERVICE_CATEGORY_LABELS[cs.serviceCategory] ??
                          cs.serviceCategory}
                      </span>
                      <p className="mt-1 text-sm font-medium text-foreground">
                        {cs.customName ?? cs.serviceName}
                        {cs.packageName ? ` (${cs.packageName})` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {cs.billingType.replaceAll("_", " ")} ·{" "}
                        {cs.billingFrequency.replaceAll("_", " ")} · Start{" "}
                        {formatShortDate(cs.startDate)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-foreground">
                        {formatINR(cs.negotiatedPrice)}
                      </p>
                      <span className="mt-1 inline-block rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium">
                        {cs.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">
                No catalog services linked directly to this contract yet. You
                can also assign services directly on the client profile.
              </p>
            )}
          </section>

          {contract.visibility.finance ? (
            <section className="rounded-2xl border border-border bg-card p-6">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Receipt className="h-4 w-4 text-emerald-600" />
                <h2 className="text-base font-semibold text-foreground">
                  Linked Invoices ({contract.invoices.length})
                </h2>
              </div>

              {contract.invoices.length > 0 ? (
                <div className="mt-4 divide-y divide-border">
                  {contract.invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {inv.invoiceNumber} · {inv.status}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Due {formatShortDate(inv.dueDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold text-foreground">
                          {formatINR(inv.totalAmount)}
                        </p>
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          Balance {formatINR(inv.balanceDue)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs text-muted-foreground">
                  No invoices billed under this contract yet.
                </p>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
