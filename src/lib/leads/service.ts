import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import {
  INTERACTIVE_TX_OPTIONS,
  createClientFromLeadTx,
} from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import { listMeetings, type MeetingRecord } from "@/lib/meetings/service";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";
import {
  DEFAULT_LEAD_SOURCES,
  LEAD_STATUS_VALUES,
  type CreateLeadActivityInput,
  type CreateLeadInput,
  type LeadStatusValue,
  type LeadsQueryInput,
  type UpdateLeadInput,
} from "@/lib/leads/schema";

export class LeadServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "LeadServiceError";
    this.status = status;
  }
}

export interface LeadRecord {
  id: string;
  leadCode: string;
  fullName: string;
  businessName: string | null;
  email: string;
  phone: string | null;
  interestedServiceId: string | null;
  interestedServiceName: string | null;
  interestedServiceText: string | null;
  estimatedBudget: number | null;
  budgetLabel: string | null;
  projectDescription: string | null;
  preferredContactMethod: "EMAIL" | "PHONE" | "WHATSAPP" | null;
  source: string;
  enquiryDate: string;
  assignedToId: string | null;
  assignedToName: string | null;
  followUpDate: string | null;
  notes: string | null;
  status: LeadStatusValue;
  lostReason: string | null;
  convertedAt: string | null;
  convertedClientId: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  activitiesCount: number;
}

export interface LeadCatalogData {
  employees: Array<{
    id: string;
    fullName: string;
    designation: string;
  }>;
  services: Array<{
    id: string;
    name: string;
    category: string;
  }>;
  sources: string[];
}

export interface ListLeadsResult {
  items: LeadRecord[];
  total: number;
  page: number;
  pageSize: number;
  stageCounts: Record<LeadStatusValue, number>;
}

const LEAD_SELECT = {
  id: true,
  leadCode: true,
  fullName: true,
  businessName: true,
  email: true,
  phone: true,
  interestedServiceId: true,
  interestedServiceText: true,
  estimatedBudget: true,
  budgetLabel: true,
  projectDescription: true,
  preferredContactMethod: true,
  source: true,
  enquiryDate: true,
  assignedToId: true,
  followUpDate: true,
  notes: true,
  status: true,
  lostReason: true,
  convertedAt: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  interestedService: {
    select: { name: true },
  },
  assignedTo: {
    select: { fullName: true },
  },
  convertedClient: {
    select: { id: true },
  },
  _count: {
    select: { activities: true },
  },
} as const;

type LeadRow = Prisma.LeadGetPayload<{ select: typeof LEAD_SELECT }>;

function serializeLead(row: LeadRow): LeadRecord {
  return {
    id: row.id,
    leadCode: row.leadCode,
    fullName: row.fullName,
    businessName: row.businessName,
    email: row.email,
    phone: row.phone,
    interestedServiceId: row.interestedServiceId,
    interestedServiceName: row.interestedService?.name ?? null,
    interestedServiceText: row.interestedServiceText,
    estimatedBudget:
      row.estimatedBudget !== null ? Number(row.estimatedBudget) : null,
    budgetLabel: row.budgetLabel,
    projectDescription: row.projectDescription,
    preferredContactMethod: row.preferredContactMethod,
    source: row.source,
    enquiryDate: row.enquiryDate.toISOString(),
    assignedToId: row.assignedToId,
    assignedToName: row.assignedTo?.fullName ?? null,
    followUpDate: row.followUpDate ? row.followUpDate.toISOString() : null,
    notes: row.notes,
    status: row.status,
    lostReason: row.lostReason,
    convertedAt: row.convertedAt ? row.convertedAt.toISOString() : null,
    convertedClientId: row.convertedClient?.id ?? null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    activitiesCount: row._count.activities,
  };
}

function generateLeadCode(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-LD-${datePart}-${randomPart}`;
}

function buildLeadsWhere(
  query: Partial<LeadsQueryInput>,
  options?: { omitStatus?: boolean }
): Prisma.LeadWhereInput {
  const where: Prisma.LeadWhereInput = {};

  if (!query.includeArchived) {
    where.archivedAt = null;
  }

  if (!options?.omitStatus && query.status) {
    where.status = query.status;
  }

  if (query.source) {
    where.source = { equals: query.source, mode: "insensitive" };
  }

  if (query.assignedToId === "unassigned") {
    where.assignedToId = null;
  } else if (query.assignedToId) {
    where.assignedToId = query.assignedToId;
  }

  if (query.dateFrom || query.dateTo) {
    const enquiryDate: Prisma.DateTimeFilter = {};
    if (query.dateFrom) {
      enquiryDate.gte = new Date(query.dateFrom);
    }
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      end.setUTCHours(23, 59, 59, 999);
      enquiryDate.lte = end;
    }
    where.enquiryDate = enquiryDate;
  }

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { leadCode: { contains: q, mode: "insensitive" } },
      { fullName: { contains: q, mode: "insensitive" } },
      { businessName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { interestedServiceText: { contains: q, mode: "insensitive" } },
    ];
  }

  return where;
}

export async function listLeadCatalogs(): Promise<LeadCatalogData> {
  const [employees, services, distinctSources] = await Promise.all([
    db.employee.findMany({
      where: {
        archivedAt: null,
        employmentStatus: "ACTIVE",
      },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        designation: true,
      },
    }),
    db.service.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        category: true,
      },
    }),
    db.lead.findMany({
      distinct: ["source"],
      select: { source: true },
      orderBy: { source: "asc" },
    }),
  ]);

  const sourceSet = new Set<string>(DEFAULT_LEAD_SOURCES);
  for (const row of distinctSources) {
    const trimmed = row.source.trim();
    if (trimmed) {
      sourceSet.add(trimmed);
    }
  }

  return {
    employees,
    services,
    sources: Array.from(sourceSet).sort((a, b) => a.localeCompare(b)),
  };
}

export async function listLeads(
  query: Partial<LeadsQueryInput> = {}
): Promise<ListLeadsResult> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 50;
  const skip = (page - 1) * pageSize;

  const where = buildLeadsWhere(query);
  const countsWhere = buildLeadsWhere(query, { omitStatus: true });

  const [rows, total, groupedCounts] = await Promise.all([
    db.lead.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [{ enquiryDate: "desc" }, { createdAt: "desc" }],
      select: LEAD_SELECT,
    }),
    db.lead.count({ where }),
    db.lead.groupBy({
      by: ["status"],
      where: countsWhere,
      _count: { _all: true },
    }),
  ]);

  const stageCounts = Object.fromEntries(
    LEAD_STATUS_VALUES.map((status) => [status, 0])
  ) as Record<LeadStatusValue, number>;

  for (const entry of groupedCounts) {
    stageCounts[entry.status] = entry._count._all;
  }

  return {
    items: rows.map(serializeLead),
    total,
    page,
    pageSize,
    stageCounts,
  };
}

export async function createLead(
  input: CreateLeadInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<LeadRecord> {
  if (input.status === "LOST") {
    throw new LeadServiceError(
      "New leads cannot start in LOST status directly.",
      400
    );
  }

  const [service, assignee] = await Promise.all([
    input.interestedServiceId
      ? db.service.findUnique({
          where: { id: input.interestedServiceId },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),
    input.assignedToId
      ? db.employee.findUnique({
          where: { id: input.assignedToId },
          select: { id: true, fullName: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
  ]);

  if (input.interestedServiceId && !service) {
    throw new LeadServiceError("Selected service was not found.", 400);
  }

  if (input.assignedToId && (!assignee || assignee.archivedAt)) {
    throw new LeadServiceError("Selected assignee is unavailable.", 400);
  }

  const leadCode = generateLeadCode();

  const created = await db.$transaction(async (tx) => {
    const lead = await tx.lead.create({
      data: {
        leadCode,
        fullName: input.fullName,
        businessName: input.businessName ?? null,
        email: input.email,
        phone: input.phone ?? null,
        interestedServiceId: service?.id ?? null,
        interestedServiceText:
          input.interestedServiceText ?? service?.name ?? null,
        estimatedBudget:
          input.estimatedBudget !== undefined ? input.estimatedBudget : null,
        budgetLabel: input.budgetLabel ?? null,
        projectDescription: input.projectDescription ?? null,
        preferredContactMethod: input.preferredContactMethod ?? null,
        source: input.source,
        assignedToId: assignee?.id ?? null,
        followUpDate: input.followUpDate ? new Date(input.followUpDate) : null,
        notes: input.notes ?? null,
        status: input.status,
        convertedAt: input.status === "WON" ? new Date() : null,
      },
      select: LEAD_SELECT,
    });

    await tx.leadActivity.create({
      data: {
        leadId: lead.id,
        createdByUserId: actor.user.id,
        type: "SYSTEM",
        subject: "Lead created in CRM",
        description: `Created by ${actor.user.name} · Source: ${input.source}`,
        completedAt: new Date(),
      },
    });

    if (assignee?.userId && assignee.userId !== actor.user.id) {
      await tx.notification.create({
        data: {
          recipientUserId: assignee.userId,
          title: `Lead Assigned: ${lead.fullName}`,
          message: `${lead.leadCode}${lead.businessName ? ` (${lead.businessName})` : ""} has been assigned to you.`,
          type: "ACTION_REQUIRED",
          entityType: "Lead",
          entityId: lead.id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "lead.created",
        entityType: "Lead",
        entityId: lead.id,
        summary: `Created lead ${lead.leadCode} (${lead.fullName})`,
        metadata: {
          leadCode: lead.leadCode,
          source: lead.source,
          status: lead.status,
          assignedToId: lead.assignedToId,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    if (lead.status === "WON") {
      const { client, created: clientCreated } = await createClientFromLeadTx(
        tx,
        {
          lead,
          accountManagerId: assignee?.id ?? null,
          accountManagerUserId: assignee?.userId ?? null,
          actor,
          ipAddress: meta?.ipAddress,
          skipExistingCheck: true,
          skipLeadUpdate: true,
        }
      );

      return {
        ...lead,
        convertedClient: { id: client.id },
        _count: {
          activities: lead._count.activities + (clientCreated ? 1 : 0),
        },
      };
    }

    return lead;
  }, INTERACTIVE_TX_OPTIONS);

  if (created.convertedClient?.id) {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "client.created",
        idempotencyKey: `client.created:${created.convertedClient.id}`,
        entityType: "Client",
        entityId: created.convertedClient.id,
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("client.created workflow error:", err);
    }
  }

  return serializeLead(created);
}

export async function updateLead(
  id: string,
  input: UpdateLeadInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<LeadRecord> {
  const existing = await db.lead.findUnique({
    where: { id },
    select: {
      id: true,
      leadCode: true,
      fullName: true,
      status: true,
      lostReason: true,
      assignedToId: true,
      archivedAt: true,
      assignedTo: {
        select: { userId: true },
      },
      convertedClient: {
        select: { id: true },
      },
    },
  });

  if (!existing) {
    throw new LeadServiceError("Lead not found.", 404);
  }

  if (input.action === "archive" || input.action === "restore") {
    const isArchive = input.action === "archive";
    const updated = await db.$transaction(async (tx) => {
      const lead = await tx.lead.update({
        where: { id },
        data: {
          archivedAt: isArchive ? new Date() : null,
        },
        select: LEAD_SELECT,
      });

      await tx.leadActivity.create({
        data: {
          leadId: id,
          createdByUserId: actor.user.id,
          type: "SYSTEM",
          subject: isArchive ? "Lead archived" : "Lead restored from archive",
          description: `${isArchive ? "Archived" : "Restored"} by ${actor.user.name}.`,
          completedAt: new Date(),
        },
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: isArchive ? "lead.archived" : "lead.restored",
          entityType: "Lead",
          entityId: id,
          summary: `${isArchive ? "Archived" : "Restored"} lead ${existing.leadCode}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return lead;
    }, INTERACTIVE_TX_OPTIONS);

    return serializeLead(updated);
  }

  const nextStatus = input.status ?? existing.status;
  const resolvedLostReason =
    input.lostReason !== undefined ? input.lostReason : existing.lostReason;

  if (nextStatus === "LOST" && !resolvedLostReason?.trim()) {
    throw new LeadServiceError(
      "A lost reason is required when marking a lead as Lost.",
      400
    );
  }

  const [service, assignee] = await Promise.all([
    input.interestedServiceId
      ? db.service.findUnique({
          where: { id: input.interestedServiceId },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),
    input.assignedToId
      ? db.employee.findUnique({
          where: { id: input.assignedToId },
          select: { id: true, fullName: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
  ]);

  if (input.interestedServiceId && !service) {
    throw new LeadServiceError("Selected service was not found.", 400);
  }

  if (input.assignedToId && (!assignee || assignee.archivedAt)) {
    throw new LeadServiceError("Selected assignee is unavailable.", 400);
  }

  const updateData: Prisma.LeadUncheckedUpdateInput = {};

  if (input.fullName !== undefined) updateData.fullName = input.fullName;
  if (input.businessName !== undefined)
    updateData.businessName = input.businessName;
  if (input.email !== undefined) updateData.email = input.email;
  if (input.phone !== undefined) updateData.phone = input.phone;
  if (input.source !== undefined) updateData.source = input.source;
  if (input.notes !== undefined) updateData.notes = input.notes;
  if (input.budgetLabel !== undefined) updateData.budgetLabel = input.budgetLabel;
  if (input.projectDescription !== undefined)
    updateData.projectDescription = input.projectDescription;
  if (input.preferredContactMethod !== undefined)
    updateData.preferredContactMethod = input.preferredContactMethod;
  if (input.estimatedBudget !== undefined)
    updateData.estimatedBudget = input.estimatedBudget;

  if (input.interestedServiceId !== undefined) {
    updateData.interestedServiceId = service?.id ?? null;
    if (service && input.interestedServiceText === undefined) {
      updateData.interestedServiceText = service.name;
    }
  }
  if (input.interestedServiceText !== undefined) {
    updateData.interestedServiceText = input.interestedServiceText;
  }

  if (input.assignedToId !== undefined) {
    updateData.assignedToId = assignee?.id ?? null;
  }

  if (input.followUpDate !== undefined) {
    updateData.followUpDate = input.followUpDate
      ? new Date(input.followUpDate)
      : null;
  }

  if (input.status !== undefined) {
    updateData.status = input.status;
    updateData.lostReason =
      input.status === "LOST" ? (resolvedLostReason?.trim() ?? null) : null;
  } else if (input.lostReason !== undefined) {
    updateData.lostReason = input.lostReason;
  }

  const statusChanged =
    input.status !== undefined && input.status !== existing.status;
  const assigneeChanged =
    input.assignedToId !== undefined &&
    input.assignedToId !== existing.assignedToId;
  const shouldAutoConvert =
    nextStatus === "WON" &&
    !existing.archivedAt &&
    !existing.convertedClient;
  if (shouldAutoConvert) {
    updateData.convertedAt = new Date();
  }
  const targetManagerId =
    input.assignedToId !== undefined
      ? (assignee?.id ?? null)
      : existing.assignedToId;
  const targetManagerUserId =
    input.assignedToId !== undefined
      ? (assignee?.userId ?? null)
      : (existing.assignedTo?.userId ?? null);

  const updated = await db.$transaction(async (tx) => {
    const lead = await tx.lead.update({
      where: { id },
      data: updateData,
      select: LEAD_SELECT,
    });

    if (statusChanged) {
      await tx.leadActivity.create({
        data: {
          leadId: id,
          createdByUserId: actor.user.id,
          type: "STATUS_CHANGE",
          subject: `Stage moved to ${lead.status.replaceAll("_", " ")}`,
          description:
            lead.status === "LOST" && lead.lostReason
              ? `Previous stage: ${existing.status.replaceAll("_", " ")} | Lost reason: ${lead.lostReason}`
              : `Previous stage: ${existing.status.replaceAll("_", " ")}`,
          completedAt: new Date(),
        },
      });
    }

    if (
      assigneeChanged &&
      assignee?.userId &&
      assignee.userId !== actor.user.id
    ) {
      await tx.notification.create({
        data: {
          recipientUserId: assignee.userId,
          title: `Lead Reassigned: ${lead.fullName}`,
          message: `${lead.leadCode} is now assigned to you.`,
          type: "ACTION_REQUIRED",
          entityType: "Lead",
          entityId: lead.id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: statusChanged ? "lead.status_updated" : "lead.updated",
        entityType: "Lead",
        entityId: id,
        summary: statusChanged
          ? `Moved lead ${existing.leadCode} from ${existing.status} to ${lead.status}`
          : `Updated lead ${existing.leadCode}`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: lead.status,
          assignedToId: lead.assignedToId,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    if (shouldAutoConvert) {
      const { client, created: clientCreated } = await createClientFromLeadTx(
        tx,
        {
          lead,
          accountManagerId: targetManagerId,
          accountManagerUserId: targetManagerUserId,
          actor,
          ipAddress: meta?.ipAddress,
          skipLeadUpdate: true,
        }
      );

      return {
        ...lead,
        convertedClient: { id: client.id },
        _count: {
          activities: lead._count.activities + (clientCreated ? 1 : 0),
        },
      };
    }

    return lead;
  }, INTERACTIVE_TX_OPTIONS);

  if (shouldAutoConvert && updated.convertedClient?.id) {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "client.created",
        idempotencyKey: `client.created:${updated.convertedClient.id}`,
        entityType: "Client",
        entityId: updated.convertedClient.id,
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("client.created workflow error:", err);
    }
  }

  return serializeLead(updated);
}

export interface LeadActivityRecord {
  id: string;
  leadId: string;
  type: "NOTE" | "CALL" | "EMAIL" | "MEETING" | "STATUS_CHANGE" | "SYSTEM";
  subject: string;
  description: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  createdAt: string;
  createdByUserId: string | null;
  createdByUserName: string | null;
}

export interface LeadProposalSummary {
  id: string;
  proposalNumber: string;
  title: string;
  status: string;
  totalAmount: number;
  validUntil: string;
}

export interface LeadDetailRecord extends LeadRecord {
  convertedClient: {
    id: string;
    clientCode: string;
    companyName: string;
  } | null;
  activities: LeadActivityRecord[];
  proposals: LeadProposalSummary[];
  meetings: MeetingRecord[];
}

const LEAD_ACTIVITY_SELECT = {
  id: true,
  leadId: true,
  type: true,
  subject: true,
  description: true,
  scheduledAt: true,
  completedAt: true,
  createdAt: true,
  createdByUserId: true,
  createdByUser: {
    select: { name: true },
  },
} as const;

type LeadActivityRow = Prisma.LeadActivityGetPayload<{
  select: typeof LEAD_ACTIVITY_SELECT;
}>;

function serializeActivity(row: LeadActivityRow): LeadActivityRecord {
  return {
    id: row.id,
    leadId: row.leadId,
    type: row.type,
    subject: row.subject,
    description: row.description,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    createdByUserId: row.createdByUserId,
    createdByUserName: row.createdByUser?.name ?? null,
  };
}

export async function getLeadDetail(id: string): Promise<LeadDetailRecord | null> {
  const [row, meetings] = await Promise.all([
    db.lead.findUnique({
      where: { id },
      select: {
        ...LEAD_SELECT,
        convertedClient: {
          select: {
            id: true,
            clientCode: true,
            companyName: true,
          },
        },
        activities: {
          orderBy: { createdAt: "desc" },
          select: LEAD_ACTIVITY_SELECT,
        },
        proposals: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            proposalNumber: true,
            title: true,
            status: true,
            totalAmount: true,
            validUntil: true,
          },
        },
      },
    }),
    listMeetings({ leadId: id }),
  ]);

  if (!row) {
    return null;
  }

  return {
    ...serializeLead(row),
    convertedClient: row.convertedClient,
    activities: row.activities.map(serializeActivity),
    proposals: row.proposals.map((p) => ({
      id: p.id,
      proposalNumber: p.proposalNumber,
      title: p.title,
      status: p.status,
      totalAmount: Number(p.totalAmount),
      validUntil: p.validUntil.toISOString(),
    })),
    meetings,
  };
}

export async function createLeadActivity(
  leadId: string,
  input: CreateLeadActivityInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<{ activity: LeadActivityRecord; lead: LeadRecord }> {
  const existing = await db.lead.findUnique({
    where: { id: leadId },
    select: { id: true, leadCode: true, status: true },
  });

  if (!existing) {
    throw new LeadServiceError("Lead not found.", 404);
  }

  const scheduledDate = input.scheduledAt ? new Date(input.scheduledAt) : null;
  const shouldComplete =
    input.markCompleted !== undefined
      ? input.markCompleted
      : input.type !== "MEETING" || !scheduledDate;

  const shouldMoveToMeeting =
    Boolean(input.moveToMeetingScheduled) &&
    input.type === "MEETING" &&
    existing.status !== "MEETING_SCHEDULED" &&
    existing.status !== "WON" &&
    existing.status !== "LOST";

  const result = await db.$transaction(async (tx) => {
    const activity = await tx.leadActivity.create({
      data: {
        leadId,
        createdByUserId: actor.user.id,
        type: input.type,
        subject: input.subject,
        description: input.description ?? null,
        scheduledAt: scheduledDate,
        completedAt: shouldComplete ? new Date() : null,
      },
      select: LEAD_ACTIVITY_SELECT,
    });

    const leadUpdate: Prisma.LeadUpdateInput = {};
    if (input.nextFollowUpDate) {
      leadUpdate.followUpDate = new Date(input.nextFollowUpDate);
    } else if (input.type === "MEETING" && scheduledDate && !shouldComplete) {
      leadUpdate.followUpDate = scheduledDate;
    }

    if (shouldMoveToMeeting) {
      leadUpdate.status = "MEETING_SCHEDULED";
      await tx.leadActivity.create({
        data: {
          leadId,
          createdByUserId: actor.user.id,
          type: "STATUS_CHANGE",
          subject: "Stage moved to MEETING SCHEDULED",
          description: `Automatically progressed while scheduling meeting: ${input.subject}`,
          completedAt: new Date(),
        },
      });
    }

    const updatedLead =
      Object.keys(leadUpdate).length > 0
        ? await tx.lead.update({
            where: { id: leadId },
            data: leadUpdate,
            select: LEAD_SELECT,
          })
        : await tx.lead.findUniqueOrThrow({
            where: { id: leadId },
            select: LEAD_SELECT,
          });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "lead.activity_added",
        entityType: "Lead",
        entityId: leadId,
        summary: `Logged ${input.type} on lead ${existing.leadCode}: ${input.subject}`,
        metadata: {
          activityType: input.type,
          scheduledAt: scheduledDate?.toISOString() ?? null,
          nextFollowUpDate: input.nextFollowUpDate ?? null,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return {
      activity: serializeActivity(activity),
      lead: serializeLead(updatedLead),
    };
  });

  return result;
}

export async function toggleLeadActivityCompletion(
  leadId: string,
  activityId: string,
  complete: boolean,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<LeadActivityRecord> {
  const existing = await db.leadActivity.findFirst({
    where: { id: activityId, leadId },
    select: { id: true, subject: true, lead: { select: { leadCode: true } } },
  });

  if (!existing) {
    throw new LeadServiceError("Lead activity not found.", 404);
  }

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.leadActivity.update({
      where: { id: activityId },
      data: { completedAt: complete ? new Date() : null },
      select: LEAD_ACTIVITY_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: complete ? "lead.activity_completed" : "lead.activity_reopened",
        entityType: "Lead",
        entityId: leadId,
        summary: `${complete ? "Completed" : "Reopened"} activity on ${existing.lead.leadCode}: ${existing.subject}`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeActivity(updated);
}
