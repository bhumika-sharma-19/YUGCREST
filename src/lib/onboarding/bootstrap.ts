import type { Prisma } from "@/generated/prisma/client";
import { DEFAULT_ONBOARDING_ITEMS } from "@/lib/workflows/defaults";

/**
 * Ensures an active onboarding checklist exists for the client inside a transaction.
 * Idempotent: returns existing checklist if already created.
 */
export async function ensureClientOnboardingTx(
  tx: Prisma.TransactionClient,
  params: {
    clientId: string;
    proposalId?: string | null;
    contractId?: string | null;
    defaultAssigneeId?: string | null;
  }
): Promise<{ id: string; created: boolean }> {
  const existing = await tx.clientOnboarding.findFirst({
    where: { clientId: params.clientId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      proposalId: true,
      contractId: true,
    },
  });

  if (existing) {
    const patch: Prisma.ClientOnboardingUncheckedUpdateInput = {};
    if (params.proposalId && !existing.proposalId) {
      patch.proposalId = params.proposalId;
    }
    if (params.contractId && !existing.contractId) {
      patch.contractId = params.contractId;
    }
    if (Object.keys(patch).length > 0) {
      await tx.clientOnboarding.update({
        where: { id: existing.id },
        data: patch,
      });
    }
    return { id: existing.id, created: false };
  }

  const settingRow = await tx.agencySetting.findUnique({
    where: { key: "default_onboarding_template" },
    select: { value: true },
  });
  const parsedItems =
    settingRow?.value &&
    typeof settingRow.value === "object" &&
    "items" in settingRow.value &&
    Array.isArray((settingRow.value as { items: unknown }).items) &&
    (settingRow.value as { items: unknown[] }).items.length > 0
      ? (
          settingRow.value as unknown as {
            items: typeof DEFAULT_ONBOARDING_ITEMS;
          }
        ).items
      : DEFAULT_ONBOARDING_ITEMS;

  const created = await tx.clientOnboarding.create({
    data: {
      clientId: params.clientId,
      proposalId: params.proposalId ?? null,
      contractId: params.contractId ?? null,
      status: "NOT_STARTED",
      items: {
        create: parsedItems.map((item, idx) => ({
          title: item.title,
          description: item.description ?? null,
          category: item.category ?? null,
          isRequired: item.isRequired !== false,
          isCompleted: false,
          assigneeId: params.defaultAssigneeId ?? null,
          sortOrder: idx,
        })),
      },
    },
    select: { id: true },
  });

  return { id: created.id, created: true };
}
