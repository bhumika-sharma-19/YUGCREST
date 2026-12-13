"use client";

import { useState } from "react";
import {
  CalendarClock,
  GripVertical,
  MessageSquare,
  Repeat,
  UserCheck,
} from "lucide-react";
import { formatShortDate } from "@/lib/format";
import { PRIORITY_META } from "@/lib/projects/schema";
import {
  TASK_STATUS_META,
  TASK_STATUS_VALUES,
  type TaskStatusValue,
} from "@/lib/tasks/schema";
import type { TaskRecord } from "@/lib/tasks/service";

interface TasksBoardProps {
  tasks: TaskRecord[];
  canUpdate: boolean;
  updatingId: string | null;
  onStatusChange: (task: TaskRecord, nextStatus: TaskStatusValue) => void;
  onOpenTask: (taskId: string) => void;
}

export function TasksBoard({
  tasks,
  canUpdate,
  updatingId,
  onStatusChange,
  onOpenTask,
}: TasksBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatusValue | null>(
    null
  );

  const grouped = new Map<TaskStatusValue, TaskRecord[]>();
  for (const status of TASK_STATUS_VALUES) {
    grouped.set(status, []);
  }
  for (const task of tasks) {
    grouped.get(task.status)?.push(task);
  }

  return (
    <div className="overflow-x-auto pb-3">
      <div className="flex min-w-max gap-4">
        {TASK_STATUS_VALUES.map((status) => {
          const meta = TASK_STATUS_META[status];
          const colTasks = grouped.get(status) ?? [];
          const isDropTarget = dragOverStatus === status;

          return (
            <div
              key={status}
              onDragOver={(e) => {
                if (!canUpdate) return;
                e.preventDefault();
                setDragOverStatus(status);
              }}
              onDragLeave={() => {
                if (dragOverStatus === status) {
                  setDragOverStatus(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStatus(null);
                if (!canUpdate || !draggingId) return;
                const dragged = tasks.find((t) => t.id === draggingId);
                setDraggingId(null);
                if (dragged && dragged.status !== status) {
                  onStatusChange(dragged, status);
                }
              }}
              className={`flex w-72 shrink-0 flex-col rounded-xl border bg-muted/40 transition ${
                isDropTarget
                  ? "border-indigo-500 ring-2 ring-indigo-500/20"
                  : "border-border"
              }`}
            >
              <div className="flex items-center justify-between rounded-t-xl border-b border-border bg-card/80 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  <span className="text-xs font-semibold text-foreground">
                    {meta.label}
                  </span>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  {colTasks.length}
                </span>
              </div>

              <div className="flex max-h-[68vh] flex-1 flex-col gap-2.5 overflow-y-auto p-2.5">
                {colTasks.length > 0 ? (
                  colTasks.map((task) => {
                    const prMeta = PRIORITY_META[task.priority];
                    const isUpdating = updatingId === task.id;

                    return (
                      <div
                        key={task.id}
                        draggable={canUpdate && !isUpdating}
                        onDragStart={() => setDraggingId(task.id)}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverStatus(null);
                        }}
                        className={`rounded-lg border border-border bg-card p-3 shadow-2xs transition hover:border-indigo-300 ${
                          isUpdating ? "opacity-60" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenTask(task.id)}
                            className="text-left text-sm font-semibold text-foreground hover:text-indigo-600"
                          >
                            {task.title}
                          </button>
                          {canUpdate ? (
                            <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-grab text-muted-foreground/70" />
                          ) : null}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-medium ${prMeta.badgeClass}`}
                          >
                            {prMeta.label}
                          </span>
                          {task.isInternal ? (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-medium text-muted-foreground">
                              Internal
                            </span>
                          ) : task.projectCode ? (
                            <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 font-medium text-indigo-700 dark:text-indigo-300">
                              {task.projectCode}
                            </span>
                          ) : null}
                          {task.isRecurring ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-700 dark:text-amber-300">
                              <Repeat className="h-2.5 w-2.5" />
                              {task.recurrenceRule ?? "RECUR"}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 truncate">
                            <UserCheck className="h-3 w-3 shrink-0" />
                            {task.assigneeName ?? "Unassigned"}
                          </span>
                          <div className="flex shrink-0 items-center gap-2">
                            {task.commentsCount > 0 ? (
                              <span className="inline-flex items-center gap-0.5">
                                <MessageSquare className="h-3 w-3" />
                                {task.commentsCount}
                              </span>
                            ) : null}
                            {task.dueDate ? (
                              <span
                                className={`inline-flex items-center gap-1 ${
                                  task.isOverdue
                                    ? "font-semibold text-rose-600"
                                    : ""
                                }`}
                              >
                                <CalendarClock className="h-3 w-3" />
                                {formatShortDate(task.dueDate)}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {canUpdate ? (
                          <div className="mt-2">
                            <select
                              aria-label={`Move ${task.title} status`}
                              value={task.status}
                              disabled={isUpdating}
                              onChange={(e) => {
                                const next = e.target.value as TaskStatusValue;
                                if (next !== task.status) {
                                  onStatusChange(task, next);
                                }
                              }}
                              className="w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground focus-visible:outline-none"
                            >
                              {TASK_STATUS_VALUES.map((st) => (
                                <option key={st} value={st}>
                                  Move: {TASK_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-lg border border-dashed border-border/70 px-3 py-6 text-center text-[11px] text-muted-foreground">
                    No tasks in {meta.shortLabel}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
