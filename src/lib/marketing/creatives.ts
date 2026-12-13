import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  CREATIVE_STATUS_VALUES,
  type CampaignPlatformValue,
  type CreateCreativeInput,
  type CreativesQueryInput,
  type CreativeStatusValue,
  type CreativeTypeValue,
  type UpdateCreativeInput,
} from "@/lib/marketing/schema";

export class CreativeServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "CreativeServiceError";
    this.status = status;
  }
}

export interface CreativeRecord {
  id: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  campaignId: string | null;
  campaignCode: string | null;
  campaignName: string | null;
  title: string;
  creativeType: CreativeTypeValue;
  platform: CampaignPlatformValue | null;
  scheduledDate: string | null;
  status: CreativeStatusValue;
  assetUrl: string | null;
  caption: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreativeCatalogData {
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
  }>;
  campaigns: Array<{
    id: string;
    campaignCode: string;
    name: string;
    clientId: string;
    platform: CampaignPlatformValue;
  }>;
}

export interface ListCreativesResult {
  items: CreativeRecord[];
  total: number;
  statusCounts: Record<CreativeStatusValue, number>;
}

const CREATIVE_SELECT = {
  id: true,
  clientId: true,
  campaignId: true,
  title: true,
  creativeType: true,
  platform: true,
  scheduledDate: true,
  status: true,
  assetUrl: true,
  caption: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  client: {
    select: { clientCode: true, companyName: true },
  },
  campaign: {
    select: { campaignCode: true, name: true },
  },
} as const;

type CreativeRow = Prisma.CreativeGetPayload<{
  select: typeof CREATIVE_SELECT;
}>;

function serializeCreative(row: CreativeRow): CreativeRecord {
  return {
    id: row.id,
    clientId: row.clientId,
    clientCode: row.client.clientCode,
    clientName: row.client.companyName,
    campaignId: row.campaignId,
    campaignCode: row.campaign?.campaignCode ?? null,
    campaignName: row.campaign?.name ?? null,
    title: row.title,
    creativeType: row.creativeType,
    platform: row.platform,
    scheduledDate: row.scheduledDate ? row.scheduledDate.toISOString() : null,
    status: row.status,
    assetUrl: row.assetUrl,
    caption: row.caption,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCreativeCatalogs(): Promise<CreativeCatalogData> {
  const [clients, campaigns] = await Promise.all([
    db.client.findMany({
      where: { archivedAt: null },
      orderBy: { companyName: "asc" },
      select: { id: true, clientCode: true, companyName: true },
    }),
    db.campaign.findMany({
      where: { archivedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        campaignCode: true,
        name: true,
        clientId: true,
        platform: true,
      },
    }),
  ]);

  return { clients, campaigns };
}

export async function listCreatives(
  query: Partial<CreativesQueryInput> = {}
): Promise<ListCreativesResult> {
  const where: Prisma.CreativeWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.creativeType) where.creativeType = query.creativeType;
  if (query.platform) where.platform = query.platform;
  if (query.clientId) where.clientId = query.clientId;
  if (query.campaignId) where.campaignId = query.campaignId;

  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { caption: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
      { campaign: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const countWhere: Prisma.CreativeWhereInput = {};
  if (query.campaignId) countWhere.campaignId = query.campaignId;
  if (query.clientId) countWhere.clientId = query.clientId;

  const [rows, groupedCounts] = await Promise.all([
    db.creative.findMany({
      where,
      orderBy: [{ scheduledDate: "asc" }, { createdAt: "desc" }],
      take: 200,
      select: CREATIVE_SELECT,
    }),
    db.creative.groupBy({
      by: ["status"],
      where: countWhere,
      _count: { _all: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(
    CREATIVE_STATUS_VALUES.map((st) => [st, 0])
  ) as Record<CreativeStatusValue, number>;

  for (const row of groupedCounts) {
    statusCounts[row.status] = row._count._all;
  }

  return {
    items: rows.map(serializeCreative),
    total: rows.length,
    statusCounts,
  };
}

async function validateClientAndCampaign(
  clientId: string,
  campaignId: string | null | undefined
) {
  const client = await db.client.findUnique({
    where: { id: clientId },
    select: { id: true, companyName: true, archivedAt: true },
  });
  if (!client || client.archivedAt) {
    throw new CreativeServiceError("Selected client is unavailable.", 400);
  }

  let validCampaignId: string | null = null;
  if (campaignId) {
    const campaign = await db.campaign.findUnique({
      where: { id: campaignId },
      select: { id: true, clientId: true, archivedAt: true },
    });
    if (!campaign || campaign.archivedAt) {
      throw new CreativeServiceError("Selected campaign is unavailable.", 400);
    }
    if (campaign.clientId !== clientId) {
      throw new CreativeServiceError(
        "Selected campaign belongs to a different client.",
        400
      );
    }
    validCampaignId = campaign.id;
  }

  return { client, validCampaignId };
}

export async function createCreative(
  input: CreateCreativeInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<CreativeRecord> {
  const { client, validCampaignId } = await validateClientAndCampaign(
    input.clientId,
    input.campaignId
  );

  const created = await db.$transaction(async (tx) => {
    const row = await tx.creative.create({
      data: {
        clientId: client.id,
        campaignId: validCampaignId,
        title: input.title,
        creativeType: input.creativeType,
        platform: input.platform ?? null,
        scheduledDate: input.scheduledDate
          ? new Date(input.scheduledDate)
          : null,
        status: input.status,
        assetUrl: input.assetUrl ?? null,
        caption: input.caption ?? null,
        notes: input.notes ?? null,
      },
      select: CREATIVE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "creative.created",
        entityType: "Creative",
        entityId: row.id,
        summary: `Created ${input.creativeType} creative '${row.title}' for ${client.companyName}`,
        metadata: {
          clientId: client.id,
          campaignId: validCampaignId,
          status: input.status,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeCreative(created);
}

export async function updateCreative(
  id: string,
  input: UpdateCreativeInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<CreativeRecord> {
  const existing = await db.creative.findUnique({
    where: { id },
    select: {
      id: true,
      clientId: true,
      campaignId: true,
      title: true,
      creativeType: true,
      platform: true,
      scheduledDate: true,
      status: true,
      assetUrl: true,
      caption: true,
      notes: true,
    },
  });

  if (!existing) {
    throw new CreativeServiceError("Creative asset not found.", 404);
  }

  const nextCampaignId =
    input.campaignId === undefined ? existing.campaignId : input.campaignId;

  if (nextCampaignId) {
    await validateClientAndCampaign(existing.clientId, nextCampaignId);
  }

  const nextScheduled =
    input.scheduledDate === undefined
      ? existing.scheduledDate
      : input.scheduledDate
        ? new Date(input.scheduledDate)
        : null;

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.creative.update({
      where: { id },
      data: {
        title: input.title ?? existing.title,
        campaignId: nextCampaignId,
        creativeType: input.creativeType ?? existing.creativeType,
        platform:
          input.platform === undefined ? existing.platform : input.platform,
        scheduledDate: nextScheduled,
        status: input.status ?? existing.status,
        assetUrl:
          input.assetUrl === undefined ? existing.assetUrl : input.assetUrl,
        caption: input.caption === undefined ? existing.caption : input.caption,
        notes: input.notes === undefined ? existing.notes : input.notes,
      },
      select: CREATIVE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action:
          input.status && input.status !== existing.status
            ? "creative.status_changed"
            : "creative.updated",
        entityType: "Creative",
        entityId: row.id,
        summary: `Updated creative '${row.title}' (${row.status})`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: row.status,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeCreative(updated);
}

export async function deleteCreative(
  id: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<void> {
  const existing = await db.creative.findUnique({
    where: { id },
    select: { id: true, title: true },
  });

  if (!existing) {
    throw new CreativeServiceError("Creative asset not found.", 404);
  }

  await db.$transaction(async (tx) => {
    await tx.creative.delete({ where: { id } });
    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "creative.deleted",
        entityType: "Creative",
        entityId: id,
        summary: `Deleted creative '${existing.title}'`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });
}
