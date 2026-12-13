import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getEntityActionUrl } from "@/lib/workflows/links";

export { getEntityActionUrl };

export type NotificationCategoryKey =
  | "crm"
  | "onboarding"
  | "delivery"
  | "approvals"
  | "finance"
  | "automations";

export interface NotificationPreferenceMap {
  crm?: boolean;
  onboarding?: boolean;
  delivery?: boolean;
  approvals?: boolean;
  finance?: boolean;
  automations?: boolean;
  inAppEnabled?: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: Required<NotificationPreferenceMap> = {
  crm: true,
  onboarding: true,
  delivery: true,
  approvals: true,
  finance: true,
  automations: true,
  inAppEnabled: true,
};

export function normalizeNotificationPreferences(
  raw: unknown
): Required<NotificationPreferenceMap> {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    crm: typeof obj.crm === "boolean" ? obj.crm : true,
    onboarding: typeof obj.onboarding === "boolean" ? obj.onboarding : true,
    delivery: typeof obj.delivery === "boolean" ? obj.delivery : true,
    approvals: typeof obj.approvals === "boolean" ? obj.approvals : true,
    finance: typeof obj.finance === "boolean" ? obj.finance : true,
    automations: typeof obj.automations === "boolean" ? obj.automations : true,
    inAppEnabled:
      typeof obj.inAppEnabled === "boolean" ? obj.inAppEnabled : true,
  };
}

export interface DispatchNotificationInput {
  recipientUserIds: string[];
  category: NotificationCategoryKey;
  title: string;
  message: string;
  type: "INFO" | "REMINDER" | "WARNING" | "ACTION_REQUIRED";
  priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
  dedupHours?: number;
}

/**
 * Persists in-app notifications respecting each recipient's notification preferences
 * and optional time-window deduplication.
 */
export async function dispatchFilteredNotifications(
  txOrDb: Prisma.TransactionClient | typeof db,
  input: DispatchNotificationInput
): Promise<number> {
  const uniqueIds = Array.from(
    new Set(input.recipientUserIds.filter((id) => Boolean(id)))
  );
  if (uniqueIds.length === 0) return 0;

  const users = await txOrDb.user.findMany({
    where: {
      id: { in: uniqueIds },
      isActive: true,
      archivedAt: null,
    },
    select: {
      id: true,
      notificationPreferences: true,
    },
  });

  const allowedUserIds = users
    .filter((u) => {
      const prefs = normalizeNotificationPreferences(u.notificationPreferences);
      if (!prefs.inAppEnabled && input.priority !== "URGENT") return false;
      if (input.priority === "URGENT") return true;
      return prefs[input.category] !== false;
    })
    .map((u) => u.id);

  if (allowedUserIds.length === 0) return 0;

  let targetIds = allowedUserIds;
  if (input.dedupHours && input.entityType && input.entityId) {
    const since = new Date(Date.now() - input.dedupHours * 3_600_000);
    const existing = await txOrDb.notification.findMany({
      where: {
        recipientUserId: { in: allowedUserIds },
        entityType: input.entityType,
        entityId: input.entityId,
        createdAt: { gte: since },
      },
      select: { recipientUserId: true },
    });
    const alreadySent = new Set(existing.map((e) => e.recipientUserId));
    targetIds = allowedUserIds.filter((id) => !alreadySent.has(id));
  }

  if (targetIds.length === 0) return 0;

  const resolvedActionUrl =
    input.actionUrl ??
    getEntityActionUrl(input.entityType, input.entityId) ??
    null;

  await txOrDb.notification.createMany({
    data: targetIds.map((recipientUserId) => ({
      recipientUserId,
      title: input.title,
      message: input.message,
      type: input.type,
      priority: input.priority ?? "MEDIUM",
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      actionUrl: resolvedActionUrl,
    })),
  });

  return targetIds.length;
}

export async function getUserNotificationPreferences(
  userId: string
): Promise<Required<NotificationPreferenceMap>> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { notificationPreferences: true },
  });
  return normalizeNotificationPreferences(user?.notificationPreferences);
}

export async function updateUserNotificationPreferences(
  userId: string,
  patch: NotificationPreferenceMap
): Promise<Required<NotificationPreferenceMap>> {
  const current = await getUserNotificationPreferences(userId);
  const next: Required<NotificationPreferenceMap> = {
    crm: typeof patch.crm === "boolean" ? patch.crm : current.crm,
    onboarding:
      typeof patch.onboarding === "boolean"
        ? patch.onboarding
        : current.onboarding,
    delivery:
      typeof patch.delivery === "boolean" ? patch.delivery : current.delivery,
    approvals:
      typeof patch.approvals === "boolean"
        ? patch.approvals
        : current.approvals,
    finance:
      typeof patch.finance === "boolean" ? patch.finance : current.finance,
    automations:
      typeof patch.automations === "boolean"
        ? patch.automations
        : current.automations,
    inAppEnabled:
      typeof patch.inAppEnabled === "boolean"
        ? patch.inAppEnabled
        : current.inAppEnabled,
  };

  await db.user.update({
    where: { id: userId },
    data: { notificationPreferences: next as Prisma.InputJsonValue },
  });

  return next;
}
