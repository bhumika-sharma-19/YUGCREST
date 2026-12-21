import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import type {
  CreateMeetingInput,
  MeetingMethodValue,
  MeetingStatusValue,
  MeetingsQueryInput,
  UpdateMeetingInput,
} from "@/lib/meetings/schema";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";
import { dispatchFilteredNotifications } from "@/lib/workflows/notifications";

export class MeetingServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "MeetingServiceError";
    this.status = status;
  }
}

export interface MeetingRecord {
  id: string;
  title: string;
  leadId: string | null;
  leadCode: string | null;
  leadName: string | null;
  clientId: string | null;
  clientCode: string | null;
  clientName: string | null;
  organizerId: string | null;
  organizerName: string | null;
  meetingMethod: MeetingMethodValue;
  meetingLink: string | null;
  scheduledAt: string;
  durationMinutes: number;
  participants: string[];
  agenda: string | null;
  notes: string | null;
  decisions: string | null;
  nextAction: string | null;
  followUpDate: string | null;
  status: MeetingStatusValue;
  completedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
}

const MEETING_SELECT = {
  id: true,
  title: true,
  leadId: true,
  clientId: true,
  organizerId: true,
  meetingMethod: true,
  meetingLink: true,
  scheduledAt: true,
  durationMinutes: true,
  participants: true,
  agenda: true,
  notes: true,
  decisions: true,
  nextAction: true,
  followUpDate: true,
  status: true,
  completedAt: true,
  cancelledAt: true,
  createdAt: true,
  lead: { select: { leadCode: true, fullName: true } },
  client: { select: { clientCode: true, companyName: true } },
  organizer: { select: { fullName: true } },
} as const;

type MeetingRow = Prisma.MeetingGetPayload<{ select: typeof MEETING_SELECT }>;

function serializeMeeting(row: MeetingRow): MeetingRecord {
  const participants = Array.isArray(row.participants)
    ? row.participants
        .map((p) => (typeof p === "string" ? p.trim() : ""))
        .filter(Boolean)
    : [];

  return {
    id: row.id,
    title: row.title,
    leadId: row.leadId,
    leadCode: row.lead?.leadCode ?? null,
    leadName: row.lead?.fullName ?? null,
    clientId: row.clientId,
    clientCode: row.client?.clientCode ?? null,
    clientName: row.client?.companyName ?? null,
    organizerId: row.organizerId,
    organizerName: row.organizer?.fullName ?? null,
    meetingMethod: row.meetingMethod,
    meetingLink: row.meetingLink,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMinutes: row.durationMinutes,
    participants,
    agenda: row.agenda,
    notes: row.notes,
    decisions: row.decisions,
    nextAction: row.nextAction,
    followUpDate: row.followUpDate ? row.followUpDate.toISOString() : null,
    status: row.status,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    cancelledAt: row.cancelledAt ? row.cancelledAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listMeetings(
  query: Partial<MeetingsQueryInput> = {}
): Promise<MeetingRecord[]> {
  const where: Prisma.MeetingWhereInput = {};
  if (query.leadId) where.leadId = query.leadId;
  if (query.clientId) where.clientId = query.clientId;
  if (query.organizerId) where.organizerId = query.organizerId;
  if (query.status) where.status = query.status;

  const rows = await db.meeting.findMany({
    where,
    orderBy: [{ scheduledAt: "desc" }],
    take: 100,
    select: MEETING_SELECT,
  });

  return rows.map(serializeMeeting);
}

export async function createMeeting(
  input: CreateMeetingInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<MeetingRecord> {
  if (!input.leadId && !input.clientId) {
    throw new MeetingServiceError(
      "Link this meeting to a Lead or Client.",
      400
    );
  }

  if (input.leadId && !hasPermission(actor, "leads.update") && !hasPermission(actor, "leads.manage")) {
    throw new MeetingServiceError(
      "Forbidden: missing permission 'leads.update' to schedule a lead meeting.",
      403
    );
  }
  if (input.clientId && !hasPermission(actor, "clients.update") && !hasPermission(actor, "clients.manage")) {
    throw new MeetingServiceError(
      "Forbidden: missing permission 'clients.update' to schedule a client meeting.",
      403
    );
  }

  const [lead, client, organizer] = await Promise.all([
    input.leadId
      ? db.lead.findUnique({
          where: { id: input.leadId },
          select: {
            id: true,
            leadCode: true,
            fullName: true,
            status: true,
            assignedToId: true,
            assignedTo: { select: { userId: true } },
            convertedClient: { select: { id: true } },
          },
        })
      : Promise.resolve(null),
    input.clientId
      ? db.client.findUnique({
          where: { id: input.clientId },
          select: {
            id: true,
            clientCode: true,
            companyName: true,
            accountManagerId: true,
            accountManager: { select: { userId: true } },
          },
        })
      : Promise.resolve(null),
    input.organizerId
      ? db.employee.findUnique({
          where: { id: input.organizerId },
          select: { id: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
  ]);

  if (input.leadId && !lead) {
    throw new MeetingServiceError("Selected lead was not found.", 404);
  }
  if (input.clientId && !client) {
    throw new MeetingServiceError("Selected client was not found.", 404);
  }
  if (input.organizerId && (!organizer || organizer.archivedAt)) {
    throw new MeetingServiceError("Selected organizer is unavailable.", 400);
  }

  const resolvedClientId =
    client?.id ?? lead?.convertedClient?.id ?? null;
  const resolvedOrganizerId =
    organizer?.id ??
    lead?.assignedToId ??
    client?.accountManagerId ??
    actor.user.employee?.id ??
    null;

  const scheduledDate = new Date(input.scheduledAt);
  const followUpDate = input.followUpDate
    ? new Date(input.followUpDate)
    : scheduledDate;

  const created = await db.$transaction(async (tx) => {
    const meeting = await tx.meeting.create({
      data: {
        title: input.title,
        leadId: lead?.id ?? null,
        clientId: resolvedClientId,
        organizerId: resolvedOrganizerId,
        createdByUserId: actor.user.id,
        meetingMethod: input.meetingMethod,
        meetingLink: input.meetingLink ?? null,
        scheduledAt: scheduledDate,
        durationMinutes: input.durationMinutes,
        participants: input.participants,
        agenda: input.agenda ?? null,
        followUpDate,
        status: "SCHEDULED",
      },
      select: MEETING_SELECT,
    });

    if (lead) {
      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          createdByUserId: actor.user.id,
          type: "MEETING",
          subject: `Meeting scheduled: ${input.title}`,
          description: `Method: ${input.meetingMethod}${input.agenda ? ` | Agenda: ${input.agenda}` : ""}`,
          scheduledAt: scheduledDate,
          completedAt: null,
        },
      });

      const leadUpdate: Prisma.LeadUncheckedUpdateInput = {
        followUpDate,
      };
      if (
        input.moveLeadToMeetingScheduled &&
        lead.status !== "MEETING_SCHEDULED" &&
        lead.status !== "WON" &&
        lead.status !== "LOST"
      ) {
        leadUpdate.status = "MEETING_SCHEDULED";
        await tx.leadActivity.create({
          data: {
            leadId: lead.id,
            createdByUserId: actor.user.id,
            type: "STATUS_CHANGE",
            subject: "Stage moved to MEETING SCHEDULED",
            description: `Scheduled meeting '${input.title}'`,
            completedAt: new Date(),
          },
        });
      }

      await tx.lead.update({
        where: { id: lead.id },
        data: leadUpdate,
      });
    }

    const notifyIds: string[] = [];
    if (organizer?.userId && organizer.userId !== actor.user.id) {
      notifyIds.push(organizer.userId);
    }
    if (lead?.assignedTo?.userId && lead.assignedTo.userId !== actor.user.id) {
      notifyIds.push(lead.assignedTo.userId);
    }
    if (
      client?.accountManager?.userId &&
      client.accountManager.userId !== actor.user.id
    ) {
      notifyIds.push(client.accountManager.userId);
    }

    await dispatchFilteredNotifications(tx, {
      recipientUserIds: notifyIds,
      category: "crm",
      title: `Meeting Scheduled: ${input.title}`,
      message: `${scheduledDate.toISOString().slice(0, 16).replace("T", " ")} UTC (${input.meetingMethod})`,
      type: "REMINDER",
      priority: "HIGH",
      entityType: lead ? "Lead" : "Client",
      entityId: lead?.id ?? resolvedClientId ?? meeting.id,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "meeting.scheduled",
        entityType: "Meeting",
        entityId: meeting.id,
        summary: `Scheduled meeting '${input.title}' for ${lead?.leadCode ?? client?.clientCode ?? "record"}`,
        metadata: {
          leadId: lead?.id ?? null,
          clientId: resolvedClientId,
          scheduledAt: scheduledDate.toISOString(),
          method: input.meetingMethod,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return meeting;
  }, INTERACTIVE_TX_OPTIONS);

  try {
    await emitAndDispatchWorkflowEvent({
      eventKey: "meeting.scheduled",
      idempotencyKey: `meeting.scheduled:${created.id}`,
      entityType: "Meeting",
      entityId: created.id,
      payload: {
        summary: `Scheduled meeting '${created.title}' and synced timeline & reminders.`,
        actionsPerformed: [
          `Saved ${created.meetingMethod} meeting`,
          created.leadId
            ? "Synced lead timeline and follow-up reminder"
            : "Linked meeting to client",
          "Notified meeting organizer",
        ],
      },
      actor,
      ipAddress: meta?.ipAddress,
    });
  } catch (err) {
    console.error("meeting.scheduled workflow error:", err);
  }

  return serializeMeeting(created);
}

export async function updateMeeting(
  id: string,
  input: UpdateMeetingInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<{ meeting: MeetingRecord; followUpTaskId: string | null }> {
  const existing = await db.meeting.findUnique({
    where: { id },
    include: {
      lead: { select: { id: true, leadCode: true, status: true, assignedToId: true } },
      client: { select: { id: true, clientCode: true } },
    },
  });

  if (!existing) {
    throw new MeetingServiceError("Meeting not found.", 404);
  }

  if (
    existing.leadId &&
    (input.leadStatus !== undefined || input.followUpDate !== undefined || input.action === "complete") &&
    !hasPermission(actor, "leads.update") &&
    !hasPermission(actor, "leads.manage")
  ) {
    throw new MeetingServiceError(
      "Forbidden: missing permission 'leads.update' to update this lead meeting.",
      403
    );
  }

  if (
    existing.clientId &&
    !existing.leadId &&
    !hasPermission(actor, "clients.update") &&
    !hasPermission(actor, "clients.manage")
  ) {
    throw new MeetingServiceError(
      "Forbidden: missing permission 'clients.update' to update this client meeting.",
      403
    );
  }

  if (input.createFollowUpTask && !hasPermission(actor, "tasks.create") && !hasPermission(actor, "tasks.manage")) {
    throw new MeetingServiceError(
      "Forbidden: missing permission 'tasks.create' to create a follow-up task.",
      403
    );
  }

  let followUpTaskId: string | null = null;

  const updated = await db.$transaction(async (tx) => {
    const data: Prisma.MeetingUncheckedUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.meetingMethod !== undefined)
      data.meetingMethod = input.meetingMethod;
    if (input.meetingLink !== undefined) data.meetingLink = input.meetingLink;
    if (input.scheduledAt !== undefined)
      data.scheduledAt = new Date(input.scheduledAt);
    if (input.durationMinutes !== undefined)
      data.durationMinutes = input.durationMinutes;
    if (input.participants !== undefined) data.participants = input.participants;
    if (input.agenda !== undefined) data.agenda = input.agenda;
    if (input.notes !== undefined) data.notes = input.notes;
    if (input.decisions !== undefined) data.decisions = input.decisions;
    if (input.nextAction !== undefined) data.nextAction = input.nextAction;
    if (input.followUpDate !== undefined) {
      data.followUpDate = input.followUpDate
        ? new Date(input.followUpDate)
        : null;
    }

    if (input.action === "complete") {
      data.status = "COMPLETED";
      data.completedAt = existing.completedAt ?? new Date();
      data.cancelledAt = null;
    } else if (input.action === "cancel") {
      data.status = "CANCELLED";
      data.cancelledAt = existing.cancelledAt ?? new Date();
      data.completedAt = null;
    }

    const row = await tx.meeting.update({
      where: { id },
      data,
      select: MEETING_SELECT,
    });

    if (existing.leadId) {
      const leadPatch: Prisma.LeadUncheckedUpdateInput = {};
      if (input.followUpDate !== undefined) {
        leadPatch.followUpDate = input.followUpDate
          ? new Date(input.followUpDate)
          : null;
      }
      if (
        input.leadStatus &&
        input.leadStatus !== existing.lead?.status &&
        input.leadStatus !== "LOST" &&
        input.leadStatus !== "WON"
      ) {
        leadPatch.status = input.leadStatus;
        await tx.leadActivity.create({
          data: {
            leadId: existing.leadId,
            createdByUserId: actor.user.id,
            type: "STATUS_CHANGE",
            subject: `Stage moved to ${input.leadStatus.replaceAll("_", " ")}`,
            description: `Updated from meeting '${row.title}'`,
            completedAt: new Date(),
          },
        });
      }

      if (Object.keys(leadPatch).length > 0) {
        await tx.lead.update({
          where: { id: existing.leadId },
          data: leadPatch,
        });
      }

      if (input.action === "complete" && existing.status !== "COMPLETED") {
        await tx.leadActivity.create({
          data: {
            leadId: existing.leadId,
            createdByUserId: actor.user.id,
            type: "MEETING",
            subject: `Meeting completed: ${row.title}`,
            description: [
              row.notes ? `Notes: ${row.notes}` : null,
              row.decisions ? `Decisions: ${row.decisions}` : null,
              row.nextAction ? `Next Action: ${row.nextAction}` : null,
            ]
              .filter(Boolean)
              .join(" | ") || null,
            scheduledAt: row.scheduledAt,
            completedAt: new Date(),
          },
        });
      }
    }

    if (input.createFollowUpTask && row.nextAction) {
      const task = await tx.task.create({
        data: {
          title:
            input.followUpTaskTitle ??
            `Follow-up: ${row.nextAction}`.slice(0, 190),
          description: `Follow-up task from meeting '${row.title}'.${row.notes ? `\n\nNotes: ${row.notes}` : ""}`,
          isInternal: true,
          assigneeId:
            existing.organizerId ??
            existing.lead?.assignedToId ??
            actor.user.employee?.id ??
            null,
          createdByUserId: actor.user.id,
          priority: "MEDIUM",
          status: "TODO",
          dueDate: row.followUpDate ?? new Date(Date.now() + 2 * 86_400_000),
        },
        select: { id: true },
      });
      followUpTaskId = task.id;
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action:
          input.action === "complete"
            ? "meeting.completed"
            : input.action === "cancel"
              ? "meeting.cancelled"
              : "meeting.updated",
        entityType: "Meeting",
        entityId: id,
        summary: `${input.action === "complete" ? "Completed" : input.action === "cancel" ? "Cancelled" : "Updated"} meeting '${row.title}'`,
        metadata: { followUpTaskId },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  }, INTERACTIVE_TX_OPTIONS);

  return {
    meeting: serializeMeeting(updated),
    followUpTaskId,
  };
}
