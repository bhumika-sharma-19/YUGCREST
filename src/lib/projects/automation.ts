import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import {
  parseServiceWorkflowTemplate,
  type ServiceCategoryValue,
} from "@/lib/workflows/defaults";
import { dispatchFilteredNotifications } from "@/lib/workflows/notifications";
import { isSignedContractRequiredForProject } from "@/lib/workflows/settings";

function generateAutoProjectCode(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-PRJ-${datePart}-${randomPart}`;
}

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/**
 * Recalculates a milestone's status from its active tasks and updates the parent
 * project's progressPercent using real task/milestone completion records.
 */
export async function syncMilestoneAndProjectProgressTx(
  tx: Prisma.TransactionClient,
  projectId: string,
  milestoneId?: string | null
): Promise<{ progressPercent: number; milestoneCompletedNow: boolean }> {
  let milestoneCompletedNow = false;

  if (milestoneId) {
    const milestone = await tx.projectMilestone.findUnique({
      where: { id: milestoneId },
      select: { id: true, status: true, completedAt: true },
    });

    if (milestone) {
      const [totalMsTasks, completedMsTasks, activeMsTasks] = await Promise.all([
        tx.task.count({ where: { milestoneId, archivedAt: null } }),
        tx.task.count({
          where: { milestoneId, archivedAt: null, status: "COMPLETED" },
        }),
        tx.task.count({
          where: {
            milestoneId,
            archivedAt: null,
            status: { in: ["IN_PROGRESS", "REVIEW", "CHANGES_REQUESTED"] },
          },
        }),
      ]);

      if (totalMsTasks > 0) {
        if (completedMsTasks === totalMsTasks) {
          if (milestone.status !== "COMPLETED") {
            milestoneCompletedNow = true;
          }
          await tx.projectMilestone.update({
            where: { id: milestoneId },
            data: {
              status: "COMPLETED",
              completedAt: milestone.completedAt ?? new Date(),
            },
          });
        } else if (completedMsTasks > 0 || activeMsTasks > 0) {
          await tx.projectMilestone.update({
            where: { id: milestoneId },
            data: { status: "IN_PROGRESS", completedAt: null },
          });
        } else {
          await tx.projectMilestone.update({
            where: { id: milestoneId },
            data: { status: "PENDING", completedAt: null },
          });
        }
      }
    }
  }

  const [totalTasks, completedTasks, totalMilestones, completedMilestones] =
    await Promise.all([
      tx.task.count({ where: { projectId, archivedAt: null } }),
      tx.task.count({
        where: { projectId, archivedAt: null, status: "COMPLETED" },
      }),
      tx.projectMilestone.count({ where: { projectId } }),
      tx.projectMilestone.count({
        where: { projectId, status: "COMPLETED" },
      }),
    ]);

  let progressPercent = 0;
  if (totalTasks > 0) {
    progressPercent = Math.round((completedTasks / totalTasks) * 100);
  } else if (totalMilestones > 0) {
    progressPercent = Math.round((completedMilestones / totalMilestones) * 100);
  }

  await tx.project.update({
    where: { id: projectId },
    data: { progressPercent },
  });

  return { progressPercent, milestoneCompletedNow };
}

export interface ApplyTemplatesParams {
  projectId: string;
  serviceIds: string[];
  managerId: string | null;
  actorUserId?: string | null;
  startDate?: Date | null;
  skipIfMilestonesExist?: boolean;
}

export async function applyServiceTemplatesToProjectTx(
  tx: Prisma.TransactionClient,
  params: ApplyTemplatesParams
): Promise<{
  milestonesCreated: number;
  tasksCreated: number;
  serviceNames: string[];
  skipped: boolean;
}> {
  if (params.skipIfMilestonesExist) {
    const existingCount = await tx.projectMilestone.count({
      where: { projectId: params.projectId },
    });
    if (existingCount > 0) {
      return {
        milestonesCreated: 0,
        tasksCreated: 0,
        serviceNames: [],
        skipped: true,
      };
    }
  }

  const uniqueServiceIds = Array.from(new Set(params.serviceIds));
  if (uniqueServiceIds.length === 0) {
    return {
      milestonesCreated: 0,
      tasksCreated: 0,
      serviceNames: [],
      skipped: true,
    };
  }

  const services = await tx.service.findMany({
    where: { id: { in: uniqueServiceIds } },
    select: {
      id: true,
      name: true,
      category: true,
      workflowConfig: true,
    },
  });

  if (services.length === 0) {
    return {
      milestonesCreated: 0,
      tasksCreated: 0,
      serviceNames: [],
      skipped: true,
    };
  }

  const baseDate = params.startDate ?? new Date();
  let sortOrder = await tx.projectMilestone.count({
    where: { projectId: params.projectId },
  });
  let milestonesCreated = 0;
  let tasksCreated = 0;

  for (const service of services) {
    const template = parseServiceWorkflowTemplate(
      service.workflowConfig,
      service.category as ServiceCategoryValue
    );
    const prefix = services.length > 1 ? `${service.name}: ` : "";

    for (const msTpl of template.milestones) {
      const milestone = await tx.projectMilestone.create({
        data: {
          projectId: params.projectId,
          title: `${prefix}${msTpl.title}`.slice(0, 160),
          description: msTpl.description ?? null,
          dueDate: addDays(baseDate, msTpl.offsetDaysDue),
          status: "PENDING",
          isBillable: Boolean(msTpl.isBillable),
          sortOrder: sortOrder++,
        },
        select: { id: true },
      });
      milestonesCreated += 1;

      if (msTpl.tasks.length > 0) {
        await tx.task.createMany({
          data: msTpl.tasks.map((tTpl) => ({
            title: tTpl.title.slice(0, 200),
            description: tTpl.description ?? null,
            projectId: params.projectId,
            milestoneId: milestone.id,
            isInternal: false,
            assigneeId: params.managerId,
            reviewerId: params.managerId,
            createdByUserId: params.actorUserId ?? null,
            priority: tTpl.priority,
            status: "TODO",
            startDate: baseDate,
            dueDate: addDays(baseDate, tTpl.offsetDaysDue),
            estimatedMinutes: tTpl.estimatedMinutes,
          })),
        });
        tasksCreated += msTpl.tasks.length;
      }
    }
  }

  await syncMilestoneAndProjectProgressTx(tx, params.projectId);

  return {
    milestonesCreated,
    tasksCreated,
    serviceNames: services.map((s) => s.name),
    skipped: false,
  };
}

export interface AutoCreateProjectResult {
  created: boolean;
  projectId: string | null;
  projectCode: string | null;
  milestonesCreated: number;
  tasksCreated: number;
  blockedByContract?: boolean;
  skippedReason?: string;
}

/**
 * Automatically creates a Project with service-specific milestones & tasks once
 * onboarding and configured prerequisites (such as signed contract) are met.
 * Fully idempotent per onboarding / proposal / contract.
 */
export async function createAutomatedProjectForClient(params: {
  clientId: string;
  onboardingId?: string | null;
  proposalId?: string | null;
  contractId?: string | null;
  actorUserId?: string | null;
  forceOverride?: boolean;
  overrideReason?: string;
  ipAddress?: string;
}): Promise<AutoCreateProjectResult> {
  const client = await db.client.findUnique({
    where: { id: params.clientId },
    select: {
      id: true,
      clientCode: true,
      companyName: true,
      archivedAt: true,
      accountManagerId: true,
      accountManager: { select: { userId: true } },
    },
  });

  if (!client || client.archivedAt) {
    return {
      created: false,
      projectId: null,
      projectCode: null,
      milestonesCreated: 0,
      tasksCreated: 0,
      skippedReason: "Client is unavailable or archived.",
    };
  }

  const onboarding = params.onboardingId
    ? await db.clientOnboarding.findUnique({
        where: { id: params.onboardingId },
        select: {
          id: true,
          status: true,
          projectId: true,
          proposalId: true,
          contractId: true,
          project: { select: { id: true, projectCode: true } },
        },
      })
    : await db.clientOnboarding.findFirst({
        where: { clientId: client.id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          projectId: true,
          proposalId: true,
          contractId: true,
          project: { select: { id: true, projectCode: true } },
        },
      });

  if (onboarding?.project) {
    return {
      created: false,
      projectId: onboarding.project.id,
      projectCode: onboarding.project.projectCode,
      milestonesCreated: 0,
      tasksCreated: 0,
      skippedReason: `Project ${onboarding.project.projectCode} already exists for this onboarding.`,
    };
  }

  const resolvedProposalId =
    params.proposalId ?? onboarding?.proposalId ?? null;
  const resolvedContractId =
    params.contractId ?? onboarding?.contractId ?? null;

  if (resolvedProposalId) {
    const existingForProposal = await db.project.findFirst({
      where: { proposalId: resolvedProposalId, archivedAt: null },
      select: { id: true, projectCode: true },
    });
    if (existingForProposal) {
      return {
        created: false,
        projectId: existingForProposal.id,
        projectCode: existingForProposal.projectCode,
        milestonesCreated: 0,
        tasksCreated: 0,
        skippedReason: `Project ${existingForProposal.projectCode} already exists for this proposal.`,
      };
    }
  }

  if (resolvedContractId) {
    const existingForContract = await db.project.findFirst({
      where: { contractId: resolvedContractId, archivedAt: null },
      select: { id: true, projectCode: true },
    });
    if (existingForContract) {
      return {
        created: false,
        projectId: existingForContract.id,
        projectCode: existingForContract.projectCode,
        milestonesCreated: 0,
        tasksCreated: 0,
        skippedReason: `Project ${existingForContract.projectCode} already exists for this contract.`,
      };
    }
  }

  if (
    !params.forceOverride &&
    onboarding &&
    onboarding.status !== "COMPLETED" &&
    onboarding.status !== "OVERRIDDEN"
  ) {
    return {
      created: false,
      projectId: null,
      projectCode: null,
      milestonesCreated: 0,
      tasksCreated: 0,
      skippedReason: "Required onboarding checklist items are not completed yet.",
    };
  }

  const requireSignedContract = await isSignedContractRequiredForProject();

  const [proposal, activeContract, clientServices] = await Promise.all([
    resolvedProposalId
      ? db.proposal.findUnique({
          where: { id: resolvedProposalId },
          select: {
            id: true,
            title: true,
            scopeSummary: true,
            totalAmount: true,
            deliverablesSnapshot: true,
            items: {
              orderBy: { sortOrder: "asc" },
              select: {
                serviceId: true,
                title: true,
                deliverablesSnapshot: true,
              },
            },
          },
        })
      : db.proposal.findFirst({
          where: { clientId: client.id, status: "ACCEPTED" },
          orderBy: { acceptedAt: "desc" },
          select: {
            id: true,
            title: true,
            scopeSummary: true,
            totalAmount: true,
            deliverablesSnapshot: true,
            items: {
              orderBy: { sortOrder: "asc" },
              select: {
                serviceId: true,
                title: true,
                deliverablesSnapshot: true,
              },
            },
          },
        }),
    resolvedContractId
      ? db.contract.findUnique({
          where: { id: resolvedContractId },
          select: {
            id: true,
            contractNumber: true,
            title: true,
            status: true,
            signedAt: true,
            startDate: true,
            endDate: true,
            totalValue: true,
            agreedTerms: true,
          },
        })
      : db.contract.findFirst({
          where: {
            clientId: client.id,
            archivedAt: null,
            status: { in: ["ACTIVE", "EXPIRING_SOON"] },
          },
          orderBy: { signedAt: "desc" },
          select: {
            id: true,
            contractNumber: true,
            title: true,
            status: true,
            signedAt: true,
            startDate: true,
            endDate: true,
            totalValue: true,
            agreedTerms: true,
          },
        }),
    db.clientService.findMany({
      where: { clientId: client.id, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        serviceId: true,
        customName: true,
        negotiatedPrice: true,
        discountAmount: true,
        additionalCharge: true,
        deliverablesSnapshot: true,
        service: { select: { name: true } },
      },
    }),
  ]);

  const hasSignedContract = Boolean(
    activeContract &&
      (activeContract.signedAt !== null ||
        activeContract.status === "ACTIVE" ||
        activeContract.status === "EXPIRING_SOON")
  );

  if (requireSignedContract && !hasSignedContract && !params.forceOverride) {
    return {
      created: false,
      projectId: null,
      projectCode: null,
      milestonesCreated: 0,
      tasksCreated: 0,
      blockedByContract: true,
      skippedReason:
        "Business rules require a signed/active contract before automatic project creation.",
    };
  }

  const primaryClientService = clientServices[0] ?? null;
  const serviceIdsToTemplate = Array.from(
    new Set([
      ...clientServices.map((cs) => cs.serviceId),
      ...(proposal?.items
        .map((i) => i.serviceId)
        .filter((v): v is string => Boolean(v)) ?? []),
    ])
  );

  const deliverables: string[] = [];
  for (const cs of clientServices) {
    if (Array.isArray(cs.deliverablesSnapshot)) {
      for (const entry of cs.deliverablesSnapshot) {
        if (typeof entry === "string" && entry.trim()) {
          deliverables.push(entry.trim());
        }
      }
    }
  }
  if (deliverables.length === 0 && proposal) {
    for (const item of proposal.items) {
      if (Array.isArray(item.deliverablesSnapshot)) {
        for (const entry of item.deliverablesSnapshot) {
          if (typeof entry === "string" && entry.trim()) {
            deliverables.push(entry.trim());
          }
        }
      } else {
        deliverables.push(item.title);
      }
    }
  }

  const startDate = activeContract?.startDate ?? new Date();
  const dueDate =
    activeContract?.endDate ?? addDays(startDate, 38);
  const projectName =
    proposal?.title ??
    activeContract?.title ??
    (primaryClientService
      ? `${client.companyName} — ${primaryClientService.customName ?? primaryClientService.service.name}`
      : `${client.companyName} Delivery Project`);

  const budget =
    activeContract?.totalValue !== null && activeContract?.totalValue !== undefined
      ? Number(activeContract.totalValue)
      : proposal
        ? Number(proposal.totalAmount)
        : clientServices.length > 0
          ? clientServices.reduce(
              (sum, cs) =>
                sum +
                Math.max(
                  0,
                  Number(cs.negotiatedPrice) -
                    Number(cs.discountAmount) +
                    Number(cs.additionalCharge)
                ),
              0
            )
          : null;

  const projectCode = generateAutoProjectCode();

  const result = await db.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        projectCode,
        name: projectName.slice(0, 180),
        description:
          proposal?.scopeSummary ?? activeContract?.agreedTerms ?? null,
        agreedDeliverables:
          deliverables.length > 0 ? deliverables : undefined,
        timelineLabel: activeContract?.endDate
          ? `${startDate.toISOString().slice(0, 10)} to ${activeContract.endDate.toISOString().slice(0, 10)}`
          : "Standard delivery schedule",
        clientId: client.id,
        serviceId:
          primaryClientService?.serviceId ?? serviceIdsToTemplate[0] ?? null,
        clientServiceId: primaryClientService?.id ?? null,
        proposalId: proposal?.id ?? null,
        contractId: activeContract?.id ?? null,
        managerId: client.accountManagerId,
        startDate,
        dueDate,
        budget,
        status: "PLANNING",
        priority: "MEDIUM",
        progressPercent: 0,
        ...(client.accountManagerId
          ? {
              members: {
                create: {
                  employeeId: client.accountManagerId,
                  roleInProject: "Project Manager",
                },
              },
            }
          : {}),
      },
      select: { id: true, projectCode: true, name: true },
    });

    if (onboarding) {
      await tx.clientOnboarding.update({
        where: { id: onboarding.id },
        data: {
          projectId: project.id,
          ...(params.forceOverride
            ? {
                status: "OVERRIDDEN",
                overrideReason: params.overrideReason ?? "Admin override",
                overriddenByUserId: params.actorUserId ?? null,
                overriddenAt: new Date(),
              }
            : {}),
        },
      });
    }

    const templateStats = await applyServiceTemplatesToProjectTx(tx, {
      projectId: project.id,
      serviceIds: serviceIdsToTemplate,
      managerId: client.accountManagerId,
      actorUserId: params.actorUserId,
      startDate,
      skipIfMilestonesExist: true,
    });

    const recipientIds: string[] = [];
    if (client.accountManager?.userId) {
      recipientIds.push(client.accountManager.userId);
    }

    const owners = await tx.user.findMany({
      where: {
        isActive: true,
        archivedAt: null,
        role: { slug: { in: ["owner", "admin"] } },
      },
      select: { id: true },
    });
    for (const owner of owners) {
      if (owner.id !== params.actorUserId) {
        recipientIds.push(owner.id);
      }
    }

    await dispatchFilteredNotifications(tx, {
      recipientUserIds: recipientIds,
      category: "delivery",
      title: `Project Created: ${project.name}`,
      message: `${project.projectCode} created automatically for ${client.companyName} with ${templateStats.milestonesCreated} milestones & ${templateStats.tasksCreated} tasks.`,
      type: "ACTION_REQUIRED",
      priority: "HIGH",
      entityType: "Project",
      entityId: project.id,
      actionUrl: `/admin/projects/${project.id}`,
    });

    await recordAuditLog(
      {
        actorUserId: params.actorUserId ?? undefined,
        action: params.forceOverride
          ? "project.override_created"
          : "project.auto_created",
        entityType: "Project",
        entityId: project.id,
        summary: `${params.forceOverride ? "Override created" : "Auto-created"} project ${project.projectCode} for ${client.companyName}`,
        metadata: {
          projectCode: project.projectCode,
          clientId: client.id,
          onboardingId: onboarding?.id ?? null,
          proposalId: proposal?.id ?? null,
          contractId: activeContract?.id ?? null,
          milestonesCreated: templateStats.milestonesCreated,
          tasksCreated: templateStats.tasksCreated,
          overrideReason: params.overrideReason ?? null,
        },
        ipAddress: params.ipAddress,
      },
      tx
    );

    return {
      created: true,
      projectId: project.id,
      projectCode: project.projectCode,
      milestonesCreated: templateStats.milestonesCreated,
      tasksCreated: templateStats.tasksCreated,
    };
  }, INTERACTIVE_TX_OPTIONS);

  return result;
}
