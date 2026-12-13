"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Play,
  RefreshCw,
  ShieldCheck,
  Workflow,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  AutomationExecutionItem,
  AutomationsOverviewResult,
  WorkflowEngineOverviewData,
  WorkflowRuleOverview,
} from "@/lib/automations/service";
import { formatShortDate } from "@/lib/format";
import { getEntityActionUrl } from "@/lib/workflows/links";

interface AutomationsWorkspaceProps {
  initialData: AutomationsOverviewResult;
  initialWorkflowEngine: WorkflowEngineOverviewData;
  initialRequireSignedContract: boolean;
  canManage: boolean;
}

type WorkflowTab = "workflows" | "scheduled" | "executions";

export function AutomationsWorkspace({
  initialData,
  initialWorkflowEngine,
  initialRequireSignedContract,
  canManage,
}: AutomationsWorkspaceProps) {
  const router = useRouter();
  const [data, setData] = useState<AutomationsOverviewResult>(initialData);
  const [engine, setEngine] = useState<WorkflowEngineOverviewData>(
    initialWorkflowEngine
  );
  const [requireSignedContract, setRequireSignedContract] = useState(
    initialRequireSignedContract
  );
  const [activeTab, setActiveTab] = useState<WorkflowTab>("workflows");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const totalOverviewCount =
    data.rules.length + engine.stats.totalRules;
  const activeOverviewCount =
    data.rules.length + engine.stats.activeRules;

  async function handleRunScheduled(key: string) {
    setBusyKey(key);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ruleKey: key }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        results?: AutomationExecutionItem[];
        overview?: AutomationsOverviewResult;
        workflowEngine?: WorkflowEngineOverviewData;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Failed to execute automation rule.",
        });
        return;
      }
      if (payload.overview) setData(payload.overview);
      if (payload.workflowEngine) setEngine(payload.workflowEngine);
      const summaryText =
        payload.results?.map((r) => r.summary).join(" · ") ??
        "Automation completed.";
      setFeedback({ type: "success", text: summaryText });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while executing automation rule.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleWorkflowRule(rule: WorkflowRuleOverview) {
    setBusyKey(rule.id);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/automations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_rule",
          ruleId: rule.id,
          isEnabled: !rule.isEnabled,
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        workflowEngine?: WorkflowEngineOverviewData;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update workflow rule.",
        });
        return;
      }
      if (payload.workflowEngine) setEngine(payload.workflowEngine);
      setFeedback({
        type: "success",
        text: `${rule.name} ${!rule.isEnabled ? "enabled" : "disabled"}.`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleSignedContractPrereq() {
    setBusyKey("contract_prereq");
    setFeedback(null);
    try {
      const next = !requireSignedContract;
      const response = await fetch("/api/admin/automations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_contract_prereq",
          requireSignedContract: next,
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        requireSignedContract?: boolean;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Unable to update project gating rule.",
        });
        return;
      }
      setRequireSignedContract(Boolean(payload.requireSignedContract));
      setFeedback({
        type: "success",
        text: next
          ? "Signed contract is now enforced before automated project creation."
          : "Signed contract prerequisite relaxed; onboarding completion triggers projects directly.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRetryExecution(executionId: string) {
    setBusyKey(`retry:${executionId}`);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retry_execution",
          executionId,
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        workflowEngine?: WorkflowEngineOverviewData;
        outcome?: { status: string; summary: string };
      };
      if (!response.ok || !payload.ok) {
        setFeedback({
          type: "error",
          text: payload.error ?? "Retry failed.",
        });
        return;
      }
      if (payload.workflowEngine) setEngine(payload.workflowEngine);
      setFeedback({
        type: payload.outcome?.status === "FAILED" ? "error" : "success",
        text: payload.outcome?.summary ?? "Workflow execution retried.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Workflow Automations
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Event-driven agency workflows, onboarding-to-project prerequisites,
            scheduled checks, and idempotent execution recovery.
          </p>
        </div>

        {canManage ? (
          <Button
            onClick={() => void handleRunScheduled("all")}
            disabled={busyKey !== null}
          >
            <Zap className="mr-1.5 h-4 w-4" />
            {busyKey === "all" ? "Running All..." : "Run Scheduled Checks"}
          </Button>
        ) : null}
      </div>

      {/* Overview KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Total Automations
          </p>
          <p className="mt-1 text-2xl font-bold text-foreground">
            {totalOverviewCount}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Active</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {activeOverviewCount}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Disabled</p>
          <p className="mt-1 text-2xl font-bold text-muted-foreground">
            {engine.stats.disabledRules}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Succeeded Runs
          </p>
          <p className="mt-1 text-2xl font-bold text-foreground">
            {engine.stats.succeededExecutions}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Failed Runs
          </p>
          <p
            className={`mt-1 text-2xl font-bold ${
              engine.stats.failedExecutions > 0
                ? "text-rose-600 dark:text-rose-400"
                : "text-foreground"
            }`}
          >
            {engine.stats.failedExecutions}
          </p>
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("workflows")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "workflows"
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Workflow className="h-3.5 w-3.5" />
          Event Workflows ({engine.workflowRules.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("scheduled")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "scheduled"
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Clock className="h-3.5 w-3.5" />
          Scheduled Checks ({data.rules.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("executions")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === "executions"
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          Execution History ({engine.workflowExecutions.length})
        </button>
      </div>

      {/* Tab 1: Event Workflows & Prerequisites */}
      {activeTab === "workflows" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-primary/10 p-2 text-primary">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Signed Contract Prerequisite for Project Creation
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {requireSignedContract
                    ? "Enabled: Onboarding completion holds automated project creation until a linked contract is marked signed."
                    : "Optional: Completing client onboarding creates the delivery project directly with service templates."}
                </p>
              </div>
            </div>
            {canManage ? (
              <Button
                type="button"
                size="sm"
                variant={requireSignedContract ? "default" : "outline"}
                disabled={busyKey !== null}
                onClick={() => void handleToggleSignedContractPrereq()}
              >
                {requireSignedContract ? "Required (On)" : "Optional (Off)"}
              </Button>
            ) : null}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {engine.workflowRules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                          {rule.category}
                        </span>
                        <span className="rounded bg-sky-500/10 px-2 py-0.5 font-mono text-[10px] text-sky-700 dark:text-sky-300">
                          {rule.triggerEvent}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-foreground">
                        {rule.name}
                      </h3>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        rule.isEnabled
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {rule.isEnabled ? "Active" : "Disabled"}
                    </span>
                  </div>

                  {rule.description ? (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {rule.description}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                  <span className="text-muted-foreground">
                    Updated {formatShortDate(rule.updatedAt)}
                  </span>
                  {canManage ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={rule.isEnabled ? "outline" : "default"}
                      disabled={busyKey !== null}
                      onClick={() => void handleToggleWorkflowRule(rule)}
                    >
                      {busyKey === rule.id
                        ? "Saving..."
                        : rule.isEnabled
                          ? "Disable"
                          : "Enable"}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Tab 2: Scheduled Rules */}
      {activeTab === "scheduled" ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {data.rules.map((rule) => (
              <div
                key={rule.key}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                        {rule.category}
                      </span>
                      <h2 className="mt-2 text-base font-semibold text-foreground">
                        {rule.name}
                      </h2>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        rule.pendingMatches > 0
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {rule.pendingMatches > 0
                        ? `${rule.pendingMatches} due`
                        : "Clean"}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {rule.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" />
                    Last run:{" "}
                    {rule.lastRunAt ? formatShortDate(rule.lastRunAt) : "Never"}
                  </span>

                  {canManage ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyKey !== null}
                      onClick={() => void handleRunScheduled(rule.key)}
                    >
                      <Play className="mr-1 h-3.5 w-3.5" />
                      {busyKey === rule.key ? "Running..." : "Run Rule"}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <h2 className="text-sm font-semibold text-foreground">
                Recent Scheduled Check Runs
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/40 font-semibold text-muted-foreground uppercase">
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Rule</th>
                    <th className="px-4 py-3">Summary</th>
                    <th className="px-4 py-3">Triggered By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.recentRuns.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-sm text-muted-foreground"
                      >
                        No scheduled check executions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.recentRuns.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3 text-muted-foreground">
                          {new Date(log.createdAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">
                          {log.ruleKey}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {log.summary}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {log.actorName ?? "System Cron"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* Tab 3: Workflow Execution History & Recovery */}
      {activeTab === "executions" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">
              Event-Driven Execution Logs &amp; Failure Recovery
            </h2>
            <span className="text-xs text-muted-foreground">
              Latest 40 backend workflow executions
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 font-semibold text-muted-foreground uppercase">
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Workflow &amp; Trigger</th>
                  <th className="px-4 py-3">Related Record</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Summary / Error</th>
                  {canManage ? <th className="px-4 py-3 text-right">Recovery</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {engine.workflowExecutions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManage ? 6 : 5}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      No event workflow executions recorded yet.
                    </td>
                  </tr>
                ) : (
                  engine.workflowExecutions.map((ex) => {
                    const targetHref = getEntityActionUrl(
                      ex.entityType,
                      ex.entityId
                    );
                    const isFailed = ex.status === "FAILED";
                    return (
                      <tr key={ex.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                          {new Date(ex.executedAt).toLocaleString("en-IN", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">
                            {ex.ruleName}
                          </p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {ex.triggerEvent}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {targetHref ? (
                            <Link
                              href={targetHref}
                              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                            >
                              <span>
                                {ex.entityType} · {ex.entityId.slice(-6)}
                              </span>
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">
                              {ex.entityType}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isFailed
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : ex.status === "SKIPPED"
                                  ? "bg-muted text-muted-foreground"
                                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            }`}
                          >
                            {ex.status}
                            {ex.retriedFromId ? " (Retry)" : ""}
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-md">
                          <p className="text-foreground">
                            {ex.errorMessage ? ex.errorMessage : ex.summary ?? "—"}
                          </p>
                        </td>
                        {canManage ? (
                          <td className="px-4 py-3 text-right">
                            {isFailed ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyKey !== null}
                                onClick={() => void handleRetryExecution(ex.id)}
                              >
                                <RefreshCw className="mr-1 h-3 w-3" />
                                {busyKey === `retry:${ex.id}` ? "Retrying..." : "Retry"}
                              </Button>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
