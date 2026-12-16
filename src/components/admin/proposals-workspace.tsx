"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

const ProposalBuilderModal = dynamic(() =>
  import("@/components/admin/proposal-builder-modal").then(
    (m) => m.ProposalBuilderModal
  )
);
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  PROPOSAL_STATUS_META,
  PROPOSAL_STATUS_VALUES,
  type ProposalStatusValue,
} from "@/lib/proposals/schema";
import type {
  ListProposalsResult,
  ProposalCatalogData,
  ProposalSummaryRecord,
} from "@/lib/proposals/service";

interface ProposalsWorkspaceProps {
  initialData: ListProposalsResult;
  catalogs: ProposalCatalogData;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ProposalsWorkspace({
  initialData,
  catalogs,
  canCreate,
  canUpdate,
  canArchive,
}: ProposalsWorkspaceProps) {
  const router = useRouter();
  const [proposals, setProposals] = useState<ProposalSummaryRecord[]>(
    initialData.items
  );
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchProposals(overrides?: {
    search?: string;
    status?: string;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qStatus = overrides?.status ?? statusFilter;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);

    try {
      const response = await fetch(`/api/admin/proposals?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListProposalsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load proposals.",
        });
        return;
      }

      setProposals(payload.items);
      if (payload.statusCounts) {
        setStatusCounts(payload.statusCounts);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading proposals.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchProposals();
  }

  async function handleStatusChange(
    proposal: ProposalSummaryRecord,
    nextStatus: ProposalStatusValue
  ) {
    setUpdatingId(proposal.id);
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
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update proposal status.",
        });
        return;
      }

      await fetchProposals();
      setFeedback({
        type: "success",
        text: `Marked ${proposal.proposalNumber} as ${PROPOSAL_STATUS_META[nextStatus].label}.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating proposal.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteDraft(proposal: ProposalSummaryRecord) {
    setUpdatingId(proposal.id);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/proposals/${proposal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete" }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to delete draft proposal.",
        });
        return;
      }

      await fetchProposals();
      setFeedback({
        type: "success",
        text: `Deleted draft ${proposal.proposalNumber}.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while deleting draft.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Proposals &amp; Quotes
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build itemized quotes from your Services &amp; Packages catalog,
            apply discounts &amp; GST, and track client acceptance (
            {proposals.length} shown).
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setShowBuilder(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Proposal
          </Button>
        ) : null}
      </div>

      {/* Status Filter Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            void fetchProposals({ status: "" });
          }}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            statusFilter === ""
              ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>All Proposals</span>
          <span className="font-semibold">
            {Object.values(statusCounts).reduce((a, b) => a + b, 0)}
          </span>
        </button>

        {PROPOSAL_STATUS_VALUES.map((st) => {
          const meta = PROPOSAL_STATUS_META[st];
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                const next = active ? "" : st;
                setStatusFilter(next);
                void fetchProposals({ status: next });
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? meta.badgeClass
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              <span>{meta.label}</span>
              <span className="font-semibold">{statusCounts[st]}</span>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search proposal number, title, lead, or client..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setSearch("");
            setStatusFilter("");
            void fetchProposals({ search: "", status: "" });
          }}
        >
          Reset
        </Button>
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? "Filtering..." : "Search"}
        </Button>
      </form>

      {/* Feedback Banner */}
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

      {/* Proposals Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {proposals.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Proposal</th>
                  <th className="px-4 py-3">Lead / Client</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Total Quote</th>
                  <th className="px-4 py-3">Valid Until</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {proposals.map((prop) => {
                  const meta = PROPOSAL_STATUS_META[prop.status];
                  const isUpdating = updatingId === prop.id;

                  return (
                    <tr key={prop.id} className="transition hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/proposals/${prop.id}`}
                          className="font-medium text-foreground hover:text-indigo-600"
                        >
                          {prop.title}
                        </Link>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {prop.proposalNumber}
                          {prop.contractNumber
                            ? ` · Contract ${prop.contractNumber}`
                            : ""}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs">
                        {prop.clientName ? (
                          <p className="font-medium text-foreground">
                            {prop.clientName}
                          </p>
                        ) : null}
                        {prop.leadName ? (
                          <p className="text-muted-foreground">
                            Lead: {prop.leadName} ({prop.leadCode})
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {prop.itemsCount} line item
                        {prop.itemsCount === 1 ? "" : "s"}
                      </td>

                      <td className="px-4 py-3">
                        <p className="text-sm font-semibold text-foreground">
                          {formatINR(prop.totalAmount)}
                        </p>
                        {prop.taxAmount > 0 || prop.discountAmount > 0 ? (
                          <p className="text-[11px] text-muted-foreground">
                            Sub {formatINR(prop.subtotal)}
                            {prop.taxAmount > 0
                              ? ` + Tax ${formatINR(prop.taxAmount)}`
                              : ""}
                          </p>
                        ) : null}
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatShortDate(prop.validUntil)}
                      </td>

                      <td className="px-4 py-3">
                        {canUpdate ? (
                          <select
                            aria-label={`Status for ${prop.proposalNumber}`}
                            value={prop.status}
                            disabled={isUpdating}
                            onChange={(e) => {
                              const next = e.target.value as ProposalStatusValue;
                              if (next !== prop.status) {
                                void handleStatusChange(prop, next);
                              }
                            }}
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium focus-visible:outline-none ${meta.badgeClass}`}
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
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/proposals/${prop.id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                          >
                            View
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          {canArchive &&
                          prop.status === "DRAFT" &&
                          !prop.hasContract ? (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => void handleDeleteDraft(prop)}
                              className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                              title="Delete draft proposal"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-foreground">
              No proposals found
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Create an itemized proposal linked to any qualified Lead or active
              Client.
            </p>
          </div>
        )}
      </div>

      <ProposalBuilderModal
        open={showBuilder}
        catalogs={catalogs}
        onClose={() => setShowBuilder(false)}
        onSaved={(proposal) => {
          setFeedback({
            type: "success",
            text: `Created proposal ${proposal.proposalNumber}.`,
          });
          void fetchProposals();
          router.refresh();
        }}
      />
    </div>
  );
}
