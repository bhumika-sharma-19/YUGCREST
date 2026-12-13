"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Repeat, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PRIORITY_META,
  PROJECT_PRIORITY_VALUES,
  type ProjectPriorityValue,
} from "@/lib/projects/schema";
import {
  RECURRENCE_RULE_VALUES,
  TASK_STATUS_META,
  TASK_STATUS_VALUES,
  type RecurrenceRuleValue,
  type TaskStatusValue,
} from "@/lib/tasks/schema";
import type { TaskCatalogData, TaskDetailRecord } from "@/lib/tasks/service";

interface TaskCreateModalProps {
  open: boolean;
  catalogs: TaskCatalogData;
  defaultProjectId?: string;
  onClose: () => void;
  onCreated: (task: TaskDetailRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function TaskCreateModal({
  open,
  catalogs,
  defaultProjectId = "",
  onClose,
  onCreated,
}: TaskCreateModalProps) {
  const [title, setTitle] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [projectId, setProjectId] = useState(
    defaultProjectId || catalogs.projects[0]?.id || ""
  );
  const [milestoneId, setMilestoneId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [priority, setPriority] = useState<ProjectPriorityValue>("MEDIUM");
  const [status, setStatus] = useState<TaskStatusValue>("TODO");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceRule, setRecurrenceRule] =
    useState<RecurrenceRuleValue>("WEEKLY");
  const [description, setDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const selectedProject = catalogs.projects.find((p) => p.id === projectId);
  const milestones = selectedProject?.milestones ?? [];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          isInternal,
          projectId: isInternal ? undefined : projectId || undefined,
          milestoneId: isInternal ? undefined : milestoneId || undefined,
          assigneeId: assigneeId || undefined,
          priority,
          status,
          startDate: startDate || undefined,
          dueDate: dueDate || undefined,
          estimatedMinutes:
            estimatedMinutes === "" ? undefined : Number(estimatedMinutes),
          isRecurring,
          recurrenceRule: isRecurring ? recurrenceRule : undefined,
          description: description || undefined,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        task?: TaskDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.task) {
        setError(payload.error ?? "Unable to create task.");
        return;
      }

      setTitle("");
      setDescription("");
      setDueDate("");
      setEstimatedMinutes("");
      setIsRecurring(false);
      onCreated(payload.task);
      onClose();
    } catch {
      setError("Network error while creating task.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-task-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2
              id="create-task-title"
              className="text-lg font-semibold text-foreground"
            >
              Create Task
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Add a client delivery task or internal agency operational task.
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
                Task Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Audit Meta Pixel & Server-Side Events"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 flex items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(e) => setIsInternal(e.target.checked)}
                  className="rounded border-input"
                />
                <span>Internal agency task (not tied to a client project)</span>
              </label>
            </div>

            {!isInternal ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Project
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => {
                      setProjectId(e.target.value);
                      setMilestoneId("");
                    }}
                    className={INPUT_CLASS}
                  >
                    <option value="">No project linked</option>
                    {catalogs.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.projectCode} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">
                    Milestone (Optional)
                  </label>
                  <select
                    value={milestoneId}
                    disabled={!projectId || milestones.length === 0}
                    onChange={(e) => setMilestoneId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="">None</option>
                    {milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : null}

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
                    {emp.fullName} ({emp.designation})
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
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatusValue)}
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
                Estimated Minutes
              </label>
              <input
                type="number"
                min="1"
                step="15"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="e.g. 90"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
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

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="rounded border-input"
              />
              <Repeat className="h-3.5 w-3.5 text-indigo-600" />
              <span>
                Recurring task (auto-spawns next cycle when marked Completed)
              </span>
            </label>

            {isRecurring ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Recurrence Cadence
                </label>
                <select
                  value={recurrenceRule}
                  onChange={(e) =>
                    setRecurrenceRule(e.target.value as RecurrenceRuleValue)
                  }
                  className={INPUT_CLASS}
                >
                  {RECURRENCE_RULE_VALUES.map((rule) => (
                    <option key={rule} value={rule}>
                      {rule}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">
              Instructions / Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Acceptance criteria, checklist links, or execution notes..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create Task"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
