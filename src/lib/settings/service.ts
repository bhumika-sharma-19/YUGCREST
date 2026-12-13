import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: "INFO" | "REMINDER" | "WARNING" | "ACTION_REQUIRED";
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface RoleMatrixEntry {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isSystem: boolean;
  userCount: number;
  permissionsByModule: Record<string, string[]>;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export async function listUserNotifications(
  userId: string,
  limit = 30
): Promise<NotificationItem[]> {
  const rows = await db.notification.findMany({
    where: { recipientUserId: userId },
    orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      message: true,
      type: true,
      entityType: true,
      entityId: true,
      isRead: true,
      readAt: true,
      createdAt: true,
    },
  });

  return rows.map((row) => ({
    ...row,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function markUserNotificationsRead(
  userId: string,
  notificationId?: string
): Promise<{ updatedCount: number }> {
  const now = new Date();
  const where: Prisma.NotificationWhereInput = {
    recipientUserId: userId,
    isRead: false,
    ...(notificationId ? { id: notificationId } : {}),
  };

  const result = await db.notification.updateMany({
    where,
    data: { isRead: true, readAt: now },
  });

  return { updatedCount: result.count };
}

export async function listRbacMatrix(): Promise<RoleMatrixEntry[]> {
  const roles = await db.role.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isSystem: true,
      _count: {
        select: { users: { where: { isActive: true, archivedAt: null } } },
      },
      permissions: {
        select: {
          permission: {
            select: { module: true, action: true },
          },
        },
      },
    },
  });

  return roles.map((role) => {
    const permissionsByModule: Record<string, string[]> = {};
    for (const item of role.permissions) {
      const { module: mod, action } = item.permission;
      if (!permissionsByModule[mod]) {
        permissionsByModule[mod] = [];
      }
      permissionsByModule[mod].push(action);
    }

    for (const actions of Object.values(permissionsByModule)) {
      actions.sort();
    }

    return {
      id: role.id,
      name: role.name,
      slug: role.slug,
      description: role.description,
      isSystem: role.isSystem,
      userCount: role._count.users,
      permissionsByModule,
    };
  });
}

export async function listAuditLogs(filters?: {
  entityType?: string;
  action?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: AuditLogItem[]; total: number }> {
  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 25;
  const skip = (page - 1) * pageSize;

  const where: Prisma.AuditLogWhereInput = {};
  if (filters?.entityType) {
    where.entityType = filters.entityType;
  }
  if (filters?.action) {
    where.action = filters.action;
  }

  const [rows, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        summary: true,
        ipAddress: true,
        createdAt: true,
        actor: {
          select: { id: true, name: true, email: true },
        },
      },
    }),
    db.auditLog.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
    total,
  };
}
