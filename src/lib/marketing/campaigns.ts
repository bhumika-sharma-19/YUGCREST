import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  CAMPAIGN_STATUS_VALUES,
  type CampaignPlatformValue,
  type CampaignsQueryInput,
  type CampaignStatusValue,
  type CreateCampaignInput,
  type CreateCampaignMetricInput,
  type UpdateCampaignInput,
  type UpdateCampaignMetricInput,
} from "@/lib/marketing/schema";

export class CampaignServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "CampaignServiceError";
    this.status = status;
  }
}

export interface CampaignSummaryRecord {
  id: string;
  campaignCode: string;
  name: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  clientServiceId: string | null;
  clientServiceLabel: string | null;
  platform: CampaignPlatformValue;
  objective: string | null;
  plannedAdBudget: number | null;
  reportedAdSpend: number;
  reportedLeadsCount: number;
  reportedConversions: number;
  startDate: string | null;
  endDate: string | null;
  status: CampaignStatusValue;
  landingPageUrl: string | null;
  notes: string | null;
  metricsCount: number;
  creativesCount: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignMetricRecord {
  id: string;
  campaignId: string;
  reportingDate: string;
  source: CampaignPlatformValue;
  dataSource: "MANUAL" | "PLATFORM_INTEGRATION";
  adSpend: number;
  impressions: number;
  reach: number;
  clicks: number;
  leadsCount: number;
  conversions: number;
  cpc: number | null;
  ctr: number | null;
  cpl: number | null;
  conversionRate: number | null;
  roas: number | null;
  revenueAttributed: number | null;
  notes: string | null;
  createdAt: string;
}

export interface CampaignPerformanceTotals {
  adSpend: number;
  impressions: number;
  reach: number;
  clicks: number;
  leadsCount: number;
  conversions: number;
  revenueAttributed: number;
  avgCpc: number | null;
  avgCtr: number | null;
  avgCpl: number | null;
  avgConversionRate: number | null;
  roas: number | null;
  budgetUtilizationPercent: number | null;
}

export interface CampaignDetailRecord extends CampaignSummaryRecord {
  totals: CampaignPerformanceTotals;
  metrics: CampaignMetricRecord[];
}

export interface CampaignCatalogData {
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
  }>;
  clientServices: Array<{
    id: string;
    clientId: string;
    label: string;
    serviceName: string;
    status: string;
  }>;
}

export interface CampaignsKpis {
  totalCampaigns: number;
  activeCampaigns: number;
  totalPlannedAdBudget: number;
  totalReportedAdSpend: number;
}

export interface ListCampaignsResult {
  items: CampaignSummaryRecord[];
  total: number;
  statusCounts: Record<CampaignStatusValue, number>;
  kpis: CampaignsKpis;
}

const CAMPAIGN_SELECT = {
  id: true,
  campaignCode: true,
  name: true,
  clientId: true,
  clientServiceId: true,
  platform: true,
  objective: true,
  plannedAdBudget: true,
  startDate: true,
  endDate: true,
  status: true,
  landingPageUrl: true,
  notes: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  client: {
    select: { clientCode: true, companyName: true },
  },
  clientService: {
    select: {
      customName: true,
      service: { select: { name: true } },
    },
  },
  _count: {
    select: { metrics: true, creatives: true },
  },
} as const;

type CampaignRow = Prisma.CampaignGetPayload<{
  select: typeof CAMPAIGN_SELECT;
}>;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function generateCampaignCode(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-CMP-${datePart}-${randomPart}`;
}

function serializeCampaign(
  row: CampaignRow,
  metricTotals?: {
    adSpend: number;
    leadsCount: number;
    conversions: number;
  }
): CampaignSummaryRecord {
  const serviceLabel = row.clientService
    ? row.clientService.customName || row.clientService.service.name
    : null;

  return {
    id: row.id,
    campaignCode: row.campaignCode,
    name: row.name,
    clientId: row.clientId,
    clientCode: row.client.clientCode,
    clientName: row.client.companyName,
    clientServiceId: row.clientServiceId,
    clientServiceLabel: serviceLabel,
    platform: row.platform,
    objective: row.objective,
    plannedAdBudget:
      row.plannedAdBudget !== null ? Number(row.plannedAdBudget) : null,
    reportedAdSpend: metricTotals?.adSpend ?? 0,
    reportedLeadsCount: metricTotals?.leadsCount ?? 0,
    reportedConversions: metricTotals?.conversions ?? 0,
    startDate: row.startDate ? row.startDate.toISOString() : null,
    endDate: row.endDate ? row.endDate.toISOString() : null,
    status: row.status,
    landingPageUrl: row.landingPageUrl,
    notes: row.notes,
    metricsCount: row._count.metrics,
    creativesCount: row._count.creatives,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCampaignCatalogs(): Promise<CampaignCatalogData> {
  const [clients, clientServices] = await Promise.all([
    db.client.findMany({
      where: { archivedAt: null },
      orderBy: { companyName: "asc" },
      select: { id: true, clientCode: true, companyName: true },
    }),
    db.clientService.findMany({
      where: { status: { in: ["ACTIVE", "PAUSED"] } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        clientId: true,
        customName: true,
        status: true,
        service: { select: { name: true } },
      },
    }),
  ]);

  return {
    clients,
    clientServices: clientServices.map((cs) => ({
      id: cs.id,
      clientId: cs.clientId,
      label: cs.customName || cs.service.name,
      serviceName: cs.service.name,
      status: cs.status,
    })),
  };
}

export async function listCampaigns(
  query: Partial<CampaignsQueryInput> = {}
): Promise<ListCampaignsResult> {
  const archivedFilter: Prisma.CampaignWhereInput = query.includeArchived
    ? {}
    : { archivedAt: null };

  const where: Prisma.CampaignWhereInput = { ...archivedFilter };
  if (query.status) where.status = query.status;
  if (query.platform) where.platform = query.platform;
  if (query.clientId) where.clientId = query.clientId;

  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { campaignCode: { contains: q, mode: "insensitive" } },
      { name: { contains: q, mode: "insensitive" } },
      { objective: { contains: q, mode: "insensitive" } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [rows, groupedStatus, plannedBudgetAgg, metricSums] = await Promise.all([
    db.campaign.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      take: 150,
      select: CAMPAIGN_SELECT,
    }),
    db.campaign.groupBy({
      by: ["status"],
      where: archivedFilter,
      _count: { _all: true },
    }),
    db.campaign.aggregate({
      where: { archivedAt: null, status: { not: "CANCELLED" } },
      _sum: { plannedAdBudget: true },
    }),
    db.campaignMetric.groupBy({
      by: ["campaignId"],
      where: { campaign: { archivedAt: null } },
      _sum: {
        adSpend: true,
        leadsCount: true,
        conversions: true,
      },
    }),
  ]);

  const metricMap = new Map<
    string,
    { adSpend: number; leadsCount: number; conversions: number }
  >();
  let totalReportedAdSpend = 0;

  for (const m of metricSums) {
    const spend = round2(Number(m._sum.adSpend ?? 0));
    totalReportedAdSpend = round2(totalReportedAdSpend + spend);
    metricMap.set(m.campaignId, {
      adSpend: spend,
      leadsCount: m._sum.leadsCount ?? 0,
      conversions: m._sum.conversions ?? 0,
    });
  }

  const statusCounts = Object.fromEntries(
    CAMPAIGN_STATUS_VALUES.map((st) => [st, 0])
  ) as Record<CampaignStatusValue, number>;

  let totalCampaigns = 0;
  for (const row of groupedStatus) {
    statusCounts[row.status] = row._count._all;
    totalCampaigns += row._count._all;
  }

  return {
    items: rows.map((row) => serializeCampaign(row, metricMap.get(row.id))),
    total: rows.length,
    statusCounts,
    kpis: {
      totalCampaigns,
      activeCampaigns: statusCounts.ACTIVE,
      totalPlannedAdBudget: round2(
        Number(plannedBudgetAgg._sum.plannedAdBudget ?? 0)
      ),
      totalReportedAdSpend,
    },
  };
}

export async function getCampaignSummary(
  id: string
): Promise<CampaignSummaryRecord | null> {
  const [row, metricAgg] = await Promise.all([
    db.campaign.findUnique({
      where: { id },
      select: CAMPAIGN_SELECT,
    }),
    db.campaignMetric.aggregate({
      where: { campaignId: id },
      _sum: { adSpend: true, leadsCount: true, conversions: true },
    }),
  ]);

  if (!row) return null;

  return serializeCampaign(row, {
    adSpend: round2(Number(metricAgg._sum.adSpend ?? 0)),
    leadsCount: metricAgg._sum.leadsCount ?? 0,
    conversions: metricAgg._sum.conversions ?? 0,
  });
}

async function validateClientAndService(
  clientId: string,
  clientServiceId: string | null | undefined
) {
  const client = await db.client.findUnique({
    where: { id: clientId },
    select: { id: true, companyName: true, archivedAt: true },
  });
  if (!client || client.archivedAt) {
    throw new CampaignServiceError("Selected client is unavailable.", 400);
  }

  let validServiceId: string | null = null;
  if (clientServiceId) {
    const cs = await db.clientService.findUnique({
      where: { id: clientServiceId },
      select: { id: true, clientId: true },
    });
    if (!cs || cs.clientId !== clientId) {
      throw new CampaignServiceError(
        "Selected client service does not belong to this client.",
        400
      );
    }
    validServiceId = cs.id;
  }

  return { client, validServiceId };
}

export async function createCampaign(
  input: CreateCampaignInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<CampaignSummaryRecord> {
  const { client, validServiceId } = await validateClientAndService(
    input.clientId,
    input.clientServiceId
  );

  let campaignCode = generateCampaignCode();
  const existing = await db.campaign.findUnique({
    where: { campaignCode },
    select: { id: true },
  });
  if (existing) campaignCode = generateCampaignCode();

  const created = await db.$transaction(async (tx) => {
    const row = await tx.campaign.create({
      data: {
        campaignCode,
        name: input.name,
        clientId: client.id,
        clientServiceId: validServiceId,
        assignedToId: input.assignedToId ?? null,
        platform: input.platform,
        objective: input.objective ?? null,
        plannedAdBudget:
          input.plannedAdBudget !== undefined
            ? round2(input.plannedAdBudget)
            : null,
        startDate: input.startDate ? new Date(input.startDate) : null,
        endDate: input.endDate ? new Date(input.endDate) : null,
        status: input.status,
        landingPageUrl: input.landingPageUrl ?? null,
        notes: input.notes ?? null,
      },
      select: CAMPAIGN_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "campaign.created",
        entityType: "Campaign",
        entityId: row.id,
        summary: `Created ${input.platform} campaign ${campaignCode} '${row.name}' for ${client.companyName}`,
        metadata: {
          campaignCode,
          clientId: client.id,
          platform: input.platform,
          plannedAdBudget: input.plannedAdBudget ?? null,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeCampaign(created);
}

export async function updateCampaign(
  id: string,
  input: UpdateCampaignInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<CampaignSummaryRecord> {
  const existing = await db.campaign.findUnique({
    where: { id },
    select: {
      id: true,
      campaignCode: true,
      name: true,
      clientId: true,
      clientServiceId: true,
      platform: true,
      objective: true,
      plannedAdBudget: true,
      startDate: true,
      endDate: true,
      status: true,
      landingPageUrl: true,
      notes: true,
    },
  });

  if (!existing) {
    throw new CampaignServiceError("Campaign not found.", 404);
  }

  if (input.action === "archive") {
    await db.$transaction(async (tx) => {
      await tx.campaign.update({
        where: { id },
        data: { archivedAt: new Date() },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "campaign.archived",
          entityType: "Campaign",
          entityId: id,
          summary: `Archived campaign ${existing.campaignCode} '${existing.name}'`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });
    const detail = await getCampaignSummary(id);
    if (!detail) throw new CampaignServiceError("Campaign not found.", 404);
    return detail;
  }

  if (input.action === "restore") {
    await db.$transaction(async (tx) => {
      await tx.campaign.update({
        where: { id },
        data: { archivedAt: null },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "campaign.restored",
          entityType: "Campaign",
          entityId: id,
          summary: `Restored campaign ${existing.campaignCode} '${existing.name}'`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });
    const detail = await getCampaignSummary(id);
    if (!detail) throw new CampaignServiceError("Campaign not found.", 404);
    return detail;
  }

  const nextStart =
    input.startDate === undefined
      ? existing.startDate
      : input.startDate
        ? new Date(input.startDate)
        : null;
  const nextEnd =
    input.endDate === undefined
      ? existing.endDate
      : input.endDate
        ? new Date(input.endDate)
        : null;

  if (nextStart && nextEnd && nextEnd.getTime() < nextStart.getTime()) {
    throw new CampaignServiceError(
      "End date must be on or after the start date.",
      400
    );
  }

  const nextServiceId =
    input.clientServiceId === undefined
      ? existing.clientServiceId
      : input.clientServiceId;

  if (nextServiceId) {
    await validateClientAndService(existing.clientId, nextServiceId);
  }

  await db.$transaction(async (tx) => {
    await tx.campaign.update({
      where: { id },
      data: {
        name: input.name ?? existing.name,
        clientServiceId: nextServiceId,
        platform: input.platform ?? existing.platform,
        objective:
          input.objective === undefined ? existing.objective : input.objective,
        plannedAdBudget:
          input.plannedAdBudget === undefined
            ? existing.plannedAdBudget
            : input.plannedAdBudget !== null
              ? round2(input.plannedAdBudget)
              : null,
        startDate: nextStart,
        endDate: nextEnd,
        status: input.status ?? existing.status,
        landingPageUrl:
          input.landingPageUrl === undefined
            ? existing.landingPageUrl
            : input.landingPageUrl,
        notes: input.notes === undefined ? existing.notes : input.notes,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "campaign.updated",
        entityType: "Campaign",
        entityId: id,
        summary: `Updated campaign ${existing.campaignCode} '${input.name ?? existing.name}'`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });

  const detail = await getCampaignSummary(id);
  if (!detail) throw new CampaignServiceError("Campaign not found.", 404);
  return detail;
}

export function computeMetricRatios(values: {
  adSpend: number;
  impressions: number;
  clicks: number;
  leadsCount: number;
  conversions: number;
  revenueAttributed: number | null;
}) {
  const cpc = values.clicks > 0 ? round2(values.adSpend / values.clicks) : null;
  const ctr =
    values.impressions > 0
      ? round2((values.clicks / values.impressions) * 100)
      : null;
  const cpl =
    values.leadsCount > 0 ? round2(values.adSpend / values.leadsCount) : null;
  const conversionRate =
    values.clicks > 0
      ? round2((values.conversions / values.clicks) * 100)
      : null;
  const roas =
    values.adSpend > 0 && values.revenueAttributed !== null
      ? round2(values.revenueAttributed / values.adSpend)
      : null;

  return { cpc, ctr, cpl, conversionRate, roas };
}

function serializeCampaignMetric(row: {
  id: string;
  campaignId: string;
  reportingDate: Date;
  source: CampaignPlatformValue;
  dataSource: "MANUAL" | "PLATFORM_INTEGRATION";
  adSpend: Prisma.Decimal;
  impressions: number;
  reach: number;
  clicks: number;
  leadsCount: number;
  conversions: number;
  cpc: Prisma.Decimal | null;
  ctr: Prisma.Decimal | null;
  cpl: Prisma.Decimal | null;
  conversionRate: Prisma.Decimal | null;
  roas: Prisma.Decimal | null;
  revenueAttributed: Prisma.Decimal | null;
  notes: string | null;
  createdAt: Date;
}): CampaignMetricRecord {
  return {
    id: row.id,
    campaignId: row.campaignId,
    reportingDate: row.reportingDate.toISOString(),
    source: row.source,
    dataSource: row.dataSource,
    adSpend: Number(row.adSpend),
    impressions: row.impressions,
    reach: row.reach,
    clicks: row.clicks,
    leadsCount: row.leadsCount,
    conversions: row.conversions,
    cpc: row.cpc !== null ? Number(row.cpc) : null,
    ctr: row.ctr !== null ? Number(row.ctr) : null,
    cpl: row.cpl !== null ? Number(row.cpl) : null,
    conversionRate:
      row.conversionRate !== null ? Number(row.conversionRate) : null,
    roas: row.roas !== null ? Number(row.roas) : null,
    revenueAttributed:
      row.revenueAttributed !== null ? Number(row.revenueAttributed) : null,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getCampaignDetail(
  id: string
): Promise<CampaignDetailRecord | null> {
  const [summary, metricRows] = await Promise.all([
    getCampaignSummary(id),
    db.campaignMetric.findMany({
      where: { campaignId: id },
      orderBy: [{ reportingDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  if (!summary) return null;

  const metrics = metricRows.map(serializeCampaignMetric);
  let adSpend = 0;
  let impressions = 0;
  let reach = 0;
  let clicks = 0;
  let leadsCount = 0;
  let conversions = 0;
  let revenueAttributed = 0;

  for (const m of metrics) {
    adSpend = round2(adSpend + m.adSpend);
    impressions += m.impressions;
    reach += m.reach;
    clicks += m.clicks;
    leadsCount += m.leadsCount;
    conversions += m.conversions;
    revenueAttributed = round2(revenueAttributed + (m.revenueAttributed ?? 0));
  }

  const ratios = computeMetricRatios({
    adSpend,
    impressions,
    clicks,
    leadsCount,
    conversions,
    revenueAttributed: revenueAttributed > 0 ? revenueAttributed : null,
  });

  const budgetUtilizationPercent =
    summary.plannedAdBudget && summary.plannedAdBudget > 0
      ? Math.round((adSpend / summary.plannedAdBudget) * 1000) / 10
      : null;

  return {
    ...summary,
    totals: {
      adSpend,
      impressions,
      reach,
      clicks,
      leadsCount,
      conversions,
      revenueAttributed,
      avgCpc: ratios.cpc,
      avgCtr: ratios.ctr,
      avgCpl: ratios.cpl,
      avgConversionRate: ratios.conversionRate,
      roas: ratios.roas,
      budgetUtilizationPercent,
    },
    metrics,
  };
}

export async function createCampaignMetric(
  campaignId: string,
  input: CreateCampaignMetricInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<CampaignMetricRecord> {
  const campaign = await db.campaign.findUnique({
    where: { id: campaignId },
    select: { id: true, campaignCode: true, name: true, archivedAt: true },
  });

  if (!campaign || campaign.archivedAt) {
    throw new CampaignServiceError("Campaign is unavailable.", 404);
  }

  const normalizedDate = new Date(input.reportingDate.slice(0, 10));
  const duplicate = await db.campaignMetric.findUnique({
    where: {
      campaignId_reportingDate_source: {
        campaignId,
        reportingDate: normalizedDate,
        source: input.source,
      },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new CampaignServiceError(
      `Metrics already logged for ${input.source} on ${input.reportingDate.slice(0, 10)}. Edit the existing entry instead.`,
      400
    );
  }

  const adSpend = round2(input.adSpend);
  const revenueAttributed =
    input.revenueAttributed !== undefined && input.revenueAttributed !== null
      ? round2(input.revenueAttributed)
      : null;

  const ratios = computeMetricRatios({
    adSpend,
    impressions: input.impressions,
    clicks: input.clicks,
    leadsCount: input.leadsCount,
    conversions: input.conversions,
    revenueAttributed,
  });

  const created = await db.$transaction(async (tx) => {
    const row = await tx.campaignMetric.create({
      data: {
        campaignId,
        reportingDate: normalizedDate,
        source: input.source,
        dataSource: input.dataSource,
        adSpend,
        impressions: input.impressions,
        reach: input.reach,
        clicks: input.clicks,
        leadsCount: input.leadsCount,
        conversions: input.conversions,
        cpc: ratios.cpc,
        ctr: ratios.ctr,
        cpl: ratios.cpl,
        conversionRate: ratios.conversionRate,
        roas: ratios.roas,
        revenueAttributed,
        notes: input.notes ?? null,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "campaign_metric.created",
        entityType: "CampaignMetric",
        entityId: row.id,
        summary: `Logged ${input.source} metrics for ${campaign.campaignCode} (${input.reportingDate.slice(0, 10)}, ad spend ₹${adSpend})`,
        metadata: {
          campaignId,
          source: input.source,
          adSpend,
          leadsCount: input.leadsCount,
          conversions: input.conversions,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeCampaignMetric(created);
}

export async function updateCampaignMetric(
  metricId: string,
  input: UpdateCampaignMetricInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<CampaignMetricRecord> {
  const existing = await db.campaignMetric.findUnique({
    where: { id: metricId },
    include: { campaign: { select: { campaignCode: true } } },
  });

  if (!existing) {
    throw new CampaignServiceError("Metric entry not found.", 404);
  }

  const nextAdSpend =
    input.adSpend !== undefined ? round2(input.adSpend) : Number(existing.adSpend);
  const nextImpressions = input.impressions ?? existing.impressions;
  const nextReach = input.reach ?? existing.reach;
  const nextClicks = input.clicks ?? existing.clicks;
  const nextLeads = input.leadsCount ?? existing.leadsCount;
  const nextConversions = input.conversions ?? existing.conversions;
  const nextRevenue =
    input.revenueAttributed === undefined
      ? existing.revenueAttributed !== null
        ? Number(existing.revenueAttributed)
        : null
      : input.revenueAttributed !== null
        ? round2(input.revenueAttributed)
        : null;

  const ratios = computeMetricRatios({
    adSpend: nextAdSpend,
    impressions: nextImpressions,
    clicks: nextClicks,
    leadsCount: nextLeads,
    conversions: nextConversions,
    revenueAttributed: nextRevenue,
  });

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.campaignMetric.update({
      where: { id: metricId },
      data: {
        adSpend: nextAdSpend,
        impressions: nextImpressions,
        reach: nextReach,
        clicks: nextClicks,
        leadsCount: nextLeads,
        conversions: nextConversions,
        cpc: ratios.cpc,
        ctr: ratios.ctr,
        cpl: ratios.cpl,
        conversionRate: ratios.conversionRate,
        roas: ratios.roas,
        revenueAttributed: nextRevenue,
        notes: input.notes === undefined ? existing.notes : input.notes,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "campaign_metric.updated",
        entityType: "CampaignMetric",
        entityId: metricId,
        summary: `Updated metrics for ${existing.campaign.campaignCode} (${existing.reportingDate.toISOString().slice(0, 10)})`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeCampaignMetric(updated);
}

export async function deleteCampaignMetric(
  metricId: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<void> {
  const existing = await db.campaignMetric.findUnique({
    where: { id: metricId },
    include: { campaign: { select: { campaignCode: true } } },
  });

  if (!existing) {
    throw new CampaignServiceError("Metric entry not found.", 404);
  }

  await db.$transaction(async (tx) => {
    await tx.campaignMetric.delete({ where: { id: metricId } });
    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "campaign_metric.deleted",
        entityType: "CampaignMetric",
        entityId: metricId,
        summary: `Deleted ${existing.source} metric log for ${existing.campaign.campaignCode} (${existing.reportingDate.toISOString().slice(0, 10)})`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });
}
