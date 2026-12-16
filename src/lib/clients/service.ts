import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { hasAnyPermission, hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { getClientActivityTimeline, type ActivityTimelineEntry } from "@/lib/activity/service";
import { listMeetings, type MeetingRecord } from "@/lib/meetings/service";
import {
  getClientOnboarding,
  type ClientOnboardingRecord,
} from "@/lib/onboarding/service";
import {
  CLIENT_SELECT,
  INTERACTIVE_TX_OPTIONS,
  createClientFromLeadTx,
  generateClientCode,
  type ClientRow,
} from "@/lib/clients/lead-conversion";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";
import {
  CLIENT_STATUS_VALUES,
  type AssignClientServiceInput,
  type BillingFrequencyValue,
  type BillingTypeValue,
  type ClientServiceStatusValue,
  type ClientStatusValue,
  type ClientsQueryInput,
  type ConvertLeadToClientInput,
  type CreateClientInput,
  type UpdateClientInput,
  type UpdateClientServiceInput,
} from "@/lib/clients/schema";
import { db } from "@/lib/db";

export class ClientServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ClientServiceError";
    this.status = status;
  }
}

export interface ClientRecord {
  id: string;
  clientCode: string;
  leadId: string | null;
  leadCode: string | null;
  companyName: string;
  contactName: string;
  email: string;
  phone: string | null;
  industry: string | null;
  address: string | null;
  gstNumber: string | null;
  startDate: string;
  accountManagerId: string | null;
  accountManagerName: string | null;
  status: ClientStatusValue;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  counts: {
    services: number;
    projects: number;
    proposals: number;
    invoices: number;
  };
}

export interface ClientCatalogData {
  accountManagers: Array<{
    id: string;
    fullName: string;
    designation: string;
  }>;
}

export interface ListClientsResult {
  items: ClientRecord[];
  total: number;
  page: number;
  pageSize: number;
  statusCounts: Record<ClientStatusValue, number>;
}

function serializeClient(row: ClientRow): ClientRecord {
  return {
    id: row.id,
    clientCode: row.clientCode,
    leadId: row.leadId,
    leadCode: row.lead?.leadCode ?? null,
    companyName: row.companyName,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    industry: row.industry,
    address: row.address,
    gstNumber: row.gstNumber,
    startDate: row.startDate.toISOString(),
    accountManagerId: row.accountManagerId,
    accountManagerName: row.accountManager?.fullName ?? null,
    status: row.status,
    notes: row.notes,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    counts: {
      services: row._count.clientServices,
      projects: row._count.projects,
      proposals: row._count.proposals,
      invoices: row._count.invoices,
    },
  };
}

function buildClientsWhere(
  query: Partial<ClientsQueryInput>,
  options?: { omitStatus?: boolean }
): Prisma.ClientWhereInput {
  const where: Prisma.ClientWhereInput = {};

  if (!query.includeArchived && query.status !== "ARCHIVED") {
    where.archivedAt = null;
  }

  if (!options?.omitStatus && query.status) {
    where.status = query.status;
  }

  if (query.accountManagerId === "unassigned") {
    where.accountManagerId = null;
  } else if (query.accountManagerId) {
    where.accountManagerId = query.accountManagerId;
  }

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { clientCode: { contains: q, mode: "insensitive" } },
      { companyName: { contains: q, mode: "insensitive" } },
      { contactName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { industry: { contains: q, mode: "insensitive" } },
      { gstNumber: { contains: q, mode: "insensitive" } },
    ];
  }

  return where;
}

export async function listClientCatalogs(): Promise<ClientCatalogData> {
  const accountManagers = await db.employee.findMany({
    where: {
      archivedAt: null,
      employmentStatus: "ACTIVE",
    },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      fullName: true,
      designation: true,
    },
  });

  return { accountManagers };
}

export async function listClients(
  query: Partial<ClientsQueryInput> = {}
): Promise<ListClientsResult> {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 50;
  const skip = (page - 1) * pageSize;

  const where = buildClientsWhere(query);
  const countsWhere = buildClientsWhere(query, { omitStatus: true });

  const [rows, groupedCounts] = await Promise.all([
    db.client.findMany({
      relationLoadStrategy: "join",
      where,
      skip,
      take: pageSize,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      select: CLIENT_SELECT,
    }),
    db.client.groupBy({
      by: ["status"],
      where: countsWhere,
      _count: { _all: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(
    CLIENT_STATUS_VALUES.map((status) => [status, 0])
  ) as Record<ClientStatusValue, number>;

  let totalUnfilteredByStatus = 0;
  for (const entry of groupedCounts) {
    statusCounts[entry.status] = entry._count._all;
    totalUnfilteredByStatus += entry._count._all;
  }

  const total = query.status
    ? (statusCounts[query.status] ?? 0)
    : totalUnfilteredByStatus;

  return {
    items: rows.map(serializeClient),
    total,
    page,
    pageSize,
    statusCounts,
  };
}

async function resolveAccountManager(accountManagerId?: string | null) {
  if (!accountManagerId) return null;
  const manager = await db.employee.findUnique({
    where: { id: accountManagerId },
    select: { id: true, fullName: true, userId: true, archivedAt: true },
  });
  if (!manager || manager.archivedAt) {
    throw new ClientServiceError(
      "Selected account manager is unavailable.",
      400
    );
  }
  return manager;
}

export async function createClient(
  input: CreateClientInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ClientRecord> {
  const manager = await resolveAccountManager(input.accountManagerId);
  const clientCode = generateClientCode();

  const created = await db.$transaction(async (tx) => {
    const client = await tx.client.create({
      data: {
        clientCode,
        companyName: input.companyName,
        contactName: input.contactName,
        email: input.email,
        phone: input.phone ?? null,
        industry: input.industry ?? null,
        address: input.address ?? null,
        gstNumber: input.gstNumber?.trim().toUpperCase() || null,
        startDate: input.startDate ? new Date(input.startDate) : new Date(),
        accountManagerId: manager?.id ?? null,
        status: input.status,
        notes: input.notes ?? null,
      },
      select: CLIENT_SELECT,
    });

    if (manager?.userId && manager.userId !== actor.user.id) {
      await tx.notification.create({
        data: {
          recipientUserId: manager.userId,
          title: `New Client Assigned: ${client.companyName}`,
          message: `${client.clientCode} (${client.contactName}) has been assigned to you.`,
          type: "ACTION_REQUIRED",
          entityType: "Client",
          entityId: client.id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "client.created",
        entityType: "Client",
        entityId: client.id,
        summary: `Created client ${client.clientCode} (${client.companyName})`,
        metadata: {
          clientCode: client.clientCode,
          accountManagerId: client.accountManagerId,
          status: client.status,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return client;
  }, INTERACTIVE_TX_OPTIONS);

  try {
    await emitAndDispatchWorkflowEvent({
      eventKey: "client.created",
      idempotencyKey: `client.created:${created.id}`,
      entityType: "Client",
      entityId: created.id,
      actor,
      ipAddress: meta?.ipAddress,
    });
  } catch (err) {
    console.error("client.created workflow error:", err);
  }

  return serializeClient(created);
}

export async function convertLeadToClient(
  leadId: string,
  input: ConvertLeadToClientInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ClientRecord> {
  const lead = await db.lead.findUnique({
    where: { id: leadId },
    select: {
      id: true,
      leadCode: true,
      fullName: true,
      businessName: true,
      email: true,
      phone: true,
      assignedToId: true,
      notes: true,
      archivedAt: true,
      convertedClient: {
        select: { id: true, clientCode: true },
      },
    },
  });

  if (!lead) {
    throw new ClientServiceError("Lead not found.", 404);
  }

  if (lead.archivedAt) {
    throw new ClientServiceError(
      "Restore this lead from archive before converting it to a client.",
      400
    );
  }

  if (lead.convertedClient) {
    throw new ClientServiceError(
      `This lead is already converted to client ${lead.convertedClient.clientCode}.`,
      409
    );
  }

  const targetAccountManagerId =
    input.accountManagerId !== undefined
      ? input.accountManagerId
      : lead.assignedToId;

  const manager = await resolveAccountManager(targetAccountManagerId);
  const client = await db.$transaction(async (tx) => {
    const { client: createdClient } = await createClientFromLeadTx(tx, {
      lead,
      input,
      accountManagerId: manager?.id ?? null,
      accountManagerUserId: manager?.userId ?? null,
      actor,
      ipAddress: meta?.ipAddress,
    });
    return createdClient;
  }, INTERACTIVE_TX_OPTIONS);

  try {
    await emitAndDispatchWorkflowEvent({
      eventKey: "client.created",
      idempotencyKey: `client.created:${client.id}`,
      entityType: "Client",
      entityId: client.id,
      actor,
      ipAddress: meta?.ipAddress,
    });
  } catch (err) {
    console.error("client.created workflow error:", err);
  }

  return serializeClient(client);
}

export async function updateClient(
  id: string,
  input: UpdateClientInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ClientRecord> {
  const existing = await db.client.findUnique({
    where: { id },
    select: {
      id: true,
      clientCode: true,
      companyName: true,
      accountManagerId: true,
      status: true,
      archivedAt: true,
    },
  });

  if (!existing) {
    throw new ClientServiceError("Client not found.", 404);
  }

  if (input.action === "archive" || input.action === "restore") {
    const isArchive = input.action === "archive";
    const updated = await db.$transaction(async (tx) => {
      const client = await tx.client.update({
        where: { id },
        data: {
          archivedAt: isArchive ? new Date() : null,
          status: isArchive ? "ARCHIVED" : "ACTIVE",
        },
        select: CLIENT_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: isArchive ? "client.archived" : "client.restored",
          entityType: "Client",
          entityId: id,
          summary: `${isArchive ? "Archived" : "Restored"} client ${existing.clientCode}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return client;
    });

    return serializeClient(updated);
  }

  const manager =
    input.accountManagerId !== undefined
      ? await resolveAccountManager(input.accountManagerId)
      : null;

  const updateData: Prisma.ClientUncheckedUpdateInput = {};
  if (input.companyName !== undefined)
    updateData.companyName = input.companyName;
  if (input.contactName !== undefined)
    updateData.contactName = input.contactName;
  if (input.email !== undefined) updateData.email = input.email;
  if (input.phone !== undefined) updateData.phone = input.phone;
  if (input.industry !== undefined) updateData.industry = input.industry;
  if (input.address !== undefined) updateData.address = input.address;
  if (input.gstNumber !== undefined)
    updateData.gstNumber = input.gstNumber
      ? input.gstNumber.trim().toUpperCase()
      : null;
  if (input.notes !== undefined) updateData.notes = input.notes;
  if (input.startDate !== undefined)
    updateData.startDate = new Date(input.startDate);
  if (input.accountManagerId !== undefined)
    updateData.accountManagerId = manager?.id ?? null;
  if (input.status !== undefined) {
    updateData.status = input.status;
    if (input.status === "ARCHIVED" && !existing.archivedAt) {
      updateData.archivedAt = new Date();
    } else if (input.status !== "ARCHIVED" && existing.archivedAt) {
      updateData.archivedAt = null;
    }
  }

  const managerChanged =
    input.accountManagerId !== undefined &&
    input.accountManagerId !== existing.accountManagerId;

  const updated = await db.$transaction(async (tx) => {
    const client = await tx.client.update({
      where: { id },
      data: updateData,
      select: CLIENT_SELECT,
    });

    if (
      managerChanged &&
      manager?.userId &&
      manager.userId !== actor.user.id
    ) {
      await tx.notification.create({
        data: {
          recipientUserId: manager.userId,
          title: `Client Assigned: ${client.companyName}`,
          message: `${client.clientCode} is now assigned to your account portfolio.`,
          type: "ACTION_REQUIRED",
          entityType: "Client",
          entityId: client.id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "client.updated",
        entityType: "Client",
        entityId: id,
        summary: `Updated client ${existing.clientCode} (${client.companyName})`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: client.status,
          accountManagerId: client.accountManagerId,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return client;
  });

  return serializeClient(updated);
}

export interface ServicePackageOption {
  id: string;
  name: string;
  price: number;
  billingFrequency: BillingFrequencyValue;
}

export interface ServiceCatalogOption {
  id: string;
  name: string;
  category: string;
  billingType: BillingTypeValue;
  basePrice: number | null;
  packages: ServicePackageOption[];
}

export interface ClientServiceRecord {
  id: string;
  clientId: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: string;
  packageId: string | null;
  packageName: string | null;
  customName: string | null;
  negotiatedPrice: number;
  discountAmount: number;
  additionalCharge: number;
  billingType: BillingTypeValue;
  billingFrequency: BillingFrequencyValue;
  startDate: string;
  endDate: string | null;
  status: ClientServiceStatusValue;
  notes: string | null;
}

export interface ClientDetailRecord extends ClientRecord {
  visibility: {
    proposals: boolean;
    contracts: boolean;
    projects: boolean;
    tasks: boolean;
    finance: boolean;
  };
  canOverrideOnboarding: boolean;
  sourceLead: {
    id: string;
    leadCode: string;
    fullName: string;
    source: string;
    enquiryDate: string;
    convertedAt: string | null;
  } | null;
  onboarding: ClientOnboardingRecord | null;
  clientServices: ClientServiceRecord[];
  projects: Array<{
    id: string;
    projectCode: string;
    name: string;
    status: string;
    priority: string;
    progressPercent: number;
    dueDate: string | null;
    managerName: string | null;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    dueDate: string | null;
    projectId: string | null;
    projectName: string | null;
    assigneeName: string | null;
  }>;
  proposals: Array<{
    id: string;
    proposalNumber: string;
    title: string;
    status: string;
    totalAmount: number;
    validUntil: string;
  }>;
  contracts: Array<{
    id: string;
    contractNumber: string;
    title: string;
    status: string;
    totalValue: number | null;
    startDate: string;
    endDate: string | null;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    status: string;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    invoiceDate: string;
    dueDate: string;
  }>;
  payments: Array<{
    id: string;
    paymentNumber: string;
    invoiceNumber: string;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
  }>;
  documents: Array<{
    id: string;
    title: string;
    fileName: string;
    fileUrl: string;
    category: string;
    createdAt: string;
  }>;
  meetings: MeetingRecord[];
  activityTimeline: ActivityTimelineEntry[];
  billingTotals: {
    totalBilled: number;
    totalPaid: number;
    outstandingBalance: number;
  };
}

const CLIENT_SERVICE_SELECT = {
  id: true,
  clientId: true,
  serviceId: true,
  packageId: true,
  customName: true,
  negotiatedPrice: true,
  discountAmount: true,
  additionalCharge: true,
  billingType: true,
  billingFrequency: true,
  startDate: true,
  endDate: true,
  status: true,
  notes: true,
  service: {
    select: { name: true, category: true },
  },
  package: {
    select: { name: true },
  },
} as const;

type ClientServiceRow = Prisma.ClientServiceGetPayload<{
  select: typeof CLIENT_SERVICE_SELECT;
}>;

function serializeClientService(row: ClientServiceRow): ClientServiceRecord {
  return {
    id: row.id,
    clientId: row.clientId,
    serviceId: row.serviceId,
    serviceName: row.service.name,
    serviceCategory: row.service.category,
    packageId: row.packageId,
    packageName: row.package?.name ?? null,
    customName: row.customName,
    negotiatedPrice: Number(row.negotiatedPrice),
    discountAmount: Number(row.discountAmount),
    additionalCharge: Number(row.additionalCharge),
    billingType: row.billingType,
    billingFrequency: row.billingFrequency,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate ? row.endDate.toISOString() : null,
    status: row.status,
    notes: row.notes,
  };
}

export async function listClientServiceCatalogs(): Promise<
  ServiceCatalogOption[]
> {
  const services = await db.service.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      category: true,
      billingType: true,
      basePrice: true,
      packages: {
        where: { status: "ACTIVE" },
        orderBy: { price: "asc" },
        select: {
          id: true,
          name: true,
          price: true,
          billingFrequency: true,
        },
      },
    },
  });

  return services.map((svc) => ({
    id: svc.id,
    name: svc.name,
    category: svc.category,
    billingType: svc.billingType,
    basePrice: svc.basePrice !== null ? Number(svc.basePrice) : null,
    packages: svc.packages.map((pkg) => ({
      id: pkg.id,
      name: pkg.name,
      price: Number(pkg.price),
      billingFrequency: pkg.billingFrequency,
    })),
  }));
}

export async function getClientDetail(
  id: string,
  session: InternalSessionContext
): Promise<ClientDetailRecord | null> {
  const canProposals = hasPermission(session, "proposals.read");
  const canContracts = hasPermission(session, "contracts.read");
  const canProjects = hasPermission(session, "projects.read");
  const canTasks = hasPermission(session, "tasks.read");
  const canFinance = hasPermission(session, "finance.read");
  const canOverrideOnboarding =
    session.user.role.slug === "owner" ||
    session.user.role.slug === "admin" ||
    hasAnyPermission(session, ["clients.manage", "projects.manage"]);

  const [
    clientRow,
    clientServices,
    projects,
    proposals,
    contracts,
    invoices,
    invoiceAggregate,
    payments,
    documents,
    meetings,
    onboarding,
  ] = await Promise.all([
    db.client.findUnique({
      where: { id },
      select: {
        ...CLIENT_SELECT,
        lead: {
          select: {
            id: true,
            leadCode: true,
            fullName: true,
            source: true,
            enquiryDate: true,
            convertedAt: true,
          },
        },
      },
    }),
    db.clientService.findMany({
      where: { clientId: id },
      orderBy: [{ status: "asc" }, { startDate: "desc" }],
      select: CLIENT_SERVICE_SELECT,
    }),
    canProjects
      ? db.project.findMany({
          where: { clientId: id, archivedAt: null },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            projectCode: true,
            name: true,
            status: true,
            priority: true,
            progressPercent: true,
            dueDate: true,
            manager: { select: { fullName: true } },
          },
        })
      : Promise.resolve([]),
    canProposals
      ? db.proposal.findMany({
          where: { clientId: id },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            proposalNumber: true,
            title: true,
            status: true,
            totalAmount: true,
            validUntil: true,
          },
        })
      : Promise.resolve([]),
    canContracts
      ? db.contract.findMany({
          where: { clientId: id, archivedAt: null },
          orderBy: { startDate: "desc" },
          take: 20,
          select: {
            id: true,
            contractNumber: true,
            title: true,
            status: true,
            totalValue: true,
            startDate: true,
            endDate: true,
          },
        })
      : Promise.resolve([]),
    canFinance
      ? db.invoice.findMany({
          where: { clientId: id, archivedAt: null },
          orderBy: { invoiceDate: "desc" },
          take: 20,
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            amountPaid: true,
            balanceDue: true,
            invoiceDate: true,
            dueDate: true,
          },
        })
      : Promise.resolve([]),
    canFinance
      ? db.invoice.aggregate({
          where: { clientId: id, archivedAt: null },
          _sum: {
            totalAmount: true,
            amountPaid: true,
            balanceDue: true,
          },
        })
      : Promise.resolve({
          _sum: { totalAmount: null, amountPaid: null, balanceDue: null },
        }),
    canFinance
      ? db.payment.findMany({
          where: { clientId: id },
          orderBy: { paymentDate: "desc" },
          take: 20,
          select: {
            id: true,
            paymentNumber: true,
            amount: true,
            paymentDate: true,
            paymentMethod: true,
            invoice: { select: { invoiceNumber: true } },
          },
        })
      : Promise.resolve([]),
    db.document.findMany({
      where: { clientId: id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        title: true,
        fileName: true,
        fileUrl: true,
        category: true,
        createdAt: true,
      },
    }),
    listMeetings({ clientId: id }),
    getClientOnboarding(id),
  ]);

  if (!clientRow) {
    return null;
  }

  const [tasks, activityTimeline] = await Promise.all([
    canTasks
      ? db.task.findMany({
          where: {
            archivedAt: null,
            project: { clientId: id, archivedAt: null },
          },
          orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          take: 25,
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            projectId: true,
            project: { select: { name: true } },
            assignee: { select: { fullName: true } },
          },
        })
      : Promise.resolve([]),
    getClientActivityTimeline({
      clientId: id,
      leadId: clientRow.leadId,
      proposalIds: proposals.map((p) => p.id),
      contractIds: contracts.map((c) => c.id),
      projectIds: projects.map((p) => p.id),
      invoiceIds: invoices.map((inv) => inv.id),
    }),
  ]);

  return {
    ...serializeClient(clientRow),
    visibility: {
      proposals: canProposals,
      contracts: canContracts,
      projects: canProjects,
      tasks: canTasks,
      finance: canFinance,
    },
    canOverrideOnboarding,
    sourceLead: clientRow.lead
      ? {
          id: clientRow.lead.id,
          leadCode: clientRow.lead.leadCode,
          fullName: clientRow.lead.fullName,
          source: clientRow.lead.source,
          enquiryDate: clientRow.lead.enquiryDate.toISOString(),
          convertedAt: clientRow.lead.convertedAt
            ? clientRow.lead.convertedAt.toISOString()
            : null,
        }
      : null,
    onboarding,
    clientServices: clientServices.map(serializeClientService),
    projects: projects.map((p) => ({
      id: p.id,
      projectCode: p.projectCode,
      name: p.name,
      status: p.status,
      priority: p.priority,
      progressPercent: p.progressPercent,
      dueDate: p.dueDate ? p.dueDate.toISOString() : null,
      managerName: p.manager?.fullName ?? null,
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      projectId: t.projectId,
      projectName: t.project?.name ?? null,
      assigneeName: t.assignee?.fullName ?? null,
    })),
    proposals: proposals.map((p) => ({
      id: p.id,
      proposalNumber: p.proposalNumber,
      title: p.title,
      status: p.status,
      totalAmount: Number(p.totalAmount),
      validUntil: p.validUntil.toISOString(),
    })),
    contracts: contracts.map((c) => ({
      id: c.id,
      contractNumber: c.contractNumber,
      title: c.title,
      status: c.status,
      totalValue: c.totalValue !== null ? Number(c.totalValue) : null,
      startDate: c.startDate.toISOString(),
      endDate: c.endDate ? c.endDate.toISOString() : null,
    })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      totalAmount: Number(inv.totalAmount),
      amountPaid: Number(inv.amountPaid),
      balanceDue: Number(inv.balanceDue),
      invoiceDate: inv.invoiceDate.toISOString(),
      dueDate: inv.dueDate.toISOString(),
    })),
    payments: payments.map((pay) => ({
      id: pay.id,
      paymentNumber: pay.paymentNumber,
      invoiceNumber: pay.invoice.invoiceNumber,
      amount: Number(pay.amount),
      paymentDate: pay.paymentDate.toISOString(),
      paymentMethod: pay.paymentMethod,
    })),
    documents: documents.map((doc) => ({
      id: doc.id,
      title: doc.title,
      fileName: doc.fileName,
      fileUrl: doc.fileUrl,
      category: doc.category,
      createdAt: doc.createdAt.toISOString(),
    })),
    meetings,
    activityTimeline,
    billingTotals: {
      totalBilled: Number(invoiceAggregate._sum.totalAmount ?? 0),
      totalPaid: Number(invoiceAggregate._sum.amountPaid ?? 0),
      outstandingBalance: Number(invoiceAggregate._sum.balanceDue ?? 0),
    },
  };
}

export async function assignClientService(
  clientId: string,
  input: AssignClientServiceInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ClientServiceRecord> {
  const [client, service, pkg] = await Promise.all([
    db.client.findUnique({
      where: { id: clientId },
      select: { id: true, clientCode: true, companyName: true, archivedAt: true },
    }),
    db.service.findUnique({
      where: { id: input.serviceId },
      select: {
        id: true,
        name: true,
        category: true,
        status: true,
        deliverables: true,
      },
    }),
    input.packageId
      ? db.package.findUnique({
          where: { id: input.packageId },
          select: {
            id: true,
            serviceId: true,
            name: true,
            status: true,
            deliverables: true,
          },
        })
      : Promise.resolve(null),
  ]);

  if (!client) {
    throw new ClientServiceError("Client not found.", 404);
  }
  if (client.archivedAt) {
    throw new ClientServiceError(
      "Restore this client from archive before assigning services.",
      400
    );
  }
  if (!service || service.status !== "ACTIVE") {
    throw new ClientServiceError("Selected service is unavailable.", 400);
  }
  if (input.packageId) {
    if (!pkg || pkg.status !== "ACTIVE" || pkg.serviceId !== service.id) {
      throw new ClientServiceError(
        "Selected package does not belong to this service.",
        400
      );
    }
  }

  const deliverablesSnapshot =
    (pkg?.deliverables ?? service.deliverables ?? undefined) as
      | Prisma.InputJsonValue
      | undefined;

  const created = await db.$transaction(async (tx) => {
    const assignment = await tx.clientService.create({
      data: {
        clientId,
        serviceId: service.id,
        packageId: pkg?.id ?? null,
        customName: input.customName ?? null,
        negotiatedPrice: input.negotiatedPrice,
        discountAmount: input.discountAmount,
        additionalCharge: input.additionalCharge,
        billingType: input.billingType,
        billingFrequency: input.billingFrequency,
        deliverablesSnapshot,
        startDate: input.startDate ? new Date(input.startDate) : new Date(),
        endDate: input.endDate ? new Date(input.endDate) : null,
        status: input.status,
        notes: input.notes ?? null,
      },
      select: CLIENT_SERVICE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "client.service_assigned",
        entityType: "Client",
        entityId: clientId,
        summary: `Assigned service '${pkg ? `${service.name} (${pkg.name})` : service.name}' to ${client.clientCode}`,
        metadata: {
          clientServiceId: assignment.id,
          serviceId: service.id,
          packageId: pkg?.id ?? null,
          category: service.category,
          negotiatedPrice: input.negotiatedPrice,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return assignment;
  });

  return serializeClientService(created);
}

export async function updateClientService(
  clientId: string,
  assignmentId: string,
  input: UpdateClientServiceInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ClientServiceRecord> {
  const existing = await db.clientService.findFirst({
    where: { id: assignmentId, clientId },
    select: {
      id: true,
      status: true,
      client: { select: { clientCode: true } },
      service: { select: { name: true } },
    },
  });

  if (!existing) {
    throw new ClientServiceError("Client service assignment not found.", 404);
  }

  const data: Prisma.ClientServiceUpdateInput = {};
  if (input.status !== undefined) data.status = input.status;
  if (input.negotiatedPrice !== undefined)
    data.negotiatedPrice = input.negotiatedPrice;
  if (input.discountAmount !== undefined)
    data.discountAmount = input.discountAmount;
  if (input.additionalCharge !== undefined)
    data.additionalCharge = input.additionalCharge;
  if (input.endDate !== undefined)
    data.endDate = input.endDate ? new Date(input.endDate) : null;
  if (input.notes !== undefined) data.notes = input.notes;

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.clientService.update({
      where: { id: assignmentId },
      data,
      select: CLIENT_SERVICE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "client.service_updated",
        entityType: "Client",
        entityId: clientId,
        summary: `Updated service '${existing.service.name}' on ${existing.client.clientCode} (${row.status})`,
        metadata: {
          clientServiceId: assignmentId,
          previousStatus: existing.status,
          nextStatus: row.status,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeClientService(updated);
}
