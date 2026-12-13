import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import {
  DEFAULT_AGENCY_SETTING_RECORDS,
  DEFAULT_ONBOARDING_ITEMS,
  DEFAULT_WORKFLOW_RULES,
  type OnboardingTemplateItem,
} from "@/lib/workflows/defaults";

let defaultsEnsured = false;

/**
 * Idempotently seeds missing AgencySetting and WorkflowRule defaults so
 * fresh or existing databases have complete workflow configuration immediately.
 */
export async function ensureWorkflowDefaultsSeeded(
  force = false
): Promise<void> {
  if (defaultsEnsured && !force) return;

  const [existingSettingsCount, existingRulesCount] = await Promise.all([
    db.agencySetting.count(),
    db.workflowRule.count(),
  ]);

  if (existingSettingsCount < DEFAULT_AGENCY_SETTING_RECORDS.length) {
    for (const item of DEFAULT_AGENCY_SETTING_RECORDS) {
      await db.agencySetting.upsert({
        where: { key: item.key },
        update: {},
        create: {
          key: item.key,
          value: item.value as unknown as Prisma.InputJsonValue,
          description: item.description,
        },
      });
    }
  }

  if (existingRulesCount < DEFAULT_WORKFLOW_RULES.length) {
    for (const rule of DEFAULT_WORKFLOW_RULES) {
      await db.workflowRule.upsert({
        where: { key: rule.key },
        update: {},
        create: {
          key: rule.key,
          name: rule.name,
          description: rule.description,
          category: rule.category,
          triggerEvent: rule.triggerEvent,
          isEnabled: rule.isEnabled,
          conditions: rule.conditions as Prisma.InputJsonValue,
          actions: rule.actions as Prisma.InputJsonValue,
          notificationConfig:
            rule.notificationConfig as Prisma.InputJsonValue,
        },
      });
    }
  }

  defaultsEnsured = true;
}

export async function getAgencySettingValue<T>(
  key: string,
  fallback: T
): Promise<T> {
  await ensureWorkflowDefaultsSeeded();
  const row = await db.agencySetting.findUnique({
    where: { key },
    select: { value: true },
  });
  if (!row || row.value === null || row.value === undefined) {
    return fallback;
  }
  return row.value as T;
}

export async function isSignedContractRequiredForProject(): Promise<boolean> {
  const val = await getAgencySettingValue<{ enabled?: boolean }>(
    "require_signed_contract_for_project",
    { enabled: false }
  );
  return Boolean(val.enabled);
}

export async function getAutoAssignEnquiryConfig(): Promise<{
  enabled: boolean;
  defaultFollowUpHours: number;
}> {
  const val = await getAgencySettingValue<{
    enabled?: boolean;
    defaultFollowUpHours?: number;
  }>("auto_assign_website_enquiries", {
    enabled: true,
    defaultFollowUpHours: 24,
  });
  return {
    enabled: val.enabled !== false,
    defaultFollowUpHours:
      typeof val.defaultFollowUpHours === "number" &&
      val.defaultFollowUpHours > 0
        ? val.defaultFollowUpHours
        : 24,
  };
}

export async function getDefaultOnboardingTemplate(): Promise<
  OnboardingTemplateItem[]
> {
  const val = await getAgencySettingValue<{
    items?: OnboardingTemplateItem[];
  }>("default_onboarding_template", {
    items: [...DEFAULT_ONBOARDING_ITEMS],
  });
  if (Array.isArray(val.items) && val.items.length > 0) {
    return val.items;
  }
  return [...DEFAULT_ONBOARDING_ITEMS];
}

export async function listAgencySettings(): Promise<
  Array<{
    key: string;
    value: unknown;
    description: string | null;
    updatedAt: string;
  }>
> {
  await ensureWorkflowDefaultsSeeded();
  const rows = await db.agencySetting.findMany({
    orderBy: { key: "asc" },
    select: {
      key: true,
      value: true,
      description: true,
      updatedAt: true,
    },
  });
  return rows.map((r) => ({
    key: r.key,
    value: r.value,
    description: r.description,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function updateAgencySetting(
  key: string,
  value: unknown,
  actorUserId: string,
  ipAddress?: string
): Promise<void> {
  await ensureWorkflowDefaultsSeeded();
  await db.$transaction(async (tx) => {
    await tx.agencySetting.upsert({
      where: { key },
      update: {
        value: value as Prisma.InputJsonValue,
        updatedByUserId: actorUserId,
      },
      create: {
        key,
        value: value as Prisma.InputJsonValue,
        updatedByUserId: actorUserId,
      },
    });

    await recordAuditLog(
      {
        actorUserId,
        action: "setting.updated",
        entityType: "AgencySetting",
        entityId: key,
        summary: `Updated agency setting '${key}'`,
        metadata: { value: value as Prisma.InputJsonValue },
        ipAddress,
      },
      tx
    );
  });
}
