import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { hasPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import {
  CONTRACT_STATUS_VALUES,
  type ContractStatusValue,
  type ContractsQueryInput,
  type ConvertProposalToContractInput,
  type CreateContractInput,
  type UpdateContractInput,
} from "@/lib/contracts/schema";
import { db } from "@/lib/db";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";

export class ContractServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ContractServiceError";
    this.status = status;
  }
}

export interface ContractSummaryRecord {
  id: string;
  contractNumber: string;
  title: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  proposalId: string | null;
  proposalNumber: string | null;
  startDate: string;
  endDate: string | null;
  totalValue: number | null;
  status: ContractStatusValue;
  signedAt: string | null;
  archivedAt: string | null;
  servicesCount: number;
  invoicesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContractDetailRecord extends ContractSummaryRecord {
  agreedTerms: string | null;
  paymentTerms: string | null;
  renewalTerms: string | null;
  autoRenew: boolean;
  signedDocumentUrl: string | null;
  notes: string | null;
  visibility: {
    finance: boolean;
  };
  proposal: {
    id: string;
    proposalNumber: string;
    title: string;
    status: string;
    totalAmount: number;
  } | null;
  clientServices: Array<{
    id: string;
    serviceName: string;
    serviceCategory: string;
    packageName: string | null;
    customName: string | null;
    negotiatedPrice: number;
    billingType: string;
    billingFrequency: string;
    status: string;
    startDate: string;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    status: string;
    totalAmount: number;
    balanceDue: number;
    dueDate: string;
  }>;
}

export interface ContractCatalogData {
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
  }>;
  proposals: Array<{
    id: string;
    proposalNumber: string;
    title: string;
    status: string;
    totalAmount: number;
    clientId: string | null;
    clientName: string | null;
  }>;
}

export interface ListContractsResult {
  items: ContractSummaryRecord[];
  total: number;
  statusCounts: Record<ContractStatusValue, number>;
}

const CONTRACT_SUMMARY_SELECT = {
  id: true,
  contractNumber: true,
  title: true,
  clientId: true,
  proposalId: true,
  startDate: true,
  endDate: true,
  totalValue: true,
  status: true,
  signedAt: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  client: {
    select: {
      clientCode: true,
      companyName: true,
    },
  },
  proposal: {
    select: {
      proposalNumber: true,
    },
  },
  _count: {
    select: {
      clientServices: true,
      invoices: true,
    },
  },
} as const;

type ContractSummaryRow = Prisma.ContractGetPayload<{
  select: typeof CONTRACT_SUMMARY_SELECT;
}>;

function generateContractNumber(): string {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();
  return `YC-CNT-${datePart}-${randomPart}`;
}

function serializeContractSummary(
  row: ContractSummaryRow
): ContractSummaryRecord {
  return {
    id: row.id,
    contractNumber: row.contractNumber,
    title: row.title,
    clientId: row.clientId,
    clientCode: row.client.clientCode,
    clientName: row.client.companyName,
    proposalId: row.proposalId,
    proposalNumber: row.proposal?.proposalNumber ?? null,
    startDate: row.startDate.toISOString(),
    endDate: row.endDate ? row.endDate.toISOString() : null,
    totalValue: row.totalValue !== null ? Number(row.totalValue) : null,
    status: row.status,
    signedAt: row.signedAt ? row.signedAt.toISOString() : null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    servicesCount: row._count.clientServices,
    invoicesCount: row._count.invoices,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildContractsWhere(
  query: Partial<ContractsQueryInput>,
  options?: { omitStatus?: boolean }
): Prisma.ContractWhereInput {
  const where: Prisma.ContractWhereInput = {};

  if (!query.includeArchived) {
    where.archivedAt = null;
  }

  if (!options?.omitStatus && query.status) {
    where.status = query.status;
  }

  if (query.clientId) {
    where.clientId = query.clientId;
  }

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { contractNumber: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
      { proposal: { proposalNumber: { contains: q, mode: "insensitive" } } },
    ];
  }

  return where;
}

export async function listContractCatalogs(): Promise<ContractCatalogData> {
  const [clients, proposals] = await Promise.all([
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
    db.proposal.findMany({
      where: {
        contract: null,
        status: { in: ["ACCEPTED", "SENT", "VIEWED"] },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        proposalNumber: true,
        title: true,
        status: true,
        totalAmount: true,
        clientId: true,
        client: { select: { companyName: true } },
      },
    }),
  ]);

  return {
    clients,
    proposals: proposals.map((p) => ({
      id: p.id,
      proposalNumber: p.proposalNumber,
      title: p.title,
      status: p.status,
      totalAmount: Number(p.totalAmount),
      clientId: p.clientId,
      clientName: p.client?.companyName ?? null,
    })),
  };
}

export async function listContracts(
  query: Partial<ContractsQueryInput> = {}
): Promise<ListContractsResult> {
  const where = buildContractsWhere(query);
  const countsWhere = buildContractsWhere(query, { omitStatus: true });

  const [rows, groupedCounts] = await Promise.all([
    db.contract.findMany({
      where,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      select: CONTRACT_SUMMARY_SELECT,
    }),
    db.contract.groupBy({
      by: ["status"],
      where: countsWhere,
      _count: { _all: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(
    CONTRACT_STATUS_VALUES.map((st) => [st, 0])
  ) as Record<ContractStatusValue, number>;

  for (const entry of groupedCounts) {
    statusCounts[entry.status] = entry._count._all;
  }

  return {
    items: rows.map(serializeContractSummary),
    total: rows.length,
    statusCounts,
  };
}

export async function getContractDetail(
  id: string,
  session: InternalSessionContext
): Promise<ContractDetailRecord | null> {
  const canFinance = hasPermission(session, "finance.read");

  const [row, invoices] = await Promise.all([
    db.contract.findUnique({
      where: { id },
      select: {
        ...CONTRACT_SUMMARY_SELECT,
        agreedTerms: true,
        paymentTerms: true,
        renewalTerms: true,
        autoRenew: true,
        signedDocumentUrl: true,
        notes: true,
        proposal: {
          select: {
            id: true,
            proposalNumber: true,
            title: true,
            status: true,
            totalAmount: true,
          },
        },
        clientServices: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            customName: true,
            negotiatedPrice: true,
            billingType: true,
            billingFrequency: true,
            status: true,
            startDate: true,
            service: { select: { name: true, category: true } },
            package: { select: { name: true } },
          },
        },
      },
    }),
    canFinance
      ? db.invoice.findMany({
          where: { contractId: id, archivedAt: null },
          orderBy: { invoiceDate: "desc" },
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            balanceDue: true,
            dueDate: true,
          },
        })
      : Promise.resolve([]),
  ]);

  if (!row) return null;

  return {
    ...serializeContractSummary(row),
    agreedTerms: row.agreedTerms,
    paymentTerms: row.paymentTerms,
    renewalTerms: row.renewalTerms,
    autoRenew: row.autoRenew,
    signedDocumentUrl: row.signedDocumentUrl,
    notes: row.notes,
    visibility: { finance: canFinance },
    proposal: row.proposal
      ? {
          id: row.proposal.id,
          proposalNumber: row.proposal.proposalNumber,
          title: row.proposal.title,
          status: row.proposal.status,
          totalAmount: Number(row.proposal.totalAmount),
        }
      : null,
    clientServices: row.clientServices.map((cs) => ({
      id: cs.id,
      serviceName: cs.service.name,
      serviceCategory: cs.service.category,
      packageName: cs.package?.name ?? null,
      customName: cs.customName,
      negotiatedPrice: Number(cs.negotiatedPrice),
      billingType: cs.billingType,
      billingFrequency: cs.billingFrequency,
      status: cs.status,
      startDate: cs.startDate.toISOString(),
    })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      totalAmount: Number(inv.totalAmount),
      balanceDue: Number(inv.balanceDue),
      dueDate: inv.dueDate.toISOString(),
    })),
  };
}

async function materializeProposalServices(
  tx: Prisma.TransactionClient,
  params: {
    contractId: string;
    clientId: string;
    proposalId: string;
    startDate: Date;
    endDate: Date | null;
    status: "ACTIVE" | "PAUSED";
  }
): Promise<number> {
  const items = await tx.proposalItem.findMany({
    where: { proposalId: params.proposalId, serviceId: { not: null } },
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
    },
  });

  if (items.length === 0) return 0;

  for (const item of items) {
    if (!item.serviceId) continue;
    const gross = Number(item.unitPrice) * item.quantity;
    await tx.clientService.create({
      data: {
        clientId: params.clientId,
        serviceId: item.serviceId,
        packageId: item.packageId ?? null,
        contractId: params.contractId,
        customName: item.title,
        negotiatedPrice: gross,
        discountAmount: Number(item.discount),
        additionalCharge: 0,
        billingType: item.billingType,
        billingFrequency: item.billingFrequency,
        deliverablesSnapshot:
          (item.deliverablesSnapshot as Prisma.InputJsonValue | null) ??
          undefined,
        startDate: params.startDate,
        endDate: params.endDate,
        status: params.status,
        notes: item.description ?? null,
      },
    });
  }

  return items.filter((i) => Boolean(i.serviceId)).length;
}

export async function createContract(
  input: CreateContractInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ContractDetailRecord> {
  const [client, proposal] = await Promise.all([
    db.client.findUnique({
      where: { id: input.clientId },
      select: {
        id: true,
        clientCode: true,
        companyName: true,
        archivedAt: true,
        accountManager: { select: { userId: true } },
      },
    }),
    input.proposalId
      ? db.proposal.findUnique({
          where: { id: input.proposalId },
          select: {
            id: true,
            proposalNumber: true,
            totalAmount: true,
            contract: { select: { id: true, contractNumber: true } },
          },
        })
      : Promise.resolve(null),
  ]);

  if (!client || client.archivedAt) {
    throw new ContractServiceError("Selected client is unavailable.", 400);
  }
  if (input.proposalId && !proposal) {
    throw new ContractServiceError("Selected proposal was not found.", 400);
  }
  if (proposal?.contract) {
    throw new ContractServiceError(
      `Proposal ${proposal.proposalNumber} is already linked to contract ${proposal.contract.contractNumber}.`,
      409
    );
  }

  const startDate = new Date(input.startDate);
  const endDate = input.endDate ? new Date(input.endDate) : null;
  const contractNumber = generateContractNumber();
  const resolvedValue =
    input.totalValue !== undefined
      ? input.totalValue
      : proposal
        ? Number(proposal.totalAmount)
        : null;

  const created = await db.$transaction(async (tx) => {
    const contract = await tx.contract.create({
      data: {
        contractNumber,
        title: input.title,
        clientId: client.id,
        proposalId: proposal?.id ?? null,
        startDate,
        endDate,
        totalValue: resolvedValue,
        agreedTerms: input.agreedTerms ?? null,
        paymentTerms: input.paymentTerms ?? null,
        renewalTerms: input.renewalTerms ?? null,
        autoRenew: input.autoRenew ?? false,
        signedDocumentUrl: input.signedDocumentUrl ?? null,
        notes: input.notes ?? null,
        status: input.status,
        signedAt: input.status === "ACTIVE" ? new Date() : null,
      },
      select: { id: true },
    });

    let activatedCount = 0;
    if (proposal && input.activateServices) {
      activatedCount = await materializeProposalServices(tx, {
        contractId: contract.id,
        clientId: client.id,
        proposalId: proposal.id,
        startDate,
        endDate,
        status: input.status === "ACTIVE" ? "ACTIVE" : "PAUSED",
      });
    }

    const managerUserId = client.accountManager?.userId;
    if (managerUserId && managerUserId !== actor.user.id) {
      await tx.notification.create({
        data: {
          recipientUserId: managerUserId,
          title: `Contract Created: ${client.companyName}`,
          message: `${contractNumber} (${input.status}) created for ${client.companyName}.`,
          type: "ACTION_REQUIRED",
          entityType: "Contract",
          entityId: contract.id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "contract.created",
        entityType: "Contract",
        entityId: contract.id,
        summary: `Created contract ${contractNumber} for ${client.clientCode}`,
        metadata: {
          contractNumber,
          clientId: client.id,
          proposalId: proposal?.id ?? null,
          status: input.status,
          activatedServicesCount: activatedCount,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return contract;
  }, INTERACTIVE_TX_OPTIONS);

  if (input.status === "ACTIVE") {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "contract.signed",
        idempotencyKey: `contract.signed:${created.id}`,
        entityType: "Contract",
        entityId: created.id,
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("contract.signed workflow error:", err);
    }
  }

  const detail = await getContractDetail(created.id, actor);
  if (!detail) {
    throw new ContractServiceError("Unable to load created contract.", 500);
  }
  return detail;
}

export async function convertProposalToContract(
  proposalId: string,
  input: ConvertProposalToContractInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ContractDetailRecord> {
  const proposal = await db.proposal.findUnique({
    where: { id: proposalId },
    select: {
      id: true,
      proposalNumber: true,
      title: true,
      status: true,
      totalAmount: true,
      scopeSummary: true,
      acceptedAt: true,
      clientId: true,
      leadId: true,
      lead: {
        select: {
          id: true,
          convertedClient: { select: { id: true } },
        },
      },
      contract: {
        select: { id: true, contractNumber: true },
      },
    },
  });

  if (!proposal) {
    throw new ContractServiceError("Proposal not found.", 404);
  }
  if (proposal.contract) {
    throw new ContractServiceError(
      `Proposal ${proposal.proposalNumber} already converted to contract ${proposal.contract.contractNumber}.`,
      409
    );
  }
  if (proposal.status === "REJECTED" || proposal.status === "EXPIRED") {
    throw new ContractServiceError(
      `Cannot convert a ${proposal.status.toLowerCase()} proposal into a contract.`,
      400
    );
  }

  const targetClientId =
    input.clientId ??
    proposal.clientId ??
    proposal.lead?.convertedClient?.id ??
    null;

  if (!targetClientId) {
    throw new ContractServiceError(
      "Select a Client (or convert the linked Lead to a Client first) before converting this proposal into a Contract.",
      400
    );
  }

  const client = await db.client.findUnique({
    where: { id: targetClientId },
    select: {
      id: true,
      clientCode: true,
      companyName: true,
      archivedAt: true,
      accountManager: { select: { userId: true } },
    },
  });

  if (!client || client.archivedAt) {
    throw new ContractServiceError("Selected client is unavailable.", 400);
  }

  const startDate = input.startDate ? new Date(input.startDate) : new Date();
  const endDate = input.endDate ? new Date(input.endDate) : null;
  const contractNumber = generateContractNumber();
  const contractTitle = input.title?.trim() || proposal.title;

  const created = await db.$transaction(async (tx) => {
    const contract = await tx.contract.create({
      data: {
        contractNumber,
        title: contractTitle,
        clientId: client.id,
        proposalId: proposal.id,
        startDate,
        endDate,
        totalValue: Number(proposal.totalAmount),
        agreedTerms: input.agreedTerms ?? proposal.scopeSummary ?? null,
        paymentTerms: input.paymentTerms ?? null,
        renewalTerms: input.renewalTerms ?? null,
        autoRenew: input.autoRenew ?? false,
        signedDocumentUrl: input.signedDocumentUrl ?? null,
        notes: input.notes ?? null,
        status: input.status,
        signedAt: input.status === "ACTIVE" ? new Date() : null,
      },
      select: { id: true },
    });

    await tx.proposal.update({
      where: { id: proposal.id },
      data: {
        status: "ACCEPTED",
        acceptedAt: proposal.acceptedAt ?? new Date(),
        clientId: proposal.clientId ?? client.id,
      },
    });

    let activatedCount = 0;
    if (input.activateServices) {
      activatedCount = await materializeProposalServices(tx, {
        contractId: contract.id,
        clientId: client.id,
        proposalId: proposal.id,
        startDate,
        endDate,
        status: input.status === "ACTIVE" ? "ACTIVE" : "PAUSED",
      });
    }

    if (proposal.leadId) {
      await tx.leadActivity.create({
        data: {
          leadId: proposal.leadId,
          createdByUserId: actor.user.id,
          type: "SYSTEM",
          subject: `Contract ${contractNumber} generated from ${proposal.proposalNumber}`,
          description: `${client.companyName} contract status: ${input.status}${activatedCount > 0 ? ` · ${activatedCount} service(s) provisioned` : ""}`,
          completedAt: new Date(),
        },
      });
    }

    const managerUserId = client.accountManager?.userId;
    if (managerUserId && managerUserId !== actor.user.id) {
      await tx.notification.create({
        data: {
          recipientUserId: managerUserId,
          title: `Contract Activated: ${client.companyName}`,
          message: `${contractNumber} created from ${proposal.proposalNumber}.`,
          type: "ACTION_REQUIRED",
          entityType: "Contract",
          entityId: contract.id,
        },
      });
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "proposal.converted_to_contract",
        entityType: "Contract",
        entityId: contract.id,
        summary: `Converted proposal ${proposal.proposalNumber} into contract ${contractNumber} for ${client.clientCode}`,
        metadata: {
          proposalId: proposal.id,
          proposalNumber: proposal.proposalNumber,
          contractNumber,
          clientId: client.id,
          activatedServicesCount: activatedCount,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return contract;
  }, INTERACTIVE_TX_OPTIONS);

  if (input.status === "ACTIVE") {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "contract.signed",
        idempotencyKey: `contract.signed:${created.id}`,
        entityType: "Contract",
        entityId: created.id,
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("contract.signed workflow error:", err);
    }
  }

  const detail = await getContractDetail(created.id, actor);
  if (!detail) {
    throw new ContractServiceError("Unable to load converted contract.", 500);
  }
  return detail;
}

export async function updateContract(
  id: string,
  input: UpdateContractInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ContractDetailRecord> {
  const existing = await db.contract.findUnique({
    where: { id },
    select: {
      id: true,
      contractNumber: true,
      clientId: true,
      proposalId: true,
      startDate: true,
      endDate: true,
      status: true,
      signedAt: true,
      archivedAt: true,
      _count: { select: { clientServices: true } },
    },
  });

  if (!existing) {
    throw new ContractServiceError("Contract not found.", 404);
  }

  if (input.action === "archive" || input.action === "restore") {
    const isArchive = input.action === "archive";
    await db.$transaction(async (tx) => {
      await tx.contract.update({
        where: { id },
        data: { archivedAt: isArchive ? new Date() : null },
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: isArchive ? "contract.archived" : "contract.restored",
          entityType: "Contract",
          entityId: id,
          summary: `${isArchive ? "Archived" : "Restored"} contract ${existing.contractNumber}`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );
    });

    const detail = await getContractDetail(id, actor);
    if (!detail) {
      throw new ContractServiceError("Unable to load contract.", 500);
    }
    return detail;
  }

  const data: Prisma.ContractUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.startDate !== undefined) data.startDate = new Date(input.startDate);
  if (input.endDate !== undefined)
    data.endDate = input.endDate ? new Date(input.endDate) : null;
  if (input.totalValue !== undefined) data.totalValue = input.totalValue;
  if (input.agreedTerms !== undefined) data.agreedTerms = input.agreedTerms;
  if (input.paymentTerms !== undefined) data.paymentTerms = input.paymentTerms;
  if (input.renewalTerms !== undefined) data.renewalTerms = input.renewalTerms;
  if (input.autoRenew !== undefined) data.autoRenew = input.autoRenew;
  if (input.signedDocumentUrl !== undefined)
    data.signedDocumentUrl = input.signedDocumentUrl;
  if (input.notes !== undefined) data.notes = input.notes;

  const isSigningAction = input.action === "mark_signed";
  const targetStatus = isSigningAction ? "ACTIVE" : input.status;
  const statusChanged =
    targetStatus !== undefined && targetStatus !== existing.status;
  const newlySigned =
    !existing.signedAt && (isSigningAction || targetStatus === "ACTIVE");

  if (targetStatus !== undefined) {
    data.status = targetStatus;
    if (targetStatus === "ACTIVE" && !existing.signedAt) {
      data.signedAt = new Date();
    }
  }

  await db.$transaction(async (tx) => {
    const updated = await tx.contract.update({
      where: { id },
      data,
      select: { id: true, status: true, startDate: true, endDate: true },
    });

    if (updated.status === "ACTIVE" && input.activateLinkedServices !== false) {
      if (existing._count.clientServices > 0) {
        await tx.clientService.updateMany({
          where: { contractId: id, status: "PAUSED" },
          data: { status: "ACTIVE" },
        });
      } else if (existing.proposalId) {
        await materializeProposalServices(tx, {
          contractId: id,
          clientId: existing.clientId,
          proposalId: existing.proposalId,
          startDate: updated.startDate,
          endDate: updated.endDate,
          status: "ACTIVE",
        });
      }
    }

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: isSigningAction
          ? "contract.signed"
          : statusChanged
            ? "contract.status_updated"
            : "contract.updated",
        entityType: "Contract",
        entityId: id,
        summary: isSigningAction
          ? `Signed & activated contract ${existing.contractNumber}`
          : statusChanged
            ? `Changed contract ${existing.contractNumber} from ${existing.status} to ${updated.status}`
            : `Updated contract ${existing.contractNumber}`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: updated.status,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  }, INTERACTIVE_TX_OPTIONS);

  if (newlySigned || (statusChanged && targetStatus === "ACTIVE")) {
    try {
      await emitAndDispatchWorkflowEvent({
        eventKey: "contract.signed",
        idempotencyKey: `contract.signed:${id}`,
        entityType: "Contract",
        entityId: id,
        actor,
        ipAddress: meta?.ipAddress,
      });
    } catch (err) {
      console.error("contract.signed workflow error:", err);
    }
  }

  const detail = await getContractDetail(id, actor);
  if (!detail) {
    throw new ContractServiceError("Unable to load updated contract.", 500);
  }
  return detail;
}
