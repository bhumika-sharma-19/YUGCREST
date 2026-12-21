import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import {
  INTERACTIVE_TX_OPTIONS,
  createClientFromLeadTx,
} from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import { ensureClientOnboardingTx } from "@/lib/onboarding/bootstrap";
import {
  applyServiceTemplatesToProjectTx,
  createAutomatedProjectForClient,
} from "@/lib/projects/automation";
import type { WorkflowTriggerEvent } from "@/lib/workflows/defaults";
import { dispatchFilteredNotifications } from "@/lib/workflows/notifications";
import {
  ensureWorkflowDefaultsSeeded,
  getAutoAssignEnquiryConfig,
} from "@/lib/workflows/settings";

export interface EmitWorkflowEventInput {
  eventKey: WorkflowTriggerEvent;
  idempotencyKey: string;
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown>;
  actor?: InternalSessionContext | null;
  actorUserId?: string | null;
  ipAddress?: string;
}

export interface WorkflowExecutionOutcome {
  ruleKey: string;
  status: "SUCCEEDED" | "FAILED" | "SKIPPED";
  summary: string;
  actionsPerformed: string[];
  errorMessage?: string;
  resultData?: Record<string, unknown>;
}

export interface DispatchWorkflowResult {
  eventId: string;
  deduplicated: boolean;
  executions: WorkflowExecutionOutcome[];
}

function buildFallbackActor(
  userId?: string | null,
  name = "Workflow Engine"
): InternalSessionContext {
  return {
    authUserId: userId ?? "system",
    user: {
      id: userId ?? "system",
      authUserId: userId ?? null,
      email: "automation@yugcrest.internal",
      name,
      roleId: "system",
      role: { id: "system", name: "System", slug: "owner" },
      employee: null,
    },
    permissions: new Set(["leads.update", "clients.create", "projects.create"]),
  };
}

async function resolveActorContext(
  actor?: InternalSessionContext | null,
  actorUserId?: string | null
): Promise<InternalSessionContext> {
  if (actor) return actor;
  if (actorUserId) {
    const user = await db.user.findUnique({
      where: { id: actorUserId },
      select: {
        id: true,
        authUserId: true,
        email: true,
        name: true,
        roleId: true,
        role: { select: { id: true, name: true, slug: true } },
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            departmentId: true,
          },
        },
      },
    });
    if (user) {
      return {
        authUserId: user.authUserId ?? user.id,
        user: {
          id: user.id,
          authUserId: user.authUserId,
          email: user.email,
          name: user.name,
          roleId: user.roleId,
          role: user.role,
          employee: user.employee,
        },
        permissions: new Set([
          "leads.update",
          "clients.create",
          "projects.create",
        ]),
      };
    }
  }
  const fallbackUser = await db.user.findFirst({
    where: { isActive: true, archivedAt: null },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      authUserId: true,
      email: true,
      name: true,
      roleId: true,
      role: { select: { id: true, name: true, slug: true } },
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          departmentId: true,
        },
      },
    },
  });
  if (fallbackUser) {
    return {
      authUserId: fallbackUser.authUserId ?? fallbackUser.id,
      user: {
        id: fallbackUser.id,
        authUserId: fallbackUser.authUserId,
        email: fallbackUser.email,
        name: fallbackUser.name,
        roleId: fallbackUser.roleId,
        role: fallbackUser.role,
        employee: fallbackUser.employee,
      },
      permissions: new Set(["leads.update", "clients.create", "projects.create"]),
    };
  }
  return buildFallbackActor(actorUserId);
}

async function runSingleRuleHandler(
  rule: {
    id: string;
    key: string;
    name: string;
    triggerEvent: string;
    conditions: unknown;
    actions: unknown;
  },
  event: {
    entityType: string;
    entityId: string;
    payload: Record<string, unknown>;
    actor: InternalSessionContext;
    ipAddress?: string;
  }
): Promise<Omit<WorkflowExecutionOutcome, "ruleKey">> {
  const actionsPerformed: string[] = [];
  const p = event.payload;

  switch (rule.key) {
    case "enquiry_auto_follow_up": {
      const cfg = await getAutoAssignEnquiryConfig();
      if (!cfg.enabled) {
        return {
          status: "SKIPPED",
          summary: "Skipped: automatic enquiry routing is disabled in settings.",
          actionsPerformed,
        };
      }

      const lead = await db.lead.findUnique({
        where: { id: event.entityId },
        select: {
          id: true,
          leadCode: true,
          fullName: true,
          assignedToId: true,
          followUpDate: true,
          archivedAt: true,
        },
      });
      if (!lead || lead.archivedAt) {
        return {
          status: "SKIPPED",
          summary: "Skipped: lead no longer exists or is archived.",
          actionsPerformed,
        };
      }

      const updates: Prisma.LeadUncheckedUpdateInput = {};
      let assignedEmployeeUserId: string | null = null;
      let assignedEmployeeName: string | null = null;

      if (!lead.followUpDate) {
        const nextFollowUp = new Date(
          Date.now() + cfg.defaultFollowUpHours * 3_600_000
        );
        updates.followUpDate = nextFollowUp;
        actionsPerformed.push(
          `Scheduled initial follow-up SLA (+${cfg.defaultFollowUpHours}h)`
        );
      }

      if (!lead.assignedToId) {
        const salesReps = await db.employee.findMany({
          where: {
            archivedAt: null,
            employmentStatus: "ACTIVE",
            user: {
              is: {
                isActive: true,
                archivedAt: null,
                role: { slug: { in: ["sales_executive", "account_manager"] } },
              },
            },
          },
          select: {
            id: true,
            userId: true,
            fullName: true,
            _count: {
              select: {
                assignedLeads: {
                  where: { archivedAt: null, status: { notIn: ["WON", "LOST"] } },
                },
              },
            },
          },
        });

        if (salesReps.length > 0) {
          salesReps.sort(
            (a, b) => a._count.assignedLeads - b._count.assignedLeads
          );
          const chosen = salesReps[0]!;
          updates.assignedToId = chosen.id;
          assignedEmployeeUserId = chosen.userId;
          assignedEmployeeName = chosen.fullName;
          actionsPerformed.push(`Auto-assigned to ${chosen.fullName}`);
        }
      }

      if (Object.keys(updates).length > 0) {
        await db.$transaction(async (tx) => {
          await tx.lead.update({ where: { id: lead.id }, data: updates });
          await tx.leadActivity.create({
            data: {
              leadId: lead.id,
              type: "SYSTEM",
              subject: "Automated SLA follow-up & sales assignment",
              description: actionsPerformed.join(" · "),
              completedAt: new Date(),
            },
          });
          if (assignedEmployeeUserId) {
            await dispatchFilteredNotifications(tx, {
              recipientUserIds: [assignedEmployeeUserId],
              category: "crm",
              title: `Lead Auto-Assigned: ${lead.fullName}`,
              message: `${lead.leadCode} assigned to you for follow-up.`,
              type: "ACTION_REQUIRED",
              priority: "HIGH",
              entityType: "Lead",
              entityId: lead.id,
            });
          }
        }, INTERACTIVE_TX_OPTIONS);
      }

      return {
        status: "SUCCEEDED",
        summary:
          actionsPerformed.length > 0
            ? actionsPerformed.join("; ")
            : "Lead already had assignee and follow-up date.",
        actionsPerformed,
        resultData: { assignedEmployeeName },
      };
    }

    case "meeting_scheduled_sync": {
      return {
        status: "SUCCEEDED",
        summary:
          typeof p.summary === "string"
            ? p.summary
            : "Meeting synced to CRM timeline and organizer notifications.",
        actionsPerformed: Array.isArray(p.actionsPerformed)
          ? (p.actionsPerformed as string[])
          : ["Linked meeting to CRM timeline", "Dispatched meeting notifications"],
      };
    }

    case "proposal_accepted_client_onboarding": {
      const proposal = await db.proposal.findUnique({
        where: { id: event.entityId },
        include: {
          lead: {
            select: {
              id: true,
              leadCode: true,
              fullName: true,
              businessName: true,
              email: true,
              phone: true,
              notes: true,
              assignedToId: true,
              archivedAt: true,
              assignedTo: { select: { userId: true } },
              convertedClient: { select: { id: true, clientCode: true } },
            },
          },
          client: {
            select: {
              id: true,
              clientCode: true,
              companyName: true,
              accountManagerId: true,
              accountManager: { select: { userId: true } },
            },
          },
          contract: { select: { id: true } },
          items: {
            where: { serviceId: { not: null } },
            orderBy: { sortOrder: "asc" },
          },
        },
      });

      if (!proposal) {
        return {
          status: "SKIPPED",
          summary: "Skipped: proposal not found.",
          actionsPerformed,
        };
      }

      if (proposal.status !== "ACCEPTED") {
        return {
          status: "SKIPPED",
          summary: `Skipped: proposal status is ${proposal.status}, not ACCEPTED.`,
          actionsPerformed,
        };
      }

      const resolved = await db.$transaction(async (tx) => {
        let clientId = proposal.clientId ?? proposal.lead?.convertedClient?.id ?? null;
        let clientCode = proposal.client?.clientCode ?? proposal.lead?.convertedClient?.clientCode ?? null;
        let clientCompany = proposal.client?.companyName ?? null;
        let managerId = proposal.client?.accountManagerId ?? proposal.lead?.assignedToId ?? null;
        let managerUserId =
          proposal.client?.accountManager?.userId ??
          proposal.lead?.assignedTo?.userId ??
          null;

        if (!clientId && proposal.lead) {
          // Also check if a client with this exact email already exists cleanly
          const emailMatch = await tx.client.findFirst({
            where: {
              email: { equals: proposal.lead.email, mode: "insensitive" },
              archivedAt: null,
            },
            select: {
              id: true,
              clientCode: true,
              companyName: true,
              accountManagerId: true,
              accountManager: { select: { userId: true } },
            },
          });

          if (emailMatch) {
            clientId = emailMatch.id;
            clientCode = emailMatch.clientCode;
            clientCompany = emailMatch.companyName;
            managerId = emailMatch.accountManagerId ?? managerId;
            managerUserId = emailMatch.accountManager?.userId ?? managerUserId;
            actionsPerformed.push(`Linked existing client ${clientCode}`);

            await tx.lead.update({
              where: { id: proposal.lead.id },
              data: {
                status: "WON",
                lostReason: null,
                convertedAt: new Date(),
              },
            });
            actionsPerformed.push(`Marked lead ${proposal.lead.leadCode} as WON`);
          } else {
            const { client: createdClient, created } =
              await createClientFromLeadTx(tx, {
                lead: proposal.lead,
                accountManagerId: managerId,
                accountManagerUserId: managerUserId,
                actor: event.actor,
                ipAddress: event.ipAddress,
              });
            clientId = createdClient.id;
            clientCode = createdClient.clientCode;
            clientCompany = createdClient.companyName;
            actionsPerformed.push(
              created
                ? `Auto-created client ${clientCode} and marked lead WON`
                : `Linked converted client ${clientCode}`
            );
          }
        } else if (proposal.lead && clientId) {
          await tx.lead.update({
            where: { id: proposal.lead.id },
            data: {
              status: "WON",
              lostReason: null,
              convertedAt: new Date(),
            },
          });
          actionsPerformed.push(`Marked lead ${proposal.lead.leadCode} as WON`);
        }

        if (!clientId) {
          return null;
        }

        if (proposal.clientId !== clientId) {
          await tx.proposal.update({
            where: { id: proposal.id },
            data: { clientId },
          });
          actionsPerformed.push(`Linked proposal ${proposal.proposalNumber} to client`);
        }

        // Provision client service records from accepted proposal items if none linked yet for these services on this acceptance
        if (proposal.items.length > 0 && !proposal.contract) {
          const existingServicesCount = await tx.clientService.count({
            where: {
              clientId,
              notes: { contains: proposal.proposalNumber },
            },
          });

          if (existingServicesCount === 0) {
            let provisioned = 0;
            for (const item of proposal.items) {
              if (!item.serviceId) continue;
              const gross = Number(item.unitPrice) * item.quantity;
              await tx.clientService.create({
                data: {
                  clientId,
                  serviceId: item.serviceId,
                  packageId: item.packageId ?? null,
                  customName: item.title,
                  negotiatedPrice: gross,
                  discountAmount: Number(item.discount),
                  additionalCharge: 0,
                  billingType: item.billingType,
                  billingFrequency: item.billingFrequency,
                  deliverablesSnapshot:
                    (item.deliverablesSnapshot as Prisma.InputJsonValue | null) ??
                    undefined,
                  startDate: new Date(),
                  status: "ACTIVE",
                  notes: `Provisioned from accepted proposal ${proposal.proposalNumber}`,
                },
              });
              provisioned += 1;
            }
            if (provisioned > 0) {
              actionsPerformed.push(
                `Provisioned ${provisioned} service(s) with historical proposal pricing`
              );
            }
          }
        }

        const onboardingRes = await ensureClientOnboardingTx(tx, {
          clientId,
          proposalId: proposal.id,
          defaultAssigneeId: managerId,
        });
        actionsPerformed.push(
          onboardingRes.created
            ? "Generated 10-step client onboarding checklist"
            : "Linked proposal to existing onboarding checklist"
        );

        const notifyIds: string[] = [];
        if (managerUserId && managerUserId !== event.actor.user.id) {
          notifyIds.push(managerUserId);
        }
        const owners = await tx.user.findMany({
          where: {
            isActive: true,
            archivedAt: null,
            role: { slug: { in: ["owner", "admin"] } },
          },
          select: { id: true },
        });
        for (const u of owners) {
          if (u.id !== event.actor.user.id) notifyIds.push(u.id);
        }

        await dispatchFilteredNotifications(tx, {
          recipientUserIds: notifyIds,
          category: "onboarding",
          title: `Proposal Accepted: ${clientCompany ?? clientCode ?? proposal.proposalNumber}`,
          message: `${proposal.proposalNumber} accepted. Client onboarding is ready to complete.`,
          type: "ACTION_REQUIRED",
          priority: "HIGH",
          entityType: "Client",
          entityId: clientId,
          actionUrl: `/admin/clients/${clientId}`,
        });

        await recordAuditLog(
          {
            actorUserId: event.actor.user.id,
            action: "proposal.accepted_workflow",
            entityType: "Proposal",
            entityId: proposal.id,
            summary: `Automated conversion & onboarding started from accepted proposal ${proposal.proposalNumber}`,
            metadata: {
              clientId,
              clientCode,
              onboardingId: onboardingRes.id,
              actionsPerformed,
            },
            ipAddress: event.ipAddress,
          },
          tx
        );

        return { clientId, clientCode, onboardingId: onboardingRes.id };
      }, INTERACTIVE_TX_OPTIONS);

      if (!resolved) {
        return {
          status: "FAILED",
          summary: "Cannot create client: proposal has neither a linked Lead nor a linked Client.",
          actionsPerformed,
          errorMessage: "Missing Lead or Client reference on accepted proposal.",
        };
      }

      return {
        status: "SUCCEEDED",
        summary: actionsPerformed.join("; "),
        actionsPerformed,
        resultData: resolved,
      };
    }

    case "client_created_onboarding": {
      const client = await db.client.findUnique({
        where: { id: event.entityId },
        select: {
          id: true,
          clientCode: true,
          companyName: true,
          accountManagerId: true,
          accountManager: { select: { userId: true } },
        },
      });
      if (!client) {
        return {
          status: "SKIPPED",
          summary: "Skipped: client not found.",
          actionsPerformed,
        };
      }

      const onboarding = await db.$transaction(async (tx) => {
        const res = await ensureClientOnboardingTx(tx, {
          clientId: client.id,
          defaultAssigneeId: client.accountManagerId,
        });
        if (res.created && client.accountManager?.userId) {
          await dispatchFilteredNotifications(tx, {
            recipientUserIds: [client.accountManager.userId],
            category: "onboarding",
            title: `Onboarding Checklist Ready: ${client.companyName}`,
            message: `Complete the onboarding checklist for ${client.clientCode} to trigger delivery kickoff.`,
            type: "ACTION_REQUIRED",
            entityType: "Client",
            entityId: client.id,
          });
        }
        return res;
      }, INTERACTIVE_TX_OPTIONS);

      actionsPerformed.push(
        onboarding.created
          ? `Created onboarding checklist for ${client.clientCode}`
          : `Onboarding checklist already present for ${client.clientCode}`
      );

      return {
        status: onboarding.created ? "SUCCEEDED" : "SKIPPED",
        summary: actionsPerformed[0]!,
        actionsPerformed,
        resultData: { onboardingId: onboarding.id },
      };
    }

    case "onboarding_completed_create_project": {
      const onboardingId =
        typeof p.onboardingId === "string" ? p.onboardingId : undefined;
      const clientId =
        typeof p.clientId === "string" ? p.clientId : event.entityId;

      const projectResult = await createAutomatedProjectForClient({
        clientId,
        onboardingId,
        actorUserId: event.actor.user.id,
        ipAddress: event.ipAddress,
      });

      if (!projectResult.created) {
        return {
          status: "SKIPPED",
          summary:
            projectResult.skippedReason ??
            "Skipped automatic project creation.",
          actionsPerformed,
          resultData: {
            blockedByContract: Boolean(projectResult.blockedByContract),
            projectId: projectResult.projectId,
          },
        };
      }

      actionsPerformed.push(
        `Created project ${projectResult.projectCode}`,
        `Generated ${projectResult.milestonesCreated} milestone(s) and ${projectResult.tasksCreated} task(s)`
      );

      return {
        status: "SUCCEEDED",
        summary: `Auto-created project ${projectResult.projectCode} with ${projectResult.milestonesCreated} milestones and ${projectResult.tasksCreated} tasks.`,
        actionsPerformed,
        resultData: {
          projectId: projectResult.projectId,
          projectCode: projectResult.projectCode,
        },
      };
    }

    case "contract_signed_project_check": {
      const contract = await db.contract.findUnique({
        where: { id: event.entityId },
        select: {
          id: true,
          contractNumber: true,
          clientId: true,
          proposalId: true,
          status: true,
          signedAt: true,
        },
      });
      if (!contract) {
        return {
          status: "SKIPPED",
          summary: "Skipped: contract not found.",
          actionsPerformed,
        };
      }

      if (!contract.signedAt && contract.status !== "ACTIVE") {
        return {
          status: "SKIPPED",
          summary: "Skipped: contract is not signed/active yet.",
          actionsPerformed,
        };
      }

      const projectResult = await createAutomatedProjectForClient({
        clientId: contract.clientId,
        contractId: contract.id,
        proposalId: contract.proposalId,
        actorUserId: event.actor.user.id,
        ipAddress: event.ipAddress,
      });

      if (!projectResult.created) {
        return {
          status: "SKIPPED",
          summary:
            projectResult.skippedReason ??
            "Contract signed; project will auto-create once onboarding completes.",
          actionsPerformed,
        };
      }

      actionsPerformed.push(
        `Contract ${contract.contractNumber} triggered project ${projectResult.projectCode}`,
        `Generated ${projectResult.milestonesCreated} milestone(s) and ${projectResult.tasksCreated} task(s)`
      );

      return {
        status: "SUCCEEDED",
        summary: actionsPerformed.join("; "),
        actionsPerformed,
        resultData: {
          projectId: projectResult.projectId,
          projectCode: projectResult.projectCode,
        },
      };
    }

    case "project_created_apply_templates": {
      const project = await db.project.findUnique({
        where: { id: event.entityId },
        select: {
          id: true,
          projectCode: true,
          serviceId: true,
          managerId: true,
          startDate: true,
          client: {
            select: {
              clientServices: {
                where: { status: "ACTIVE" },
                select: { serviceId: true },
              },
            },
          },
        },
      });
      if (!project) {
        return {
          status: "SKIPPED",
          summary: "Skipped: project not found.",
          actionsPerformed,
        };
      }

      const serviceIds = Array.from(
        new Set([
          ...(project.serviceId ? [project.serviceId] : []),
          ...(project.serviceId
            ? []
            : project.client.clientServices.map((cs) => cs.serviceId)),
        ])
      );

      const tplResult = await db.$transaction(
        async (tx) =>
          applyServiceTemplatesToProjectTx(tx, {
            projectId: project.id,
            serviceIds,
            managerId: project.managerId,
            actorUserId: event.actor.user.id,
            startDate: project.startDate,
            skipIfMilestonesExist: true,
          }),
        INTERACTIVE_TX_OPTIONS
      );

      if (tplResult.skipped) {
        return {
          status: "SKIPPED",
          summary:
            "Skipped: project already has milestones or no service template matched.",
          actionsPerformed,
        };
      }

      actionsPerformed.push(
        `Applied templates for ${tplResult.serviceNames.join(", ")}`,
        `Created ${tplResult.milestonesCreated} milestones & ${tplResult.tasksCreated} tasks`
      );

      return {
        status: "SUCCEEDED",
        summary: actionsPerformed.join("; "),
        actionsPerformed,
      };
    }

    case "task_submitted_review_notify":
    case "task_approved_sync_progress":
    case "task_changes_requested_notify":
    case "payment_received_sync_notify": {
      const summary =
        typeof p.summary === "string"
          ? p.summary
          : `Processed ${rule.triggerEvent} for ${event.entityType} ${event.entityId}.`;
      const performed = Array.isArray(p.actionsPerformed)
        ? (p.actionsPerformed as string[])
        : [summary];
      return {
        status: "SUCCEEDED",
        summary,
        actionsPerformed: performed,
      };
    }

    default:
      return {
        status: "SKIPPED",
        summary: `No runtime handler registered for rule '${rule.key}'.`,
        actionsPerformed,
      };
  }
}

/**
 * Persists an idempotent WorkflowEvent outbox record, evaluates all matching
 * WorkflowRule definitions, runs handlers safely, and records WorkflowExecution logs.
 */
export async function emitAndDispatchWorkflowEvent(
  input: EmitWorkflowEventInput
): Promise<DispatchWorkflowResult> {
  await ensureWorkflowDefaultsSeeded();

  const existingEvent = await db.workflowEvent.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    select: { id: true, status: true, updatedAt: true },
  });

  if (existingEvent?.status === "PROCESSED") {
    return {
      eventId: existingEvent.id,
      deduplicated: true,
      executions: [],
    };
  }

  const payload = input.payload ?? {};
  const actor = await resolveActorContext(input.actor, input.actorUserId);
  const staleLeaseCutoff = new Date(Date.now() - 5 * 60_000);

  let eventId: string;
  if (!existingEvent) {
    try {
      const createdEvent = await db.workflowEvent.create({
        data: {
          eventKey: input.eventKey,
          idempotencyKey: input.idempotencyKey,
          entityType: input.entityType,
          entityId: input.entityId,
          payload: payload as Prisma.InputJsonValue,
          actorUserId: input.actor?.user.id ?? input.actorUserId ?? null,
          status: "PROCESSING",
          attempts: 1,
        },
        select: { id: true },
      });
      eventId = createdEvent.id;
    } catch {
      // Another worker concurrently inserted the same idempotencyKey.
      const raced = await db.workflowEvent.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true },
      });
      return {
        eventId: raced?.id ?? "",
        deduplicated: true,
        executions: [],
      };
    }
  } else {
    const claimed = await db.workflowEvent.updateMany({
      where: {
        id: existingEvent.id,
        OR: [
          { status: { in: ["PENDING", "FAILED"] } },
          { status: "PROCESSING", updatedAt: { lt: staleLeaseCutoff } },
        ],
      },
      data: {
        status: "PROCESSING",
        attempts: { increment: 1 },
        lastError: null,
      },
    });
    if (claimed.count === 0) {
      return {
        eventId: existingEvent.id,
        deduplicated: true,
        executions: [],
      };
    }
    eventId = existingEvent.id;
  }

  const eventRow = { id: eventId };

  const matchingRules = await db.workflowRule.findMany({
    where: { triggerEvent: input.eventKey },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      key: true,
      name: true,
      triggerEvent: true,
      isEnabled: true,
      conditions: true,
      actions: true,
    },
  });

  const executions: WorkflowExecutionOutcome[] = [];
  let hasFailures = false;
  let lastError: string | null = null;

  for (const rule of matchingRules) {
    if (!rule.isEnabled) {
      const outcome: WorkflowExecutionOutcome = {
        ruleKey: rule.key,
        status: "SKIPPED",
        summary: `Skipped '${rule.name}': workflow is disabled.`,
        actionsPerformed: [],
      };
      executions.push(outcome);
      await db.workflowExecution.create({
        data: {
          workflowRuleId: rule.id,
          workflowEventId: eventRow.id,
          triggerEvent: input.eventKey,
          entityType: input.entityType,
          entityId: input.entityId,
          status: "SKIPPED",
          summary: outcome.summary,
          actionsPerformed: [],
        },
      });
      continue;
    }

    try {
      const result = await runSingleRuleHandler(rule, {
        entityType: input.entityType,
        entityId: input.entityId,
        payload,
        actor,
        ipAddress: input.ipAddress,
      });

      const outcome: WorkflowExecutionOutcome = {
        ruleKey: rule.key,
        ...result,
      };
      executions.push(outcome);

      if (result.status === "FAILED") {
        hasFailures = true;
        lastError = result.errorMessage ?? result.summary;
      }

      await db.workflowExecution.create({
        data: {
          workflowRuleId: rule.id,
          workflowEventId: eventRow.id,
          triggerEvent: input.eventKey,
          entityType: input.entityType,
          entityId: input.entityId,
          status: result.status,
          summary: result.summary,
          actionsPerformed: result.actionsPerformed as Prisma.InputJsonValue,
          errorMessage: result.errorMessage ?? null,
        },
      });
    } catch (error) {
      hasFailures = true;
      const msg =
        error instanceof Error ? error.message : "Unexpected workflow failure";
      lastError = msg;

      const outcome: WorkflowExecutionOutcome = {
        ruleKey: rule.key,
        status: "FAILED",
        summary: `Workflow '${rule.name}' failed: ${msg}`,
        actionsPerformed: [],
        errorMessage: msg,
      };
      executions.push(outcome);

      await db.workflowExecution.create({
        data: {
          workflowRuleId: rule.id,
          workflowEventId: eventRow.id,
          triggerEvent: input.eventKey,
          entityType: input.entityType,
          entityId: input.entityId,
          status: "FAILED",
          summary: outcome.summary,
          actionsPerformed: [],
          errorMessage: msg,
        },
      });

      // Notify admins/owners about failed workflow without blocking event status update.
      try {
        const admins = await db.user.findMany({
          where: {
            isActive: true,
            archivedAt: null,
            role: { slug: { in: ["owner", "admin"] } },
          },
          select: { id: true },
        });
        await dispatchFilteredNotifications(db, {
          recipientUserIds: admins.map((a) => a.id),
          category: "automations",
          title: `Workflow Failed: ${rule.name}`,
          message: `${input.entityType} (${input.entityId}): ${msg}`,
          type: "WARNING",
          priority: "HIGH",
          entityType: "WorkflowExecution",
          entityId: eventRow.id,
          actionUrl: "/admin/automations",
        });
      } catch (notifyErr) {
        console.error("Failed to dispatch workflow failure alert:", notifyErr);
      }
    }
  }

  await db.workflowEvent.update({
    where: { id: eventRow.id },
    data: {
      status: hasFailures ? "FAILED" : "PROCESSED",
      lastError,
      processedAt: hasFailures ? null : new Date(),
    },
  });

  return {
    eventId: eventRow.id,
    deduplicated: false,
    executions,
  };
}

/**
 * Safely retries a failed or skipped WorkflowExecution using its stored rule & event payload.
 */
export async function retryWorkflowExecution(
  executionId: string,
  actor: InternalSessionContext,
  ipAddress?: string
): Promise<WorkflowExecutionOutcome> {
  const execution = await db.workflowExecution.findUnique({
    where: { id: executionId },
    include: {
      workflowRule: true,
      workflowEvent: true,
    },
  });

  if (!execution) {
    throw new Error("Workflow execution record not found.");
  }
  if (execution.status === "SUCCEEDED") {
    throw new Error("Cannot retry a workflow execution that already succeeded.");
  }
  if (!execution.workflowRule.isEnabled) {
    throw new Error(
      `Cannot retry '${execution.workflowRule.name}' while the workflow rule is disabled.`
    );
  }

  const payload =
    execution.workflowEvent?.payload &&
    typeof execution.workflowEvent.payload === "object"
      ? (execution.workflowEvent.payload as Record<string, unknown>)
      : {};

  try {
    const result = await runSingleRuleHandler(execution.workflowRule, {
      entityType: execution.entityType,
      entityId: execution.entityId,
      payload,
      actor,
      ipAddress,
    });

    await db.workflowExecution.create({
      data: {
        workflowRuleId: execution.workflowRuleId,
        workflowEventId: execution.workflowEventId,
        triggerEvent: execution.triggerEvent,
        entityType: execution.entityType,
        entityId: execution.entityId,
        status: result.status,
        summary: `Retry: ${result.summary}`,
        actionsPerformed: result.actionsPerformed as Prisma.InputJsonValue,
        errorMessage: result.errorMessage ?? null,
        retriedFromId: execution.id,
      },
    });

    if (execution.workflowEventId && result.status !== "FAILED") {
      // Only mark the parent event PROCESSED when no other rule on this event remains FAILED.
      const siblingExecutions = await db.workflowExecution.findMany({
        where: { workflowEventId: execution.workflowEventId },
        orderBy: { executedAt: "desc" },
        select: { workflowRuleId: true, status: true },
      });
      const latestByRule = new Map<string, string>();
      for (const ex of siblingExecutions) {
        if (!latestByRule.has(ex.workflowRuleId)) {
          latestByRule.set(ex.workflowRuleId, ex.status);
        }
      }
      const stillHasFailure = Array.from(latestByRule.values()).some(
        (s) => s === "FAILED"
      );
      if (!stillHasFailure) {
        await db.workflowEvent.update({
          where: { id: execution.workflowEventId },
          data: { status: "PROCESSED", lastError: null, processedAt: new Date() },
        });
      }
    }

    await recordAuditLog({
      actorUserId: actor.user.id,
      action: "workflow.retried",
      entityType: "WorkflowExecution",
      entityId: execution.id,
      summary: `Retried workflow '${execution.workflowRule.name}' (${result.status})`,
      ipAddress,
    });

    return {
      ruleKey: execution.workflowRule.key,
      ...result,
    };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Retry failed unexpectedly.";
    await db.workflowExecution.create({
      data: {
        workflowRuleId: execution.workflowRuleId,
        workflowEventId: execution.workflowEventId,
        triggerEvent: execution.triggerEvent,
        entityType: execution.entityType,
        entityId: execution.entityId,
        status: "FAILED",
        summary: `Retry failed: ${msg}`,
        actionsPerformed: [],
        errorMessage: msg,
        retriedFromId: execution.id,
      },
    });
    if (execution.workflowEventId) {
      await db.workflowEvent.update({
        where: { id: execution.workflowEventId },
        data: { status: "FAILED", lastError: msg },
      });
    }
    throw error;
  }
}
