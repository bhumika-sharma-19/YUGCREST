"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Clock, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/lib/format";
import type { TimeEntryRecord } from "@/lib/time-entries/service";

interface TimeTrackerPanelProps {
  taskId?: string;
  projectId?: string;
  employees: Array<{ id: string; fullName: string }>;
  entries: TimeEntryRecord[];
  totalMinutes: number;
  billableMinutes?: number;
  canLog: boolean;
  onChanged: () => Promise<void> | void;
}

export function formatMinutesAsHours(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (hrs === 0) return `${rem}m`;
  if (rem === 0) return `${hrs}h`;
  return `${hrs}h ${rem}m`;
}

export function TimeTrackerPanel({
  taskId,
  projectId,
  employees,
  entries,
  totalMinutes,
  billableMinutes,
  canLog,
  onChanged,
}: TimeTrackerPanelProps) {
  const [workDate, setWorkDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [isBillable, setIsBillable] = useState(Boolean(projectId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogTime(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/time-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId,
          projectId,
          employeeId: employeeId || undefined,
          workDate,
          durationMinutes: Number(durationMinutes || 0),
          description: description || undefined,
          isBillable,
        }),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Unable to log time.");
        return;
      }

      setDescription("");
      await onChanged();
    } catch {
      setError("Network error while logging time.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/time-entries/${id}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Unable to delete time entry.");
        return;
      }
      await onChanged();
    } catch {
      setError("Network error while deleting time entry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <Clock className="h-3.5 w-3.5 text-indigo-600" />
          <span>Logged Time: {formatMinutesAsHours(totalMinutes)}</span>
        </div>
        {billableMinutes !== undefined ? (
          <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            Billable: {formatMinutesAsHours(billableMinutes)}
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {canLog ? (
        <form
          onSubmit={handleLogTime}
          className="grid gap-2 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
              Team Member
            </label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
            >
              <option value="">My Profile</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                Minutes *
              </label>
              <input
                type="number"
                required
                min="1"
                max="1440"
                step="15"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                Date *
              </label>
              <input
                type="date"
                required
                value={workDate}
                onChange={(e) => setWorkDate(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Work summary (optional)..."
              className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
            />
          </div>

          <div className="sm:col-span-2 flex items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground">
              <input
                type="checkbox"
                checked={isBillable}
                onChange={(e) => setIsBillable(e.target.checked)}
                className="rounded border-input"
              />
              <span>Billable</span>
            </label>
            <Button type="submit" size="sm" disabled={submitting}>
              <Plus className="mr-1 h-3 w-3" />
              {submitting ? "Logging..." : "Log Time"}
            </Button>
          </div>
        </form>
      ) : null}

      {entries.length > 0 ? (
        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {entry.employeeName} ·{" "}
                  <span className="text-indigo-600">
                    {formatMinutesAsHours(entry.durationMinutes)}
                  </span>
                  {entry.isBillable ? (
                    <span className="ml-1.5 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                      Billable
                    </span>
                  ) : null}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {formatShortDate(entry.workDate)}
                  {entry.taskTitle ? ` · ${entry.taskTitle}` : ""}
                  {entry.description ? ` · ${entry.description}` : ""}
                </p>
              </div>
              {canLog ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDelete(entry.id)}
                  className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                  title="Delete entry"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No time entries logged yet.
        </p>
      )}
    </div>
  );
}
