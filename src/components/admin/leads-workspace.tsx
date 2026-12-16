"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  Building2,
  CheckCircle2,
  ExternalLink,
  Kanban,
  Plus,
  RotateCcw,
  Search,
  Table2,
  X,
} from "lucide-react";

const LeadCreateModal = dynamic(() =>
  import("@/components/admin/lead-create-modal").then((m) => m.LeadCreateModal)
);
const LeadsPipelineBoard = dynamic(() =>
  import("@/components/admin/leads-pipeline-board").then(
    (m) => m.LeadsPipelineBoard
  )
);
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  LEAD_STATUS_META,
  LEAD_STATUS_VALUES,
  type LeadStatusValue,
} from "@/lib/leads/schema";
import type {
  LeadCatalogData,
  LeadRecord,
  ListLeadsResult,
} from "@/lib/leads/service";

interface LeadsWorkspaceProps {
  initialData: ListLeadsResult;
  catalogs: LeadCatalogData;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function LeadsWorkspace({
  initialData,
  catalogs,
  canCreate,
  canUpdate,
  canArchive,
}: LeadsWorkspaceProps) {
  const router = useRouter();

  const [leads, setLeads] = useState<LeadRecord[]>(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [stageCounts, setStageCounts] = useState(initialData.stageCounts);

  const [viewMode, setViewMode] = useState<"table" | "pipeline">("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>("");
  const [dateTo, setDateTo] = useState<string>("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [lostPrompt, setLostPrompt] = useState<{
    lead: LeadRecord;
    reason: string;
  } | null>(null);

  const fetchAbortRef = useRef<AbortController | null>(null);
  const lastFetchedSearchRef = useRef("");

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === lastFetchedSearchRef.current) return;
    const timer = setTimeout(() => {
      void fetchLeads({ search });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function fetchLeads(overrides?: {
    search?: string;
    status?: string;
    source?: string;
    assignedToId?: string;
    dateFrom?: string;
    dateTo?: string;
    includeArchived?: boolean;
  }) {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setLoading(true);
    setFeedback(null);

    const qSearch = overrides?.search ?? search;
    lastFetchedSearchRef.current = qSearch.trim();
    const qStatus = overrides?.status ?? statusFilter;
    const qSource = overrides?.source ?? sourceFilter;
    const qAssignee = overrides?.assignedToId ?? assigneeFilter;
    const qFrom = overrides?.dateFrom ?? dateFrom;
    const qTo = overrides?.dateTo ?? dateTo;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    params.set("page", "1");
    params.set("pageSize", "100");
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);
    if (qSource) params.set("source", qSource);
    if (qAssignee) params.set("assignedToId", qAssignee);
    if (qFrom) params.set("dateFrom", qFrom);
    if (qTo) params.set("dateTo", qTo);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/leads?${params.toString()}`, {
        signal: controller.signal,
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListLeadsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load leads.",
        });
        return;
      }

      setLeads(payload.items);
      setTotal(payload.total ?? payload.items.length);
      if (payload.stageCounts) {
        setStageCounts(payload.stageCounts);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback({
        type: "error",
        text: "Network error while loading leads.",
      });
    } finally {
      if (fetchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchLeads();
  }

  function handleResetFilters() {
    setSearch("");
    setStatusFilter("");
    setSourceFilter("");
    setAssigneeFilter("");
    setDateFrom("");
    setDateTo("");
    setIncludeArchived(false);
    void fetchLeads({
      search: "",
      status: "",
      source: "",
      assignedToId: "",
      dateFrom: "",
      dateTo: "",
      includeArchived: false,
    });
  }

  async function patchLead(
    leadId: string,
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setUpdatingId(leadId);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        lead?: LeadRecord;
      };

      if (!response.ok || !payload.ok || !payload.lead) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update lead.",
        });
        return;
      }

      setFeedback({ type: "success", text: successMessage });
      await fetchLeads();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating lead.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  function handleRequestStageChange(
    lead: LeadRecord,
    nextStatus: LeadStatusValue
  ) {
    if (nextStatus === "LOST") {
      setLostPrompt({ lead, reason: lead.lostReason ?? "" });
      return;
    }

    const message =
      nextStatus === "WON" && !lead.convertedClientId && !lead.archivedAt
        ? `Moved ${lead.fullName} to Won and converted to client.`
        : `Moved ${lead.fullName} to ${LEAD_STATUS_META[nextStatus].label}.`;

    void patchLead(
      lead.id,
      { action: "update", status: nextStatus },
      message
    );
  }

  function handleConfirmLost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lostPrompt) return;
    const trimmed = lostPrompt.reason.trim();
    if (!trimmed) return;

    const target = lostPrompt.lead;
    setLostPrompt(null);
    void patchLead(
      target.id,
      { action: "update", status: "LOST", lostReason: trimmed },
      `Marked ${target.fullName} as Lost.`
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Leads &amp; CRM Pipeline
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track inbound website enquiries, qualify opportunities, and move
            deals across your 8-stage pipeline ({total} matching leads).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/60 p-1">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === "table"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("pipeline");
                if (statusFilter) {
                  setStatusFilter("");
                  void fetchLeads({ status: "" });
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === "pipeline"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Pipeline
            </button>
          </div>

          {canCreate ? (
            <Button onClick={() => setShowCreateModal(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Lead
            </Button>
          ) : null}
        </div>
      </div>

      {/* Stage Summary Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            void fetchLeads({ status: "" });
          }}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            statusFilter === ""
              ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>All Stages</span>
          <span className="font-semibold">
            {Object.values(stageCounts).reduce((sum, count) => sum + count, 0)}
          </span>
        </button>
        {LEAD_STATUS_VALUES.map((stage) => {
          const meta = LEAD_STATUS_META[stage];
          const active = statusFilter === stage;
          return (
            <button
              key={stage}
              type="button"
              onClick={() => {
                const next = active ? "" : stage;
                setStatusFilter(next);
                if (next && viewMode === "pipeline") {
                  setViewMode("table");
                }
                void fetchLeads({ status: next });
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? meta.badgeClass
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              <span>{meta.shortLabel}</span>
              <span className="font-semibold">{stageCounts[stage]}</span>
            </button>
          );
        })}
      </div>

      {/* Filters Bar */}
      <form
        onSubmit={handleFilterSubmit}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, company, code, email..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>

          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) => {
              const next = e.target.value;
              setSourceFilter(next);
              void fetchLeads({ source: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Sources</option>
            {catalogs.sources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by owner"
            value={assigneeFilter}
            onChange={(e) => {
              const next = e.target.value;
              setAssigneeFilter(next);
              void fetchLeads({ assignedToId: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Owners</option>
            <option value="unassigned">Unassigned</option>
            {catalogs.employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Enquiry date from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className={INPUT_CLASS}
          />

          <input
            type="date"
            aria-label="Enquiry date to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                const checked = e.target.checked;
                setIncludeArchived(checked);
                void fetchLeads({ includeArchived: checked });
              }}
              className="rounded border-input"
            />
            <span>Show archived leads</span>
          </label>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
            >
              Reset
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "Filtering..." : "Apply Filters"}
            </Button>
          </div>
        </div>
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

      {/* Main Content: Pipeline or Table */}
      {viewMode === "pipeline" ? (
        <LeadsPipelineBoard
          leads={leads}
          canUpdate={canUpdate}
          updatingId={updatingId}
          onRequestStageChange={handleRequestStageChange}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {leads.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Lead</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Service &amp; Budget</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Follow-Up</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {leads.map((lead) => {
                    const meta = LEAD_STATUS_META[lead.status];
                    const isUpdating = updatingId === lead.id;
                    const budgetDisplay =
                      lead.estimatedBudget !== null
                        ? formatINR(lead.estimatedBudget)
                        : lead.budgetLabel;

                    return (
                      <tr
                        key={lead.id}
                        className={`transition hover:bg-muted/30 ${
                          lead.archivedAt ? "opacity-60" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/admin/leads/${lead.id}`}
                            className="font-medium text-foreground hover:text-indigo-600"
                          >
                            {lead.fullName}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {lead.businessName ?? "Individual"} ·{" "}
                            <span className="font-mono">{lead.leadCode}</span>
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <p className="text-xs text-foreground">{lead.email}</p>
                          <p className="text-xs text-muted-foreground">
                            {lead.phone ?? "No phone"}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <p className="max-w-[200px] truncate text-xs font-medium text-foreground">
                            {lead.interestedServiceName ??
                              lead.interestedServiceText ??
                              "General Enquiry"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {budgetDisplay ?? "Budget TBD"}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          <span className="rounded-md bg-muted px-2 py-1 font-medium text-foreground">
                            {lead.source}
                          </span>
                        </td>

                        <td className="px-4 py-3">
                          {canUpdate ? (
                            <select
                              aria-label={`Assign owner for ${lead.fullName}`}
                              value={lead.assignedToId ?? ""}
                              disabled={isUpdating}
                              onChange={(e) =>
                                void patchLead(
                                  lead.id,
                                  {
                                    action: "update",
                                    assignedToId: e.target.value || null,
                                  },
                                  `Updated owner for ${lead.fullName}.`
                                )
                              }
                              className="w-36 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus-visible:outline-none"
                            >
                              <option value="">Unassigned</option>
                              {catalogs.employees.map((emp) => (
                                <option key={emp.id} value={emp.id}>
                                  {emp.fullName}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {lead.assignedToName ?? "Unassigned"}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {lead.followUpDate
                            ? formatShortDate(lead.followUpDate)
                            : formatShortDate(lead.enquiryDate)}
                        </td>

                        <td className="px-4 py-3">
                          {canUpdate ? (
                            <select
                              aria-label={`Stage for ${lead.fullName}`}
                              value={lead.status}
                              disabled={isUpdating}
                              onChange={(e) => {
                                const next = e.target.value as LeadStatusValue;
                                if (next !== lead.status) {
                                  handleRequestStageChange(lead, next);
                                }
                              }}
                              className={`rounded-full border px-2.5 py-1 text-xs font-medium focus-visible:outline-none ${meta.badgeClass}`}
                            >
                              {LEAD_STATUS_VALUES.map((st) => (
                                <option
                                  key={st}
                                  value={st}
                                  className="bg-card text-foreground"
                                >
                                  {LEAD_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {lead.convertedClientId ? (
                              <Link
                                href={`/admin/clients/${lead.convertedClientId}`}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                              >
                                <Building2 className="h-3 w-3" />
                                Client
                              </Link>
                            ) : null}
                            <Link
                              href={`/admin/leads/${lead.id}`}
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
                                  void patchLead(
                                    lead.id,
                                    {
                                      action: lead.archivedAt
                                        ? "restore"
                                        : "archive",
                                    },
                                    lead.archivedAt
                                      ? `Restored ${lead.fullName}.`
                                      : `Archived ${lead.fullName}.`
                                  )
                                }
                                className="inline-flex items-center rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                title={
                                  lead.archivedAt
                                    ? "Restore lead"
                                    : "Archive lead"
                                }
                              >
                                {lead.archivedAt ? (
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
                No leads matched your filters
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Inbound `/contact` enquiries appear here automatically, or you
                can add a manual lead directly.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Create Lead Modal */}
      <LeadCreateModal
        open={showCreateModal}
        catalogs={catalogs}
        onClose={() => setShowCreateModal(false)}
        onCreated={(lead) => {
          setFeedback({
            type: "success",
            text: `Created lead ${lead.leadCode} (${lead.fullName}).`,
          });
          void fetchLeads();
          router.refresh();
        }}
      />

      {/* Lost Reason Confirmation Modal */}
      {lostPrompt ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lost-reason-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="lost-reason-title"
                  className="text-base font-semibold text-foreground"
                >
                  Mark Lead as Lost
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Specify why <strong>{lostPrompt.lead.fullName}</strong> was
                  lost so future pipeline analytics remain accurate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLostPrompt(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmLost} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Lost Reason *
                </label>
                <textarea
                  required
                  rows={3}
                  value={lostPrompt.reason}
                  onChange={(e) =>
                    setLostPrompt((prev) =>
                      prev ? { ...prev, reason: e.target.value } : null
                    )
                  }
                  placeholder="e.g. Budget constraints, chose competitor, timeline postponed..."
                  className={INPUT_CLASS}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLostPrompt(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={!lostPrompt.reason.trim()}
                >
                  Confirm Lost
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
