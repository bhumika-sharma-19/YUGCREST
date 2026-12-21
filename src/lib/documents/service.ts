import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import { hasAnyPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  DOCUMENT_CATEGORY_VALUES,
  type CreateDocumentInput,
  type DocumentCategoryValue,
  type DocumentsQueryInput,
} from "@/lib/documents/schema";

const CATEGORY_READ_PERMS: Record<DocumentCategoryValue, readonly string[]> = {
  PROPOSAL: ["proposals.read"],
  CONTRACT: ["contracts.read"],
  INVOICE: ["finance.read"],
  PROJECT: ["projects.read"],
  TASK: ["tasks.read"],
  CREATIVE: ["marketing.read"],
  REPORT: ["reports.read"],
  CLIENT: ["clients.read"],
  INTERNAL: ["settings.read"],
};

const CATEGORY_WRITE_PERMS: Record<DocumentCategoryValue, readonly string[]> = {
  PROPOSAL: ["proposals.create", "proposals.update", "proposals.archive"],
  CONTRACT: ["contracts.create", "contracts.update", "contracts.archive"],
  INVOICE: ["finance.create", "finance.update", "finance.manage"],
  PROJECT: ["projects.create", "projects.update", "projects.manage"],
  TASK: ["tasks.create", "tasks.update", "tasks.manage"],
  CREATIVE: ["marketing.create", "marketing.update", "marketing.archive"],
  REPORT: ["reports.export", "settings.manage"],
  CLIENT: ["clients.create", "clients.update", "clients.manage"],
  INTERNAL: ["settings.manage"],
};

const CATEGORY_DELETE_PERMS: Record<DocumentCategoryValue, readonly string[]> = {
  PROPOSAL: ["proposals.archive", "settings.manage"],
  CONTRACT: ["contracts.archive", "settings.manage"],
  INVOICE: ["finance.archive", "finance.manage", "settings.manage"],
  PROJECT: ["projects.manage", "projects.archive", "settings.manage"],
  TASK: ["tasks.manage", "tasks.archive", "settings.manage"],
  CREATIVE: ["marketing.archive", "settings.manage"],
  REPORT: ["reports.export", "settings.manage"],
  CLIENT: ["clients.manage", "clients.archive", "settings.manage"],
  INTERNAL: ["settings.manage"],
};

export function getAllowedDocumentCategories(
  actor: InternalSessionContext
): DocumentCategoryValue[] {
  return DOCUMENT_CATEGORY_VALUES.filter((cat) =>
    hasAnyPermission(actor, CATEGORY_READ_PERMS[cat])
  );
}

export function canWriteDocumentCategory(
  actor: InternalSessionContext,
  category: DocumentCategoryValue
): boolean {
  return hasAnyPermission(actor, CATEGORY_WRITE_PERMS[category]);
}

export function canDeleteDocumentCategory(
  actor: InternalSessionContext,
  category: DocumentCategoryValue
): boolean {
  return hasAnyPermission(actor, CATEGORY_DELETE_PERMS[category]);
}

export class DocumentServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "DocumentServiceError";
    this.status = status;
  }
}

export interface DocumentRecord {
  id: string;
  title: string;
  fileName: string;
  fileUrl: string;
  mimeType: string | null;
  sizeBytes: number | null;
  category: DocumentCategoryValue;
  clientId: string | null;
  clientCode: string | null;
  clientName: string | null;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  taskId: string | null;
  taskTitle: string | null;
  contractId: string | null;
  contractNumber: string | null;
  uploadedByUserId: string | null;
  uploadedByUserName: string | null;
  createdAt: string;
}

export interface DocumentCatalogData {
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
  }>;
  projects: Array<{
    id: string;
    projectCode: string;
    name: string;
    clientId: string;
  }>;
  contracts: Array<{
    id: string;
    contractNumber: string;
    title: string;
    clientId: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    projectId: string | null;
  }>;
}

export interface ListDocumentsResult {
  items: DocumentRecord[];
  total: number;
  categoryCounts: Record<DocumentCategoryValue, number>;
}

const DOCUMENT_SELECT = {
  id: true,
  title: true,
  fileName: true,
  fileUrl: true,
  mimeType: true,
  sizeBytes: true,
  category: true,
  clientId: true,
  projectId: true,
  taskId: true,
  contractId: true,
  uploadedByUserId: true,
  createdAt: true,
  client: { select: { clientCode: true, companyName: true } },
  project: { select: { projectCode: true, name: true } },
  task: { select: { title: true } },
  contract: { select: { contractNumber: true } },
  uploadedByUser: { select: { name: true } },
} as const;

type DocumentRow = Prisma.DocumentGetPayload<{
  select: typeof DOCUMENT_SELECT;
}>;

function serializeDocument(row: DocumentRow): DocumentRecord {
  return {
    id: row.id,
    title: row.title,
    fileName: row.fileName,
    fileUrl: row.fileUrl,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    category: row.category,
    clientId: row.clientId,
    clientCode: row.client?.clientCode ?? null,
    clientName: row.client?.companyName ?? null,
    projectId: row.projectId,
    projectCode: row.project?.projectCode ?? null,
    projectName: row.project?.name ?? null,
    taskId: row.taskId,
    taskTitle: row.task?.title ?? null,
    contractId: row.contractId,
    contractNumber: row.contract?.contractNumber ?? null,
    uploadedByUserId: row.uploadedByUserId,
    uploadedByUserName: row.uploadedByUser?.name ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listDocumentCatalogs(): Promise<DocumentCatalogData> {
  const [clients, projects, contracts, tasks] = await Promise.all([
    db.client.findMany({
      where: { archivedAt: null },
      orderBy: { companyName: "asc" },
      select: { id: true, clientCode: true, companyName: true },
    }),
    db.project.findMany({
      where: { archivedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, projectCode: true, name: true, clientId: true },
    }),
    db.contract.findMany({
      where: { archivedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, contractNumber: true, title: true, clientId: true },
    }),
    db.task.findMany({
      where: { archivedAt: null, status: { not: "COMPLETED" } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, title: true, projectId: true },
    }),
  ]);

  return { clients, projects, contracts, tasks };
}

export async function listDocuments(
  query: Partial<DocumentsQueryInput> = {},
  actor?: InternalSessionContext
): Promise<ListDocumentsResult> {
  const allowedCategories = actor
    ? getAllowedDocumentCategories(actor)
    : [...DOCUMENT_CATEGORY_VALUES];

  const categoryCounts = Object.fromEntries(
    DOCUMENT_CATEGORY_VALUES.map((cat) => [cat, 0])
  ) as Record<DocumentCategoryValue, number>;

  if (allowedCategories.length === 0) {
    return { items: [], total: 0, categoryCounts };
  }

  if (query.category && !allowedCategories.includes(query.category)) {
    throw new DocumentServiceError(
      `Forbidden: missing permission to read ${query.category} documents.`,
      403
    );
  }

  const baseScope: Prisma.DocumentWhereInput = {
    category: { in: allowedCategories },
  };
  const where: Prisma.DocumentWhereInput = {
    category: query.category ? query.category : { in: allowedCategories },
  };
  if (query.clientId) where.clientId = query.clientId;
  if (query.projectId) where.projectId = query.projectId;
  if (query.contractId) where.contractId = query.contractId;

  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { fileName: { contains: q, mode: "insensitive" } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
      { project: { name: { contains: q, mode: "insensitive" } } },
      { contract: { contractNumber: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [rows, groupedCounts] = await Promise.all([
    db.document.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      select: DOCUMENT_SELECT,
    }),
    db.document.groupBy({
      where: baseScope,
      by: ["category"],
      _count: { _all: true },
    }),
  ]);

  for (const row of groupedCounts) {
    categoryCounts[row.category] = row._count._all;
  }

  return {
    items: rows.map(serializeDocument),
    total: rows.length,
    categoryCounts,
  };
}

export async function createDocument(
  input: CreateDocumentInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<DocumentRecord> {
  if (!canWriteDocumentCategory(actor, input.category)) {
    throw new DocumentServiceError(
      `Forbidden: missing permission to create ${input.category} documents.`,
      403
    );
  }

  let resolvedClientId = input.clientId ?? null;
  let resolvedProjectId = input.projectId ?? null;
  const resolvedContractId = input.contractId ?? null;
  const resolvedTaskId = input.taskId ?? null;

  if (resolvedClientId) {
    const client = await db.client.findUnique({
      where: { id: resolvedClientId },
      select: { id: true, archivedAt: true },
    });
    if (!client || client.archivedAt) {
      throw new DocumentServiceError("Selected client is unavailable.", 400);
    }
  }

  if (resolvedProjectId) {
    const project = await db.project.findUnique({
      where: { id: resolvedProjectId },
      select: { id: true, clientId: true, archivedAt: true },
    });
    if (!project || project.archivedAt) {
      throw new DocumentServiceError("Selected project is unavailable.", 400);
    }
    if (resolvedClientId && project.clientId !== resolvedClientId) {
      throw new DocumentServiceError(
        "Selected project does not belong to the specified client.",
        400
      );
    }
    if (!resolvedClientId) resolvedClientId = project.clientId;
  }

  if (resolvedContractId) {
    const contract = await db.contract.findUnique({
      where: { id: resolvedContractId },
      select: { id: true, clientId: true, archivedAt: true },
    });
    if (!contract || contract.archivedAt) {
      throw new DocumentServiceError("Selected contract is unavailable.", 400);
    }
    if (resolvedClientId && contract.clientId !== resolvedClientId) {
      throw new DocumentServiceError(
        "Selected contract does not belong to the specified client.",
        400
      );
    }
    if (!resolvedClientId) resolvedClientId = contract.clientId;
  }

  if (resolvedTaskId) {
    const task = await db.task.findUnique({
      where: { id: resolvedTaskId },
      select: { id: true, projectId: true, archivedAt: true },
    });
    if (!task || task.archivedAt) {
      throw new DocumentServiceError("Selected task is unavailable.", 400);
    }
    if (
      resolvedProjectId &&
      task.projectId &&
      task.projectId !== resolvedProjectId
    ) {
      throw new DocumentServiceError(
        "Selected task does not belong to the specified project.",
        400
      );
    }
    if (!resolvedProjectId && task.projectId) {
      resolvedProjectId = task.projectId;
    }
  }

  const created = await db.$transaction(async (tx) => {
    const row = await tx.document.create({
      data: {
        title: input.title,
        fileName: input.fileName,
        fileUrl: input.fileUrl,
        mimeType: input.mimeType ?? null,
        sizeBytes: input.sizeBytes ?? null,
        category: input.category,
        clientId: resolvedClientId,
        projectId: resolvedProjectId,
        taskId: resolvedTaskId,
        contractId: resolvedContractId,
        uploadedByUserId: actor.user.id,
      },
      select: DOCUMENT_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "document.created",
        entityType: "Document",
        entityId: row.id,
        summary: `Registered ${input.category} document '${row.title}' (${row.fileName})`,
        metadata: {
          category: input.category,
          clientId: resolvedClientId,
          projectId: resolvedProjectId,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeDocument(created);
}

export async function deleteDocument(
  id: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<void> {
  const existing = await db.document.findUnique({
    where: { id },
    select: { id: true, title: true, category: true, uploadedByUserId: true },
  });

  if (!existing) {
    throw new DocumentServiceError("Document not found.", 404);
  }

  const canDeleteByCategory = canDeleteDocumentCategory(
    actor,
    existing.category
  );
  const canDeleteOwn =
    existing.uploadedByUserId === actor.user.id &&
    canWriteDocumentCategory(actor, existing.category);

  if (!canDeleteByCategory && !canDeleteOwn) {
    throw new DocumentServiceError(
      `Forbidden: missing permission to delete ${existing.category} documents.`,
      403
    );
  }

  await db.$transaction(async (tx) => {
    const deleted = await tx.document.deleteMany({ where: { id } });
    if (deleted.count === 0) {
      throw new DocumentServiceError("Document not found.", 404);
    }
    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "document.deleted",
        entityType: "Document",
        entityId: id,
        summary: `Removed document '${existing.title}'`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });
}
