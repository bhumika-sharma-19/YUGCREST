"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowLeft,
  Building2,
  CheckCircle2,
  CheckSquare,
  Flag,
  FolderOpen,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatINR, formatShortDate } from "@/lib/format";
import {
  MILESTONE_STATUS_META,
  MILESTONE_STATUS_VALUES,
  PRIORITY_META,
  PROJECT_PRIORITY_VALUES,
  PROJECT_STATUS_META,
  PROJECT_STATUS_VALUES,
  type MilestoneStatusValue,
  type ProjectPriorityValue,
  type ProjectStatusValue,
} from "@/lib/projects/schema";
import type {
  ProjectCatalogData,
  ProjectDetailRecord,
} from "@/lib/projects/service";
import { TimeTrackerPanel } from "@/components/admin/time-tracker-panel";

interface ProjectDetailWorkspaceProps {
  initialProject: ProjectDetailRecord;
  catalogs: ProjectCatalogData;
  canUpdate: boolean;
  canArchive: boolean;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

export function ProjectDetailWorkspace({
  initialProject,
  catalogs,
  canUpdate,
  canArchive,
}: ProjectDetailWorkspaceProps) {
  const router = useRouter();
  const [project, setProject] = useState<ProjectDetailRecord>(initialProject);

  // Editable project profile
  const [name, setName] = useState(initialProject.name);
  const [managerId, setManagerId] = useState(initialProject.managerId ?? "");
  const [priority, setPriority] = useState<ProjectPriorityValue>(
    initialProject.priority
  );
  const [startDate, setStartDate] = useState(
    initialProject.startDate ? initialProject.startDate.slice(0, 10) : ""
  );
  const [dueDate, setDueDate] = useState(
    initialProject.dueDate ? initialProject.dueDate.slice(0, 10) : ""
  );
  const [budget, setBudget] = useState(
    initialProject.budget !== null ? String(initialProject.budget) : ""
  );
  const [progressPercent, setProgressPercent] = useState(
    String(initialProject.progressPercent)
  );
  const [description, setDescription] = useState(
    initialProject.description ?? ""
  );

  // Milestone form
  const [msTitle, setMsTitle] = useState("");
  const [msDueDate, setMsDueDate] = useState("");
  const [msIsBillable, setMsIsBillable] = useState(false);
  const [msBillingAmount, setMsBillingAmount] = useState("");

  // Member form
  const [memberEmployeeId, setMemberEmployeeId] = useState("");
  const [memberRole, setMemberRole] = useState("");

  const [activeTab, setActiveTab] = useState<
    | "overview"
    | "milestones"
    | "tasks"
    | "team"
    | "files"
    | "time"
    | "activity"
    | "billing"
  >("overview");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  function syncProjectState(next: ProjectDetailRecord) {
    setProject(next);
    setProgressPercent(String(next.progressPercent));
  }

  async function reloadProject() {
    const response = await fetch(`/api/admin/projects/${project.id}`);
    const payload = (await response.json()) as {
      ok: boolean;
      project?: ProjectDetailRecord;
    };
    if (response.ok && payload.ok && payload.project) {
      syncProjectState(payload.project);
      router.refresh();
    }
  }

  async function patchProject(
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        project?: ProjectDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.project) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update project.",
        });
        return;
      }

      syncProjectState(payload.project);
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating project.",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSaveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void patchProject(
      {
        action: "update",
        name,
        managerId: managerId || null,
        priority,
        startDate: startDate || null,
        dueDate: dueDate || null,
        budget:
          project.canSeeBudget && budget !== "" ? Number(budget) : project.canSeeBudget ? null : undefined,
        description: description || null,
      },
      "Project details saved."
    );
  }

  async function handleGenerateMilestoneInvoice(milestoneId: string) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/admin/projects/${project.id}/bill-milestone`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ milestoneId }),
        }
      );
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        invoice?: { invoiceNumber: string };
      };
      if (!response.ok || !payload.ok || !payload.invoice) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to generate invoice for milestone.",
        });
        return;
      }
      await reloadProject();
      setFeedback({
        type: "success",
        text: `Generated invoice ${payload.invoice.invoiceNumber} from milestone.`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while generating milestone invoice.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddMilestone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!msTitle.trim()) return;
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/projects/${project.id}/milestones`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: msTitle,
            dueDate: msDueDate || undefined,
            status: "PENDING",
            isBillable: msIsBillable,
            billingAmount:
              msIsBillable && msBillingAmount !== ""
                ? Number(msBillingAmount)
                : undefined,
          }),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        project?: ProjectDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.project) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to add milestone.",
        });
        return;
      }

      setMsTitle("");
      setMsDueDate("");
      setMsIsBillable(false);
      setMsBillingAmount("");
      syncProjectState(payload.project);
      setFeedback({ type: "success", text: "Milestone added." });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while adding milestone.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleMilestonePatch(
    milestoneId: string,
    body: Record<string, unknown>,
    successMessage: string
  ) {
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/projects/${project.id}/milestones/${milestoneId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        project?: ProjectDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.project) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update milestone.",
        });
        return;
      }

      syncProjectState(payload.project);
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating milestone.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleMemberAction(
    body: { action: "add" | "remove"; employeeId: string; roleInProject?: string },
    successMessage: string
  ) {
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/admin/projects/${project.id}/members`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );

      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        project?: ProjectDetailRecord;
      };

      if (!response.ok || !payload.ok || !payload.project) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update team members.",
        });
        return;
      }

      setMemberEmployeeId("");
      setMemberRole("");
      syncProjectState(payload.project);
      setFeedback({ type: "success", text: successMessage });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while updating team members.",
      });
    } finally {
      setSaving(false);
    }
  }

  const stMeta = PROJECT_STATUS_META[project.status];
  const prMeta = PRIORITY_META[project.priority];
  const pct = Math.min(100, Math.max(0, project.progressPercent));
  const assignedIds = new Set(project.members.map((m) => m.employeeId));
  const availableEmployees = catalogs.employees.filter(
    (e) => !assignedIds.has(e.id)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Projects
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${prMeta.badgeClass}`}
            >
              {prMeta.label} Priority
            </span>

            {canUpdate ? (
              <select
                aria-label="Project status"
                value={project.status}
                disabled={saving}
                onChange={(e) => {
                  const next = e.target.value as ProjectStatusValue;
                  if (next !== project.status) {
                    void patchProject(
                      { action: "update", status: next },
                      `Moved project to ${PROJECT_STATUS_META[next].label}.`
                    );
                  }
                }}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none ${stMeta.badgeClass}`}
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
                className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${stMeta.badgeClass}`}
              >
                {stMeta.label}
              </span>
            )}

            {canArchive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() =>
                  void patchProject(
                    { action: project.archivedAt ? "restore" : "archive" },
                    project.archivedAt
                      ? "Project restored."
                      : "Project archived."
                  )
                }
              >
                {project.archivedAt ? (
                  <>
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="mr-1.5 h-3.5 w-3.5" />
                    Archive
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                {project.projectCode}
              </span>
              <Link
                href={`/admin/clients/${project.clientId}`}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300"
              >
                <Building2 className="h-3 w-3" />
                {project.clientName} ({project.clientCode})
              </Link>
              {project.clientServiceName || project.serviceName ? (
                <span className="rounded-md bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  {project.clientServiceName ?? project.serviceName}
                </span>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              {project.name}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Manager: {project.managerName ?? "Unassigned"} · Start{" "}
              {formatShortDate(project.startDate)} · Due{" "}
              {formatShortDate(project.dueDate)}
              {project.canSeeBudget && project.budget !== null
                ? ` · Budget ${formatINR(project.budget)}`
                : ""}
            </p>
          </div>

          <div className="w-full sm:w-56">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Overall Progress</span>
              <span className="font-semibold text-indigo-600">{pct}%</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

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

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            { key: "overview", label: "Overview" },
            { key: "milestones", label: `Milestones (${project.milestones.length})` },
            { key: "tasks", label: `Tasks (${project.tasks.length})` },
            { key: "team", label: `Team (${project.members.length})` },
            { key: "files", label: `Files (${project.documents.length})` },
            { key: "time", label: `Time Entries (${project.timeEntries.length})` },
            { key: "activity", label: `Activity (${project.activityTimeline.length})` },
            ...(project.canSeeBudget
              ? [{ key: "billing" as const, label: `Billing (${project.invoices.length})` }]
              : []),
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              activeTab === tab.key
                ? "border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Scope & Configuration (Overview Tab) */}
        {activeTab === "overview" ? (
        <div className="space-y-6 lg:col-span-5">
        <form
          onSubmit={handleSaveDetails}
          className="space-y-4 rounded-2xl border border-border bg-card p-6"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Project Configuration
              </h2>
              <p className="text-xs text-muted-foreground">
                Edit dates, owner, priority, and delivery notes.
              </p>
            </div>
            {canUpdate ? (
              <Button type="submit" size="sm" disabled={saving}>
                <Save className="mr-1.5 h-3.5 w-3.5" />
                Save
              </Button>
            ) : null}
          </div>

          <fieldset disabled={!canUpdate} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Project Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Project Manager
              </label>
              <select
                value={managerId}
                onChange={(e) => setManagerId(e.target.value)}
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

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Progress (Auto-Calculated)
              </label>
              <div className="rounded-lg border border-input bg-muted/40 px-3 py-2 text-sm font-semibold text-foreground">
                {progressPercent}%{" "}
                <span className="text-[11px] font-normal text-muted-foreground">
                  (from tasks/milestones)
                </span>
              </div>
            </div>

            {project.canSeeBudget ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Budget (INR)
                </label>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            ) : null}

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-foreground">
                Project Brief / Scope Notes
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </fieldset>
        </form>

        {(project.proposal || project.contract || project.agreedDeliverables.length > 0) ? (
          <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">
              Commercial Origin &amp; Deliverables
            </h3>
            {project.proposal ? (
              <p className="text-xs text-muted-foreground">
                Proposal:{" "}
                <Link
                  href={`/admin/proposals/${project.proposal.id}`}
                  className="font-medium text-indigo-600 hover:underline"
                >
                  {project.proposal.proposalNumber} · {project.proposal.title}
                </Link>
              </p>
            ) : null}
            {project.contract ? (
              <p className="text-xs text-muted-foreground">
                Contract:{" "}
                <Link
                  href={`/admin/contracts/${project.contract.id}`}
                  className="font-medium text-indigo-600 hover:underline"
                >
                  {project.contract.contractNumber} ({project.contract.status})
                </Link>
              </p>
            ) : null}
            {project.agreedDeliverables.length > 0 ? (
              <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                {project.agreedDeliverables.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        </div>
        ) : null}

        {/* Right / Tab Content */}
        <div
          className={`space-y-6 ${
            activeTab === "overview" ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          {/* Milestones */}
          {activeTab === "overview" || activeTab === "milestones" ? (
          <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <Flag className="h-4 w-4 text-indigo-600" />
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Milestones ({project.milestones.length})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Completing milestones recalculates delivery progress when no
                  tasks exist yet.
                </p>
              </div>
            </div>

            {canUpdate ? (
              <form
                onSubmit={handleAddMilestone}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  required
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  placeholder="Add milestone (e.g. Wireframes Approved)..."
                  className={`${INPUT_CLASS} flex-1 min-w-[200px]`}
                />
                <input
                  type="date"
                  value={msDueDate}
                  onChange={(e) => setMsDueDate(e.target.value)}
                  className="rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={msIsBillable}
                    onChange={(e) => setMsIsBillable(e.target.checked)}
                    className="rounded border-input"
                  />
                  Billable
                </label>
                {msIsBillable ? (
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={msBillingAmount}
                    onChange={(e) => setMsBillingAmount(e.target.value)}
                    placeholder="Amount (INR)"
                    className="w-32 rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground"
                  />
                ) : null}
                <Button type="submit" size="sm" disabled={saving}>
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Add
                </Button>
              </form>
            ) : null}

            {project.milestones.length > 0 ? (
              <div className="space-y-2.5">
                {project.milestones.map((ms) => {
                  const meta = MILESTONE_STATUS_META[ms.status];
                  return (
                    <div
                      key={ms.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {ms.title}
                          {ms.isBillable ? (
                            <span className="ml-2 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              Billable{ms.billingAmount ? ` · ${formatINR(ms.billingAmount)}` : ""}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Due: {formatShortDate(ms.dueDate)}
                          {ms.completedAt
                            ? ` · Done ${formatShortDate(ms.completedAt)}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {project.canCreateInvoice &&
                        ms.isBillable &&
                        ms.status === "COMPLETED" &&
                        ms.invoicesCount === 0 ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={saving}
                            onClick={() =>
                              void handleGenerateMilestoneInvoice(ms.id)
                            }
                          >
                            <Receipt className="mr-1 h-3 w-3" />
                            Generate Invoice
                          </Button>
                        ) : null}
                        {canUpdate ? (
                          <>
                            <select
                              aria-label={`Milestone status for ${ms.title}`}
                              value={ms.status}
                              disabled={saving}
                              onChange={(e) =>
                                void handleMilestonePatch(
                                  ms.id,
                                  {
                                    action: "update",
                                    status: e.target
                                      .value as MilestoneStatusValue,
                                  },
                                  `Milestone '${ms.title}' updated.`
                                )
                              }
                              className={`rounded-full border px-2.5 py-1 text-xs font-medium focus-visible:outline-none ${meta.badgeClass}`}
                            >
                              {MILESTONE_STATUS_VALUES.map((st) => (
                                <option
                                  key={st}
                                  value={st}
                                  className="bg-card text-foreground"
                                >
                                  {MILESTONE_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() =>
                                void handleMilestonePatch(
                                  ms.id,
                                  { action: "delete" },
                                  `Removed milestone '${ms.title}'.`
                                )
                              }
                              className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                              title="Delete milestone"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No milestones added yet.
              </p>
            )}
          </section>
          ) : null}

          {/* Assigned Team Members */}
          {activeTab === "overview" || activeTab === "team" ? (
          <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <Users className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-semibold text-foreground">
                Project Team ({project.members.length})
              </h2>
            </div>

            {canUpdate && availableEmployees.length > 0 ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!memberEmployeeId) return;
                  void handleMemberAction(
                    {
                      action: "add",
                      employeeId: memberEmployeeId,
                      roleInProject: memberRole || undefined,
                    },
                    "Team member assigned to project."
                  );
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <select
                  required
                  value={memberEmployeeId}
                  onChange={(e) => setMemberEmployeeId(e.target.value)}
                  className={`${INPUT_CLASS} flex-1 min-w-[180px]`}
                >
                  <option value="">Select team member...</option>
                  {availableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.designation})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value)}
                  placeholder="Role (e.g. Lead Dev)"
                  className="w-40 rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground"
                />
                <Button type="submit" size="sm" disabled={saving}>
                  <UserPlus className="mr-1 h-3.5 w-3.5" />
                  Assign
                </Button>
              </form>
            ) : null}

            {project.members.length > 0 ? (
              <div className="divide-y divide-border">
                {project.members.map((pm) => (
                  <div
                    key={pm.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {pm.fullName}
                        {pm.roleInProject ? (
                          <span className="ml-2 rounded bg-muted px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
                            {pm.roleInProject}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {pm.designation} · {pm.departmentName}
                      </p>
                    </div>
                    {canUpdate ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void handleMemberAction(
                            { action: "remove", employeeId: pm.employeeId },
                            `Removed ${pm.fullName} from project.`
                          )
                        }
                        className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"
                        title="Remove from project"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No squad members assigned yet.
              </p>
            )}
          </section>
          ) : null}

          {/* Linked Tasks Snapshot */}
          {activeTab === "overview" || activeTab === "tasks" ? (
          <section className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-foreground">
                  Project Tasks ({project.tasks.length})
                </h2>
              </div>
              <Link
                href={`/admin/tasks?projectId=${project.id}`}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                Open Task Board →
              </Link>
            </div>

            {project.tasks.length > 0 ? (
              <div className="mt-3 divide-y divide-border">
                {project.tasks.map((t) => (
                  <Link
                    key={t.id}
                    href={`/admin/tasks?taskId=${t.id}`}
                    className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 hover:text-indigo-600"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-foreground">
                        {t.title}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.milestoneTitle ? `${t.milestoneTitle} · ` : ""}
                        {t.assigneeName ?? "Unassigned"} · Due{" "}
                        {formatShortDate(t.dueDate)}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium">
                      {t.status.replaceAll("_", " ")}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">
                No tasks created under this project yet.
              </p>
            )}
          </section>
          ) : null}

          {/* Files Tab */}
          {activeTab === "files" ? (
            <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-base font-semibold text-foreground">
                    Project Files ({project.documents.length})
                  </h2>
                </div>
                <Link
                  href="/admin/documents"
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  Open Document Vault →
                </Link>
              </div>
              {project.documents.length > 0 ? (
                <div className="divide-y divide-border">
                  {project.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {doc.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {doc.category} · {doc.fileName} ·{" "}
                          {formatShortDate(doc.createdAt)}
                        </p>
                      </div>
                      <a
                        href={doc.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-indigo-600 hover:underline"
                      >
                        Open
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No project documents linked yet. Upload deliverables via Document Vault.
                </p>
              )}
            </section>
          ) : null}

          {/* Time Tracking */}
          {activeTab === "overview" || activeTab === "time" ? (
          <TimeTrackerPanel
            projectId={project.id}
            employees={catalogs.employees}
            entries={project.timeEntries}
            totalMinutes={project.totalLoggedMinutes}
            billableMinutes={project.billableMinutes}
            canLog={canUpdate}
            onChanged={reloadProject}
          />
          ) : null}

          {/* Activity Tab */}
          {activeTab === "activity" ? (
            <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Activity className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-semibold text-foreground">
                  Project Activity Timeline ({project.activityTimeline.length})
                </h2>
              </div>
              {project.activityTimeline.length > 0 ? (
                <div className="divide-y divide-border">
                  {project.activityTimeline.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {entry.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {entry.actorName}
                          {entry.description ? ` · ${entry.description}` : ""}
                        </p>
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {formatShortDate(entry.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No activity recorded yet.
                </p>
              )}
            </section>
          ) : null}

          {/* Billing Tab */}
          {activeTab === "billing" && project.canSeeBudget ? (
            <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-base font-semibold text-foreground">
                    Project Billing &amp; Direct Costs
                  </h2>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  <span>
                    Budget:{" "}
                    <strong className="text-foreground">
                      {project.budget !== null ? formatINR(project.budget) : "—"}
                    </strong>
                  </span>
                  <span>
                    Invoiced:{" "}
                    <strong className="text-foreground">
                      {formatINR(
                        project.invoices.reduce((s, i) => s + i.totalAmount, 0)
                      )}
                    </strong>
                  </span>
                  <span>
                    Direct Expenses:{" "}
                    <strong className="text-rose-700 dark:text-rose-300">
                      {formatINR(
                        project.expenses.reduce((s, e) => s + e.amount, 0)
                      )}
                    </strong>
                  </span>
                </div>
              </div>

              {project.invoices.length > 0 ? (
                <div className="divide-y divide-border">
                  {project.invoices.map((inv) => (
                    <Link
                      key={inv.id}
                      href={`/admin/invoices/${inv.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 hover:text-indigo-600"
                    >
                      <div>
                        <p className="text-xs font-medium text-foreground">
                          {inv.invoiceNumber} · {inv.status}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Due {formatShortDate(inv.dueDate)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold text-foreground">
                          {formatINR(inv.totalAmount)}
                        </p>
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          Due: {formatINR(inv.balanceDue)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No project invoices generated yet. Complete a billable milestone
                  in the Milestones tab to generate one.
                </p>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
