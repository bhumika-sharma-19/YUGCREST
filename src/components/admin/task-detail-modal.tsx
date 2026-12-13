"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  MessageSquare,
  Repeat,
  Save,
  Send,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import {
  PRIORITY_META,
  PROJECT_PRIORITY_VALUES,
  type ProjectPriorityValue,
} from "@/lib/projects/schema";
import {
  RECURRENCE_RULE_VALUES,
  TASK_STATUS_META,
  TASK_STATUS_VALUES,
  type TaskStatusValue,
} from "@/lib/tasks/schema";
import type { TaskCatalogData, TaskDetailRecord } from "@/lib/tasks/service";
import { TimeTrackerPanel } from "@/components/admin/time-tracker-panel";

interface TaskDetailModalProps {
  taskId: string | null;
  catalogs: TaskCatalogData;
  canUpdate: boolean;
  onClose: () => void;
  onUpdated: (message?: string) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function TaskDetailModal({
  taskId,
  catalogs,
  canUpdate,
  onClose,
  onUpdated,
}: TaskDetailModalProps) {
  if (!taskId) return null;

  return (
    <TaskDetailModalInner
      key={taskId}
      taskId={taskId}
      catalogs={catalogs}
      canUpdate={canUpdate}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}

function TaskDetailModalInner({
  taskId,
  catalogs,
  canUpdate,
  onClose,
  onUpdated,
}: {
  taskId: string;
  catalogs: TaskCatalogData;
  canUpdate: boolean;
  onClose: () => void;
  onUpdated: (message?: string) => void;
}) {
  const [task, setTask] = useState<TaskDetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [commentBody, setCommentBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Editable fields
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<TaskStatusValue>("TODO");
  const [priority, setPriority] = useState<ProjectPriorityValue>("MEDIUM");
  const [assigneeId, setAssigneeId] = useState("");
  const [reviewerId, setReviewerId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState("WEEKLY");
  const [showChangesBox, setShowChangesBox] = useState(false);
  const [feedbackDraft, setFeedbackDraft] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/admin/tasks/${taskId}`);
        const payload = (await res.json()) as {
          ok: boolean;
          error?: string;
          task?: TaskDetailRecord;
        };
        if (cancelled) return;
        if (!res.ok || !payload.ok || !payload.task) {
          setError(payload.error ?? "Unable to load task.");
          return;
        }
        const t = payload.task;
        setTask(t);
        setTitle(t.title);
        setStatus(t.status);
        setPriority(t.priority);
        setAssigneeId(t.assigneeId ?? "");
        setReviewerId(t.reviewerId ?? "");
        setDueDate(t.dueDate ? t.dueDate.slice(0, 10) : "");
        setDescription(t.description ?? "");
        setIsRecurring(t.isRecurring);
        setRecurrenceRule(t.recurrenceRule ?? "WEEKLY");
      } catch {
        if (!cancelled) setError("Network error while loading task.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task) return;
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/admin/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          title,
          status,
          priority,
          assigneeId: assigneeId || null,
          reviewerId: reviewerId || null,
          dueDate: dueDate || null,
          description: description || null,
          isRecurring,
          recurrenceRule: isRecurring ? recurrenceRule : null,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        task?: TaskDetailRecord;
        spawnedNextTaskId?: string | null;
      };

      if (!response.ok || !payload.ok || !payload.task) {
        setError(payload.error ?? "Unable to save task.");
        return;
      }

      setTask(payload.task);
      onUpdated(
        payload.spawnedNextTaskId
          ? `Task completed and next recurring cycle created.`
          : `Saved changes to '${payload.task.title}'.`
      );
    } catch {
      setError("Network error while saving task.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReviewAction(
    action: "submit_review" | "approve_review" | "request_changes"
  ) {
    if (!task) return;
    if (action === "request_changes" && !feedbackDraft.trim()) {
      setError("Please enter feedback explaining what changes are requested.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "request_changes"
            ? { reviewFeedback: feedbackDraft.trim() }
            : {}),
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        task?: TaskDetailRecord;
      };
      if (!response.ok || !payload.ok || !payload.task) {
        setError(payload.error ?? "Review action failed.");
        return;
      }
      setTask(payload.task);
      setStatus(payload.task.status);
      setShowChangesBox(false);
      setFeedbackDraft("");
      onUpdated(
        action === "submit_review"
          ? "Task submitted for review."
          : action === "approve_review"
            ? "Task approved and milestone/project progress synced."
            : "Changes requested; assignee notified."
      );
    } catch {
      setError("Network error while performing review action.");
    } finally {
      setSaving(false);
    }
  }

  async function reloadTask() {
    if (!task) return;
    const reload = await fetch(`/api/admin/tasks/${task.id}`);
    const reloadPayload = (await reload.json()) as {
      ok: boolean;
      task?: TaskDetailRecord;
    };
    if (reload.ok && reloadPayload.ok && reloadPayload.task) {
      setTask(reloadPayload.task);
    }
    onUpdated();
  }

  async function handleAddComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || !commentBody.trim()) return;
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/admin/tasks/${task.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: commentBody }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Unable to post comment.");
        return;
      }

      setCommentBody("");
      await reloadTask();
    } catch {
      setError("Network error while posting comment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {task?.isInternal ? (
                <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  Internal Task
                </span>
              ) : task?.projectId ? (
                <Link
                  href={`/admin/projects/${task.projectId}`}
                  className="rounded bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  {task.projectCode} · {task.projectName}
                </Link>
              ) : null}
              {task?.isRecurring ? (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  <Repeat className="h-3 w-3" />
                  {task.recurrenceRule ?? "RECURRING"}
                </span>
              ) : null}
              {task ? (
                <span className="text-[11px] text-muted-foreground">
                  Logged: {Math.round((task.loggedMinutes / 60) * 10) / 10}h
                </span>
              ) : null}
            </div>
            <h2 className="mt-1.5 truncate text-lg font-semibold text-foreground">
              {loading ? "Loading task..." : task?.title ?? "Task Detail"}
            </h2>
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

        {task && !loading ? (
          <>
          <div className="mt-5 grid gap-6 lg:grid-cols-12">
            {/* Left: Task Form */}
            <form
              onSubmit={handleSave}
              className="space-y-4 lg:col-span-7"
            >
              <fieldset disabled={!canUpdate} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as TaskStatusValue)
                      }
                      className={INPUT_CLASS}
                    >
                      {TASK_STATUS_VALUES.map((st) => (
                        <option key={st} value={st}>
                          {TASK_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Priority
                    </label>
                    <select
                      value={priority}
                      onChange={(e) =>
                        setPriority(e.target.value as ProjectPriorityValue)
                      }
                      className={INPUT_CLASS}
                    >
                      {PROJECT_PRIORITY_VALUES.map((pr) => (
                        <option key={pr} value={pr}>
                          {PRIORITY_META[pr].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Assignee
                    </label>
                    <select
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Unassigned</option>
                      {catalogs.employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Reviewer
                    </label>
                    <select
                      value={reviewerId}
                      onChange={(e) => setReviewerId(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Project Manager / Lead</option>
                      {catalogs.employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-foreground">
                      Due Date
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Description
                  </label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={isRecurring}
                      onChange={(e) => setIsRecurring(e.target.checked)}
                      className="rounded border-input"
                    />
                    <span>Recurring</span>
                  </label>
                  {isRecurring ? (
                    <select
                      value={recurrenceRule}
                      onChange={(e) => setRecurrenceRule(e.target.value)}
                      className="rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground"
                    >
                      {RECURRENCE_RULE_VALUES.map((rule) => (
                        <option key={rule} value={rule}>
                          {rule}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              </fieldset>

              {task.reviewFeedback ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                  <strong>Reviewer Feedback:</strong> {task.reviewFeedback}
                </div>
              ) : null}

              {canUpdate ? (
                <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Review Workflow
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {task.status !== "REVIEW" && task.status !== "COMPLETED" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() => void handleReviewAction("submit_review")}
                        >
                          Submit for Review
                        </Button>
                      ) : null}
                      {task.status === "REVIEW" ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            disabled={saving}
                            onClick={() =>
                              void handleReviewAction("approve_review")
                            }
                          >
                            Approve &amp; Complete
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={saving}
                            onClick={() => setShowChangesBox((v) => !v)}
                          >
                            Request Changes
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                  {showChangesBox ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={2}
                        value={feedbackDraft}
                        onChange={(e) => setFeedbackDraft(e.target.value)}
                        placeholder="Describe required changes..."
                        className={INPUT_CLASS}
                      />
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          disabled={saving}
                          onClick={() =>
                            void handleReviewAction("request_changes")
                          }
                        >
                          Send Change Request
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-muted-foreground">
                  Created {formatShortDate(task.createdAt)} by{" "}
                  {task.createdByUserName ?? "Team"}
                </span>
                {canUpdate ? (
                  <Button type="submit" size="sm" disabled={saving}>
                    <Save className="mr-1.5 h-3.5 w-3.5" />
                    {saving ? "Saving..." : "Save Changes"}
                  </Button>
                ) : null}
              </div>
            </form>

            {/* Right: Comments Thread */}
            <div className="flex flex-col rounded-xl border border-border bg-muted/20 p-4 lg:col-span-5">
              <div className="flex items-center gap-2 border-b border-border pb-2.5">
                <MessageSquare className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-semibold text-foreground">
                  Comments ({task.comments.length})
                </h3>
              </div>

              <div className="mt-3 max-h-64 flex-1 space-y-2.5 overflow-y-auto pr-1">
                {task.comments.length > 0 ? (
                  task.comments.map((comment) => (
                    <div
                      key={comment.id}
                      className="rounded-lg border border-border bg-card p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-foreground">
                          {comment.authorName}
                        </span>
                        <span className="text-muted-foreground">
                          {formatDateTime(comment.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
                        {comment.body}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    No comments yet.
                  </p>
                )}
              </div>

              {canUpdate ? (
                <form onSubmit={handleAddComment} className="mt-3 space-y-2">
                  <textarea
                    rows={2}
                    required
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Write an update or @mention..."
                    className={INPUT_CLASS}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={saving || !commentBody.trim()}
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                    Post Comment
                  </Button>
                </form>
              ) : null}
            </div>
          </div>
          <div className="mt-6">
            <TimeTrackerPanel
              taskId={task.id}
              projectId={task.projectId ?? undefined}
              employees={catalogs.employees}
              entries={task.timeEntries}
              totalMinutes={task.loggedMinutes}
              canLog={canUpdate}
              onChanged={reloadTask}
            />
          </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
