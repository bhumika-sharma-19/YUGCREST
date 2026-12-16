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

const ProjectCreateModal = dynamic(() =>
  import("@/components/admin/project-create-modal").then(
    (m) => m.ProjectCreateModal
  )
);
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  PRIORITY_META,
  PROJECT_PRIORITY_VALUES,
  PROJECT_STATUS_META,
  PROJECT_STATUS_VALUES,
  type ProjectStatusValue,
} from "@/lib/projects/schema";
import type {
  ListProjectsResult,
  ProjectCatalogData,
  ProjectSummaryRecord,
} from "@/lib/projects/service";

interface ProjectsWorkspaceProps {
  initialData: ListProjectsResult;
  catalogs: ProjectCatalogData;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function ProjectsWorkspace({
  initialData,
  catalogs,
  canCreate,
  canUpdate,
  canArchive,
}: ProjectsWorkspaceProps) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummaryRecord[]>(
    initialData.items
  );
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [managerFilter, setManagerFilter] = useState("");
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
      void fetchProjects({ search });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function fetchProjects(overrides?: {
    search?: string;
    status?: string;
    priority?: string;
    managerId?: string;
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
    const qPriority = overrides?.priority ?? priorityFilter;
    const qManager = overrides?.managerId ?? managerFilter;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);
    if (qPriority) params.set("priority", qPriority);
    if (qManager) params.set("managerId", qManager);
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/projects?${params.toString()}`, {
        signal: controller.signal,
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListProjectsResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load projects.",
        });
        return;
      }

      setProjects(payload.items);
      if (payload.statusCounts) {
        setStatusCounts(payload.statusCounts);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback({
        type: "error",
        text: "Network error while loading projects.",
      });
    } finally {
      if (fetchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }

  async function patchProject(
    projectId: string,
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setUpdatingId(projectId);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/projects/${projectId}`, {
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
          text: payload.error ?? "Unable to update project.",
        });
        return;
      }

      await fetchProjects();
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating project.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchProjects();
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Delivery Projects
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track active client projects, milestones, assigned delivery squads,
            and completion progress ({projects.length} shown).
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Project
          </Button>
        ) : null}
      </div>

      {/* Status Filter Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            void fetchProjects({ status: "" });
          }}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            statusFilter === ""
              ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>All Projects</span>
          <span className="font-semibold">
            {Object.values(statusCounts).reduce((a, b) => a + b, 0)}
          </span>
        </button>

        {PROJECT_STATUS_VALUES.map((st) => {
          const meta = PROJECT_STATUS_META[st];
          const active = statusFilter === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                const next = active ? "" : st;
                setStatusFilter(next);
                void fetchProjects({ status: next });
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
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project code, name, or client..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              const next = e.target.value;
              setPriorityFilter(next);
              void fetchProjects({ priority: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Priorities</option>
            {PROJECT_PRIORITY_VALUES.map((pr) => (
              <option key={pr} value={pr}>
                {PRIORITY_META[pr].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by manager"
            value={managerFilter}
            onChange={(e) => {
              const next = e.target.value;
              setManagerFilter(next);
              void fetchProjects({ managerId: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Managers</option>
            <option value="unassigned">Unassigned</option>
            {catalogs.employees.map((emp) => (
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
              onClick={() => {
                setSearch("");
                setStatusFilter("");
                setPriorityFilter("");
                setManagerFilter("");
                setIncludeArchived(false);
                void fetchProjects({
                  search: "",
                  status: "",
                  priority: "",
                  managerId: "",
                  includeArchived: false,
                });
              }}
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
              void fetchProjects({ includeArchived: checked });
            }}
            className="rounded border-input"
          />
          <span>Show archived projects</span>
        </label>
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

      {/* Projects Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {projects.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Client &amp; Manager</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Due Date</th>
                  {initialData.canSeeBudget ? (
                    <th className="px-4 py-3">Budget</th>
                  ) : null}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {projects.map((proj) => {
                  const stMeta = PROJECT_STATUS_META[proj.status];
                  const prMeta = PRIORITY_META[proj.priority];
                  const isUpdating = updatingId === proj.id;
                  const pct = Math.min(100, Math.max(0, proj.progressPercent));

                  return (
                    <tr
                      key={proj.id}
                      className={`transition hover:bg-muted/30 ${
                        proj.archivedAt ? "opacity-60" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/projects/${proj.id}`}
                          className="font-medium text-foreground hover:text-indigo-600"
                        >
                          {proj.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          <span className="font-mono">{proj.projectCode}</span>
                          <span>
                            {" "}
                            · {proj.counts.milestones} milestones ·{" "}
                            {proj.counts.tasks} tasks · {proj.counts.members}{" "}
                            members
                          </span>
                        </p>
                      </td>

                      <td className="px-4 py-3 text-xs">
                        <Link
                          href={`/admin/clients/${proj.clientId}`}
                          className="font-medium text-foreground hover:text-indigo-600"
                        >
                          {proj.clientName}
                        </Link>
                        <p className="text-muted-foreground">
                          Lead: {proj.managerName ?? "Unassigned"}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${prMeta.badgeClass}`}
                        >
                          {prMeta.label}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs font-semibold text-foreground">
                            {pct}%
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatShortDate(proj.dueDate)}
                      </td>

                      {initialData.canSeeBudget ? (
                        <td className="px-4 py-3 text-xs font-semibold text-foreground">
                          {proj.budget !== null ? formatINR(proj.budget) : "—"}
                        </td>
                      ) : null}

                      <td className="px-4 py-3">
                        {canUpdate ? (
                          <select
                            aria-label={`Status for ${proj.projectCode}`}
                            value={proj.status}
                            disabled={isUpdating}
                            onChange={(e) => {
                              const next = e.target.value as ProjectStatusValue;
                              if (next !== proj.status) {
                                void patchProject(
                                  proj.id,
                                  { action: "update", status: next },
                                  `Updated ${proj.projectCode} to ${PROJECT_STATUS_META[next].label}.`
                                );
                              }
                            }}
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium focus-visible:outline-none ${stMeta.badgeClass}`}
                          >
                            {PROJECT_STATUS_VALUES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                className="bg-card text-foreground"
                              >
                                {PROJECT_STATUS_META[st].label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${stMeta.badgeClass}`}
                          >
                            {stMeta.label}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/projects/${proj.id}`}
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
                                void patchProject(
                                  proj.id,
                                  {
                                    action: proj.archivedAt
                                      ? "restore"
                                      : "archive",
                                  },
                                  proj.archivedAt
                                    ? `Restored ${proj.projectCode}.`
                                    : `Archived ${proj.projectCode}.`
                                )
                              }
                              className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              title={
                                proj.archivedAt
                                  ? "Restore project"
                                  : "Archive project"
                              }
                            >
                              {proj.archivedAt ? (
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
              No projects matched your filters
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Launch a delivery project linked to any active Client account.
            </p>
          </div>
        )}
      </div>

      <ProjectCreateModal
        open={showCreateModal}
        catalogs={catalogs}
        canSeeBudget={initialData.canSeeBudget}
        onClose={() => setShowCreateModal(false)}
        onCreated={(project) => {
          setFeedback({
            type: "success",
            text: `Created project ${project.projectCode} (${project.name}).`,
          });
          void fetchProjects();
          router.refresh();
        }}
      />
    </div>
  );
}
