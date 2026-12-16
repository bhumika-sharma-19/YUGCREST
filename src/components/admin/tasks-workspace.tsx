"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Kanban,
  MessageSquare,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Table2,
} from "lucide-react";
import { TasksBoard } from "@/components/admin/tasks-board";

const TaskCreateModal = dynamic(() =>
  import("@/components/admin/task-create-modal").then((m) => m.TaskCreateModal)
);
const TaskDetailModal = dynamic(() =>
  import("@/components/admin/task-detail-modal").then((m) => m.TaskDetailModal)
);
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import {
  PRIORITY_META,
  PROJECT_PRIORITY_VALUES,
} from "@/lib/projects/schema";
import {
  TASK_STATUS_META,
  TASK_STATUS_VALUES,
  type TaskStatusValue,
} from "@/lib/tasks/schema";
import type {
  ListTasksResult,
  TaskCatalogData,
  TaskRecord,
} from "@/lib/tasks/service";

interface TasksWorkspaceProps {
  initialData: ListTasksResult;
  catalogs: TaskCatalogData;
  initialProjectId?: string;
  canCreate: boolean;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function TasksWorkspace({
  initialData,
  catalogs,
  initialProjectId = "",
  canCreate,
  canUpdate,
  canArchive,
}: TasksWorkspaceProps) {
  const router = useRouter();
  const [tasks, setTasks] = useState<TaskRecord[]>(initialData.items);
  const [statusCounts, setStatusCounts] = useState(initialData.statusCounts);
  const [overdueCount, setOverdueCount] = useState(initialData.overdueCount);

  const [viewMode, setViewMode] = useState<"board" | "table">("board");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [scopeFilter, setScopeFilter] = useState<"all" | "project" | "internal">(
    "all"
  );
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);

  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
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
      void fetchTasks({ search });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function fetchTasks(overrides?: {
    search?: string;
    status?: string;
    priority?: string;
    projectId?: string;
    assigneeId?: string;
    scope?: "all" | "project" | "internal";
    overdueOnly?: boolean;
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
    const qProject = overrides?.projectId ?? projectFilter;
    const qAssignee = overrides?.assigneeId ?? assigneeFilter;
    const qScope = overrides?.scope ?? scopeFilter;
    const qOverdue = overrides?.overdueOnly ?? overdueOnly;
    const qArchived = overrides?.includeArchived ?? includeArchived;

    const params = new URLSearchParams();
    if (qSearch.trim()) params.set("search", qSearch.trim());
    if (qStatus) params.set("status", qStatus);
    if (qPriority) params.set("priority", qPriority);
    if (qProject) params.set("projectId", qProject);
    if (qAssignee) params.set("assigneeId", qAssignee);
    if (qScope !== "all") params.set("scope", qScope);
    if (qOverdue) params.set("overdueOnly", "true");
    if (qArchived) params.set("includeArchived", "true");

    try {
      const response = await fetch(`/api/admin/tasks?${params.toString()}`, {
        signal: controller.signal,
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      } & Partial<ListTasksResult>;

      if (!response.ok || !payload.ok || !payload.items) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to load tasks.",
        });
        return;
      }

      setTasks(payload.items);
      if (payload.statusCounts) setStatusCounts(payload.statusCounts);
      if (payload.overdueCount !== undefined) {
        setOverdueCount(payload.overdueCount);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback({
        type: "error",
        text: "Network error while loading tasks.",
      });
    } finally {
      if (fetchAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }

  async function patchTask(
    taskId: string,
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setUpdatingId(taskId);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        spawnedNextTaskId?: string | null;
      };

      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update task.",
        });
        return;
      }

      await fetchTasks();
      setFeedback({
        type: "success",
        text: payload.spawnedNextTaskId
          ? `${successMessage} Next recurring task spawned automatically.`
          : successMessage,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating task.",
      });
    } finally {
      setUpdatingId(null);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchTasks();
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Tasks &amp; Execution Board
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Coordinate client deliverables and internal recurring workflows
            across your team ({tasks.length} tasks).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/60 p-1">
            <button
              type="button"
              onClick={() => {
                setViewMode("board");
                if (statusFilter) {
                  setStatusFilter("");
                  void fetchTasks({ status: "" });
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                viewMode === "board"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Board
            </button>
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
          </div>

          {canCreate ? (
            <Button onClick={() => setShowCreateModal(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              New Task
            </Button>
          ) : null}
        </div>
      </div>

      {/* Status & Overdue Strip */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            setOverdueOnly(false);
            void fetchTasks({ status: "", overdueOnly: false });
          }}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            statusFilter === "" && !overdueOnly
              ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>All Tasks</span>
          <span className="font-semibold">
            {Object.values(statusCounts).reduce((a, b) => a + b, 0)}
          </span>
        </button>

        {TASK_STATUS_VALUES.map((st) => {
          const meta = TASK_STATUS_META[st];
          const active = statusFilter === st && !overdueOnly;
          return (
            <button
              key={st}
              type="button"
              onClick={() => {
                const next = active ? "" : st;
                setStatusFilter(next);
                setOverdueOnly(false);
                if (next && viewMode === "board") {
                  setViewMode("table");
                }
                void fetchTasks({ status: next, overdueOnly: false });
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? meta.badgeClass
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              <span>{meta.shortLabel}</span>
              <span className="font-semibold">{statusCounts[st]}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            const next = !overdueOnly;
            setOverdueOnly(next);
            setStatusFilter("");
            void fetchTasks({ overdueOnly: next, status: "" });
          }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            overdueOnly
              ? "border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
          <span>Overdue</span>
          <span className="font-semibold">{overdueCount}</span>
        </button>
      </div>

      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search task title or project..."
              className={`${INPUT_CLASS} pl-9`}
            />
          </div>

          <select
            aria-label="Filter by scope"
            value={scopeFilter}
            onChange={(e) => {
              const next = e.target.value as "all" | "project" | "internal";
              setScopeFilter(next);
              void fetchTasks({ scope: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="all">All Scopes</option>
            <option value="project">Client Projects</option>
            <option value="internal">Internal Only</option>
          </select>

          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => {
              const next = e.target.value;
              setProjectFilter(next);
              void fetchTasks({ projectId: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Projects</option>
            {catalogs.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectCode} · {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => {
              const next = e.target.value;
              setAssigneeFilter(next);
              void fetchTasks({ assigneeId: next });
            }}
            className={INPUT_CLASS}
          >
            <option value="">All Assignees</option>
            {initialData.currentEmployeeId ? (
              <option value="me">Assigned to Me</option>
            ) : null}
            <option value="unassigned">Unassigned</option>
            {catalogs.employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              const next = e.target.value;
              setPriorityFilter(next);
              void fetchTasks({ priority: next });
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
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                const checked = e.target.checked;
                setIncludeArchived(checked);
                void fetchTasks({ includeArchived: checked });
              }}
              className="rounded border-input"
            />
            <span>Show archived tasks</span>
          </label>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setStatusFilter("");
                setPriorityFilter("");
                setProjectFilter("");
                setAssigneeFilter("");
                setScopeFilter("all");
                setOverdueOnly(false);
                setIncludeArchived(false);
                void fetchTasks({
                  search: "",
                  status: "",
                  priority: "",
                  projectId: "",
                  assigneeId: "",
                  scope: "all",
                  overdueOnly: false,
                  includeArchived: false,
                });
              }}
            >
              Reset
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "Filtering..." : "Apply"}
            </Button>
          </div>
        </div>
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

      {/* Board or Table */}
      {viewMode === "board" ? (
        <TasksBoard
          tasks={tasks}
          canUpdate={canUpdate}
          updatingId={updatingId}
          onStatusChange={(task, nextStatus) =>
            void patchTask(
              task.id,
              { action: "update", status: nextStatus },
              `Moved '${task.title}' to ${TASK_STATUS_META[nextStatus].label}.`
            )
          }
          onOpenTask={(id) => setSelectedTaskId(id)}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          {tasks.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Scope / Project</th>
                    <th className="px-4 py-3">Assignee</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tasks.map((task) => {
                    const stMeta = TASK_STATUS_META[task.status];
                    const prMeta = PRIORITY_META[task.priority];
                    const isUpdating = updatingId === task.id;

                    return (
                      <tr
                        key={task.id}
                        className={`transition hover:bg-muted/30 ${
                          task.archivedAt ? "opacity-60" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(task.id)}
                            className="text-left font-medium text-foreground hover:text-indigo-600"
                          >
                            {task.title}
                          </button>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                            {task.isRecurring ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                                <Repeat className="h-3 w-3" />
                                {task.recurrenceRule}
                              </span>
                            ) : null}
                            {task.commentsCount > 0 ? (
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="h-3 w-3" />
                                {task.commentsCount}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs">
                          {task.isInternal ? (
                            <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground">
                              Internal
                            </span>
                          ) : task.projectId ? (
                            <Link
                              href={`/admin/projects/${task.projectId}`}
                              className="font-medium text-indigo-600 hover:underline"
                            >
                              {task.projectCode} · {task.projectName}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">
                              General
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {task.assigneeName ?? "Unassigned"}
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${prMeta.badgeClass}`}
                          >
                            {prMeta.label}
                          </span>
                        </td>

                        <td
                          className={`px-4 py-3 text-xs ${
                            task.isOverdue
                              ? "font-semibold text-rose-600"
                              : "text-muted-foreground"
                          }`}
                        >
                          {formatShortDate(task.dueDate)}
                        </td>

                        <td className="px-4 py-3">
                          {canUpdate ? (
                            <select
                              aria-label={`Status for ${task.title}`}
                              value={task.status}
                              disabled={isUpdating}
                              onChange={(e) => {
                                const next = e.target.value as TaskStatusValue;
                                if (next !== task.status) {
                                  void patchTask(
                                    task.id,
                                    { action: "update", status: next },
                                    `Moved '${task.title}' to ${TASK_STATUS_META[next].label}.`
                                  );
                                }
                              }}
                              className={`rounded-full border px-2.5 py-1 text-xs font-medium focus-visible:outline-none ${stMeta.badgeClass}`}
                            >
                              {TASK_STATUS_VALUES.map((st) => (
                                <option
                                  key={st}
                                  value={st}
                                  className="bg-card text-foreground"
                                >
                                  {TASK_STATUS_META[st].label}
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
                            <button
                              type="button"
                              onClick={() => setSelectedTaskId(task.id)}
                              className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                            >
                              Open
                            </button>
                            {canArchive ? (
                              <button
                                type="button"
                                disabled={isUpdating}
                                onClick={() =>
                                  void patchTask(
                                    task.id,
                                    {
                                      action: task.archivedAt
                                        ? "restore"
                                        : "archive",
                                    },
                                    task.archivedAt
                                      ? `Restored '${task.title}'.`
                                      : `Archived '${task.title}'.`
                                  )
                                }
                                className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                title={
                                  task.archivedAt
                                    ? "Restore task"
                                    : "Archive task"
                                }
                              >
                                {task.archivedAt ? (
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
                No tasks matched your filters
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Create a project deliverable task or an internal recurring task.
              </p>
            </div>
          )}
        </div>
      )}

      <TaskCreateModal
        open={showCreateModal}
        catalogs={catalogs}
        defaultProjectId={projectFilter}
        onClose={() => setShowCreateModal(false)}
        onCreated={(task) => {
          setFeedback({
            type: "success",
            text: `Created task '${task.title}'.`,
          });
          void fetchTasks();
          router.refresh();
        }}
      />

      <TaskDetailModal
        taskId={selectedTaskId}
        catalogs={catalogs}
        canUpdate={canUpdate}
        onClose={() => setSelectedTaskId(null)}
        onUpdated={(message) => {
          if (message) {
            setFeedback({ type: "success", text: message });
          }
          void fetchTasks();
          router.refresh();
        }}
      />
    </div>
  );
}
