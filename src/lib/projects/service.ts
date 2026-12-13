import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { getProjectActivityTimeline, type ActivityTimelineEntry } from "@/lib/activity/service";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import { syncMilestoneAndProjectProgressTx } from "@/lib/projects/automation";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";
import {
  listTimeEntries,
  type TimeEntryRecord,
} from "@/lib/time-entries/service";
import {
  PROJECT_STATUS_VALUES,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type MilestoneStatusValue,
  type ProjectMemberInput,
  type ProjectPriorityValue,
  type ProjectStatusValue,
  type ProjectsQueryInput,
  type UpdateMilestoneInput,
  type UpdateProjectInput,
} from "@/lib/projects/schema";

export class ProjectServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ProjectServiceError";
    this.status = status;
  }
}

export interface ProjectSummaryRecord {
  id: string;
  projectCode: string;
  name: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  serviceId: string | null;
  serviceName: string | null;
  managerId: string | null;
  managerName: string | null;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  budget: number | null;
  status: ProjectStatusValue;
  priority: ProjectPriorityValue;
  progressPercent: number;
  archivedAt: string | null;
  counts: {
    milestones: number;
    members: number;
    tasks: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMilestoneRecord {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  completedAt: string | null;
  status: MilestoneStatusValue;
  isBillable: boolean;
  billingAmount: number | null;
  invoicesCount: number;
  sortOrder: number;
}

export interface ProjectMemberRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  departmentName: string;
  roleInProject: string | null;
  assignedAt: string;
}

export interface ProjectTaskSummary {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  milestoneId: string | null;
  milestoneTitle: string | null;
  assigneeName: string | null;
  reviewerName: string | null;
  reviewFeedback: string | null;
}

export interface ProjectDetailRecord extends ProjectSummaryRecord {
  description: string | null;
  agreedDeliverables: string[];
  timelineLabel: string | null;
  clientServiceId: string | null;
  clientServiceName: string | null;
  proposal: {
    id: string;
    proposalNumber: string;
    title: string;
  } | null;
  contract: {
    id: string;
    contractNumber: string;
    title: string;
    status: string;
  } | null;
  canSeeBudget: boolean;
  canCreateInvoice: boolean;
  totalLoggedMinutes: number;
  billableMinutes: number;
  timeEntries: TimeEntryRecord[];
  milestones: ProjectMilestoneRecord[];
  members: ProjectMemberRecord[];
  tasks: ProjectTaskSummary[];
  documents: Array<{
    id: string;
    title: string;
    fileName: string;
    fileUrl: string;
    category: string;
    createdAt: string;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    status: string;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    dueDate: string;
  }>;
  expenses: Array<{
    id: string;
    title: string;
    amount: number;
    expenseDate: string;
    vendorName: string | null;
  }>;
  activityTimeline: ActivityTimelineEntry[];
}

export interface ProjectCatalogData {
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
    clientServices: Array<{
      id: string;
      serviceId: string;
      label: string;
    }>;
  }>;
  services: Array<{
    id: string;
    name: string;
    category: string;
  }>;
  employees: Array<{
    id: string;
    fullName: string;
    designation: string;
  }>;
}

export interface ListProjectsResult {
  items: ProjectSummaryRecord[];
  total: number;
  statusCounts: Record<ProjectStatusValue, number>;
  canSeeBudget: boolean;
}

const PROJECT_SUMMARY_SELECT = {
  id: true,
  projectCode: true,
  name: true,
  clientId: true,
  serviceId: true,
  managerId: true,
  startDate: true,
  dueDate: true,
  completedAt: true,
  budget: true,
  status: true,
  priority: true,
  progressPercent: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  client: {
    select: {
      clientCode: true,
      companyName: true,
    },
  },
  service: {
    select: { name: true },
  },
  manager: {
    select: { fullName: true },
  },
  _count: {
    select: {
      milestones: true,
      members: true,
      tasks: true,
    },
  },
} as const;

type ProjectSummaryRow = Prisma.ProjectGetPayload<{
  select: typeof PROJECT_SUMMARY_SELECT;
}>;

function generateProjectCode(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-PRJ-${datePart}-${randomPart}`;
}

export function canViewProjectBudget(session: InternalSessionContext): boolean {
  return (
    hasPermission(session, "projects.manage") ||
    hasPermission(session, "finance.read")
  );
}

function serializeProjectSummary(
  row: ProjectSummaryRow,
  includeBudget: boolean
): ProjectSummaryRecord {
  return {
    id: row.id,
    projectCode: row.projectCode,
    name: row.name,
    clientId: row.clientId,
    clientCode: row.client.clientCode,
    clientName: row.client.companyName,
    serviceId: row.serviceId,
    serviceName: row.service?.name ?? null,
    managerId: row.managerId,
    managerName: row.manager?.fullName ?? null,
    startDate: row.startDate ? row.startDate.toISOString() : null,
    dueDate: row.dueDate ? row.dueDate.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    budget:
      includeBudget && row.budget !== null ? Number(row.budget) : null,
    status: row.status,
    priority: row.priority,
    progressPercent: row.progressPercent,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    counts: {
      milestones: row._count.milestones,
      members: row._count.members,
      tasks: row._count.tasks,
    },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function recalculateProjectProgress(
  tx: Prisma.TransactionClient,
  projectId: string,
  milestoneId?: string | null
): Promise<number> {
  const { progressPercent } = await syncMilestoneAndProjectProgressTx(
    tx,
    projectId,
    milestoneId
  );
  return progressPercent;
}

export async function listProjectCatalogs(): Promise<ProjectCatalogData> {
  const [clients, services, employees] = await Promise.all([
    db.client.findMany({
      where: { archivedAt: null },
      orderBy: { companyName: "asc" },
      take: 100,
      select: {
        id: true,
        clientCode: true,
        companyName: true,
        clientServices: {
          where: { status: { in: ["ACTIVE", "PAUSED"] } },
          select: {
            id: true,
            serviceId: true,
            customName: true,
            service: { select: { name: true } },
          },
        },
      },
    }),
    db.service.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, category: true },
    }),
    db.employee.findMany({
      where: { archivedAt: null, employmentStatus: "ACTIVE" },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, designation: true },
    }),
  ]);

  return {
    clients: clients.map((c) => ({
      id: c.id,
      clientCode: c.clientCode,
      companyName: c.companyName,
      clientServices: c.clientServices.map((cs) => ({
        id: cs.id,
        serviceId: cs.serviceId,
        label: cs.customName ?? cs.service.name,
      })),
    })),
    services,
    employees,
  };
}

function buildProjectsWhere(
  query: Partial<ProjectsQueryInput>,
  options?: { omitStatus?: boolean }
): Prisma.ProjectWhereInput {
  const where: Prisma.ProjectWhereInput = {};

  if (!query.includeArchived) {
    where.archivedAt = null;
  }
  if (!options?.omitStatus && query.status) {
    where.status = query.status;
  }
  if (query.priority) {
    where.priority = query.priority;
  }
  if (query.clientId) {
    where.clientId = query.clientId;
  }
  if (query.managerId === "unassigned") {
    where.managerId = null;
  } else if (query.managerId) {
    where.managerId = query.managerId;
  }

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { projectCode: { contains: q, mode: "insensitive" } },
      { name: { contains: q, mode: "insensitive" } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
    ];
  }

  return where;
}

export async function listProjects(
  query: Partial<ProjectsQueryInput> = {},
  session: InternalSessionContext
): Promise<ListProjectsResult> {
  const canSeeBudget = canViewProjectBudget(session);
  const where = buildProjectsWhere(query);
  const countsWhere = buildProjectsWhere(query, { omitStatus: true });

  const [rows, groupedCounts] = await Promise.all([
    db.project.findMany({
      where,
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      select: PROJECT_SUMMARY_SELECT,
    }),
    db.project.groupBy({
      by: ["status"],
      where: countsWhere,
      _count: { _all: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(
    PROJECT_STATUS_VALUES.map((st) => [st, 0])
  ) as Record<ProjectStatusValue, number>;

  for (const entry of groupedCounts) {
    statusCounts[entry.status] = entry._count._all;
  }

  return {
    items: rows.map((row) => serializeProjectSummary(row, canSeeBudget)),
    total: rows.length,
    statusCounts,
    canSeeBudget,
  };
}

export async function getProjectDetail(
  id: string,
  session: InternalSessionContext
): Promise<ProjectDetailRecord | null> {
  const canSeeBudget = canViewProjectBudget(session);
  const canFinance = hasPermission(session, "finance.read");
  const canCreateInvoice = hasPermission(session, "finance.create");

  const [row, timeData, documents, invoices, expenses] = await Promise.all([
    db.project.findUnique({
      where: { id },
      select: {
        ...PROJECT_SUMMARY_SELECT,
        description: true,
        agreedDeliverables: true,
        timelineLabel: true,
        clientServiceId: true,
        clientService: {
          select: {
            customName: true,
            service: { select: { name: true } },
          },
        },
        proposal: {
          select: { id: true, proposalNumber: true, title: true },
        },
        contract: {
          select: { id: true, contractNumber: true, title: true, status: true },
        },
        milestones: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            projectId: true,
            title: true,
            description: true,
            dueDate: true,
            completedAt: true,
            status: true,
            isBillable: true,
            billingAmount: true,
            sortOrder: true,
            _count: { select: { invoices: true } },
          },
        },
        members: {
          orderBy: { assignedAt: "asc" },
          select: {
            id: true,
            employeeId: true,
            roleInProject: true,
            assignedAt: true,
            employee: {
              select: {
                employeeCode: true,
                fullName: true,
                designation: true,
                department: { select: { name: true } },
              },
            },
          },
        },
        tasks: {
          where: { archivedAt: null },
          orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          take: 80,
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            milestoneId: true,
            reviewFeedback: true,
            milestone: { select: { title: true } },
            assignee: { select: { fullName: true } },
            reviewer: { select: { fullName: true } },
          },
        },
      },
    }),
    listTimeEntries({ projectId: id }),
    db.document.findMany({
      where: { projectId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        title: true,
        fileName: true,
        fileUrl: true,
        category: true,
        createdAt: true,
      },
    }),
    canFinance || canSeeBudget
      ? db.invoice.findMany({
          where: { projectId: id, archivedAt: null },
          orderBy: { invoiceDate: "desc" },
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            amountPaid: true,
            balanceDue: true,
            dueDate: true,
          },
        })
      : Promise.resolve([]),
    canFinance || canSeeBudget
      ? db.expense.findMany({
          where: { projectId: id },
          orderBy: { expenseDate: "desc" },
          select: {
            id: true,
            title: true,
            amount: true,
            expenseDate: true,
            vendorName: true,
          },
        })
      : Promise.resolve([]),
  ]);

  if (!row) return null;

  const activityTimeline = await getProjectActivityTimeline({
    projectId: id,
    taskIds: row.tasks.map((t) => t.id),
  });

  const agreedDeliverables = Array.isArray(row.agreedDeliverables)
    ? row.agreedDeliverables
        .map((d) => (typeof d === "string" ? d.trim() : ""))
        .filter(Boolean)
    : [];

  return {
    ...serializeProjectSummary(row, canSeeBudget),
    description: row.description,
    agreedDeliverables,
    timelineLabel: row.timelineLabel,
    clientServiceId: row.clientServiceId,
    clientServiceName: row.clientService
      ? row.clientService.customName ?? row.clientService.service.name
      : null,
    proposal: row.proposal,
    contract: row.contract,
    canSeeBudget,
    canCreateInvoice,
    totalLoggedMinutes: timeData.totalMinutes,
    billableMinutes: timeData.billableMinutes,
    timeEntries: timeData.items,
    milestones: row.milestones.map((m) => ({
      id: m.id,
      projectId: m.projectId,
      title: m.title,
      description: m.description,
      dueDate: m.dueDate ? m.dueDate.toISOString() : null,
      completedAt: m.completedAt ? m.completedAt.toISOString() : null,
      status: m.status,
      isBillable: m.isBillable,
      billingAmount: m.billingAmount !== null ? Number(m.billingAmount) : null,
      invoicesCount: m._count.invoices,
      sortOrder: m.sortOrder,
    })),
    members: row.members.map((pm) => ({
      id: pm.id,
      employeeId: pm.employeeId,
      employeeCode: pm.employee.employeeCode,
      fullName: pm.employee.fullName,
      designation: pm.employee.designation,
      departmentName: pm.employee.department.name,
      roleInProject: pm.roleInProject,
      assignedAt: pm.assignedAt.toISOString(),
    })),
    tasks: row.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      milestoneId: t.milestoneId,
      milestoneTitle: t.milestone?.title ?? null,
      assigneeName: t.assignee?.fullName ?? null,
      reviewerName: t.reviewer?.fullName ?? null,
      reviewFeedback: t.reviewFeedback,
    })),
    documents: documents.map((d) => ({
      ...d,
      createdAt: d.createdAt.toISOString(),
    })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      totalAmount: Number(inv.totalAmount),
      amountPaid: Number(inv.amountPaid),
      balanceDue: Number(inv.balanceDue),
      dueDate: inv.dueDate.toISOString(),
    })),
    expenses: expenses.map((e) => ({
      id: e.id,
      title: e.title,
      amount: Number(e.amount),
      expenseDate: e.expenseDate.toISOString(),
      vendorName: e.vendorName,
    })),
    activityTimeline,
  };
}

export async function createProject(
  input: CreateProjectInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ProjectDetailRecord> {
  const [client, service, clientService, manager] = await Promise.all([
    db.client.findUnique({
      where: { id: input.clientId },
      select: { id: true, clientCode: true, archivedAt: true },
    }),
    input.serviceId
      ? db.service.findUnique({
          where: { id: input.serviceId },
          select: { id: true },
        })
      : Promise.resolve(null),
    input.clientServiceId
      ? db.clientService.findFirst({
          where: { id: input.clientServiceId, clientId: input.clientId },
          select: { id: true, serviceId: true },
        })
      : Promise.resolve(null),
    input.managerId
      ? db.employee.findUnique({
          where: { id: input.managerId },
          select: { id: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
  ]);

  if (!client || client.archivedAt) {
    throw new ProjectServiceError("Selected client is unavailable.", 400);
  }
  if (input.serviceId && !service) {
    throw new ProjectServiceError("Selected service was not found.", 400);
  }
  if (input.clientServiceId && !clientService) {
    throw new ProjectServiceError(
      "Selected client service assignment does not belong to this client.",
      400
    );
  }
  if (input.managerId && (!manager || manager.archivedAt)) {
    throw new ProjectServiceError("Selected project manager is unavailable.", 400);
  }

  const uniqueMemberIds = Array.from(new Set(input.memberIds ?? []));
  const validMembers =
    uniqueMemberIds.length > 0
      ? await db.employee.findMany({
          where: { id: { in: uniqueMemberIds }, archivedAt: null },
          select: { id: true, userId: true },
        })
      : [];

  const projectCode = generateProjectCode();
  const canSeeBudget = canViewProjectBudget(actor);

  const created = await db.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        projectCode,
        name: input.name,
        description: input.description ?? null,
        clientId: client.id,
        serviceId: service?.id ?? clientService?.serviceId ?? null,
        clientServiceId: clientService?.id ?? null,
        proposalId: input.proposalId ?? null,
        contractId: input.contractId ?? null,
        managerId: manager?.id ?? null,
        startDate: input.startDate ? new Date(input.startDate) : null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        budget:
          canSeeBudget && input.budget !== undefined ? input.budget : null,
        status: input.status,
        priority: input.priority,
        progressPercent:
          input.status === "COMPLETED" ? 100 : input.progressPercent,
        completedAt: input.status === "COMPLETED" ? new Date() : null,
        members:
          validMembers.length > 0
            ? {
                create: validMembers.map((m) => ({
                  employeeId: m.id,
                })),
              }
            : undefined,
      },
      select: { id: true },
    });

    const recipientUserIds = new Set<string>();
    if (manager?.userId && manager.userId !== actor.user.id) {
      recipientUserIds.add(manager.userId);
    }
    for (const m of validMembers) {
      if (m.userId && m.userId !== actor.user.id) {
        recipientUserIds.add(m.userId);
      }
    }

    if (recipientUserIds.size > 0) {
      await tx.notification.createMany({
        data: Array.from(recipientUserIds).map((userId) => ({
          recipientUserId: userId,
          title: `Project Assigned: ${input.name}`,
          message: `${projectCode} (${client.clientCode}) has been assigned to you.`,
          type: "ACTION_REQUIRED",
          entityType: "Project",
          entityId: project.id,
        })),
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "project.created",
        entityType: "Project",
        entityId: project.id,
        summary: `Created project ${projectCode} (${input.name})`,
        metadata: {
          projectCode,
          clientId: client.id,
          status: input.status,
          priority: input.priority,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return project;
  }, INTERACTIVE_TX_OPTIONS);

  if (
    input.applyServiceTemplate !== false &&
    (service?.id || clientService?.serviceId)
  ) {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "project.created",
        idempotencyKey: `project.created:${created.id}`,
        entityType: "Project",
        entityId: created.id,
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("project.created workflow error:", err);
    }
  }

  const detail = await getProjectDetail(created.id, actor);
  if (!detail) {
    throw new ProjectServiceError("Unable to load created project.", 500);
  }
  return detail;
}

export async function updateProject(
  id: string,
  input: UpdateProjectInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ProjectDetailRecord> {
  const existing = await db.project.findUnique({
    where: { id },
    select: {
      id: true,
      projectCode: true,
      clientId: true,
      status: true,
      completedAt: true,
      managerId: true,
      _count: { select: { milestones: true, tasks: true } },
    },
  });

  if (!existing) {
    throw new ProjectServiceError("Project not found.", 404);
  }

  if (input.action === "archive" || input.action === "restore") {
    const isArchive = input.action === "archive";
    await db.$transaction(async (tx) => {
      await tx.project.update({
        where: { id },
        data: { archivedAt: isArchive ? new Date() : null },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: isArchive ? "project.archived" : "project.restored",
          entityType: "Project",
          entityId: id,
          summary: `${isArchive ? "Archived" : "Restored"} project ${existing.projectCode}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });

    const detail = await getProjectDetail(id, actor);
    if (!detail) {
      throw new ProjectServiceError("Unable to load project.", 500);
    }
    return detail;
  }

  const manager =
    input.managerId !== undefined && input.managerId !== null
      ? await db.employee.findUnique({
          where: { id: input.managerId },
          select: { id: true, userId: true, archivedAt: true },
        })
      : null;

  if (input.managerId && (!manager || manager.archivedAt)) {
    throw new ProjectServiceError("Selected manager is unavailable.", 400);
  }

  const canSeeBudget = canViewProjectBudget(actor);
  const data: Prisma.ProjectUncheckedUpdateInput = {};

  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.serviceId !== undefined) data.serviceId = input.serviceId;
  if (input.clientServiceId !== undefined)
    data.clientServiceId = input.clientServiceId;
  if (input.managerId !== undefined) data.managerId = input.managerId;
  if (input.startDate !== undefined)
    data.startDate = input.startDate ? new Date(input.startDate) : null;
  if (input.dueDate !== undefined)
    data.dueDate = input.dueDate ? new Date(input.dueDate) : null;
  if (canSeeBudget && input.budget !== undefined) data.budget = input.budget;
  if (input.priority !== undefined) data.priority = input.priority;
  const hasRealWorkRecords =
    existing._count.milestones > 0 || existing._count.tasks > 0;
  if (input.progressPercent !== undefined && !hasRealWorkRecords) {
    data.progressPercent = input.progressPercent;
  }

  const statusChanged =
    input.status !== undefined && input.status !== existing.status;

  if (input.status !== undefined) {
    data.status = input.status;
    if (input.status === "COMPLETED") {
      data.completedAt = existing.completedAt ?? new Date();
      if (input.progressPercent === undefined) {
        data.progressPercent = 100;
      }
    } else if (existing.completedAt) {
      data.completedAt = null;
    }
  }

  await db.$transaction(async (tx) => {
    const updated = await tx.project.update({
      where: { id },
      data,
      select: { id: true, name: true, status: true },
    });

    if (
      input.managerId !== undefined &&
      input.managerId !== existing.managerId &&
      manager?.userId &&
      manager.userId !== actor.user.id
    ) {
      await tx.notification.create({
        data: {
          recipientUserId: manager.userId,
          title: `Project Manager Assigned: ${updated.name}`,
          message: `${existing.projectCode} is now under your management.`,
          type: "ACTION_REQUIRED",
          entityType: "Project",
          entityId: id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: statusChanged ? "project.status_updated" : "project.updated",
        entityType: "Project",
        entityId: id,
        summary: statusChanged
          ? `Moved project ${existing.projectCode} to ${updated.status}`
          : `Updated project ${existing.projectCode}`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });

  const detail = await getProjectDetail(id, actor);
  if (!detail) {
    throw new ProjectServiceError("Unable to load updated project.", 500);
  }
  return detail;
}

export async function createMilestone(
  projectId: string,
  input: CreateMilestoneInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ProjectDetailRecord> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { id: true, projectCode: true },
  });
  if (!project) {
    throw new ProjectServiceError("Project not found.", 404);
  }

  await db.$transaction(async (tx) => {
    const currentCount = await tx.projectMilestone.count({
      where: { projectId },
    });

    await tx.projectMilestone.create({
      data: {
        projectId,
        title: input.title,
        description: input.description ?? null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        status: input.status,
        isBillable: input.isBillable ?? false,
        billingAmount:
          input.billingAmount !== undefined ? input.billingAmount : null,
        completedAt: input.status === "COMPLETED" ? new Date() : null,
        sortOrder: currentCount,
      },
    });

    await recalculateProjectProgress(tx, projectId);

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "project.milestone_added",
        entityType: "Project",
        entityId: projectId,
        summary: `Added milestone '${input.title}' to ${project.projectCode}`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });

  const detail = await getProjectDetail(projectId, actor);
  if (!detail) {
    throw new ProjectServiceError("Unable to load project.", 500);
  }
  return detail;
}

export async function updateMilestone(
  projectId: string,
  milestoneId: string,
  input: UpdateMilestoneInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ProjectDetailRecord> {
  const milestone = await db.projectMilestone.findFirst({
    where: { id: milestoneId, projectId },
    select: {
      id: true,
      title: true,
      completedAt: true,
      project: { select: { projectCode: true } },
    },
  });
  if (!milestone) {
    throw new ProjectServiceError("Milestone not found.", 404);
  }

  await db.$transaction(async (tx) => {
    if (input.action === "delete") {
      await tx.projectMilestone.delete({ where: { id: milestoneId } });
      await recalculateProjectProgress(tx, projectId);
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "project.milestone_deleted",
          entityType: "Project",
          entityId: projectId,
          summary: `Removed milestone '${milestone.title}' from ${milestone.project.projectCode}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
      return;
    }

    const data: Prisma.ProjectMilestoneUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.dueDate !== undefined)
      data.dueDate = input.dueDate ? new Date(input.dueDate) : null;
    if (input.isBillable !== undefined) data.isBillable = input.isBillable;
    if (input.billingAmount !== undefined)
      data.billingAmount = input.billingAmount;
    if (input.status !== undefined) {
      data.status = input.status;
      data.completedAt =
        input.status === "COMPLETED" ? (milestone.completedAt ?? new Date()) : null;
    }

    await tx.projectMilestone.update({
      where: { id: milestoneId },
      data,
    });
    await recalculateProjectProgress(tx, projectId);

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "project.milestone_updated",
        entityType: "Project",
        entityId: projectId,
        summary: `Updated milestone '${input.title ?? milestone.title}' on ${milestone.project.projectCode}`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });

  const detail = await getProjectDetail(projectId, actor);
  if (!detail) {
    throw new ProjectServiceError("Unable to load project.", 500);
  }
  return detail;
}

export async function manageProjectMember(
  projectId: string,
  input: ProjectMemberInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ProjectDetailRecord> {
  const [project, employee] = await Promise.all([
    db.project.findUnique({
      where: { id: projectId },
      select: { id: true, projectCode: true, name: true },
    }),
    db.employee.findUnique({
      where: { id: input.employeeId },
      select: { id: true, fullName: true, userId: true, archivedAt: true },
    }),
  ]);

  if (!project) {
    throw new ProjectServiceError("Project not found.", 404);
  }
  if (!employee || (input.action === "add" && employee.archivedAt)) {
    throw new ProjectServiceError("Selected team member is unavailable.", 400);
  }

  await db.$transaction(async (tx) => {
    if (input.action === "remove") {
      await tx.projectMember.deleteMany({
        where: { projectId, employeeId: employee.id },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "project.member_removed",
          entityType: "Project",
          entityId: projectId,
          summary: `Removed ${employee.fullName} from ${project.projectCode}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
      return;
    }

    await tx.projectMember.upsert({
      where: {
        projectId_employeeId: { projectId, employeeId: employee.id },
      },
      create: {
        projectId,
        employeeId: employee.id,
        roleInProject: input.roleInProject ?? null,
      },
      update: {
        roleInProject: input.roleInProject ?? null,
      },
    });

    if (employee.userId && employee.userId !== actor.user.id) {
      await tx.notification.create({
        data: {
          recipientUserId: employee.userId,
          title: `Added to Project: ${project.name}`,
          message: `You were added to ${project.projectCode}${input.roleInProject ? ` as ${input.roleInProject}` : ""}.`,
          type: "INFO",
          entityType: "Project",
          entityId: projectId,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "project.member_added",
        entityType: "Project",
        entityId: projectId,
        summary: `Assigned ${employee.fullName} to ${project.projectCode}`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });

  const detail = await getProjectDetail(projectId, actor);
  if (!detail) {
    throw new ProjectServiceError("Unable to load project.", 500);
  }
  return detail;
}
