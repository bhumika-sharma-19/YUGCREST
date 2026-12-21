import type { Prisma } from "@/generated/prisma/client";
import { generatePrefixedCode, recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import { round2 } from "@/lib/format";
import {
  type CreateInvoiceInput,
  type IncomeTypeValue,
  type InvoiceItemInput,
  type InvoicesQueryInput,
  type InvoiceStatusValue,
  type UpdateInvoiceInput,
} from "@/lib/invoices/schema";
import { dispatchFilteredNotifications } from "@/lib/workflows/notifications";

export class InvoiceServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "InvoiceServiceError";
    this.status = status;
  }
}

export interface InvoiceItemRecord {
  id: string;
  clientServiceId: string | null;
  serviceId: string | null;
  serviceName: string | null;
  incomeType: IncomeTypeValue;
  title: string;
  description: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  sortOrder: number;
}

export interface InvoicePaymentRecord {
  id: string;
  paymentNumber: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber: string | null;
  notes: string | null;
}

export interface InvoiceSummaryRecord {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  contractId: string | null;
  contractNumber: string | null;
  contractTitle: string | null;
  invoiceDate: string;
  dueDate: string;
  subtotal: number;
  discountAmount: number;
  taxRatePercent: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatusValue;
  isPastDue: boolean;
  itemsCount: number;
  paymentsCount: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceDetailRecord extends InvoiceSummaryRecord {
  notes: string | null;
  client: {
    id: string;
    clientCode: string;
    companyName: string;
    contactName: string;
    email: string;
    phone: string | null;
    address: string | null;
    gstNumber: string | null;
  };
  items: InvoiceItemRecord[];
  payments: InvoicePaymentRecord[];
}

export interface InvoiceCatalogData {
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
    contactName: string;
    email: string;
    gstNumber: string | null;
    address: string | null;
  }>;
  contracts: Array<{
    id: string;
    contractNumber: string;
    title: string;
    clientId: string;
    status: string;
    totalValue: number | null;
  }>;
  services: Array<{
    id: string;
    name: string;
    category: string;
    billingType: string;
    basePrice: number | null;
  }>;
  clientServices: Array<{
    id: string;
    clientId: string;
    contractId: string | null;
    serviceId: string;
    serviceName: string;
    customName: string | null;
    effectivePrice: number;
    billingType: string;
    status: string;
  }>;
}

export interface InvoiceKpis {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  overdueBalance: number;
}

export interface ListInvoicesResult {
  items: InvoiceSummaryRecord[];
  total: number;
  statusCounts: Record<InvoiceStatusValue, number>;
  kpis: InvoiceKpis;
}

const INVOICE_SUMMARY_SELECT = {
  id: true,
  invoiceNumber: true,
  clientId: true,
  contractId: true,
  invoiceDate: true,
  dueDate: true,
  subtotal: true,
  discountAmount: true,
  taxRatePercent: true,
  taxAmount: true,
  totalAmount: true,
  amountPaid: true,
  balanceDue: true,
  status: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  client: {
    select: { clientCode: true, companyName: true },
  },
  contract: {
    select: { contractNumber: true, title: true },
  },
  _count: {
    select: { items: true, payments: true },
  },
} as const;

type InvoiceSummaryRow = Prisma.InvoiceGetPayload<{
  select: typeof INVOICE_SUMMARY_SELECT;
}>;

const generateInvoiceNumber = () => generatePrefixedCode("YC-INV");

export function computeInvoiceFinancials(
  items: InvoiceItemInput[],
  discountAmount: number,
  taxRatePercent: number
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
  const cleanInvoiceDiscount = Math.min(
    subtotal,
    Math.max(0, round2(discountAmount))
  );
  const taxableAmount = Math.max(0, round2(subtotal - cleanInvoiceDiscount));
  const cleanTaxRate = Math.min(100, Math.max(0, round2(taxRatePercent)));
  const taxAmount = round2((taxableAmount * cleanTaxRate) / 100);
  const totalAmount = round2(taxableAmount + taxAmount);

  return {
    items: computedItems,
    subtotal,
    discountAmount: cleanInvoiceDiscount,
    taxRatePercent: cleanTaxRate,
    taxAmount,
    totalAmount,
  };
}

function serializeInvoiceSummary(row: InvoiceSummaryRow): InvoiceSummaryRecord {
  return {
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    clientId: row.clientId,
    clientCode: row.client.clientCode,
    clientName: row.client.companyName,
    contractId: row.contractId,
    contractNumber: row.contract?.contractNumber ?? null,
    contractTitle: row.contract?.title ?? null,
    invoiceDate: row.invoiceDate.toISOString(),
    dueDate: row.dueDate.toISOString(),
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discountAmount),
    taxRatePercent: Number(row.taxRatePercent),
    taxAmount: Number(row.taxAmount),
    totalAmount: Number(row.totalAmount),
    amountPaid: Number(row.amountPaid),
    balanceDue: Number(row.balanceDue),
    status: row.status,
    isPastDue:
      (row.status === "ISSUED" ||
        row.status === "UNPAID" ||
        row.status === "PARTIALLY_PAID") &&
      row.dueDate.getTime() < Date.now(),
    itemsCount: row._count.items,
    paymentsCount: row._count.payments,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listInvoices(
  query: Partial<InvoicesQueryInput> = {}
): Promise<ListInvoicesResult> {
  const archivedFilter: Prisma.InvoiceWhereInput = query.includeArchived
    ? {}
    : { archivedAt: null };

  const where: Prisma.InvoiceWhereInput = { ...archivedFilter };
  if (query.status) where.status = query.status;
  if (query.clientId) where.clientId = query.clientId;
  if (query.contractId) where.contractId = query.contractId;

  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { invoiceNumber: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
      { client: { clientCode: { contains: q, mode: "insensitive" } } },
      { contract: { contractNumber: { contains: q, mode: "insensitive" } } },
    ];
  }

  const includeArchived = Boolean(query.includeArchived);

  interface InvoiceSummaryStatsRow {
    draft_count: number;
    issued_count: number;
    unpaid_count: number;
    partially_paid_count: number;
    paid_count: number;
    overdue_count: number;
    cancelled_count: number;
    total_billed: number;
    total_collected: number;
    total_outstanding: number;
    overdue_balance: number;
  }

  const [rows, summaryStatsRows] = await Promise.all([
    db.invoice.findMany({
      relationLoadStrategy: "join",
      where,
      orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }],
      take: 150,
      select: INVOICE_SUMMARY_SELECT,
    }),
    db.$queryRaw<InvoiceSummaryStatsRow[]>`
      SELECT
        COUNT(*) FILTER (WHERE (${includeArchived} OR "archivedAt" IS NULL) AND "status"::text = 'DRAFT')::int AS draft_count,
        COUNT(*) FILTER (WHERE (${includeArchived} OR "archivedAt" IS NULL) AND "status"::text = 'ISSUED')::int AS issued_count,
        COUNT(*) FILTER (WHERE (${includeArchived} OR "archivedAt" IS NULL) AND "status"::text = 'UNPAID')::int AS unpaid_count,
        COUNT(*) FILTER (WHERE (${includeArchived} OR "archivedAt" IS NULL) AND "status"::text = 'PARTIALLY_PAID')::int AS partially_paid_count,
        COUNT(*) FILTER (WHERE (${includeArchived} OR "archivedAt" IS NULL) AND "status"::text = 'PAID')::int AS paid_count,
        COUNT(*) FILTER (WHERE (${includeArchived} OR "archivedAt" IS NULL) AND "status"::text = 'OVERDUE')::int AS overdue_count,
        COUNT(*) FILTER (WHERE (${includeArchived} OR "archivedAt" IS NULL) AND "status"::text = 'CANCELLED')::int AS cancelled_count,
        COALESCE(SUM("totalAmount") FILTER (WHERE "archivedAt" IS NULL AND "status"::text NOT IN ('CANCELLED', 'DRAFT')), 0)::double precision AS total_billed,
        COALESCE(SUM("amountPaid") FILTER (WHERE "archivedAt" IS NULL AND "status"::text NOT IN ('CANCELLED', 'DRAFT')), 0)::double precision AS total_collected,
        COALESCE(SUM("balanceDue") FILTER (WHERE "archivedAt" IS NULL AND "status"::text NOT IN ('CANCELLED', 'DRAFT')), 0)::double precision AS total_outstanding,
        COALESCE(SUM("balanceDue") FILTER (WHERE "archivedAt" IS NULL AND "status"::text = 'OVERDUE'), 0)::double precision AS overdue_balance
      FROM "invoices"
    `,
  ]);

  const stats = summaryStatsRows[0];
  const statusCounts: Record<InvoiceStatusValue, number> = {
    DRAFT: stats?.draft_count ?? 0,
    ISSUED: stats?.issued_count ?? 0,
    UNPAID: stats?.unpaid_count ?? 0,
    PARTIALLY_PAID: stats?.partially_paid_count ?? 0,
    PAID: stats?.paid_count ?? 0,
    OVERDUE: stats?.overdue_count ?? 0,
    CANCELLED: stats?.cancelled_count ?? 0,
  };

  return {
    items: rows.map(serializeInvoiceSummary),
    total: rows.length,
    statusCounts,
    kpis: {
      totalBilled: round2(Number(stats?.total_billed ?? 0)),
      totalCollected: round2(Number(stats?.total_collected ?? 0)),
      totalOutstanding: round2(Number(stats?.total_outstanding ?? 0)),
      overdueBalance: round2(Number(stats?.overdue_balance ?? 0)),
    },
  };
}

export async function listInvoiceCatalogs(): Promise<InvoiceCatalogData> {
  const [clients, contracts, services, clientServices] = await Promise.all([
    db.client.findMany({
      where: { archivedAt: null },
      orderBy: { companyName: "asc" },
      select: {
        id: true,
        clientCode: true,
        companyName: true,
        contactName: true,
        email: true,
        gstNumber: true,
        address: true,
      },
    }),
    db.contract.findMany({
      where: { archivedAt: null, status: { not: "TERMINATED" } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        contractNumber: true,
        title: true,
        clientId: true,
        status: true,
        totalValue: true,
      },
    }),
    db.service.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        category: true,
        billingType: true,
        basePrice: true,
      },
    }),
    db.clientService.findMany({
      where: { status: { in: ["ACTIVE", "PAUSED"] } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        clientId: true,
        contractId: true,
        serviceId: true,
        customName: true,
        negotiatedPrice: true,
        discountAmount: true,
        additionalCharge: true,
        billingType: true,
        status: true,
        service: { select: { name: true } },
      },
    }),
  ]);

  return {
    clients,
    contracts: contracts.map((c) => ({
      ...c,
      totalValue: c.totalValue !== null ? Number(c.totalValue) : null,
    })),
    services: services.map((s) => ({
      ...s,
      basePrice: s.basePrice !== null ? Number(s.basePrice) : null,
    })),
    clientServices: clientServices.map((cs) => ({
      id: cs.id,
      clientId: cs.clientId,
      contractId: cs.contractId,
      serviceId: cs.serviceId,
      serviceName: cs.service.name,
      customName: cs.customName,
      effectivePrice: Math.max(
        0,
        round2(
          Number(cs.negotiatedPrice) -
            Number(cs.discountAmount) +
            Number(cs.additionalCharge)
        )
      ),
      billingType: cs.billingType,
      status: cs.status,
    })),
  };
}

export async function getInvoiceDetail(
  id: string
): Promise<InvoiceDetailRecord | null> {
  const row = await db.invoice.findUnique({
    where: { id },
    include: {
      client: {
        select: {
          id: true,
          clientCode: true,
          companyName: true,
          contactName: true,
          email: true,
          phone: true,
          address: true,
          gstNumber: true,
        },
      },
      contract: {
        select: { contractNumber: true, title: true },
      },
      items: {
        orderBy: { sortOrder: "asc" },
        include: {
          service: { select: { name: true } },
        },
      },
      payments: {
        orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          paymentNumber: true,
          amount: true,
          paymentDate: true,
          paymentMethod: true,
          referenceNumber: true,
          notes: true,
        },
      },
      _count: {
        select: { items: true, payments: true },
      },
    },
  });

  if (!row) return null;

  return {
    ...serializeInvoiceSummary(row),
    notes: row.notes,
    client: row.client,
    items: row.items.map((item) => ({
      id: item.id,
      clientServiceId: item.clientServiceId,
      serviceId: item.serviceId,
      serviceName: item.service?.name ?? null,
      incomeType: item.incomeType,
      title: item.title,
      description: item.description,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount),
      lineTotal: Number(item.lineTotal),
      sortOrder: item.sortOrder,
    })),
    payments: row.payments.map((p) => ({
      id: p.id,
      paymentNumber: p.paymentNumber,
      amount: Number(p.amount),
      paymentDate: p.paymentDate.toISOString(),
      paymentMethod: p.paymentMethod,
      referenceNumber: p.referenceNumber,
      notes: p.notes,
    })),
  };
}

async function resolveInvoiceReferences(
  clientId: string,
  contractId: string | null | undefined,
  items: InvoiceItemInput[]
) {
  const client = await db.client.findUnique({
    where: { id: clientId },
    select: { id: true, companyName: true, archivedAt: true },
  });
  if (!client || client.archivedAt) {
    throw new InvoiceServiceError("Selected client is unavailable.", 400);
  }

  if (contractId) {
    const contract = await db.contract.findUnique({
      where: { id: contractId },
      select: { id: true, clientId: true, archivedAt: true },
    });
    if (!contract || contract.archivedAt) {
      throw new InvoiceServiceError("Selected contract is unavailable.", 400);
    }
    if (contract.clientId !== clientId) {
      throw new InvoiceServiceError(
        "Selected contract belongs to a different client.",
        400
      );
    }
  }

  const csIds = Array.from(
    new Set(
      items
        .map((i) => i.clientServiceId)
        .filter((v): v is string => Boolean(v))
    )
  );
  const serviceIds = Array.from(
    new Set(
      items.map((i) => i.serviceId).filter((v): v is string => Boolean(v))
    )
  );

  const [foundClientServices, foundServices] = await Promise.all([
    csIds.length > 0
      ? db.clientService.findMany({
          where: { id: { in: csIds }, clientId },
          select: { id: true, serviceId: true },
        })
      : Promise.resolve([]),
    serviceIds.length > 0
      ? db.service.findMany({
          where: { id: { in: serviceIds } },
          select: { id: true },
        })
      : Promise.resolve([]),
  ]);

  const csMap = new Map(foundClientServices.map((cs) => [cs.id, cs.serviceId]));
  const serviceSet = new Set(foundServices.map((s) => s.id));

  return { client, csMap, serviceSet };
}

export async function createInvoice(
  input: CreateInvoiceInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<InvoiceDetailRecord> {
  const { client, csMap, serviceSet } = await resolveInvoiceReferences(
    input.clientId,
    input.contractId,
    input.items
  );

  const financials = computeInvoiceFinancials(
    input.items,
    input.discountAmount,
    input.taxRatePercent
  );

  let invoiceNumber = generateInvoiceNumber();
  const existingNum = await db.invoice.findUnique({
    where: { invoiceNumber },
    select: { id: true },
  });
  if (existingNum) {
    invoiceNumber = generateInvoiceNumber();
  }

  const createdId = await db.$transaction(async (tx) => {
    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        clientId: client.id,
        contractId: input.contractId ?? null,
        projectId: input.projectId ?? null,
        milestoneId: input.milestoneId ?? null,
        paymentTerms: input.paymentTerms ?? null,
        invoiceDate: new Date(input.invoiceDate),
        dueDate: new Date(input.dueDate),
        issuedAt: input.status !== "DRAFT" ? new Date() : null,
        subtotal: financials.subtotal,
        discountAmount: financials.discountAmount,
        taxRatePercent: financials.taxRatePercent,
        taxAmount: financials.taxAmount,
        totalAmount: financials.totalAmount,
        amountPaid: 0,
        balanceDue: financials.totalAmount,
        status: input.status ?? "UNPAID",
        notes: input.notes ?? null,
        items: {
          create: financials.items.map((item) => {
            const validCsId =
              item.clientServiceId && csMap.has(item.clientServiceId)
                ? item.clientServiceId
                : null;
            const resolvedServiceId =
              item.serviceId && serviceSet.has(item.serviceId)
                ? item.serviceId
                : validCsId
                  ? (csMap.get(validCsId) ?? null)
                  : null;
            return {
              clientServiceId: validCsId,
              serviceId: resolvedServiceId,
              incomeType: item.incomeType,
              title: item.title,
              description: item.description ?? null,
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

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "invoice.created",
        entityType: "Invoice",
        entityId: invoice.id,
        summary: `Created invoice ${invoiceNumber} for ${client.companyName} (₹${financials.totalAmount})`,
        metadata: {
          invoiceNumber,
          clientId: client.id,
          totalAmount: financials.totalAmount,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return invoice.id;
  }, INTERACTIVE_TX_OPTIONS);

  const detail = await getInvoiceDetail(createdId);
  if (!detail) {
    throw new InvoiceServiceError("Unable to load created invoice.", 500);
  }
  return detail;
}

export async function generateProjectMilestoneInvoice(
  params: {
    projectId: string;
    milestoneId: string;
    amount?: number;
    dueDate?: string;
    taxRatePercent?: number;
  },
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<InvoiceDetailRecord> {
  const milestone = await db.projectMilestone.findFirst({
    where: { id: params.milestoneId, projectId: params.projectId },
    include: {
      project: {
        select: {
          id: true,
          projectCode: true,
          name: true,
          clientId: true,
          contractId: true,
          serviceId: true,
          clientServiceId: true,
          budget: true,
          client: {
            select: {
              companyName: true,
              accountManager: { select: { userId: true } },
            },
          },
        },
      },
      invoices: {
        where: { archivedAt: null, status: { not: "CANCELLED" } },
        select: { id: true, invoiceNumber: true },
      },
    },
  });

  if (!milestone) {
    throw new InvoiceServiceError("Project milestone not found.", 404);
  }
  if (!milestone.isBillable) {
    throw new InvoiceServiceError(
      "Only milestones marked as billable can be invoiced directly.",
      400
    );
  }
  if (milestone.status !== "COMPLETED") {
    throw new InvoiceServiceError(
      "Complete or accept the milestone before generating an invoice.",
      400
    );
  }
  if (milestone.invoices.length > 0) {
    throw new InvoiceServiceError(
      `Milestone is already billed on invoice ${milestone.invoices[0]!.invoiceNumber}.`,
      409
    );
  }

  const unitPrice = round2(
    params.amount ??
      (milestone.billingAmount !== null
        ? Number(milestone.billingAmount)
        : milestone.project.budget !== null
          ? Number(milestone.project.budget)
          : 0)
  );
  if (unitPrice <= 0) {
    throw new InvoiceServiceError(
      "Provide a positive billing amount on the milestone before invoicing.",
      400
    );
  }

  const invoiceDate = new Date();
  const dueDate = params.dueDate
    ? new Date(params.dueDate)
    : new Date(invoiceDate.getTime() + 14 * 86_400_000);

  const created = await createInvoice(
    {
      clientId: milestone.project.clientId,
      contractId: milestone.project.contractId ?? undefined,
      projectId: milestone.project.id,
      milestoneId: milestone.id,
      status: "ISSUED",
      invoiceDate: invoiceDate.toISOString(),
      dueDate: dueDate.toISOString(),
      discountAmount: 0,
      taxRatePercent: params.taxRatePercent ?? 18,
      notes: `Milestone billing for ${milestone.project.projectCode}: ${milestone.title}`,
      items: [
        {
          clientServiceId: milestone.project.clientServiceId ?? undefined,
          serviceId: milestone.project.serviceId ?? undefined,
          incomeType: "ONE_TIME_PROJECT",
          title: `${milestone.project.name} — ${milestone.title}`.slice(0, 160),
          description: milestone.description ?? undefined,
          quantity: 1,
          unitPrice,
          discount: 0,
        },
      ],
    },
    actor,
    meta
  );

  const notifyIds = milestone.project.client.accountManager?.userId
    ? [milestone.project.client.accountManager.userId]
    : [];
  if (notifyIds.length > 0) {
    await dispatchFilteredNotifications(db, {
      recipientUserIds: notifyIds,
      category: "finance",
      title: `Milestone Invoice Issued: ${created.invoiceNumber}`,
      message: `${milestone.title} billed (${created.totalAmount}) for ${milestone.project.client.companyName}.`,
      type: "INFO",
      priority: "MEDIUM",
      entityType: "Invoice",
      entityId: created.id,
    });
  }

  return created;
}

export async function updateInvoice(
  id: string,
  input: UpdateInvoiceInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<InvoiceDetailRecord> {
  const existing = await db.invoice.findUnique({
    where: { id },
    include: {
      client: { select: { companyName: true } },
      items: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!existing) {
    throw new InvoiceServiceError("Invoice not found.", 404);
  }

  const paidSoFar = Number(existing.amountPaid);

  if (input.action === "archive") {
    await db.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id },
        data: { archivedAt: new Date() },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "invoice.archived",
          entityType: "Invoice",
          entityId: id,
          summary: `Archived invoice ${existing.invoiceNumber}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });
    const detail = await getInvoiceDetail(id);
    if (!detail) throw new InvoiceServiceError("Invoice not found.", 404);
    return detail;
  }

  if (input.action === "restore") {
    await db.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id },
        data: { archivedAt: null },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "invoice.restored",
          entityType: "Invoice",
          entityId: id,
          summary: `Restored invoice ${existing.invoiceNumber}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });
    const detail = await getInvoiceDetail(id);
    if (!detail) throw new InvoiceServiceError("Invoice not found.", 404);
    return detail;
  }

  if (input.action === "cancel") {
    if (existing.status === "PAID" || paidSoFar > 0) {
      throw new InvoiceServiceError(
        "Cannot cancel an invoice that already has recorded payments.",
        400
      );
    }
    if (existing.status === "CANCELLED") {
      throw new InvoiceServiceError("Invoice is already cancelled.", 400);
    }

    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${id} FOR UPDATE`;
      const locked = await tx.invoice.findUnique({
        where: { id },
        select: { status: true, amountPaid: true },
      });
      if (!locked) {
        throw new InvoiceServiceError("Invoice not found.", 404);
      }
      if (locked.status === "CANCELLED") {
        throw new InvoiceServiceError("Invoice is already cancelled.", 400);
      }
      if (Number(locked.amountPaid) > 0) {
        throw new InvoiceServiceError(
          "Cannot cancel an invoice that has recorded payments.",
          400
        );
      }
      await tx.invoice.update({
        where: { id },
        data: { status: "CANCELLED", balanceDue: 0 },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "invoice.cancelled",
          entityType: "Invoice",
          entityId: id,
          summary: `Cancelled invoice ${existing.invoiceNumber}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });
    const detail = await getInvoiceDetail(id);
    if (!detail) throw new InvoiceServiceError("Invoice not found.", 404);
    return detail;
  }

  if (input.action === "issue") {
    if (existing.status !== "DRAFT") {
      throw new InvoiceServiceError(
        "Only draft invoices can be issued.",
        400
      );
    }
    await db.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id },
        data: { status: "ISSUED", issuedAt: new Date() },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "invoice.issued",
          entityType: "Invoice",
          entityId: id,
          summary: `Issued invoice ${existing.invoiceNumber}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    }, INTERACTIVE_TX_OPTIONS);
    const detail = await getInvoiceDetail(id);
    if (!detail) throw new InvoiceServiceError("Invoice not found.", 404);
    return detail;
  }

  if (input.action === "mark_overdue") {
    if (
      existing.status !== "ISSUED" &&
      existing.status !== "UNPAID" &&
      existing.status !== "PARTIALLY_PAID"
    ) {
      throw new InvoiceServiceError(
        "Only issued, unpaid, or partially paid invoices can be marked overdue.",
        400
      );
    }

    await db.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id },
        data: { status: "OVERDUE" },
      });
      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "invoice.marked_overdue",
          entityType: "Invoice",
          entityId: id,
          summary: `Marked invoice ${existing.invoiceNumber} as OVERDUE`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });
    const detail = await getInvoiceDetail(id);
    if (!detail) throw new InvoiceServiceError("Invoice not found.", 404);
    return detail;
  }

  // Standard "update"
  if (existing.status === "CANCELLED" || existing.status === "PAID") {
    throw new InvoiceServiceError(
      `Cannot edit a ${existing.status.toLowerCase()} invoice.`,
      400
    );
  }

  const nextInvoiceDate = input.invoiceDate
    ? new Date(input.invoiceDate)
    : existing.invoiceDate;
  const nextDueDate = input.dueDate
    ? new Date(input.dueDate)
    : existing.dueDate;
  if (nextDueDate.getTime() < nextInvoiceDate.getTime()) {
    throw new InvoiceServiceError(
      "Due date must be on or after the invoice date.",
      400
    );
  }

  const nextContractId =
    input.contractId === undefined ? existing.contractId : input.contractId;

  const itemsForCalc: InvoiceItemInput[] =
    input.items ??
    existing.items.map((item) => ({
      clientServiceId: item.clientServiceId ?? undefined,
      serviceId: item.serviceId ?? undefined,
      incomeType: item.incomeType,
      title: item.title,
      description: item.description ?? undefined,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount),
    }));

  const { csMap, serviceSet } = await resolveInvoiceReferences(
    existing.clientId,
    nextContractId,
    itemsForCalc
  );

  const financials = computeInvoiceFinancials(
    itemsForCalc,
    input.discountAmount ?? Number(existing.discountAmount),
    input.taxRatePercent ?? Number(existing.taxRatePercent)
  );

  if (financials.totalAmount < paidSoFar) {
    throw new InvoiceServiceError(
      `Invoice total (₹${financials.totalAmount}) cannot be less than amount already paid (₹${paidSoFar}).`,
      400
    );
  }

  const nextBalanceDue = Math.max(
    0,
    round2(financials.totalAmount - paidSoFar)
  );
  let nextStatus: InvoiceStatusValue = existing.status;
  if (nextBalanceDue === 0 && financials.totalAmount > 0) {
    nextStatus = "PAID";
  } else if (paidSoFar > 0 && existing.status !== "OVERDUE") {
    nextStatus = "PARTIALLY_PAID";
  }

  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${id} FOR UPDATE`;
    const locked = await tx.invoice.findUnique({
      where: { id },
      select: { amountPaid: true, status: true },
    });
    if (!locked) {
      throw new InvoiceServiceError("Invoice not found.", 404);
    }
    if (locked.status === "CANCELLED" || locked.status === "PAID") {
      throw new InvoiceServiceError(
        `Cannot edit a ${locked.status.toLowerCase()} invoice.`,
        400
      );
    }

    const lockedPaid = round2(Number(locked.amountPaid));
    if (financials.totalAmount < lockedPaid) {
      throw new InvoiceServiceError(
        `Invoice total (₹${financials.totalAmount}) cannot be less than amount already paid (₹${lockedPaid}).`,
        400
      );
    }
    const lockedBalanceDue = Math.max(
      0,
      round2(financials.totalAmount - lockedPaid)
    );
    let lockedNextStatus: InvoiceStatusValue = locked.status;
    if (lockedBalanceDue === 0 && financials.totalAmount > 0) {
      lockedNextStatus = "PAID";
    } else if (lockedPaid > 0 && locked.status !== "OVERDUE") {
      lockedNextStatus = "PARTIALLY_PAID";
    }

    if (input.items) {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
    }

    await tx.invoice.update({
      where: { id },
      data: {
        contractId: nextContractId,
        ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
        ...(input.milestoneId !== undefined
          ? { milestoneId: input.milestoneId }
          : {}),
        ...(input.paymentTerms !== undefined
          ? { paymentTerms: input.paymentTerms }
          : {}),
        invoiceDate: nextInvoiceDate,
        dueDate: nextDueDate,
        subtotal: financials.subtotal,
        discountAmount: financials.discountAmount,
        taxRatePercent: financials.taxRatePercent,
        taxAmount: financials.taxAmount,
        totalAmount: financials.totalAmount,
        balanceDue: lockedBalanceDue,
        status: lockedNextStatus,
        notes: input.notes === undefined ? existing.notes : input.notes,
        ...(input.items
          ? {
              items: {
                create: financials.items.map((item) => {
                  const validCsId =
                    item.clientServiceId && csMap.has(item.clientServiceId)
                      ? item.clientServiceId
                      : null;
                  const resolvedServiceId =
                    item.serviceId && serviceSet.has(item.serviceId)
                      ? item.serviceId
                      : validCsId
                        ? (csMap.get(validCsId) ?? null)
                        : null;
                  return {
                    clientServiceId: validCsId,
                    serviceId: resolvedServiceId,
                    incomeType: item.incomeType,
                    title: item.title,
                    description: item.description ?? null,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice,
                    discount: item.discount,
                    lineTotal: item.lineTotal,
                    sortOrder: item.sortOrder,
                  };
                }),
              },
            }
          : {}),
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "invoice.updated",
        entityType: "Invoice",
        entityId: id,
        summary: `Updated invoice ${existing.invoiceNumber} (₹${financials.totalAmount})`,
        metadata: {
          totalAmount: financials.totalAmount,
          balanceDue: nextBalanceDue,
          status: nextStatus,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });

  const detail = await getInvoiceDetail(id);
  if (!detail) throw new InvoiceServiceError("Invoice not found.", 404);
  return detail;
}
