import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type {
  CreateTimeEntryInput,
  TimeEntriesQueryInput,
} from "@/lib/time-entries/schema";

export class TimeEntryServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "TimeEntryServiceError";
    this.status = status;
  }
}

export interface TimeEntryRecord {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  employeeId: string;
  employeeName: string;
  workDate: string;
  durationMinutes: number;
  description: string | null;
  isBillable: boolean;
  createdAt: string;
}

export interface ListTimeEntriesResult {
  items: TimeEntryRecord[];
  totalMinutes: number;
  billableMinutes: number;
}

export interface TeamWorkloadRecord {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  departmentName: string;
  openTasksCount: number;
  overdueTasksCount: number;
  completedTasksCount: number;
  loggedMinutes30d: number;
  billableMinutes30d: number;
}

const TIME_ENTRY_SELECT = {
  id: true,
  taskId: true,
  projectId: true,
  employeeId: true,
  workDate: true,
  durationMinutes: true,
  description: true,
  isBillable: true,
  createdAt: true,
  task: { select: { title: true } },
  project: { select: { projectCode: true, name: true } },
  employee: { select: { fullName: true } },
} as const;

type TimeEntryRow = Prisma.TimeEntryGetPayload<{
  select: typeof TIME_ENTRY_SELECT;
}>;

export function serializeTimeEntry(row: TimeEntryRow): TimeEntryRecord {
  return {
    id: row.id,
    taskId: row.taskId,
    taskTitle: row.task?.title ?? null,
    projectId: row.projectId,
    projectCode: row.project?.projectCode ?? null,
    projectName: row.project?.name ?? null,
    employeeId: row.employeeId,
    employeeName: row.employee.fullName,
    workDate: row.workDate.toISOString(),
    durationMinutes: row.durationMinutes,
    description: row.description,
    isBillable: row.isBillable,
    createdAt: row.createdAt.toISOString(),
  };
}

function isDeliveryManager(actor: InternalSessionContext): boolean {
  return (
    actor.user.role.slug === "owner" ||
    hasPermission(actor, "tasks.manage") ||
    hasPermission(actor, "projects.manage")
  );
}

export async function listTimeEntries(
  query: Partial<TimeEntriesQueryInput> = {},
  actor?: InternalSessionContext
): Promise<ListTimeEntriesResult> {
  const where: Prisma.TimeEntryWhereInput = {};
  if (query.taskId) where.taskId = query.taskId;
  if (query.projectId) where.projectId = query.projectId;
  if (actor && !isDeliveryManager(actor)) {
    const ownEmployeeId = actor.user.employee?.id;
    if (!ownEmployeeId) {
      return { items: [], totalMinutes: 0, billableMinutes: 0 };
    }
    where.employeeId = ownEmployeeId;
  } else if (query.employeeId) {
    where.employeeId = query.employeeId;
  }
  if (query.billableOnly) where.isBillable = true;

  const rows = await db.timeEntry.findMany({
    where,
    orderBy: [{ workDate: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: TIME_ENTRY_SELECT,
  });

  const items = rows.map(serializeTimeEntry);
  let totalMinutes = 0;
  let billableMinutes = 0;
  for (const item of items) {
    totalMinutes += item.durationMinutes;
    if (item.isBillable) billableMinutes += item.durationMinutes;
  }

  return { items, totalMinutes, billableMinutes };
}

export async function createTimeEntry(
  input: CreateTimeEntryInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<TimeEntryRecord> {
  const targetEmployeeId = input.employeeId ?? actor.user.employee?.id ?? null;

  if (!targetEmployeeId) {
    throw new TimeEntryServiceError(
      "Select an employee profile for this time entry.",
      400
    );
  }

  if (
    targetEmployeeId !== actor.user.employee?.id &&
    !isDeliveryManager(actor)
  ) {
    throw new TimeEntryServiceError(
      "You can only log time for your own employee profile.",
      403
    );
  }

  const [employee, task] = await Promise.all([
    db.employee.findUnique({
      where: { id: targetEmployeeId },
      select: { id: true, fullName: true, archivedAt: true },
    }),
    input.taskId
      ? db.task.findUnique({
          where: { id: input.taskId },
          select: { id: true, title: true, projectId: true, archivedAt: true },
        })
      : Promise.resolve(null),
  ]);

  if (!employee || employee.archivedAt) {
    throw new TimeEntryServiceError("Selected employee is unavailable.", 400);
  }
  if (input.taskId && (!task || task.archivedAt)) {
    throw new TimeEntryServiceError("Selected task is unavailable.", 400);
  }
  if (input.projectId && task?.projectId && task.projectId !== input.projectId) {
    throw new TimeEntryServiceError(
      "Selected task does not belong to the specified project.",
      400
    );
  }

  const resolvedProjectId = input.projectId ?? task?.projectId ?? null;
  if (resolvedProjectId) {
    const project = await db.project.findUnique({
      where: { id: resolvedProjectId },
      select: { id: true, archivedAt: true },
    });
    if (!project || project.archivedAt) {
      throw new TimeEntryServiceError("Selected project is unavailable.", 400);
    }
  }

  const created = await db.$transaction(async (tx) => {
    const entry = await tx.timeEntry.create({
      data: {
        taskId: task?.id ?? null,
        projectId: resolvedProjectId,
        employeeId: employee.id,
        workDate: new Date(input.workDate),
        durationMinutes: input.durationMinutes,
        description: input.description ?? null,
        isBillable: input.isBillable,
      },
      select: TIME_ENTRY_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "time_entry.created",
        entityType: "TimeEntry",
        entityId: entry.id,
        summary: `Logged ${input.durationMinutes}m for ${employee.fullName}${task ? ` on '${task.title}'` : ""}`,
        metadata: {
          employeeId: employee.id,
          projectId: resolvedProjectId,
          taskId: task?.id ?? null,
          durationMinutes: input.durationMinutes,
          isBillable: input.isBillable,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return entry;
  });

  return serializeTimeEntry(created);
}

export async function deleteTimeEntry(
  id: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<void> {
  const existing = await db.timeEntry.findUnique({
    where: { id },
    select: {
      id: true,
      employeeId: true,
      durationMinutes: true,
      employee: { select: { fullName: true } },
    },
  });

  if (!existing) {
    throw new TimeEntryServiceError("Time entry not found.", 404);
  }

  if (
    existing.employeeId !== actor.user.employee?.id &&
    !isDeliveryManager(actor)
  ) {
    throw new TimeEntryServiceError(
      "You can only delete your own time entries.",
      403
    );
  }

  await db.$transaction(async (tx) => {
    await tx.timeEntry.delete({ where: { id } });
    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "time_entry.deleted",
        entityType: "TimeEntry",
        entityId: id,
        summary: `Removed ${existing.durationMinutes}m time entry for ${existing.employee.fullName}`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });
}

export async function listTeamWorkload(
  days = 30
): Promise<TeamWorkloadRecord[]> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - days * 86_400_000);

  const [employees, openCounts, overdueCounts, completedCounts, timeTotals, billableTotals] =
    await Promise.all([
      db.employee.findMany({
        where: { archivedAt: null, employmentStatus: "ACTIVE" },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          designation: true,
          department: { select: { name: true } },
        },
      }),
      db.task.groupBy({
        by: ["assigneeId"],
        where: {
          archivedAt: null,
          assigneeId: { not: null },
          status: { not: "COMPLETED" },
        },
        _count: { _all: true },
      }),
      db.task.groupBy({
        by: ["assigneeId"],
        where: {
          archivedAt: null,
          assigneeId: { not: null },
          status: { not: "COMPLETED" },
          dueDate: { lt: now },
        },
        _count: { _all: true },
      }),
      db.task.groupBy({
        by: ["assigneeId"],
        where: {
          archivedAt: null,
          assigneeId: { not: null },
          status: "COMPLETED",
        },
        _count: { _all: true },
      }),
      db.timeEntry.groupBy({
        by: ["employeeId"],
        where: { workDate: { gte: windowStart } },
        _sum: { durationMinutes: true },
      }),
      db.timeEntry.groupBy({
        by: ["employeeId"],
        where: { workDate: { gte: windowStart }, isBillable: true },
        _sum: { durationMinutes: true },
      }),
    ]);

  const openMap = new Map(
    openCounts.map((r) => [r.assigneeId!, r._count._all])
  );
  const overdueMap = new Map(
    overdueCounts.map((r) => [r.assigneeId!, r._count._all])
  );
  const completedMap = new Map(
    completedCounts.map((r) => [r.assigneeId!, r._count._all])
  );
  const totalTimeMap = new Map(
    timeTotals.map((r) => [r.employeeId, r._sum.durationMinutes ?? 0])
  );
  const billableTimeMap = new Map(
    billableTotals.map((r) => [r.employeeId, r._sum.durationMinutes ?? 0])
  );

  return employees.map((emp) => ({
    employeeId: emp.id,
    employeeCode: emp.employeeCode,
    fullName: emp.fullName,
    designation: emp.designation,
    departmentName: emp.department.name,
    openTasksCount: openMap.get(emp.id) ?? 0,
    overdueTasksCount: overdueMap.get(emp.id) ?? 0,
    completedTasksCount: completedMap.get(emp.id) ?? 0,
    loggedMinutes30d: totalTimeMap.get(emp.id) ?? 0,
    billableMinutes30d: billableTimeMap.get(emp.id) ?? 0,
  }));
}
