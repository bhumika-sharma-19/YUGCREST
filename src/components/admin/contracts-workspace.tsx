"use client";

import { useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";

const ContractCreateModal = dynamic(() =>
  import("@/components/admin/contract-create-modal").then(
    (m) => m.ContractCreateModal
  )
);
import { Button } from "@/components/ui/button";
import {
  CONTRACT_STATUS_META,
  CONTRACT_STATUS_VALUES,
  type ContractStatusValue,
} from "@/lib/contracts/schema";
import type {
  ContractCatalogData,
  ContractSummaryRecord,
  ListContractsResult,
} from "@/lib/contracts/service";
import { formatINR, formatShortDate } from "@/lib/format";

interface ContractsWorkspaceProps {
  initialData: ListContractsResult;
  catalogs: ContractCatalogData;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ContractsWorkspace({
  initialData,
  catalogs,
  canCreate,
  canUpdate,
  canArchive,
}: ContractsWorkspaceProps) {
  const router = useRouter();
  const [contracts, setContracts] = useState<ContractSummaryRecord[]>(
    initialData.items
  );
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function fetchContracts(overrides?: {
    search?: string;
    status?: string;
    includeArchived?: boolean;
  }) {
    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    const qStatus = overrides?.status ?? statusFilter;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/contracts?${params.toString()}`);
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListContractsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load contracts.",
        });
        return;
      }

      setContracts(payload.items);
      if (payload.statusCounts) {
        setStatusCounts(payload.statusCounts);
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading contracts.",
      });
    } finally {
      setLoading(false);
    }
  }

  async function patchContract(
    contractId: string,
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setUpdatingId(contractId);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/contracts/${contractId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update contract.",
        });
        return;
      }

      await fetchContracts();
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating contract.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchContracts();
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Contracts &amp; Agreements
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage signed agreements, renewal timelines, and automatically
            provisioned client service engagements ({contracts.length} shown).
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Contract
          </Button>
        ) : null}
      </div>

      {/* Status Filter Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            void fetchContracts({ status: "" });
          }}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            statusFilter === ""
              ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>All Contracts</span>
          <span className="font-semibold">
            {Object.values(statusCounts).reduce((a, b) => a + b, 0)}
          </span>
        </button>

        {CONTRACT_STATUS_VALUES.map((st) => {
          const meta = CONTRACT_STATUS_META[st];
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                const next = active ? "" : st;
                setStatusFilter(next);
                void fetchContracts({ status: next });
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

      {/* Search & Archive Bar */}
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
            placeholder="Search contract number, title, client, or proposal..."
            className={`${INPUT_CLASS} pl-9`}
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              const checked = e.target.checked;
              setIncludeArchived(checked);
              void fetchContracts({ includeArchived: checked });
            }}
            className="rounded border-input"
          />
          <span>Show archived</span>
        </label>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setSearch("");
            setStatusFilter("");
            setIncludeArchived(false);
            void fetchContracts({
              search: "",
              status: "",
              includeArchived: false,
            });
          }}
        >
          Reset
        </Button>
        <Button type="submit" size="sm" disabled={loading}>
          {loading ? "Filtering..." : "Search"}
        </Button>
      </form>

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

      {/* Contracts Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {contracts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Contract</th>
                  <th className="px-4 py-3">Client &amp; Proposal</th>
                  <th className="px-4 py-3">Contract Value</th>
                  <th className="px-4 py-3">Term Dates</th>
                  <th className="px-4 py-3">Services</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {contracts.map((contract) => {
                  const meta = CONTRACT_STATUS_META[contract.status];
                  const isUpdating = updatingId === contract.id;

                  return (
                    <tr
                      key={contract.id}
                      className={`transition hover:bg-muted/30 ${
                        contract.archivedAt ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/contracts/${contract.id}`}
                          className="font-medium text-foreground hover:text-indigo-600"
                        >
                          {contract.title}
                        </Link>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {contract.contractNumber}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs">
                        <Link
                          href={`/admin/clients/${contract.clientId}`}
                          className="font-medium text-foreground hover:text-indigo-600"
                        >
                          {contract.clientName}
                        </Link>
                        <p className="text-muted-foreground">
                          {contract.clientCode}
                          {contract.proposalNumber
                            ? ` · Proposal ${contract.proposalNumber}`
                            : ""}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-sm font-semibold text-foreground">
                        {contract.totalValue !== null
                          ? formatINR(contract.totalValue)
                          : "—"}
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <p>Start: {formatShortDate(contract.startDate)}</p>
                        <p>
                          End:{" "}
                          {contract.endDate
                            ? formatShortDate(contract.endDate)
                            : "Open-ended"}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {contract.servicesCount} active/linked
                      </td>

                      <td className="px-4 py-3">
                        {canUpdate ? (
                          <select
                            aria-label={`Status for ${contract.contractNumber}`}
                            value={contract.status}
                            disabled={isUpdating}
                            onChange={(e) => {
                              const next = e.target.value as ContractStatusValue;
                              if (next !== contract.status) {
                                void patchContract(
                                  contract.id,
                                  { action: "update", status: next },
                                  `Updated ${contract.contractNumber} status to ${CONTRACT_STATUS_META[next].label}.`
                                );
                              }
                            }}
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium focus-visible:outline-none ${meta.badgeClass}`}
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
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/contracts/${contract.id}`}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                          >
                            View
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          {canArchive ? (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void patchContract(
                                  contract.id,
                                  {
                                    action: contract.archivedAt
                                      ? "restore"
                                      : "archive",
                                  },
                                  contract.archivedAt
                                    ? `Restored ${contract.contractNumber}.`
                                    : `Archived ${contract.contractNumber}.`
                                )
                              }
                              className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title={
                                contract.archivedAt
                                  ? "Restore contract"
                                  : "Archive contract"
                              }
                            >
                              {contract.archivedAt ? (
                                <RotateCcw className="h-3.5 w-3.5" />
                              ) : (
                                <Archive className="h-3.5 w-3.5" />
                              )}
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
              No contracts found
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Convert an accepted proposal in `/admin/proposals` or create a new
              agreement directly.
            </p>
          </div>
        )}
      </div>

      <ContractCreateModal
        open={showCreateModal}
        catalogs={catalogs}
        onClose={() => setShowCreateModal(false)}
        onCreated={(contract) => {
          setFeedback({
            type: "success",
            text: `Created contract ${contract.contractNumber}.`,
          });
          void fetchContracts();
          router.refresh();
        }}
      />
    </div>
  );
}
