import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  SEO_ITEM_TYPES,
  type SeoItemTypeValue,
} from "@/lib/marketing/schema";
import { nonEmptyString } from "@/lib/validation";

export { SEO_ITEM_TYPES, type SeoItemTypeValue };

export const createSeoItemSchema = z.object({
  clientId: nonEmptyString("Client", 64),
  campaignId: z.string().trim().max(64).optional().or(z.literal("").transform(() => undefined)),
  itemType: z.enum(SEO_ITEM_TYPES).default("KEYWORD"),
  title: nonEmptyString("Title", 180),
  targetUrl: z
    .string()
    .trim()
    .max(500)
    .refine((val) => val === "" || /^https?:\/\/.+/i.test(val), {
      message: "Target URL must start with http:// or https://",
    })
    .optional(),
  keyword: z.string().trim().max(160).optional(),
  currentRank: z.coerce.number().int().min(1).max(1000).optional(),
  targetRank: z.coerce.number().int().min(1).max(1000).optional(),
  auditScore: z.coerce.number().int().min(0).max(100).optional(),
  status: z.string().trim().max(40).default("OPEN"),
  notes: z.string().trim().max(2000).optional(),
});

export const updateSeoItemSchema = z.object({
  id: nonEmptyString("SEO Item ID", 64),
  currentRank: z.coerce.number().int().min(1).max(1000).nullable().optional(),
  targetRank: z.coerce.number().int().min(1).max(1000).nullable().optional(),
  auditScore: z.coerce.number().int().min(0).max(100).nullable().optional(),
  status: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export interface SeoAuditItemRecord {
  id: string;
  clientId: string;
  clientName: string;
  campaignId: string | null;
  campaignName: string | null;
  itemType: SeoItemTypeValue;
  title: string;
  targetUrl: string | null;
  keyword: string | null;
  currentRank: number | null;
  targetRank: number | null;
  auditScore: number | null;
  status: string;
  notes: string | null;
  lastCheckedAt: string | null;
  createdAt: string;
}

export async function listSeoAuditItems(clientId?: string): Promise<SeoAuditItemRecord[]> {
  const rows = await db.seoAuditItem.findMany({
    where: clientId ? { clientId } : undefined,
    orderBy: [{ updatedAt: "desc" }],
    take: 100,
    include: {
      client: { select: { companyName: true } },
      campaign: { select: { name: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    clientId: r.clientId,
    clientName: r.client.companyName,
    campaignId: r.campaignId,
    campaignName: r.campaign?.name ?? null,
    itemType: r.itemType,
    title: r.title,
    targetUrl: r.targetUrl,
    keyword: r.keyword,
    currentRank: r.currentRank,
    targetRank: r.targetRank,
    auditScore: r.auditScore,
    status: r.status,
    notes: r.notes,
    lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createSeoAuditItem(
  input: z.infer<typeof createSeoItemSchema>,
  actor: InternalSessionContext,
  ipAddress?: string
): Promise<SeoAuditItemRecord> {
  const created = await db.seoAuditItem.create({
    data: {
      clientId: input.clientId,
      campaignId: input.campaignId ?? null,
      itemType: input.itemType,
      title: input.title,
      targetUrl: input.targetUrl || null,
      keyword: input.keyword || null,
      currentRank: input.currentRank ?? null,
      targetRank: input.targetRank ?? null,
      auditScore: input.auditScore ?? null,
      status: input.status,
      notes: input.notes || null,
      lastCheckedAt: new Date(),
    },
    include: {
      client: { select: { companyName: true } },
      campaign: { select: { name: true } },
    },
  });

  await recordAuditLog({
    actorUserId: actor.user.id,
    action: "seo_item.created",
    entityType: "SeoAuditItem",
    entityId: created.id,
    summary: `Added SEO ${input.itemType} '${input.title}' for ${created.client.companyName}`,
    ipAddress,
  });

  return {
    id: created.id,
    clientId: created.clientId,
    clientName: created.client.companyName,
    campaignId: created.campaignId,
    campaignName: created.campaign?.name ?? null,
    itemType: created.itemType,
    title: created.title,
    targetUrl: created.targetUrl,
    keyword: created.keyword,
    currentRank: created.currentRank,
    targetRank: created.targetRank,
    auditScore: created.auditScore,
    status: created.status,
    notes: created.notes,
    lastCheckedAt: created.lastCheckedAt
      ? created.lastCheckedAt.toISOString()
      : null,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updateSeoAuditItem(
  input: z.infer<typeof updateSeoItemSchema>,
  actor: InternalSessionContext,
  ipAddress?: string
): Promise<SeoAuditItemRecord> {
  const updated = await db.seoAuditItem.update({
    where: { id: input.id },
    data: {
      ...(input.currentRank !== undefined
        ? { currentRank: input.currentRank }
        : {}),
      ...(input.targetRank !== undefined
        ? { targetRank: input.targetRank }
        : {}),
      ...(input.auditScore !== undefined
        ? { auditScore: input.auditScore }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      lastCheckedAt: new Date(),
    },
    include: {
      client: { select: { companyName: true } },
      campaign: { select: { name: true } },
    },
  });

  await recordAuditLog({
    actorUserId: actor.user.id,
    action: "seo_item.updated",
    entityType: "SeoAuditItem",
    entityId: updated.id,
    summary: `Updated SEO item '${updated.title}' (${updated.status})`,
    ipAddress,
  });

  return {
    id: updated.id,
    clientId: updated.clientId,
    clientName: updated.client.companyName,
    campaignId: updated.campaignId,
    campaignName: updated.campaign?.name ?? null,
    itemType: updated.itemType,
    title: updated.title,
    targetUrl: updated.targetUrl,
    keyword: updated.keyword,
    currentRank: updated.currentRank,
    targetRank: updated.targetRank,
    auditScore: updated.auditScore,
    status: updated.status,
    notes: updated.notes,
    lastCheckedAt: updated.lastCheckedAt
      ? updated.lastCheckedAt.toISOString()
      : null,
    createdAt: updated.createdAt.toISOString(),
  };
}
