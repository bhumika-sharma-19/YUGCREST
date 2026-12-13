"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileSignature,
  Pencil,
  UserPlus,
  X,
} from "lucide-react";
import { ProposalBuilderModal } from "@/components/admin/proposal-builder-modal";
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  PROPOSAL_STATUS_META,
  PROPOSAL_STATUS_VALUES,
  type ProposalStatusValue,
} from "@/lib/proposals/schema";
import type {
  ProposalCatalogData,
  ProposalDetailRecord,
} from "@/lib/proposals/service";

interface ProposalDetailWorkspaceProps {
  initialProposal: ProposalDetailRecord;
  catalogs: ProposalCatalogData;
  canUpdate: boolean;
  canConvertToContract: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ProposalDetailWorkspace({
  initialProposal,
  catalogs,
  canUpdate,
  canConvertToContract,
}: ProposalDetailWorkspaceProps) {
  const router = useRouter();
  const [proposal, setProposal] =
    useState<ProposalDetailRecord>(initialProposal);
  const [showEditModal, setShowEditModal] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [convertPrompt, setConvertPrompt] = useState<{
    title: string;
    clientId: string;
    startDate: string;
    endDate: string;
    status: "ACTIVE" | "DRAFT";
    agreedTerms: string;
    activateServices: boolean;
  } | null>(null);
  const [converting, setConverting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function handleStatusTransition(nextStatus: ProposalStatusValue) {
    if (nextStatus === proposal.status) return;
    setUpdatingStatus(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update", status: nextStatus }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        proposal?: ProposalDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.proposal) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update proposal status.",
        });
        return;
      }

      setProposal(payload.proposal);
      setFeedback({
        type: "success",
        text:
          nextStatus === "ACCEPTED"
            ? "Proposal accepted! Client linked/created and onboarding checklist triggered."
            : `Proposal marked ${PROPOSAL_STATUS_META[nextStatus].label}.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating proposal.",
      });
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleConvertToContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!convertPrompt) return;
    setConverting(true);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/proposals/${proposal.id}/convert-contract`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: convertPrompt.title,
            clientId: convertPrompt.clientId || undefined,
            startDate: convertPrompt.startDate || undefined,
            endDate: convertPrompt.endDate || undefined,
            status: convertPrompt.status,
            agreedTerms: convertPrompt.agreedTerms || undefined,
            activateServices: convertPrompt.activateServices,
          }),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        contract?: { id: string; contractNumber: string; status: string };
      };

      if (!response.ok || !payload.ok || !payload.contract) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to convert proposal to contract.",
        });
        return;
      }

      const detailRes = await fetch(`/api/admin/proposals/${proposal.id}`);
      const detailPayload = (await detailRes.json()) as {
        ok: boolean;
        proposal?: ProposalDetailRecord;
      };
      if (detailRes.ok && detailPayload.ok && detailPayload.proposal) {
        setProposal(detailPayload.proposal);
      }

      setConvertPrompt(null);
      setFeedback({
        type: "success",
        text: `Generated contract ${payload.contract.contractNumber} (${payload.contract.status}).`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while generating contract.",
      });
    } finally {
      setConverting(false);
    }
  }

  async function handleCreateRevision() {
    setUpdatingStatus(true);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revise" }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        revisedProposalId?: string;
      };
      if (!response.ok || !payload.ok || !payload.revisedProposalId) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to create revision.",
        });
        return;
      }
      router.push(`/admin/proposals/${payload.revisedProposalId}`);
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while creating revision.",
      });
    } finally {
      setUpdatingStatus(false);
    }
  }

  const statusMeta = PROPOSAL_STATUS_META[proposal.status];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/proposals"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Proposals
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {proposal.contract ? (
              <Link
                href={`/admin/contracts/${proposal.contract.id}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <FileSignature className="h-3.5 w-3.5" />
                Contract: {proposal.contract.contractNumber}
              </Link>
            ) : canConvertToContract &&
              proposal.status !== "REJECTED" &&
              proposal.status !== "EXPIRED" ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  setConvertPrompt({
                    title: proposal.title,
                    clientId: proposal.clientId ?? "",
                    startDate: new Date().toISOString().slice(0, 10),
                    endDate: "",
                    status: "ACTIVE",
                    agreedTerms: proposal.scopeSummary ?? "",
                    activateServices: true,
                  })
                }
              >
                <FileSignature className="mr-1.5 h-3.5 w-3.5" />
                Convert to Contract
              </Button>
            ) : null}

            {canUpdate ? (
              <select
                aria-label="Proposal status"
                value={proposal.status}
                disabled={updatingStatus}
                onChange={(e) =>
                  void handleStatusTransition(
                    e.target.value as ProposalStatusValue
                  )
                }
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none ${statusMeta.badgeClass}`}
              >
                {PROPOSAL_STATUS_VALUES.map((st) => (
                  <option
                    key={st}
                    value={st}
                    className="bg-card text-foreground"
                  >
                    {PROPOSAL_STATUS_META[st].label}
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

            {canUpdate && !proposal.hasContract ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowEditModal(true)}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit Quote
              </Button>
            ) : null}
            {canUpdate &&
            !proposal.hasContract &&
            proposal.status !== "ACCEPTED" &&
            proposal.status !== "REVISED" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={updatingStatus}
                onClick={() => void handleCreateRevision()}
              >
                Create Revision
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                {proposal.proposalNumber}
              </span>
              {proposal.clientId && proposal.clientName ? (
                <Link
                  href={`/admin/clients/${proposal.clientId}`}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                >
                  <Building2 className="h-3 w-3" />
                  {proposal.clientName} ({proposal.clientCode})
                </Link>
              ) : null}
              {proposal.leadId && proposal.leadName ? (
                <Link
                  href={`/admin/leads/${proposal.leadId}`}
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  <UserPlus className="h-3 w-3" />
                  Lead: {proposal.leadName} ({proposal.leadCode})
                </Link>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              {proposal.title}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Valid until {formatShortDate(proposal.validUntil)} · Prepared by{" "}
              {proposal.createdByUserName ?? "Team"}
              {proposal.sentAt
                ? ` · Sent ${formatShortDate(proposal.sentAt)}`
                : ""}
              {proposal.acceptedAt
                ? ` · Accepted ${formatShortDate(proposal.acceptedAt)}`
                : ""}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-muted-foreground">Total Quote Value</p>
            <p className="text-2xl font-bold text-indigo-600">
              {formatINR(proposal.totalAmount)}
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

      {/* Scope Summary */}
      {proposal.scopeSummary ? (
        <section className="rounded-2xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold text-foreground">
            Executive Scope Summary
          </h2>
          <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">
            {proposal.scopeSummary}
          </p>
        </section>
      ) : null}

      {/* Line Items Table */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-6 py-4">
          <h2 className="text-base font-semibold text-foreground">
            Proposed Services &amp; Line Items ({proposal.items.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-6 py-3">Item &amp; Deliverables</th>
                <th className="px-4 py-3">Billing</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Unit Price</th>
                <th className="px-4 py-3 text-right">Discount</th>
                <th className="px-6 py-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {proposal.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-6 py-4">
                    <p className="font-medium text-foreground">{item.title}</p>
                    {item.description ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    ) : null}
                    {item.deliverablesSnapshot.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.deliverablesSnapshot.map((deliv) => (
                          <span
                            key={deliv}
                            className="rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                          >
                            {deliv}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-4 text-xs text-muted-foreground">
                    <p>{item.billingType.replaceAll("_", " ")}</p>
                    <p>{item.billingFrequency.replaceAll("_", " ")}</p>
                  </td>
                  <td className="px-4 py-4 text-right text-xs text-foreground">
                    {item.quantity}
                  </td>
                  <td className="px-4 py-4 text-right text-xs text-foreground">
                    {formatINR(item.unitPrice)}
                  </td>
                  <td className="px-4 py-4 text-right text-xs text-muted-foreground">
                    {item.discount > 0 ? `-${formatINR(item.discount)}` : "—"}
                  </td>
                  <td className="px-6 py-4 text-right text-sm font-semibold text-foreground">
                    {formatINR(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Notes Footer */}
        <div className="grid gap-6 border-t border-border bg-muted/25 p-6 lg:grid-cols-2">
          <div>
            {proposal.notes ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Commercial Terms &amp; Notes
                </p>
                <p className="mt-1.5 whitespace-pre-line text-xs text-muted-foreground">
                  {proposal.notes}
                </p>
              </div>
            ) : null}
          </div>

          <div className="space-y-2 text-sm lg:ml-auto lg:w-72">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Subtotal</span>
              <span className="font-medium text-foreground">
                {formatINR(proposal.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Proposal Discount</span>
              <span>-{formatINR(proposal.discountAmount)}</span>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Tax / GST</span>
              <span>{formatINR(proposal.taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-foreground">
              <span>Total</span>
              <span className="text-indigo-600">
                {formatINR(proposal.totalAmount)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <ProposalBuilderModal
        open={showEditModal}
        catalogs={catalogs}
        initialProposal={proposal}
        onClose={() => setShowEditModal(false)}
        onSaved={(updated) => {
          setProposal(updated);
          setFeedback({ type: "success", text: "Proposal updated." });
          router.refresh();
        }}
      />

      {convertPrompt ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="convert-contract-title"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div>
                <h2
                  id="convert-contract-title"
                  className="text-base font-semibold text-foreground"
                >
                  Convert Proposal to Contract
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Creates a formal Contract linked to{" "}
                  <strong>{proposal.proposalNumber}</strong> (
                  {formatINR(proposal.totalAmount)}) and optionally activates its
                  service items on the Client account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertPrompt(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConvertToContract} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Contract Title *
                </label>
                <input
                  type="text"
                  required
                  value={convertPrompt.title}
                  onChange={(e) =>
                    setConvertPrompt((p) =>
                      p ? { ...p, title: e.target.value } : null
                    )
                  }
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Client Account *
                </label>
                <select
                  required
                  value={convertPrompt.clientId}
                  onChange={(e) =>
                    setConvertPrompt((p) =>
                      p ? { ...p, clientId: e.target.value } : null
                    )
                  }
                  className={INPUT_CLASS}
                >
                  <option value="">Select target Client...</option>
                  {catalogs.clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.companyName} ({client.clientCode})
                    </option>
                  ))}
                </select>
                {!convertPrompt.clientId && proposal.leadId ? (
                  <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                    If the lead isn&apos;t a Client yet, convert it on{" "}
                    <Link
                      href={`/admin/leads/${proposal.leadId}`}
                      className="underline"
                    >
                      the Lead detail page
                    </Link>{" "}
                    first or pick an existing Client above.
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={convertPrompt.startDate}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, startDate: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    End Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={convertPrompt.endDate}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p ? { ...p, endDate: e.target.value } : null
                      )
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Initial Status
                  </label>
                  <select
                    value={convertPrompt.status}
                    onChange={(e) =>
                      setConvertPrompt((p) =>
                        p
                          ? {
                              ...p,
                              status: e.target.value as "ACTIVE" | "DRAFT",
                            }
                          : null
                      )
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
                  Agreed Terms / Scope Notes
                </label>
                <textarea
                  rows={3}
                  value={convertPrompt.agreedTerms}
                  onChange={(e) =>
                    setConvertPrompt((p) =>
                      p ? { ...p, agreedTerms: e.target.value } : null
                    )
                  }
                  className={INPUT_CLASS}
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={convertPrompt.activateServices}
                  onChange={(e) =>
                    setConvertPrompt((p) =>
                      p ? { ...p, activateServices: e.target.checked } : null
                    )
                  }
                  className="rounded border-input"
                />
                <span>
                  Provision catalog service items onto the Client profile
                </span>
              </label>

              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConvertPrompt(null)}
                  disabled={converting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={converting}>
                  {converting ? "Converting..." : "Generate Contract"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
