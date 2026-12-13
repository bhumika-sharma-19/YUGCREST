import { recordAuditLog } from "@/lib/audit";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { createAutomatedProjectForClient } from "@/lib/projects/automation";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";
import { dispatchFilteredNotifications } from "@/lib/workflows/notifications";
import {
  getDefaultOnboardingTemplate,
  isSignedContractRequiredForProject,
} from "@/lib/workflows/settings";

export { ensureClientOnboardingTx } from "@/lib/onboarding/bootstrap";

export class OnboardingServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "OnboardingServiceError";
    this.status = status;
  }
}

export interface OnboardingItemRecord {
  id: string;
  onboardingId: string;
  title: string;
  description: string | null;
  category: string | null;
  isRequired: boolean;
  isCompleted: boolean;
  completedAt: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  sortOrder: number;
}

export interface ClientOnboardingRecord {
  id: string;
  clientId: string;
  proposalId: string | null;
  contractId: string | null;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "OVERRIDDEN";
  overrideReason: string | null;
  completedAt: string | null;
  totalItems: number;
  completedItems: number;
  requiredItems: number;
  completedRequiredItems: number;
  progressPercent: number;
  requireSignedContract: boolean;
  hasSignedContract: boolean;
  items: OnboardingItemRecord[];
}

export async function getClientOnboarding(
  clientId: string
): Promise<ClientOnboardingRecord | null> {
  let onboarding = await db.clientOnboarding.findFirst({
    where: { clientId },
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, projectCode: true, name: true } },
      items: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          assignee: { select: { fullName: true } },
        },
      },
    },
  });

  if (!onboarding) {
    const client = await db.client.findUnique({
      where: { id: clientId },
      select: { id: true, accountManagerId: true, archivedAt: true },
    });
    if (!client || client.archivedAt) return null;

    const template = await getDefaultOnboardingTemplate();
    onboarding = await db.clientOnboarding.create({
      data: {
        clientId,
        status: "NOT_STARTED",
        items: {
          create: template.map((item, idx) => ({
            title: item.title,
            description: item.description ?? null,
            category: item.category ?? null,
            isRequired: item.isRequired !== false,
            isCompleted: false,
            assigneeId: client.accountManagerId,
            sortOrder: idx,
          })),
        },
      },
      include: {
        project: { select: { id: true, projectCode: true, name: true } },
        items: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: {
            assignee: { select: { fullName: true } },
          },
        },
      },
    });
  }

  const [requireSignedContract, signedContractCount] = await Promise.all([
    isSignedContractRequiredForProject(),
    db.contract.count({
      where: {
        clientId,
        archivedAt: null,
        OR: [{ signedAt: { not: null } }, { status: { in: ["ACTIVE", "EXPIRING_SOON"] } }],
      },
    }),
  ]);

  const totalItems = onboarding.items.length;
  const completedItems = onboarding.items.filter((i) => i.isCompleted).length;
  const requiredItems = onboarding.items.filter((i) => i.isRequired).length;
  const completedRequiredItems = onboarding.items.filter(
    (i) => i.isRequired && i.isCompleted
  ).length;
  const progressPercent =
    totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  return {
    id: onboarding.id,
    clientId: onboarding.clientId,
    proposalId: onboarding.proposalId,
    contractId: onboarding.contractId,
    projectId: onboarding.projectId,
    projectCode: onboarding.project?.projectCode ?? null,
    projectName: onboarding.project?.name ?? null,
    status: onboarding.status,
    overrideReason: onboarding.overrideReason,
    completedAt: onboarding.completedAt
      ? onboarding.completedAt.toISOString()
      : null,
    totalItems,
    completedItems,
    requiredItems,
    completedRequiredItems,
    progressPercent,
    requireSignedContract,
    hasSignedContract: signedContractCount > 0,
    items: onboarding.items.map((item) => ({
      id: item.id,
      onboardingId: item.onboardingId,
      title: item.title,
      description: item.description,
      category: item.category,
      isRequired: item.isRequired,
      isCompleted: item.isCompleted,
      completedAt: item.completedAt ? item.completedAt.toISOString() : null,
      assigneeId: item.assigneeId,
      assigneeName: item.assignee?.fullName ?? null,
      sortOrder: item.sortOrder,
    })),
  };
}

export async function toggleOnboardingItem(
  clientId: string,
  itemId: string,
  input: { isCompleted: boolean; assigneeId?: string | null },
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<{
  onboarding: ClientOnboardingRecord;
  autoCreatedProject: {
    created: boolean;
    projectId: string | null;
    projectCode: string | null;
    blockedByContract?: boolean;
    skippedReason?: string;
  } | null;
}> {
  const existingItem = await db.onboardingItem.findFirst({
    where: { id: itemId, onboarding: { clientId } },
    select: {
      id: true,
      title: true,
      onboardingId: true,
      onboarding: {
        select: {
          id: true,
          status: true,
          projectId: true,
          proposalId: true,
          contractId: true,
          client: {
            select: {
              clientCode: true,
              companyName: true,
              accountManager: { select: { userId: true } },
            },
          },
        },
      },
    },
  });

  if (!existingItem) {
    throw new OnboardingServiceError("Onboarding checklist item not found.", 404);
  }

  let becameCompleted = false;

  await db.$transaction(async (tx) => {
    await tx.onboardingItem.update({
      where: { id: itemId },
      data: {
        isCompleted: input.isCompleted,
        completedAt: input.isCompleted ? new Date() : null,
        completedByUserId: input.isCompleted ? actor.user.id : null,
        ...(input.assigneeId !== undefined
          ? { assigneeId: input.assigneeId }
          : {}),
      },
    });

    const items = await tx.onboardingItem.findMany({
      where: { onboardingId: existingItem.onboardingId },
      select: { isRequired: true, isCompleted: true },
    });

    const allRequiredDone = items
      .filter((i) => i.isRequired)
      .every((i) => i.isCompleted);
    const anyDone = items.some((i) => i.isCompleted);

    let nextStatus = existingItem.onboarding.status;
    if (existingItem.onboarding.status !== "OVERRIDDEN") {
      if (allRequiredDone) {
        nextStatus = "COMPLETED";
      } else if (anyDone) {
        nextStatus = "IN_PROGRESS";
      } else {
        nextStatus = "NOT_STARTED";
      }
    }

    becameCompleted =
      existingItem.onboarding.status !== "COMPLETED" &&
      nextStatus === "COMPLETED";

    await tx.clientOnboarding.update({
      where: { id: existingItem.onboardingId },
      data: {
        status: nextStatus,
        completedAt: nextStatus === "COMPLETED" ? new Date() : null,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: input.isCompleted
          ? "onboarding.item_completed"
          : "onboarding.item_reopened",
        entityType: "Client",
        entityId: clientId,
        summary: `${input.isCompleted ? "Completed" : "Reopened"} onboarding step '${existingItem.title}' for ${existingItem.onboarding.client.companyName}`,
        metadata: {
          onboardingId: existingItem.onboardingId,
          itemId,
          nextStatus,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    if (becameCompleted) {
      const recipientIds: string[] = [];
      if (existingItem.onboarding.client.accountManager?.userId) {
        recipientIds.push(existingItem.onboarding.client.accountManager.userId);
      }
      await dispatchFilteredNotifications(tx, {
        recipientUserIds: recipientIds,
        category: "onboarding",
        title: `Onboarding Completed: ${existingItem.onboarding.client.companyName}`,
        message: `All required onboarding items are complete for ${existingItem.onboarding.client.clientCode}.`,
        type: "INFO",
        priority: "HIGH",
        entityType: "Client",
        entityId: clientId,
      });
    }
  }, INTERACTIVE_TX_OPTIONS);

  let autoCreatedProject: {
    created: boolean;
    projectId: string | null;
    projectCode: string | null;
    blockedByContract?: boolean;
    skippedReason?: string;
  } | null = null;

  if (becameCompleted && !existingItem.onboarding.projectId) {
    try {
      const dispatchRes = await emitAndDispatchWorkflowEvent({
        eventKey: "onboarding.completed",
        idempotencyKey: `onboarding.completed:${existingItem.onboardingId}`,
        entityType: "Client",
        entityId: clientId,
        payload: {
          onboardingId: existingItem.onboardingId,
          clientId,
        },
        actor,
        ipAddress: meta?.ipAddress,
      });

      const outcome = dispatchRes.executions.find(
        (e) => e.ruleKey === "onboarding_completed_create_project"
      );
      if (outcome?.resultData) {
        const rd = outcome.resultData as {
          projectId?: string | null;
          projectCode?: string | null;
          blockedByContract?: boolean;
        };
        autoCreatedProject = {
          created: outcome.status === "SUCCEEDED" && Boolean(rd.projectId),
          projectId: rd.projectId ?? null,
          projectCode: rd.projectCode ?? null,
          blockedByContract: Boolean(rd.blockedByContract),
          skippedReason:
            outcome.status === "SKIPPED" ? outcome.summary : undefined,
        };
      }
    } catch (err) {
      console.error("onboarding.completed workflow error:", err);
    }
  }

  const refreshed = await getClientOnboarding(clientId);
  if (!refreshed) {
    throw new OnboardingServiceError("Unable to load onboarding state.", 500);
  }

  return { onboarding: refreshed, autoCreatedProject };
}

export async function overrideOnboardingAndCreateProject(
  clientId: string,
  reason: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<{
  onboarding: ClientOnboardingRecord;
  projectResult: Awaited<ReturnType<typeof createAutomatedProjectForClient>>;
}> {
  if (!reason.trim()) {
    throw new OnboardingServiceError(
      "Provide an audit reason when overriding onboarding prerequisites.",
      400
    );
  }

  const onboarding = await getClientOnboarding(clientId);
  if (!onboarding) {
    throw new OnboardingServiceError("Client onboarding record not found.", 404);
  }

  const projectResult = await createAutomatedProjectForClient({
    clientId,
    onboardingId: onboarding.id,
    proposalId: onboarding.proposalId,
    contractId: onboarding.contractId,
    actorUserId: actor.user.id,
    forceOverride: true,
    overrideReason: reason.trim(),
    ipAddress: meta?.ipAddress,
  });

  const refreshed = await getClientOnboarding(clientId);
  if (!refreshed) {
    throw new OnboardingServiceError("Unable to load onboarding state.", 500);
  }

  return { onboarding: refreshed, projectResult };
}
