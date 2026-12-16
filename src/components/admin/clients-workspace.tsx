"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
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

const ClientCreateModal = dynamic(() =>
  import("@/components/admin/client-create-modal").then(
    (m) => m.ClientCreateModal
  )
);
import { Button } from "@/components/ui/button";
import {
  CLIENT_STATUS_META,
  CLIENT_STATUS_VALUES,
  type ClientStatusValue,
} from "@/lib/clients/schema";
import type {
  ClientCatalogData,
  ClientRecord,
  ListClientsResult,
} from "@/lib/clients/service";
import { formatShortDate } from "@/lib/format";

interface ClientsWorkspaceProps {
  initialData: ListClientsResult;
  catalogs: ClientCatalogData;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ClientsWorkspace({
  initialData,
  catalogs,
  canCreate,
  canUpdate,
  canArchive,
}: ClientsWorkspaceProps) {
  const router = useRouter();

  const [clients, setClients] = useState<ClientRecord[]>(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [managerFilter, setManagerFilter] = useState<string>("");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fetchAbortRef = useRef<AbortController | null>(null);
  const lastFetchedSearchRef = useRef("");

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === lastFetchedSearchRef.current) return;
    const timer = setTimeout(() => {
      void fetchClients({ search });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function fetchClients(overrides?: {
    search?: string;
    status?: string;
    accountManagerId?: string;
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
    const qManager = overrides?.accountManagerId ?? managerFilter;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    params.set("page", "1");
    params.set("pageSize", "100");
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);
    if (qManager) params.set("accountManagerId", qManager);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/clients?${params.toString()}`, {
        signal: controller.signal,
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListClientsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load clients.",
        });
        return;
      }

      setClients(payload.items);
      setTotal(payload.total ?? payload.items.length);
      if (payload.statusCounts) {
        setStatusCounts(payload.statusCounts);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback({
        type: "error",
        text: "Network error while loading clients.",
      });
    } finally {
      if (fetchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchClients();
  }

  function handleResetFilters() {
    setSearch("");
    setStatusFilter("");
    setManagerFilter("");
    setIncludeArchived(false);
    void fetchClients({
      search: "",
      status: "",
      accountManagerId: "",
      includeArchived: false,
    });
  }

  async function patchClient(
    clientId: string,
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setUpdatingId(clientId);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/clients/${clientId}`, {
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
          text: payload.error ?? "Unable to update client.",
        });
        return;
      }

      setFeedback({ type: "success", text: successMessage });
      await fetchClients();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating client.",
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
            Client Directory
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage converted and direct client accounts, primary contacts, GST
            billing details, and account ownership ({total} accounts).
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Client
          </Button>
        ) : null}
      </div>

      {/* Status Summary Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            void fetchClients({ status: "" });
          }}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            statusFilter === ""
              ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>All Clients</span>
          <span className="font-semibold">
            {Object.values(statusCounts).reduce((sum, count) => sum + count, 0)}
          </span>
        </button>

        {CLIENT_STATUS_VALUES.map((st) => {
          const meta = CLIENT_STATUS_META[st];
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                const next = active ? "" : st;
                setStatusFilter(next);
                void fetchClients({ status: next });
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

      {/* Filter Bar */}
      <form
        onSubmit={handleFilterSubmit}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, code, contact, email, GST..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>

          <select
            aria-label="Filter by account manager"
            value={managerFilter}
            onChange={(e) => {
              const next = e.target.value;
              setManagerFilter(next);
              void fetchClients({ accountManagerId: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Account Managers</option>
            <option value="unassigned">Unassigned</option>
            {catalogs.accountManagers.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
            >
              Reset
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "Filtering..." : "Search"}
            </Button>
          </div>
        </div>

        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              const checked = e.target.checked;
              setIncludeArchived(checked);
              void fetchClients({ includeArchived: checked });
            }}
            className="rounded border-input"
          />
          <span>Include archived clients</span>
        </label>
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

      {/* Clients Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {clients.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Primary Contact</th>
                  <th className="px-4 py-3">Industry &amp; GST</th>
                  <th className="px-4 py-3">Account Manager</th>
                  <th className="px-4 py-3">Portfolio</th>
                  <th className="px-4 py-3">Start Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {clients.map((client) => {
                  const meta = CLIENT_STATUS_META[client.status];
                  const isUpdating = updatingId === client.id;

                  return (
                    <tr
                      key={client.id}
                      className={`transition hover:bg-muted/30 ${
                        client.archivedAt ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/clients/${client.id}`}
                          className="font-medium text-foreground hover:text-indigo-600"
                        >
                          {client.companyName}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          <span className="font-mono">{client.clientCode}</span>
                          {client.leadCode ? (
                            <span> · From {client.leadCode}</span>
                          ) : null}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-foreground">
                          {client.contactName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {client.email}
                          {client.phone ? ` · ${client.phone}` : ""}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs">
                        <p className="text-foreground">
                          {client.industry ?? "—"}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {client.gstNumber ?? "No GSTIN"}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        {canUpdate ? (
                          <select
                            aria-label={`Assign account manager for ${client.companyName}`}
                            value={client.accountManagerId ?? ""}
                            disabled={isUpdating}
                            onChange={(e) =>
                              void patchClient(
                                client.id,
                                {
                                  action: "update",
                                  accountManagerId: e.target.value || null,
                                },
                                `Updated account manager for ${client.companyName}.`
                              )
                            }
                            className="w-36 rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground focus-visible:outline-none"
                          >
                            <option value="">Unassigned</option>
                            {catalogs.accountManagers.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {client.accountManagerName ?? "Unassigned"}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        <span>
                          {client.counts.services} svc ·{" "}
                          {client.counts.projects} proj ·{" "}
                          {client.counts.invoices} inv
                        </span>
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatShortDate(client.startDate)}
                      </td>

                      <td className="px-4 py-3">
                        {canUpdate ? (
                          <select
                            aria-label={`Status for ${client.companyName}`}
                            value={client.status}
                            disabled={isUpdating}
                            onChange={(e) =>
                              void patchClient(
                                client.id,
                                {
                                  action: "update",
                                  status: e.target.value as ClientStatusValue,
                                },
                                `Updated ${client.companyName} status.`
                              )
                            }
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium focus-visible:outline-none ${meta.badgeClass}`}
                          >
                            {CLIENT_STATUS_VALUES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                className="bg-card text-foreground"
                              >
                                {CLIENT_STATUS_META[st].label}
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
                          <Link
                            href={`/admin/clients/${client.id}`}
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
                                void patchClient(
                                  client.id,
                                  {
                                    action: client.archivedAt
                                      ? "restore"
                                      : "archive",
                                  },
                                  client.archivedAt
                                    ? `Restored ${client.companyName}.`
                                    : `Archived ${client.companyName}.`
                                )
                              }
                              className="inline-flex items-center rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title={
                                client.archivedAt
                                  ? "Restore client"
                                  : "Archive client"
                              }
                            >
                              {client.archivedAt ? (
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
              No clients matched your filters
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Convert a qualified lead from `/admin/leads` or create a new
              client profile directly.
            </p>
          </div>
        )}
      </div>

      <ClientCreateModal
        open={showCreateModal}
        catalogs={catalogs}
        onClose={() => setShowCreateModal(false)}
        onCreated={(client) => {
          setFeedback({
            type: "success",
            text: `Created client ${client.clientCode} (${client.companyName}).`,
          });
          void fetchClients();
          router.refresh();
        }}
      />
    </div>
  );
}
