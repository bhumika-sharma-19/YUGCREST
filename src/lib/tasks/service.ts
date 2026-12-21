import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { hasAnyPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import type { ProjectPriorityValue } from "@/lib/projects/schema";
import { recalculateProjectProgress } from "@/lib/projects/service";
import {
  listTimeEntries,
  type TimeEntryRecord,
} from "@/lib/time-entries/service";
import {
  TASK_STATUS_VALUES,
  type CreateTaskCommentInput,
  type CreateTaskInput,
  type TaskStatusValue,
  type TasksQueryInput,
  type UpdateTaskInput,
} from "@/lib/tasks/schema";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";
import { dispatchFilteredNotifications } from "@/lib/workflows/notifications";

export class TaskServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "TaskServiceError";
    this.status = status;
  }
}

export interface TaskRecord {
  id: string;
  title: string;
  description: string | null;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  clientName: string | null;
  milestoneId: string | null;
  milestoneTitle: string | null;
  isInternal: boolean;
  assigneeId: string | null;
  assigneeName: string | null;
  reviewerId: string | null;
  reviewerName: string | null;
  submittedForReviewAt: string | null;
  reviewedAt: string | null;
  reviewFeedback: string | null;
  createdByUserName: string | null;
  priority: ProjectPriorityValue;
  status: TaskStatusValue;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  isRecurring: boolean;
  recurrenceRule: string | null;
  estimatedMinutes: number | null;
  archivedAt: string | null;
  commentsCount: number;
  timeEntriesCount: number;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskCommentRecord {
  id: string;
  taskId: string;
  authorUserId: string | null;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface TaskDetailRecord extends TaskRecord {
  comments: TaskCommentRecord[];
  loggedMinutes: number;
  timeEntries: TimeEntryRecord[];
}

export interface TaskCatalogData {
  projects: Array<{
    id: string;
    projectCode: string;
    name: string;
    clientName: string;
    milestones: Array<{ id: string; title: string }>;
  }>;
  employees: Array<{
    id: string;
    fullName: string;
    designation: string;
  }>;
}

export interface ListTasksResult {
  items: TaskRecord[];
  total: number;
  statusCounts: Record<TaskStatusValue, number>;
  overdueCount: number;
  currentEmployeeId: string | null;
}

const TASK_SELECT = {
  id: true,
  title: true,
  description: true,
  projectId: true,
  milestoneId: true,
  isInternal: true,
  assigneeId: true,
  reviewerId: true,
  submittedForReviewAt: true,
  reviewedAt: true,
  reviewFeedback: true,
  priority: true,
  status: true,
  startDate: true,
  dueDate: true,
  completedAt: true,
  isRecurring: true,
  recurrenceRule: true,
  estimatedMinutes: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  project: {
    select: {
      projectCode: true,
      name: true,
      client: { select: { companyName: true } },
    },
  },
  milestone: {
    select: { title: true },
  },
  assignee: {
    select: { fullName: true },
  },
  reviewer: {
    select: { fullName: true },
  },
  createdByUser: {
    select: { name: true },
  },
  _count: {
    select: {
      comments: true,
      timeEntries: true,
    },
  },
} as const;

type TaskRow = Prisma.TaskGetPayload<{ select: typeof TASK_SELECT }>;

function serializeTask(row: TaskRow, nowMs = Date.now()): TaskRecord {
  const isOverdue = Boolean(
    row.dueDate &&
      !row.archivedAt &&
      row.status !== "COMPLETED" &&
      row.dueDate.getTime() < nowMs
  );

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    projectId: row.projectId,
    projectCode: row.project?.projectCode ?? null,
    projectName: row.project?.name ?? null,
    clientName: row.project?.client.companyName ?? null,
    milestoneId: row.milestoneId,
    milestoneTitle: row.milestone?.title ?? null,
    isInternal: row.isInternal,
    assigneeId: row.assigneeId,
    assigneeName: row.assignee?.fullName ?? null,
    reviewerId: row.reviewerId,
    reviewerName: row.reviewer?.fullName ?? null,
    submittedForReviewAt: row.submittedForReviewAt
      ? row.submittedForReviewAt.toISOString()
      : null,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    reviewFeedback: row.reviewFeedback,
    createdByUserName: row.createdByUser?.name ?? null,
    priority: row.priority,
    status: row.status,
    startDate: row.startDate ? row.startDate.toISOString() : null,
    dueDate: row.dueDate ? row.dueDate.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    isRecurring: row.isRecurring,
    recurrenceRule: row.recurrenceRule,
    estimatedMinutes: row.estimatedMinutes,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    commentsCount: row._count.comments,
    timeEntriesCount: row._count.timeEntries,
    isOverdue,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function computeNextRecurrenceDate(
  currentDue: Date | null,
  rule: string | null
): Date {
  const base = currentDue ? new Date(currentDue) : new Date();
  switch ((rule ?? "WEEKLY").toUpperCase()) {
    case "DAILY":
      base.setUTCDate(base.getUTCDate() + 1);
      break;
    case "BIWEEKLY":
      base.setUTCDate(base.getUTCDate() + 14);
      break;
    case "MONTHLY":
      base.setUTCMonth(base.getUTCMonth() + 1);
      break;
    default:
      base.setUTCDate(base.getUTCDate() + 7);
      break;
  }
  return base;
}

export async function listTaskCatalogs(): Promise<TaskCatalogData> {
  const [projects, employees] = await Promise.all([
    db.project.findMany({
      where: { archivedAt: null },
      orderBy: [{ name: "asc" }],
      take: 100,
      select: {
        id: true,
        projectCode: true,
        name: true,
        client: { select: { companyName: true } },
        milestones: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, title: true },
        },
      },
    }),
    db.employee.findMany({
      where: { archivedAt: null, employmentStatus: "ACTIVE" },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, designation: true },
    }),
  ]);

  return {
    projects: projects.map((p) => ({
      id: p.id,
      projectCode: p.projectCode,
      name: p.name,
      clientName: p.client.companyName,
      milestones: p.milestones,
    })),
    employees,
  };
}

function buildTasksWhere(
  query: Partial<TasksQueryInput>,
  session: InternalSessionContext,
  options?: { omitStatus?: boolean }
): Prisma.TaskWhereInput {
  const where: Prisma.TaskWhereInput = {};

  if (!query.includeArchived) {
    where.archivedAt = null;
  }

  if (!options?.omitStatus && query.status) {
    where.status = query.status;
  }

  if (query.priority) {
    where.priority = query.priority;
  }

  if (query.scope === "internal") {
    where.isInternal = true;
  } else if (query.scope === "project") {
    where.isInternal = false;
  }

  if (query.projectId) {
    where.projectId = query.projectId;
  }

  if (query.assigneeId === "unassigned") {
    where.assigneeId = null;
  } else if (query.assigneeId === "me") {
    where.assigneeId = session.user.employee?.id ?? "__none__";
  } else if (query.assigneeId) {
    where.assigneeId = query.assigneeId;
  }

  if (query.overdueOnly) {
    where.dueDate = { lt: new Date() };
    where.status = { not: "COMPLETED" };
  }

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { project: { name: { contains: q, mode: "insensitive" } } },
      { project: { projectCode: { contains: q, mode: "insensitive" } } },
    ];
  }

  return where;
}

export async function listTasks(
  query: Partial<TasksQueryInput> = {},
  session: InternalSessionContext
): Promise<ListTasksResult> {
  const where = buildTasksWhere(query, session);
  const countsWhere = buildTasksWhere(query, session, { omitStatus: true });
  const now = new Date();

  const [rows, groupedCounts, overdueCount] = await Promise.all([
    db.task.findMany({
      relationLoadStrategy: "join",
      where,
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      take: 200,
      select: TASK_SELECT,
    }),
    db.task.groupBy({
      by: ["status"],
      where: countsWhere,
      _count: { _all: true },
    }),
    db.task.count({
      where: {
        ...countsWhere,
        dueDate: { lt: now },
        status: { not: "COMPLETED" },
      },
    }),
  ]);

  const statusCounts = Object.fromEntries(
    TASK_STATUS_VALUES.map((st) => [st, 0])
  ) as Record<TaskStatusValue, number>;

  for (const entry of groupedCounts) {
    statusCounts[entry.status] = entry._count._all;
  }

  const nowMs = now.getTime();
  return {
    items: rows.map((r) => serializeTask(r, nowMs)),
    total: rows.length,
    statusCounts,
    overdueCount,
    currentEmployeeId: session.user.employee?.id ?? null,
  };
}

export async function getTaskDetail(
  id: string
): Promise<TaskDetailRecord | null> {
  const [row, comments, timeData] = await Promise.all([
    db.task.findUnique({
      where: { id },
      select: TASK_SELECT,
    }),
    db.taskComment.findMany({
      where: { taskId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        taskId: true,
        authorUserId: true,
        body: true,
        createdAt: true,
        authorUser: { select: { name: true } },
      },
    }),
    listTimeEntries({ taskId: id }),
  ]);

  if (!row) return null;

  return {
    ...serializeTask(row),
    loggedMinutes: timeData.totalMinutes,
    timeEntries: timeData.items,
    comments: comments.map((c) => ({
      id: c.id,
      taskId: c.taskId,
      authorUserId: c.authorUserId,
      authorName: c.authorUser?.name ?? "System",
      body: c.body,
      createdAt: c.createdAt.toISOString(),
    })),
  };
}

export async function createTask(
  input: CreateTaskInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<TaskDetailRecord> {
  const projectId = input.isInternal ? null : (input.projectId ?? null);
  const milestoneId =
    !input.isInternal && projectId ? (input.milestoneId ?? null) : null;

  const [project, milestone, assignee, reviewer] = await Promise.all([
    projectId
      ? db.project.findUnique({
          where: { id: projectId },
          select: { id: true, projectCode: true, archivedAt: true },
        })
      : Promise.resolve(null),
    milestoneId
      ? db.projectMilestone.findFirst({
          where: { id: milestoneId, projectId: projectId! },
          select: { id: true },
        })
      : Promise.resolve(null),
    input.assigneeId
      ? db.employee.findUnique({
          where: { id: input.assigneeId },
          select: { id: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
    input.reviewerId
      ? db.employee.findUnique({
          where: { id: input.reviewerId },
          select: { id: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
  ]);

  if (projectId && (!project || project.archivedAt)) {
    throw new TaskServiceError("Selected project is unavailable.", 400);
  }
  if (milestoneId && !milestone) {
    throw new TaskServiceError(
      "Selected milestone does not belong to the chosen project.",
      400
    );
  }
  if (input.assigneeId && (!assignee || assignee.archivedAt)) {
    throw new TaskServiceError("Selected assignee is unavailable.", 400);
  }
  if (input.reviewerId && (!reviewer || reviewer.archivedAt)) {
    throw new TaskServiceError("Selected reviewer is unavailable.", 400);
  }

  const recurrenceRule = input.isRecurring
    ? (input.recurrenceRule?.trim() || "WEEKLY")
    : null;

  const created = await db.$transaction(async (tx) => {
    const task = await tx.task.create({
      data: {
        title: input.title,
        description: input.description ?? null,
        isInternal: input.isInternal,
        projectId,
        milestoneId,
        assigneeId: assignee?.id ?? null,
        reviewerId: reviewer?.id ?? null,
        createdByUserId: actor.user.id,
        priority: input.priority,
        status: input.status,
        startDate: input.startDate ? new Date(input.startDate) : null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        completedAt: input.status === "COMPLETED" ? new Date() : null,
        submittedForReviewAt: input.status === "REVIEW" ? new Date() : null,
        estimatedMinutes: input.estimatedMinutes ?? null,
        isRecurring: input.isRecurring,
        recurrenceRule,
      },
      select: { id: true },
    });

    if (projectId) {
      await recalculateProjectProgress(tx, projectId, milestoneId);
    }

    if (assignee?.userId && assignee.userId !== actor.user.id) {
      await dispatchFilteredNotifications(tx, {
        recipientUserIds: [assignee.userId],
        category: "delivery",
        title: `Task Assigned: ${input.title}`,
        message: project
          ? `Assigned under project ${project.projectCode}.`
          : "Assigned as an internal agency task.",
        type: "ACTION_REQUIRED",
        priority: input.priority === "URGENT" ? "URGENT" : "HIGH",
        entityType: "Task",
        entityId: task.id,
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "task.created",
        entityType: "Task",
        entityId: task.id,
        summary: `Created task '${input.title}'`,
        metadata: {
          projectId,
          milestoneId,
          isInternal: input.isInternal,
          priority: input.priority,
          status: input.status,
          isRecurring: input.isRecurring,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return task;
  }, INTERACTIVE_TX_OPTIONS);

  const detail = await getTaskDetail(created.id);
  if (!detail) {
    throw new TaskServiceError("Unable to load created task.", 500);
  }
  return detail;
}

export async function updateTask(
  id: string,
  input: UpdateTaskInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<{ task: TaskDetailRecord; spawnedNextTaskId: string | null }> {
  const existing = await db.task.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      description: true,
      projectId: true,
      milestoneId: true,
      isInternal: true,
      assigneeId: true,
      reviewerId: true,
      reviewFeedback: true,
      priority: true,
      status: true,
      dueDate: true,
      completedAt: true,
      isRecurring: true,
      recurrenceRule: true,
      estimatedMinutes: true,
      assignee: { select: { userId: true, fullName: true } },
      reviewer: { select: { userId: true, fullName: true } },
      project: {
        select: {
          managerId: true,
          manager: { select: { userId: true } },
        },
      },
    },
  });

  if (!existing) {
    throw new TaskServiceError("Task not found.", 404);
  }

  if (input.action === "archive" || input.action === "restore") {
    const isArchive = input.action === "archive";
    await db.$transaction(async (tx) => {
      await tx.task.update({
        where: { id },
        data: { archivedAt: isArchive ? new Date() : null },
      });
      if (existing.projectId) {
        await recalculateProjectProgress(
          tx,
          existing.projectId,
          existing.milestoneId
        );
      }
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: isArchive ? "task.archived" : "task.restored",
          entityType: "Task",
          entityId: id,
          summary: `${isArchive ? "Archived" : "Restored"} task '${existing.title}'`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    }, INTERACTIVE_TX_OPTIONS);

    const detail = await getTaskDetail(id);
    if (!detail) {
      throw new TaskServiceError("Unable to load task.", 500);
    }
    return { task: detail, spawnedNextTaskId: null };
  }

  const isReviewApproval = input.action === "approve_review";
  const isChangesRequested = input.action === "request_changes";
  const isSubmitReview = input.action === "submit_review";

  const isDesignatedReviewer =
    Boolean(existing.reviewerId) &&
    existing.reviewerId === actor.user.employee?.id;
  const isProjectManager =
    Boolean(existing.project?.managerId) &&
    existing.project?.managerId === actor.user.employee?.id;
  const hasApprovalAuthority =
    actor.user.role.slug === "owner" ||
    actor.user.role.slug === "admin" ||
    hasAnyPermission(actor, ["tasks.manage", "projects.manage"]) ||
    isDesignatedReviewer ||
    isProjectManager;

  if (isReviewApproval || isChangesRequested) {
    if (!hasApprovalAuthority) {
      throw new TaskServiceError(
        "Forbidden: only the designated reviewer, Project Manager, or Admin can approve or request changes.",
        403
      );
    }

    if (isChangesRequested && !input.reviewFeedback?.trim()) {
      throw new TaskServiceError(
        "Provide reviewer feedback when requesting changes.",
        400
      );
    }
  }

  if (
    input.action === "update" &&
    input.status === "COMPLETED" &&
    existing.status !== "COMPLETED" &&
    !hasApprovalAuthority
  ) {
    throw new TaskServiceError(
      "Forbidden: submit this task for review instead of marking it COMPLETED directly.",
      403
    );
  }

  if (
    input.action === "update" &&
    input.reviewerId !== undefined &&
    input.reviewerId !== existing.reviewerId &&
    !hasApprovalAuthority
  ) {
    throw new TaskServiceError(
      "Forbidden: only a Project Manager, Admin, or task manager can change the reviewer.",
      403
    );
  }

  const nextIsInternal = input.isInternal ?? existing.isInternal;
  const nextProjectId = nextIsInternal
    ? null
    : input.projectId !== undefined
      ? input.projectId
      : existing.projectId;

  const [assignee, reviewer] = await Promise.all([
    input.assigneeId !== undefined && input.assigneeId !== null
      ? db.employee.findUnique({
          where: { id: input.assigneeId },
          select: { id: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
    input.reviewerId !== undefined && input.reviewerId !== null
      ? db.employee.findUnique({
          where: { id: input.reviewerId },
          select: { id: true, userId: true, archivedAt: true },
        })
      : Promise.resolve(null),
  ]);

  if (input.assigneeId && (!assignee || assignee.archivedAt)) {
    throw new TaskServiceError("Selected assignee is unavailable.", 400);
  }
  if (input.reviewerId && (!reviewer || reviewer.archivedAt)) {
    throw new TaskServiceError("Selected reviewer is unavailable.", 400);
  }
  if (input.projectId && !nextIsInternal && input.projectId !== existing.projectId) {
    const proj = await db.project.findUnique({
      where: { id: input.projectId },
      select: { id: true, archivedAt: true },
    });
    if (!proj || proj.archivedAt) {
      throw new TaskServiceError("Selected project is unavailable.", 400);
    }
  }
  if (input.milestoneId && nextProjectId) {
    const ms = await db.projectMilestone.findUnique({
      where: { id: input.milestoneId },
      select: { id: true, projectId: true },
    });
    if (!ms || ms.projectId !== nextProjectId) {
      throw new TaskServiceError(
        "Selected milestone does not belong to the task project.",
        400
      );
    }
  }

  const data: Prisma.TaskUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.isInternal !== undefined) data.isInternal = input.isInternal;
  if (input.projectId !== undefined || nextIsInternal) {
    data.projectId = nextProjectId;
  }
  if (input.milestoneId !== undefined) {
    data.milestoneId = nextProjectId ? input.milestoneId : null;
  } else if (nextIsInternal) {
    data.milestoneId = null;
  }
  if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId;
  if (input.reviewerId !== undefined) data.reviewerId = input.reviewerId;
  if (input.reviewFeedback !== undefined)
    data.reviewFeedback = input.reviewFeedback;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.startDate !== undefined)
    data.startDate = input.startDate ? new Date(input.startDate) : null;
  if (input.dueDate !== undefined)
    data.dueDate = input.dueDate ? new Date(input.dueDate) : null;
  if (input.estimatedMinutes !== undefined)
    data.estimatedMinutes = input.estimatedMinutes;
  if (input.isRecurring !== undefined) {
    data.isRecurring = input.isRecurring;
    if (!input.isRecurring) {
      data.recurrenceRule = null;
    }
  }
  if (input.recurrenceRule !== undefined) {
    data.recurrenceRule = input.recurrenceRule;
  }

  const targetStatus: TaskStatusValue | undefined = isSubmitReview
    ? "REVIEW"
    : isReviewApproval
      ? "COMPLETED"
      : isChangesRequested
        ? "CHANGES_REQUESTED"
        : input.status;

  const statusChanged =
    targetStatus !== undefined && targetStatus !== existing.status;
  const newlyCompleted =
    statusChanged && targetStatus === "COMPLETED";

  if (targetStatus !== undefined) {
    data.status = targetStatus;
    data.completedAt =
      targetStatus === "COMPLETED"
        ? (existing.completedAt ?? new Date())
        : null;
    if (targetStatus === "REVIEW") {
      data.submittedForReviewAt = new Date();
    }
    if (isReviewApproval || isChangesRequested) {
      data.reviewedAt = new Date();
    }
  }

  let spawnedNextTaskId: string | null = null;
  let workflowEventToEmit:
    | "task.submitted_for_review"
    | "task.approved"
    | "task.changes_requested"
    | null = null;

  await db.$transaction(async (tx) => {
    const updated = await tx.task.update({
      where: { id },
      data,
      select: {
        id: true,
        title: true,
        description: true,
        projectId: true,
        milestoneId: true,
        isInternal: true,
        assigneeId: true,
        reviewerId: true,
        priority: true,
        status: true,
        dueDate: true,
        isRecurring: true,
        recurrenceRule: true,
        estimatedMinutes: true,
      },
    });

    if (newlyCompleted && updated.isRecurring) {
      const nextDueDate = computeNextRecurrenceDate(
        updated.dueDate,
        updated.recurrenceRule
      );
      const nextTask = await tx.task.create({
        data: {
          title: updated.title,
          description: updated.description,
          projectId: updated.projectId,
          milestoneId: updated.milestoneId,
          isInternal: updated.isInternal,
          assigneeId: updated.assigneeId,
          reviewerId: updated.reviewerId,
          createdByUserId: actor.user.id,
          priority: updated.priority,
          status: "TODO",
          dueDate: nextDueDate,
          isRecurring: true,
          recurrenceRule: updated.recurrenceRule ?? "WEEKLY",
          estimatedMinutes: updated.estimatedMinutes,
        },
        select: { id: true },
      });
      spawnedNextTaskId = nextTask.id;

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "task.recurrence_spawned",
          entityType: "Task",
          entityId: nextTask.id,
          summary: `Spawned next recurring task '${updated.title}' due ${nextDueDate.toISOString().slice(0, 10)}`,
          metadata: { sourceTaskId: id, recurrenceRule: updated.recurrenceRule },
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    }

    if (existing.projectId) {
      await recalculateProjectProgress(
        tx,
        existing.projectId,
        existing.milestoneId
      );
    }
    if (
      updated.projectId &&
      (updated.projectId !== existing.projectId ||
        updated.milestoneId !== existing.milestoneId)
    ) {
      await recalculateProjectProgress(
        tx,
        updated.projectId,
        updated.milestoneId
      );
    }

    if (
      input.assigneeId !== undefined &&
      input.assigneeId !== existing.assigneeId &&
      assignee?.userId &&
      assignee.userId !== actor.user.id
    ) {
      await dispatchFilteredNotifications(tx, {
        recipientUserIds: [assignee.userId],
        category: "delivery",
        title: `Task Reassigned: ${updated.title}`,
        message: "You have been assigned this task.",
        type: "ACTION_REQUIRED",
        priority: "HIGH",
        entityType: "Task",
        entityId: id,
      });
    }

    if (targetStatus === "REVIEW" && existing.status !== "REVIEW") {
      workflowEventToEmit = "task.submitted_for_review";
      const reviewerUid =
        reviewer?.userId ??
        existing.reviewer?.userId ??
        existing.project?.manager?.userId ??
        null;
      if (reviewerUid && reviewerUid !== actor.user.id) {
        await dispatchFilteredNotifications(tx, {
          recipientUserIds: [reviewerUid],
          category: "approvals",
          title: `Review Requested: ${updated.title}`,
          message: `${actor.user.name} submitted this task for review.`,
          type: "ACTION_REQUIRED",
          priority: "HIGH",
          entityType: "Task",
          entityId: id,
        });
      }
    } else if (isReviewApproval) {
      workflowEventToEmit = "task.approved";
      const assigneeUid = assignee?.userId ?? existing.assignee?.userId ?? null;
      if (assigneeUid && assigneeUid !== actor.user.id) {
        await dispatchFilteredNotifications(tx, {
          recipientUserIds: [assigneeUid],
          category: "approvals",
          title: `Task Approved: ${updated.title}`,
          message: `${actor.user.name} approved and completed your task.`,
          type: "INFO",
          priority: "MEDIUM",
          entityType: "Task",
          entityId: id,
        });
      }
    } else if (isChangesRequested) {
      workflowEventToEmit = "task.changes_requested";
      const assigneeUid = assignee?.userId ?? existing.assignee?.userId ?? null;
      if (assigneeUid && assigneeUid !== actor.user.id) {
        await dispatchFilteredNotifications(tx, {
          recipientUserIds: [assigneeUid],
          category: "approvals",
          title: `Changes Requested: ${updated.title}`,
          message: input.reviewFeedback ?? "Reviewer requested revisions.",
          type: "WARNING",
          priority: "HIGH",
          entityType: "Task",
          entityId: id,
        });
      }
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: isReviewApproval
          ? "task.approved"
          : isChangesRequested
            ? "task.changes_requested"
            : isSubmitReview
              ? "task.submitted_for_review"
              : statusChanged
                ? "task.status_updated"
                : "task.updated",
        entityType: "Task",
        entityId: id,
        summary: isReviewApproval
          ? `Approved task '${updated.title}' (Completed)`
          : isChangesRequested
            ? `Requested changes on '${updated.title}': ${input.reviewFeedback}`
            : statusChanged
              ? `Moved task '${updated.title}' to ${updated.status}`
              : `Updated task '${updated.title}'`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  }, INTERACTIVE_TX_OPTIONS);

  if (workflowEventToEmit) {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: workflowEventToEmit,
        idempotencyKey: `${workflowEventToEmit}:${id}:${existing.status}:${targetStatus ?? existing.status}`,
        entityType: "Task",
        entityId: id,
        payload: {
          summary: `${workflowEventToEmit} processed for task '${existing.title}'.`,
          actionsPerformed: [
            `Updated task status`,
            existing.projectId
              ? "Synchronized milestone & project progress"
              : "Updated internal task record",
            "Dispatched stakeholder notification",
          ],
        },
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("task workflow event error:", err);
    }
  }

  const detail = await getTaskDetail(id);
  if (!detail) {
    throw new TaskServiceError("Unable to load updated task.", 500);
  }
  return { task: detail, spawnedNextTaskId };
}

export async function addTaskComment(
  taskId: string,
  input: CreateTaskCommentInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<TaskCommentRecord> {
  const task = await db.task.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      title: true,
      archivedAt: true,
      createdByUserId: true,
      assignee: { select: { userId: true } },
    },
  });

  if (!task || task.archivedAt) {
    throw new TaskServiceError("Task not found or archived.", 404);
  }

  const created = await db.$transaction(async (tx) => {
    const comment = await tx.taskComment.create({
      data: {
        taskId,
        authorUserId: actor.user.id,
        body: input.body,
      },
      select: {
        id: true,
        taskId: true,
        authorUserId: true,
        body: true,
        createdAt: true,
        authorUser: { select: { name: true } },
      },
    });

    const recipientIds = new Set<string>();
    if (task.assignee?.userId && task.assignee.userId !== actor.user.id) {
      recipientIds.add(task.assignee.userId);
    }
    if (task.createdByUserId && task.createdByUserId !== actor.user.id) {
      recipientIds.add(task.createdByUserId);
    }

    if (recipientIds.size > 0) {
      await tx.notification.createMany({
        data: Array.from(recipientIds).map((userId) => ({
          recipientUserId: userId,
          title: `New Comment on '${task.title}'`,
          message: `${actor.user.name}: ${input.body.slice(0, 100)}`,
          type: "INFO",
          entityType: "Task",
          entityId: taskId,
        })),
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "task.comment_added",
        entityType: "Task",
        entityId: taskId,
        summary: `Commented on task '${task.title}'`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return comment;
  });

  return {
    id: created.id,
    taskId: created.taskId,
    authorUserId: created.authorUserId,
    authorName: created.authorUser?.name ?? actor.user.name,
    body: created.body,
    createdAt: created.createdAt.toISOString(),
  };
}
