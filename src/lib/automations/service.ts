import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";

export const AUTOMATION_RULE_KEYS = [
  "mark_overdue_invoices",
  "sync_contract_expiries",
  "expire_stale_proposals",
  "task_and_lead_reminders",
] as const;

export type AutomationRuleKey = (typeof AUTOMATION_RULE_KEYS)[number];

export const runAutomationSchema = z.object({
  ruleKey: z.union([z.literal("all"), z.enum(AUTOMATION_RULE_KEYS)]),
});

export interface AutomationRuleOverview {
  key: AutomationRuleKey;
  name: string;
  description: string;
  category: "Finance" | "Commercial" | "Delivery & CRM";
  pendingMatches: number;
  lastRunAt: string | null;
  lastRunSummary: string | null;
}

export interface AutomationRunLog {
  id: string;
  ruleKey: string;
  summary: string;
  actorName: string;
  createdAt: string;
}

export interface AutomationsOverviewResult {
  rules: AutomationRuleOverview[];
  recentRuns: AutomationRunLog[];
}

export interface AutomationExecutionItem {
  ruleKey: AutomationRuleKey;
  updatedCount: number;
  notificationsSent: number;
  summary: string;
}

const RULE_METADATA: Array<{
  key: AutomationRuleKey;
  name: string;
  description: string;
  category: AutomationRuleOverview["category"];
}> = [
  {
    key: "mark_overdue_invoices",
    name: "Flag Past-Due Invoices",
    description:
      "Transitions ISSUED / UNPAID / PARTIALLY_PAID invoices past their due date to OVERDUE and notifies Finance & Owner users.",
    category: "Finance",
  },
  {
    key: "sync_contract_expiries",
    name: "Contract Expiry & Renewal Alerts",
    description:
      "Flags ACTIVE contracts ending within 14 days as EXPIRING_SOON, closes past-end contracts as EXPIRED, and sends renewal alerts.",
    category: "Commercial",
  },
  {
    key: "expire_stale_proposals",
    name: "Expire Past-Due Proposals",
    description:
      "Moves SENT or VIEWED proposals past their valid-until date to EXPIRED so commercial pipeline metrics remain accurate.",
    category: "Commercial",
  },
  {
    key: "task_and_lead_reminders",
    name: "Overdue Task & Lead Follow-Up Reminders",
    description:
      "Dispatches deduplicated 24-hour reminder notifications for overdue assigned tasks and due CRM lead follow-ups.",
    category: "Delivery & CRM",
  },
];

export async function getAutomationsOverview(): Promise<AutomationsOverviewResult> {
  const now = new Date();
  const fourteenDaysFromNow = new Date(now.getTime() + 14 * 86_400_000);
  const endOfToday = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      23,
      59,
      59,
      999
    )
  );

  const [
    overdueInvoicesCount,
    expiringContractsCount,
    staleProposalsCount,
    overdueTasksCount,
    dueLeadsCount,
    auditRows,
  ] = await Promise.all([
    db.invoice.count({
      where: {
        archivedAt: null,
        status: { in: ["ISSUED", "UNPAID", "PARTIALLY_PAID"] },
        balanceDue: { gt: 0 },
        dueDate: { lt: now },
      },
    }),
    db.contract.count({
      where: {
        archivedAt: null,
        status: { in: ["ACTIVE", "EXPIRING_SOON"] },
        endDate: { lte: fourteenDaysFromNow },
      },
    }),
    db.proposal.count({
      where: {
        status: { in: ["SENT", "VIEWED"] },
        validUntil: { lt: now },
      },
    }),
    db.task.count({
      where: {
        archivedAt: null,
        status: { not: "COMPLETED" },
        dueDate: { lt: now },
      },
    }),
    db.lead.count({
      where: {
        archivedAt: null,
        status: { notIn: ["WON", "LOST"] },
        followUpDate: { lte: endOfToday },
      },
    }),
    db.auditLog.findMany({
      where: {
        action: "automation.executed",
        entityType: "AutomationRule",
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: { actor: { select: { name: true } } },
    }),
  ]);

  const pendingByRule: Record<AutomationRuleKey, number> = {
    mark_overdue_invoices: overdueInvoicesCount,
    sync_contract_expiries: expiringContractsCount,
    expire_stale_proposals: staleProposalsCount,
    task_and_lead_reminders: overdueTasksCount + dueLeadsCount,
  };

  const lastRunByRule = new Map<
    string,
    { createdAt: string; summary: string }
  >();
  for (const row of auditRows) {
    if (!lastRunByRule.has(row.entityId)) {
      lastRunByRule.set(row.entityId, {
        createdAt: row.createdAt.toISOString(),
        summary: row.summary,
      });
    }
  }

  const rules: AutomationRuleOverview[] = RULE_METADATA.map((meta) => {
    const last = lastRunByRule.get(meta.key);
    return {
      ...meta,
      pendingMatches: pendingByRule[meta.key],
      lastRunAt: last?.createdAt ?? null,
      lastRunSummary: last?.summary ?? null,
    };
  });

  const recentRuns: AutomationRunLog[] = auditRows.map((row) => ({
    id: row.id,
    ruleKey: row.entityId,
    summary: row.summary,
    actorName: row.actor?.name ?? "Scheduled Cron",
    createdAt: row.createdAt.toISOString(),
  }));

  return { rules, recentRuns };
}

async function createDedupedNotification(input: {
  recipientUserId: string;
  title: string;
  message: string;
  type: "INFO" | "REMINDER" | "WARNING" | "ACTION_REQUIRED";
  entityType: string;
  entityId: string;
  windowHours?: number;
}): Promise<boolean> {
  const since = new Date(
    Date.now() - (input.windowHours ?? 24) * 3_600_000
  );
  const existing = await db.notification.findFirst({
    where: {
      recipientUserId: input.recipientUserId,
      entityType: input.entityType,
      entityId: input.entityId,
      type: input.type,
      title: input.title,
      createdAt: { gte: since },
    },
    select: { id: true },
  });

  if (existing) return false;

  await db.notification.create({
    data: {
      recipientUserId: input.recipientUserId,
      title: input.title,
      message: input.message,
      type: input.type,
      entityType: input.entityType,
      entityId: input.entityId,
    },
  });
  return true;
}

async function runSingleRule(
  ruleKey: AutomationRuleKey,
  actorUserId: string | null,
  meta?: { ipAddress?: string }
): Promise<AutomationExecutionItem> {
  const now = new Date();
  let updatedCount = 0;
  let notificationsSent = 0;
  let summary = "";

  if (ruleKey === "mark_overdue_invoices") {
    const candidates = await db.invoice.findMany({
      where: {
        archivedAt: null,
        status: { in: ["ISSUED", "UNPAID", "PARTIALLY_PAID"] },
        balanceDue: { gt: 0 },
        dueDate: { lt: now },
      },
      select: {
        id: true,
        invoiceNumber: true,
        balanceDue: true,
        client: { select: { companyName: true } },
      },
    });

    if (candidates.length > 0) {
      const updated = await db.invoice.updateMany({
        where: {
          id: { in: candidates.map((c) => c.id) },
          archivedAt: null,
          status: { in: ["ISSUED", "UNPAID", "PARTIALLY_PAID"] },
          balanceDue: { gt: 0 },
          dueDate: { lt: now },
        },
        data: { status: "OVERDUE" },
      });
      updatedCount = updated.count;

      const recipients = await db.user.findMany({
        where: {
          isActive: true,
          archivedAt: null,
          role: { slug: { in: ["owner", "finance_manager", "admin"] } },
        },
        select: { id: true },
      });

      for (const inv of candidates) {
        for (const r of recipients) {
          const sent = await createDedupedNotification({
            recipientUserId: r.id,
            title: `Overdue Invoice: ${inv.invoiceNumber}`,
            message: `${inv.client.companyName} has an overdue balance of ₹${Number(inv.balanceDue).toLocaleString("en-IN")}.`,
            type: "ACTION_REQUIRED",
            entityType: "Invoice",
            entityId: inv.id,
          });
          if (sent) notificationsSent += 1;
        }
      }
    }

    summary = `Flagged ${updatedCount} overdue invoice${updatedCount === 1 ? "" : "s"}; sent ${notificationsSent} notification${notificationsSent === 1 ? "" : "s"}.`;
  } else if (ruleKey === "sync_contract_expiries") {
    const fourteenDaysFromNow = new Date(now.getTime() + 14 * 86_400_000);
    const activeContracts = await db.contract.findMany({
      where: {
        archivedAt: null,
        status: { in: ["ACTIVE", "EXPIRING_SOON"] },
        endDate: { lte: fourteenDaysFromNow },
      },
      select: {
        id: true,
        contractNumber: true,
        title: true,
        status: true,
        endDate: true,
        client: { select: { companyName: true } },
      },
    });

    const toExpire = activeContracts.filter(
      (c) => c.endDate && c.endDate.getTime() < now.getTime()
    );
    const toFlagExpiring = activeContracts.filter(
      (c) =>
        c.status === "ACTIVE" &&
        c.endDate &&
        c.endDate.getTime() >= now.getTime()
    );

    if (toExpire.length > 0) {
      const expiredRes = await db.contract.updateMany({
        where: {
          id: { in: toExpire.map((c) => c.id) },
          archivedAt: null,
          status: { in: ["ACTIVE", "EXPIRING_SOON"] },
          endDate: { lt: now },
        },
        data: { status: "EXPIRED" },
      });
      updatedCount += expiredRes.count;
    }
    if (toFlagExpiring.length > 0) {
      const expiringRes = await db.contract.updateMany({
        where: {
          id: { in: toFlagExpiring.map((c) => c.id) },
          archivedAt: null,
          status: "ACTIVE",
          endDate: { gte: now, lte: fourteenDaysFromNow },
        },
        data: { status: "EXPIRING_SOON" },
      });
      updatedCount += expiringRes.count;
    }

    if (updatedCount > 0) {
      const recipients = await db.user.findMany({
        where: {
          isActive: true,
          archivedAt: null,
          role: { slug: { in: ["owner", "admin", "account_manager"] } },
        },
        select: { id: true },
      });

      for (const c of activeContracts) {
        const isExpired = c.endDate && c.endDate.getTime() < now.getTime();
        for (const r of recipients) {
          const sent = await createDedupedNotification({
            recipientUserId: r.id,
            title: isExpired
              ? `Contract Expired: ${c.contractNumber}`
              : `Contract Expiring Soon: ${c.contractNumber}`,
            message: `${c.client.companyName} — ${c.title} (${c.endDate?.toISOString().slice(0, 10) ?? ""}).`,
            type: "WARNING",
            entityType: "Contract",
            entityId: c.id,
            windowHours: 168,
          });
          if (sent) notificationsSent += 1;
        }
      }
    }

    summary = `Updated ${toExpire.length} expired & ${toFlagExpiring.length} expiring-soon contract${updatedCount === 1 ? "" : "s"}; sent ${notificationsSent} alert${notificationsSent === 1 ? "" : "s"}.`;
  } else if (ruleKey === "expire_stale_proposals") {
    const res = await db.proposal.updateMany({
      where: {
        status: { in: ["SENT", "VIEWED"] },
        validUntil: { lt: now },
      },
      data: { status: "EXPIRED" },
    });
    updatedCount = res.count;
    summary = `Marked ${updatedCount} past-validity proposal${updatedCount === 1 ? "" : "s"} as EXPIRED.`;
  } else if (ruleKey === "task_and_lead_reminders") {
    const endOfToday = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        23,
        59,
        59,
        999
      )
    );

    const [overdueTasks, dueLeads] = await Promise.all([
      db.task.findMany({
        where: {
          archivedAt: null,
          status: { not: "COMPLETED" },
          dueDate: { lt: now },
          assignee: { is: { userId: { not: null } } },
        },
        select: {
          id: true,
          title: true,
          dueDate: true,
          assignee: { select: { userId: true } },
        },
        take: 50,
      }),
      db.lead.findMany({
        where: {
          archivedAt: null,
          status: { notIn: ["WON", "LOST"] },
          followUpDate: { lte: endOfToday },
          assignedTo: { is: { userId: { not: null } } },
        },
        select: {
          id: true,
          leadCode: true,
          fullName: true,
          assignedTo: { select: { userId: true } },
        },
        take: 50,
      }),
    ]);

    for (const task of overdueTasks) {
      const uid = task.assignee?.userId;
      if (!uid) continue;
      const sent = await createDedupedNotification({
        recipientUserId: uid,
        title: `Overdue Task: ${task.title}`,
        message: `Task was due ${task.dueDate?.toISOString().slice(0, 10) ?? "earlier"}. Please update status.`,
        type: "REMINDER",
        entityType: "Task",
        entityId: task.id,
      });
      if (sent) notificationsSent += 1;
    }

    for (const lead of dueLeads) {
      const uid = lead.assignedTo?.userId;
      if (!uid) continue;
      const sent = await createDedupedNotification({
        recipientUserId: uid,
        title: `Lead Follow-Up Due: ${lead.fullName}`,
        message: `${lead.leadCode} is scheduled for follow-up today or earlier.`,
        type: "REMINDER",
        entityType: "Lead",
        entityId: lead.id,
      });
      if (sent) notificationsSent += 1;
    }

    updatedCount = overdueTasks.length + dueLeads.length;
    summary = `Scanned ${overdueTasks.length} overdue tasks & ${dueLeads.length} due leads; dispatched ${notificationsSent} reminder${notificationsSent === 1 ? "" : "s"}.`;
  }

  await recordAuditLog({
    actorUserId: actorUserId ?? undefined,
    action: "automation.executed",
    entityType: "AutomationRule",
    entityId: ruleKey,
    summary,
    metadata: { updatedCount, notificationsSent },
    ipAddress: meta?.ipAddress,
  });

  return { ruleKey, updatedCount, notificationsSent, summary };
}

export async function runAutomationRule(
  ruleKey: "all" | AutomationRuleKey,
  actorUserId: string | null,
  meta?: { ipAddress?: string }
): Promise<AutomationExecutionItem[]> {
  const keys = ruleKey === "all" ? AUTOMATION_RULE_KEYS : [ruleKey];
  const results: AutomationExecutionItem[] = [];
  for (const key of keys) {
    results.push(await runSingleRule(key, actorUserId, meta));
  }
  return results;
}

export interface WorkflowRuleOverview {
  id: string;
  key: string;
  name: string;
  description: string | null;
  category: string;
  triggerEvent: string;
  isEnabled: boolean;
  conditions: unknown;
  actions: unknown;
  notificationConfig: unknown;
  updatedAt: string;
}

export interface WorkflowExecutionLogItem {
  id: string;
  ruleKey: string;
  ruleName: string;
  triggerEvent: string;
  entityType: string;
  entityId: string;
  status: string;
  summary: string;
  errorMessage: string | null;
  retriedFromId: string | null;
  actionsPerformed: unknown;
  executedAt: string;
}

export interface WorkflowEngineOverviewData {
  stats: {
    totalRules: number;
    activeRules: number;
    disabledRules: number;
    succeededExecutions: number;
    failedExecutions: number;
  };
  workflowRules: WorkflowRuleOverview[];
  workflowExecutions: WorkflowExecutionLogItem[];
}

export async function getWorkflowEngineOverview(): Promise<WorkflowEngineOverviewData> {
  const { ensureWorkflowDefaultsSeeded } = await import("@/lib/workflows/settings");
  await ensureWorkflowDefaultsSeeded();

  const [rules, executions, succeededExecutions, failedExecutions] =
    await Promise.all([
      db.workflowRule.findMany({
        orderBy: [{ category: "asc" }, { name: "asc" }],
      }),
      db.workflowExecution.findMany({
        orderBy: { executedAt: "desc" },
        take: 40,
        include: {
          workflowRule: { select: { key: true, name: true } },
        },
      }),
      db.workflowExecution.count({ where: { status: "SUCCEEDED" } }),
      db.workflowExecution.count({ where: { status: "FAILED" } }),
    ]);

  const activeRules = rules.filter((r) => r.isEnabled).length;

  return {
    stats: {
      totalRules: rules.length,
      activeRules,
      disabledRules: rules.length - activeRules,
      succeededExecutions,
      failedExecutions,
    },
    workflowRules: rules.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      category: r.category,
      triggerEvent: r.triggerEvent,
      isEnabled: r.isEnabled,
      conditions: r.conditions,
      actions: r.actions,
      notificationConfig: r.notificationConfig,
      updatedAt: r.updatedAt.toISOString(),
    })),
    workflowExecutions: executions.map((ex) => ({
      id: ex.id,
      ruleKey: ex.workflowRule.key,
      ruleName: ex.workflowRule.name,
      triggerEvent: ex.triggerEvent,
      entityType: ex.entityType,
      entityId: ex.entityId,
      status: ex.status,
      summary: ex.summary,
      errorMessage: ex.errorMessage,
      retriedFromId: ex.retriedFromId,
      actionsPerformed: ex.actionsPerformed,
      executedAt: ex.executedAt.toISOString(),
    })),
  };
}

export async function updateWorkflowRuleConfig(
  ruleId: string,
  patch: {
    isEnabled?: boolean;
    conditions?: Record<string, unknown>;
    notificationConfig?: Record<string, unknown>;
  },
  actorUserId: string,
  ipAddress?: string
): Promise<WorkflowRuleOverview> {
  const existing = await db.workflowRule.findUnique({ where: { id: ruleId } });
  if (!existing) {
    throw new Error("Workflow rule not found");
  }

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.workflowRule.update({
      where: { id: ruleId },
      data: {
        ...(patch.isEnabled !== undefined ? { isEnabled: patch.isEnabled } : {}),
        ...(patch.conditions !== undefined
          ? { conditions: patch.conditions as Prisma.InputJsonValue }
          : {}),
        ...(patch.notificationConfig !== undefined
          ? {
              notificationConfig:
                patch.notificationConfig as Prisma.InputJsonValue,
            }
          : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        action: "workflow_rule.updated",
        entityType: "AutomationRule",
        entityId: row.id,
        summary: `${row.isEnabled ? "Enabled" : "Disabled"} workflow rule '${row.name}'`,
        ipAddress,
      },
      tx
    );
    return row;
  });

  return {
    id: updated.id,
    key: updated.key,
    name: updated.name,
    description: updated.description,
    category: updated.category,
    triggerEvent: updated.triggerEvent,
    isEnabled: updated.isEnabled,
    conditions: updated.conditions,
    actions: updated.actions,
    notificationConfig: updated.notificationConfig,
    updatedAt: updated.updatedAt.toISOString(),
  };
}
