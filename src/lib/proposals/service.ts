import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import {
  PROPOSAL_STATUS_VALUES,
  type CreateProposalInput,
  type ProposalItemInput,
  type ProposalStatusValue,
  type ProposalsQueryInput,
  type UpdateProposalInput,
} from "@/lib/proposals/schema";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";

export class ProposalServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ProposalServiceError";
    this.status = status;
  }
}

export interface ProposalItemRecord {
  id: string;
  serviceId: string | null;
  serviceName: string | null;
  packageId: string | null;
  packageName: string | null;
  title: string;
  description: string | null;
  deliverablesSnapshot: string[];
  billingType: "RETAINER" | "ONE_TIME" | "CUSTOM";
  billingFrequency: "MONTHLY" | "QUARTERLY" | "YEARLY" | "ONE_TIME" | "CUSTOM";
  quantity: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  sortOrder: number;
}

export interface ProposalSummaryRecord {
  id: string;
  proposalNumber: string;
  title: string;
  leadId: string | null;
  leadCode: string | null;
  leadName: string | null;
  clientId: string | null;
  clientCode: string | null;
  clientName: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  validUntil: string;
  status: ProposalStatusValue;
  itemsCount: number;
  hasContract: boolean;
  contractId: string | null;
  contractNumber: string | null;
  createdByUserName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalDetailRecord extends ProposalSummaryRecord {
  scopeSummary: string | null;
  paymentTerms: string | null;
  termsAndConditions: string | null;
  revisionOfId: string | null;
  notes: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  rejectedAt: string | null;
  items: ProposalItemRecord[];
  contract: {
    id: string;
    contractNumber: string;
    status: string;
  } | null;
}

export interface ProposalCatalogData {
  leads: Array<{
    id: string;
    leadCode: string;
    fullName: string;
    businessName: string | null;
    status: string;
  }>;
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
  }>;
  services: Array<{
    id: string;
    name: string;
    category: string;
    billingType: "RETAINER" | "ONE_TIME" | "CUSTOM";
    basePrice: number | null;
    deliverables: string[];
    packages: Array<{
      id: string;
      name: string;
      price: number;
      billingFrequency:
        | "MONTHLY"
        | "QUARTERLY"
        | "YEARLY"
        | "ONE_TIME"
        | "CUSTOM";
      deliverables: string[];
    }>;
  }>;
}

export interface ListProposalsResult {
  items: ProposalSummaryRecord[];
  total: number;
  statusCounts: Record<ProposalStatusValue, number>;
}

const PROPOSAL_SUMMARY_SELECT = {
  id: true,
  proposalNumber: true,
  title: true,
  leadId: true,
  clientId: true,
  subtotal: true,
  discountAmount: true,
  taxAmount: true,
  totalAmount: true,
  validUntil: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  lead: {
    select: { leadCode: true, fullName: true },
  },
  client: {
    select: { clientCode: true, companyName: true },
  },
  createdByUser: {
    select: { name: true },
  },
  contract: {
    select: { id: true, contractNumber: true, status: true },
  },
  _count: {
    select: { items: true },
  },
} as const;

type ProposalSummaryRow = Prisma.ProposalGetPayload<{
  select: typeof PROPOSAL_SUMMARY_SELECT;
}>;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeDeliverablesJson(raw: Prisma.JsonValue | null): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter((entry) => entry.length > 0);
}

function generateProposalNumber(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-PRP-${datePart}-${randomPart}`;
}

function serializeProposalSummary(
  row: ProposalSummaryRow
): ProposalSummaryRecord {
  return {
    id: row.id,
    proposalNumber: row.proposalNumber,
    title: row.title,
    leadId: row.leadId,
    leadCode: row.lead?.leadCode ?? null,
    leadName: row.lead?.fullName ?? null,
    clientId: row.clientId,
    clientCode: row.client?.clientCode ?? null,
    clientName: row.client?.companyName ?? null,
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discountAmount),
    taxAmount: Number(row.taxAmount),
    totalAmount: Number(row.totalAmount),
    validUntil: row.validUntil.toISOString(),
    status: row.status,
    itemsCount: row._count.items,
    hasContract: Boolean(row.contract),
    contractId: row.contract?.id ?? null,
    contractNumber: row.contract?.contractNumber ?? null,
    createdByUserName: row.createdByUser?.name ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function computeProposalFinancials(
  items: ProposalItemInput[],
  discountAmount: number,
  taxAmount: number
) {
  const computedItems = items.map((item, idx) => {
    const gross = round2(item.quantity * item.unitPrice);
    const cleanDiscount = Math.min(gross, Math.max(0, round2(item.discount)));
    const lineTotal = Math.max(0, round2(gross - cleanDiscount));
    return {
      ...item,
      discount: cleanDiscount,
      lineTotal,
      sortOrder: idx,
    };
  });

  const subtotal = round2(
    computedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );
  const clampedDiscount = Math.min(subtotal, Math.max(0, round2(discountAmount)));
  const netBeforeTax = Math.max(0, round2(subtotal - clampedDiscount));
  const cleanTax = Math.max(0, round2(taxAmount));
  const totalAmount = round2(netBeforeTax + cleanTax);

  return {
    computedItems,
    subtotal,
    discountAmount: clampedDiscount,
    taxAmount: cleanTax,
    totalAmount,
  };
}

async function resolveItemCatalogSnapshots(items: ProposalItemInput[]) {
  const serviceIds = Array.from(
    new Set(items.map((i) => i.serviceId).filter((v): v is string => Boolean(v)))
  );
  const packageIds = Array.from(
    new Set(items.map((i) => i.packageId).filter((v): v is string => Boolean(v)))
  );

  const [services, packages] = await Promise.all([
    serviceIds.length > 0
      ? db.service.findMany({
          where: { id: { in: serviceIds } },
          select: { id: true, deliverables: true },
        })
      : Promise.resolve([]),
    packageIds.length > 0
      ? db.package.findMany({
          where: { id: { in: packageIds } },
          select: { id: true, serviceId: true, deliverables: true },
        })
      : Promise.resolve([]),
  ]);

  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const packageMap = new Map(packages.map((p) => [p.id, p]));

  for (const item of items) {
    if (item.serviceId && !serviceMap.has(item.serviceId)) {
      throw new ProposalServiceError(
        `Referenced service on '${item.title}' was not found.`,
        400
      );
    }
    if (item.packageId) {
      const pkg = packageMap.get(item.packageId);
      if (!pkg) {
        throw new ProposalServiceError(
          `Referenced package on '${item.title}' was not found.`,
          400
        );
      }
      if (item.serviceId && pkg.serviceId !== item.serviceId) {
        throw new ProposalServiceError(
          `Package on '${item.title}' does not belong to the selected service.`,
          400
        );
      }
    }
  }

  return { serviceMap, packageMap };
}

export async function listProposalCatalogs(): Promise<ProposalCatalogData> {
  const [leads, clients, services] = await Promise.all([
    db.lead.findMany({
      where: { archivedAt: null, status: { not: "LOST" } },
      orderBy: { enquiryDate: "desc" },
      take: 100,
      select: {
        id: true,
        leadCode: true,
        fullName: true,
        businessName: true,
        status: true,
      },
    }),
    db.client.findMany({
      where: { archivedAt: null },
      orderBy: { companyName: "asc" },
      take: 100,
      select: {
        id: true,
        clientCode: true,
        companyName: true,
      },
    }),
    db.service.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        category: true,
        billingType: true,
        basePrice: true,
        deliverables: true,
        packages: {
          where: { status: "ACTIVE" },
          orderBy: { price: "asc" },
          select: {
            id: true,
            name: true,
            price: true,
            billingFrequency: true,
            deliverables: true,
          },
        },
      },
    }),
  ]);

  return {
    leads,
    clients,
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      billingType: s.billingType,
      basePrice: s.basePrice !== null ? Number(s.basePrice) : null,
      deliverables: normalizeDeliverablesJson(s.deliverables),
      packages: s.packages.map((p) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        billingFrequency: p.billingFrequency,
        deliverables: normalizeDeliverablesJson(p.deliverables),
      })),
    })),
  };
}

function buildProposalsWhere(
  query: Partial<ProposalsQueryInput>,
  options?: { omitStatus?: boolean }
): Prisma.ProposalWhereInput {
  const where: Prisma.ProposalWhereInput = {};

  if (!options?.omitStatus && query.status) {
    where.status = query.status;
  }
  if (query.leadId) where.leadId = query.leadId;
  if (query.clientId) where.clientId = query.clientId;

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { proposalNumber: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
      { lead: { fullName: { contains: q, mode: "insensitive" } } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
    ];
  }

  return where;
}

export async function listProposals(
  query: Partial<ProposalsQueryInput> = {}
): Promise<ListProposalsResult> {
  const where = buildProposalsWhere(query);
  const countsWhere = buildProposalsWhere(query, { omitStatus: true });

  const [rows, groupedCounts] = await Promise.all([
    db.proposal.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: PROPOSAL_SUMMARY_SELECT,
    }),
    db.proposal.groupBy({
      by: ["status"],
      where: countsWhere,
      _count: { _all: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(
    PROPOSAL_STATUS_VALUES.map((st) => [st, 0])
  ) as Record<ProposalStatusValue, number>;

  for (const entry of groupedCounts) {
    statusCounts[entry.status] = entry._count._all;
  }

  return {
    items: rows.map(serializeProposalSummary),
    total: rows.length,
    statusCounts,
  };
}

export async function getProposalDetail(
  id: string
): Promise<ProposalDetailRecord | null> {
  const row = await db.proposal.findUnique({
    where: { id },
    select: {
      ...PROPOSAL_SUMMARY_SELECT,
      scopeSummary: true,
      paymentTerms: true,
      termsAndConditions: true,
      revisionOfId: true,
      notes: true,
      sentAt: true,
      viewedAt: true,
      acceptedAt: true,
      rejectedAt: true,
      items: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          serviceId: true,
          packageId: true,
          title: true,
          description: true,
          deliverablesSnapshot: true,
          billingType: true,
          billingFrequency: true,
          quantity: true,
          unitPrice: true,
          discount: true,
          lineTotal: true,
          sortOrder: true,
          service: { select: { name: true } },
          package: { select: { name: true } },
        },
      },
    },
  });

  if (!row) return null;

  return {
    ...serializeProposalSummary(row),
    scopeSummary: row.scopeSummary,
    paymentTerms: row.paymentTerms,
    termsAndConditions: row.termsAndConditions,
    revisionOfId: row.revisionOfId,
    notes: row.notes,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    viewedAt: row.viewedAt ? row.viewedAt.toISOString() : null,
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    rejectedAt: row.rejectedAt ? row.rejectedAt.toISOString() : null,
    contract: row.contract,
    items: row.items.map((item) => ({
      id: item.id,
      serviceId: item.serviceId,
      serviceName: item.service?.name ?? null,
      packageId: item.packageId,
      packageName: item.package?.name ?? null,
      title: item.title,
      description: item.description,
      deliverablesSnapshot: normalizeDeliverablesJson(
        item.deliverablesSnapshot
      ),
      billingType: item.billingType,
      billingFrequency: item.billingFrequency,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount),
      lineTotal: Number(item.lineTotal),
      sortOrder: item.sortOrder,
    })),
  };
}

export async function createProposal(
  input: CreateProposalInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ProposalDetailRecord> {
  if (!input.leadId && !input.clientId) {
    throw new ProposalServiceError(
      "Select a target Lead or Client for this proposal.",
      400
    );
  }

  const [lead, client, snapshots] = await Promise.all([
    input.leadId
      ? db.lead.findUnique({
          where: { id: input.leadId },
          select: { id: true, leadCode: true, status: true },
        })
      : Promise.resolve(null),
    input.clientId
      ? db.client.findUnique({
          where: { id: input.clientId },
          select: { id: true, clientCode: true },
        })
      : Promise.resolve(null),
    resolveItemCatalogSnapshots(input.items),
  ]);

  if (input.leadId && !lead) {
    throw new ProposalServiceError("Selected lead was not found.", 400);
  }
  if (input.clientId && !client) {
    throw new ProposalServiceError("Selected client was not found.", 400);
  }

  const financials = computeProposalFinancials(
    input.items,
    input.discountAmount,
    input.taxAmount
  );
  const proposalNumber = generateProposalNumber();

  const created = await db.$transaction(async (tx) => {
    const proposal = await tx.proposal.create({
      data: {
        proposalNumber,
        title: input.title,
        leadId: lead?.id ?? null,
        clientId: client?.id ?? null,
        createdByUserId: actor.user.id,
        scopeSummary: input.scopeSummary ?? null,
        paymentTerms: input.paymentTerms ?? null,
        termsAndConditions: input.termsAndConditions ?? null,
        subtotal: financials.subtotal,
        discountAmount: financials.discountAmount,
        taxAmount: financials.taxAmount,
        totalAmount: financials.totalAmount,
        validUntil: new Date(input.validUntil),
        status: input.status,
        sentAt: input.status === "SENT" ? new Date() : null,
        notes: input.notes ?? null,
        items: {
          create: financials.computedItems.map((item) => {
            const pkgDeliv = item.packageId
              ? snapshots.packageMap.get(item.packageId)?.deliverables
              : undefined;
            const svcDeliv = item.serviceId
              ? snapshots.serviceMap.get(item.serviceId)?.deliverables
              : undefined;

            return {
              serviceId: item.serviceId ?? null,
              packageId: item.packageId ?? null,
              title: item.title,
              description: item.description ?? null,
              deliverablesSnapshot: (pkgDeliv ??
                svcDeliv ??
                undefined) as Prisma.InputJsonValue | undefined,
              billingType: item.billingType,
              billingFrequency: item.billingFrequency,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount,
              lineTotal: item.lineTotal,
              sortOrder: item.sortOrder,
            };
          }),
        },
      },
      select: { id: true },
    });

    if (lead) {
      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          createdByUserId: actor.user.id,
          type: "SYSTEM",
          subject: `Proposal ${proposalNumber} created (${input.status})`,
          description: `${input.title} — Total ₹${financials.totalAmount}`,
          completedAt: new Date(),
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "proposal.created",
        entityType: "Proposal",
        entityId: proposal.id,
        summary: `Created proposal ${proposalNumber} (${input.title})`,
        metadata: {
          proposalNumber,
          totalAmount: financials.totalAmount,
          status: input.status,
          leadId: lead?.id ?? null,
          clientId: client?.id ?? null,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return proposal;
  }, INTERACTIVE_TX_OPTIONS);

  const detail = await getProposalDetail(created.id);
  if (!detail) {
    throw new ProposalServiceError("Unable to load created proposal.", 500);
  }
  return detail;
}

export async function updateProposal(
  id: string,
  input: UpdateProposalInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<
  | { deleted: true }
  | { deleted: false; proposal: ProposalDetailRecord; revisedProposalId?: string }
> {
  const existing = await db.proposal.findUnique({
    where: { id },
    select: {
      id: true,
      proposalNumber: true,
      title: true,
      status: true,
      leadId: true,
      clientId: true,
      scopeSummary: true,
      paymentTerms: true,
      termsAndConditions: true,
      subtotal: true,
      discountAmount: true,
      taxAmount: true,
      validUntil: true,
      notes: true,
      sentAt: true,
      viewedAt: true,
      acceptedAt: true,
      rejectedAt: true,
      contract: { select: { id: true } },
      items: {
        orderBy: { sortOrder: "asc" },
        select: {
          serviceId: true,
          packageId: true,
          title: true,
          description: true,
          deliverablesSnapshot: true,
          billingType: true,
          billingFrequency: true,
          quantity: true,
          unitPrice: true,
          discount: true,
          lineTotal: true,
          sortOrder: true,
        },
      },
    },
  });

  if (!existing) {
    throw new ProposalServiceError("Proposal not found.", 404);
  }

  if (input.action === "delete") {
    if (existing.status !== "DRAFT" || existing.contract) {
      throw new ProposalServiceError(
        "Only Draft proposals without a linked contract can be deleted.",
        400
      );
    }

    await db.$transaction(async (tx) => {
      await tx.proposal.delete({ where: { id } });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "proposal.deleted",
          entityType: "Proposal",
          entityId: id,
          summary: `Deleted draft proposal ${existing.proposalNumber}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    }, INTERACTIVE_TX_OPTIONS);

    return { deleted: true };
  }

  if (input.action === "revise") {
    if (existing.status === "ACCEPTED" || existing.contract) {
      throw new ProposalServiceError(
        "Accepted proposals or proposals linked to a contract cannot be replaced directly; create a new proposal instead.",
        400
      );
    }

    const newNumber = generateProposalNumber();
    const revisedId = await db.$transaction(async (tx) => {
      const createdRevision = await tx.proposal.create({
        data: {
          proposalNumber: newNumber,
          title: `${existing.title} (Revised)`.slice(0, 180),
          leadId: existing.leadId,
          clientId: existing.clientId,
          createdByUserId: actor.user.id,
          revisionOfId: existing.id,
          scopeSummary: existing.scopeSummary,
          paymentTerms: existing.paymentTerms,
          termsAndConditions: existing.termsAndConditions,
          subtotal: existing.subtotal,
          discountAmount: existing.discountAmount,
          taxAmount: existing.taxAmount,
          totalAmount: round2(
            Number(existing.subtotal) -
              Number(existing.discountAmount) +
              Number(existing.taxAmount)
          ),
          validUntil: new Date(Date.now() + 14 * 86_400_000),
          status: "DRAFT",
          notes: existing.notes,
          items: {
            create: existing.items.map((item) => ({
              serviceId: item.serviceId,
              packageId: item.packageId,
              title: item.title,
              description: item.description,
              deliverablesSnapshot:
                (item.deliverablesSnapshot as Prisma.InputJsonValue | null) ??
                undefined,
              billingType: item.billingType,
              billingFrequency: item.billingFrequency,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount,
              lineTotal: item.lineTotal,
              sortOrder: item.sortOrder,
            })),
          },
        },
        select: { id: true },
      });

      await tx.proposal.update({
        where: { id },
        data: { status: "REVISED" },
      });

      if (existing.leadId) {
        await tx.leadActivity.create({
          data: {
            leadId: existing.leadId,
            createdByUserId: actor.user.id,
            type: "SYSTEM",
            subject: `Proposal ${existing.proposalNumber} revised into ${newNumber}`,
            description: "Original proposal preserved in history as REVISED.",
            completedAt: new Date(),
          },
        });
      }

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "proposal.revised",
          entityType: "Proposal",
          entityId: id,
          summary: `Created revision ${newNumber} from proposal ${existing.proposalNumber}`,
          metadata: { revisedProposalId: createdRevision.id, newNumber },
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return createdRevision.id;
    }, INTERACTIVE_TX_OPTIONS);

    const detail = await getProposalDetail(revisedId);
    if (!detail) {
      throw new ProposalServiceError("Unable to load revised proposal.", 500);
    }
    return { deleted: false, proposal: detail, revisedProposalId: revisedId };
  }

  const nextLeadId =
    input.leadId !== undefined ? input.leadId : existing.leadId;
  const nextClientId =
    input.clientId !== undefined ? input.clientId : existing.clientId;

  if (!nextLeadId && !nextClientId) {
    throw new ProposalServiceError(
      "Proposal must remain linked to a Lead or Client.",
      400
    );
  }

  const itemsForCalc: ProposalItemInput[] =
    input.items ??
    existing.items.map((item) => ({
      serviceId: item.serviceId ?? undefined,
      packageId: item.packageId ?? undefined,
      title: item.title,
      description: item.description ?? undefined,
      billingType: item.billingType,
      billingFrequency: item.billingFrequency,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount),
    }));

  const snapshots = input.items
    ? await resolveItemCatalogSnapshots(input.items)
    : null;

  const financials = computeProposalFinancials(
    itemsForCalc,
    input.discountAmount ?? Number(existing.discountAmount),
    input.taxAmount ?? Number(existing.taxAmount)
  );

  const data: Prisma.ProposalUncheckedUpdateInput = {
    subtotal: financials.subtotal,
    discountAmount: financials.discountAmount,
    taxAmount: financials.taxAmount,
    totalAmount: financials.totalAmount,
  };

  if (input.title !== undefined) data.title = input.title;
  if (input.leadId !== undefined) data.leadId = input.leadId;
  if (input.clientId !== undefined) data.clientId = input.clientId;
  if (input.scopeSummary !== undefined) data.scopeSummary = input.scopeSummary;
  if (input.paymentTerms !== undefined) data.paymentTerms = input.paymentTerms;
  if (input.termsAndConditions !== undefined)
    data.termsAndConditions = input.termsAndConditions;
  if (input.validUntil !== undefined)
    data.validUntil = new Date(input.validUntil);
  if (input.notes !== undefined) data.notes = input.notes;

  const statusChanged =
    input.status !== undefined && input.status !== existing.status;

  if (input.status !== undefined) {
    data.status = input.status;
    const now = new Date();
    if (input.status === "SENT" && !existing.sentAt) data.sentAt = now;
    if (input.status === "VIEWED" && !existing.viewedAt) data.viewedAt = now;
    if (input.status === "ACCEPTED" && !existing.acceptedAt)
      data.acceptedAt = now;
    if (input.status === "REJECTED" && !existing.rejectedAt)
      data.rejectedAt = now;
  }

  await db.$transaction(async (tx) => {
    if (input.items && snapshots) {
      await tx.proposalItem.deleteMany({ where: { proposalId: id } });
      await tx.proposalItem.createMany({
        data: financials.computedItems.map((item) => {
          const pkgDeliv = item.packageId
            ? snapshots.packageMap.get(item.packageId)?.deliverables
            : undefined;
          const svcDeliv = item.serviceId
            ? snapshots.serviceMap.get(item.serviceId)?.deliverables
            : undefined;

          return {
            proposalId: id,
            serviceId: item.serviceId ?? null,
            packageId: item.packageId ?? null,
            title: item.title,
            description: item.description ?? null,
            deliverablesSnapshot: (pkgDeliv ??
              svcDeliv ??
              undefined) as Prisma.InputJsonValue | undefined,
            billingType: item.billingType,
            billingFrequency: item.billingFrequency,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discount: item.discount,
            lineTotal: item.lineTotal,
            sortOrder: item.sortOrder,
          };
        }),
      });
    }

    const updated = await tx.proposal.update({
      where: { id },
      data,
      select: { id: true, status: true, title: true },
    });

    if (statusChanged && nextLeadId) {
      await tx.leadActivity.create({
        data: {
          leadId: nextLeadId,
          createdByUserId: actor.user.id,
          type: "SYSTEM",
          subject: `Proposal ${existing.proposalNumber} marked ${updated.status}`,
          description: `${updated.title} — Total ₹${financials.totalAmount}`,
          completedAt: new Date(),
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: statusChanged
          ? "proposal.status_updated"
          : "proposal.updated",
        entityType: "Proposal",
        entityId: id,
        summary: statusChanged
          ? `Changed proposal ${existing.proposalNumber} status from ${existing.status} to ${updated.status}`
          : `Updated proposal ${existing.proposalNumber}`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: updated.status,
          totalAmount: financials.totalAmount,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  }, INTERACTIVE_TX_OPTIONS);

  if (statusChanged && input.status === "ACCEPTED") {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "proposal.accepted",
        idempotencyKey: `proposal.accepted:${id}`,
        entityType: "Proposal",
        entityId: id,
        payload: {
          previousStatus: existing.status,
          totalAmount: financials.totalAmount,
        },
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("proposal.accepted workflow error:", err);
    }
  }

  const detail = await getProposalDetail(id);
  if (!detail) {
    throw new ProposalServiceError("Unable to load updated proposal.", 500);
  }
  return { deleted: false, proposal: detail };
}
