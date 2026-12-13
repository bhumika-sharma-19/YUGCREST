import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import {
  SERVICE_CATEGORY_VALUES,
  type CatalogStatusValue,
  type CreatePackageInput,
  type CreateServiceInput,
  type PackagesQueryInput,
  type ServiceCategoryValue,
  type ServicesQueryInput,
  type UpdatePackageInput,
  type UpdateServiceInput,
} from "@/lib/catalog/schema";
import { db } from "@/lib/db";
import {
  parseServiceWorkflowTemplate,
  type ServiceWorkflowTemplateConfig,
} from "@/lib/workflows/defaults";

export class CatalogServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "CatalogServiceError";
    this.status = status;
  }
}

export interface ServiceRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: ServiceCategoryValue;
  deliverables: string[];
  workflowConfig: ServiceWorkflowTemplateConfig;
  billingType: "RETAINER" | "ONE_TIME" | "CUSTOM";
  basePrice: number | null;
  durationLabel: string | null;
  status: CatalogStatusValue;
  createdAt: string;
  updatedAt: string;
  counts: {
    packages: number;
    clientServices: number;
    projects: number;
  };
}

export interface PackageRecord {
  id: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: ServiceCategoryValue;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  durationMonths: number | null;
  durationLabel: string | null;
  deliverables: string[];
  billingFrequency: "MONTHLY" | "QUARTERLY" | "YEARLY" | "ONE_TIME" | "CUSTOM";
  status: CatalogStatusValue;
  createdAt: string;
  updatedAt: string;
  counts: {
    clientServices: number;
    proposalItems: number;
  };
}

export interface ListServicesResult {
  items: ServiceRecord[];
  total: number;
  categoryCounts: Record<ServiceCategoryValue, number>;
}

export interface ListPackagesResult {
  items: PackageRecord[];
  total: number;
  services: Array<{
    id: string;
    name: string;
    category: ServiceCategoryValue;
    status: CatalogStatusValue;
  }>;
}

const SERVICE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  category: true,
  deliverables: true,
  workflowConfig: true,
  billingType: true,
  basePrice: true,
  durationLabel: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: {
      packages: true,
      clientServices: true,
      projects: true,
    },
  },
} as const;

const PACKAGE_SELECT = {
  id: true,
  serviceId: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  durationMonths: true,
  durationLabel: true,
  deliverables: true,
  billingFrequency: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  service: {
    select: {
      name: true,
      category: true,
    },
  },
  _count: {
    select: {
      clientServices: true,
      proposalItems: true,
    },
  },
} as const;

type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof SERVICE_SELECT }>;
type PackageRow = Prisma.PackageGetPayload<{ select: typeof PACKAGE_SELECT }>;

function normalizeDeliverablesJson(raw: Prisma.JsonValue | null): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
    .filter((entry) => entry.length > 0);
}

function serializeService(row: ServiceRow): ServiceRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    category: row.category,
    deliverables: normalizeDeliverablesJson(row.deliverables),
    workflowConfig: parseServiceWorkflowTemplate(
      row.workflowConfig,
      row.category
    ),
    billingType: row.billingType,
    basePrice: row.basePrice !== null ? Number(row.basePrice) : null,
    durationLabel: row.durationLabel,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    counts: {
      packages: row._count.packages,
      clientServices: row._count.clientServices,
      projects: row._count.projects,
    },
  };
}

function serializePackage(row: PackageRow): PackageRecord {
  return {
    id: row.id,
    serviceId: row.serviceId,
    serviceName: row.service.name,
    serviceCategory: row.service.category,
    name: row.name,
    slug: row.slug,
    description: row.description,
    price: Number(row.price),
    durationMonths: row.durationMonths,
    durationLabel: row.durationLabel,
    deliverables: normalizeDeliverablesJson(row.deliverables),
    billingFrequency: row.billingFrequency,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    counts: {
      clientServices: row._count.clientServices,
      proposalItems: row._count.proposalItems,
    },
  };
}

function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || `item-${randomBytes(2).toString("hex")}`;
}

async function resolveUniqueServiceSlug(
  candidate: string,
  excludeId?: string
): Promise<string> {
  const base = slugify(candidate);
  const existing = await db.service.findFirst({
    where: {
      slug: base,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (!existing) return base;
  return `${base}-${randomBytes(2).toString("hex")}`;
}

async function resolveUniquePackageSlug(
  candidate: string,
  excludeId?: string
): Promise<string> {
  const base = slugify(candidate);
  const existing = await db.package.findFirst({
    where: {
      slug: base,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (!existing) return base;
  return `${base}-${randomBytes(2).toString("hex")}`;
}

function buildServicesWhere(
  query: Partial<ServicesQueryInput>,
  options?: { omitCategory?: boolean }
): Prisma.ServiceWhereInput {
  const where: Prisma.ServiceWhereInput = {};

  if (query.status) {
    where.status = query.status;
  } else if (!query.includeArchived) {
    where.status = { not: "ARCHIVED" };
  }

  if (!options?.omitCategory && query.category) {
    where.category = query.category;
  }

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }

  return where;
}

export async function listServices(
  query: Partial<ServicesQueryInput> = {}
): Promise<ListServicesResult> {
  const where = buildServicesWhere(query);
  const countsWhere = buildServicesWhere(query, { omitCategory: true });

  const [rows, groupedCounts] = await Promise.all([
    db.service.findMany({
      where,
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: SERVICE_SELECT,
    }),
    db.service.groupBy({
      by: ["category"],
      where: countsWhere,
      _count: { _all: true },
    }),
  ]);

  const categoryCounts = Object.fromEntries(
    SERVICE_CATEGORY_VALUES.map((cat) => [cat, 0])
  ) as Record<ServiceCategoryValue, number>;

  for (const entry of groupedCounts) {
    categoryCounts[entry.category] = entry._count._all;
  }

  return {
    items: rows.map(serializeService),
    total: rows.length,
    categoryCounts,
  };
}

export async function createService(
  input: CreateServiceInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ServiceRecord> {
  const duplicateName = await db.service.findFirst({
    where: { name: { equals: input.name, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicateName) {
    throw new CatalogServiceError(
      `A service named '${input.name}' already exists.`,
      409
    );
  }

  const slug = await resolveUniqueServiceSlug(input.slug ?? input.name);

  const created = await db.$transaction(async (tx) => {
    const service = await tx.service.create({
      data: {
        name: input.name,
        slug,
        description: input.description ?? null,
        category: input.category,
        deliverables: input.deliverables ?? [],
        workflowConfig:
          input.workflowConfig === undefined || input.workflowConfig === null
            ? undefined
            : (input.workflowConfig as unknown as Prisma.InputJsonValue),
        billingType: input.billingType,
        basePrice: input.basePrice ?? null,
        durationLabel: input.durationLabel ?? null,
        status: input.status,
      },
      select: SERVICE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "service.created",
        entityType: "Service",
        entityId: service.id,
        summary: `Created service '${service.name}' (${service.category})`,
        metadata: {
          slug: service.slug,
          category: service.category,
          billingType: service.billingType,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return service;
  });

  return serializeService(created);
}

export async function updateService(
  id: string,
  input: UpdateServiceInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ServiceRecord> {
  const existing = await db.service.findUnique({
    where: { id },
    select: { id: true, name: true, status: true },
  });

  if (!existing) {
    throw new CatalogServiceError("Service not found.", 404);
  }

  if (input.action === "archive" || input.action === "restore") {
    const nextStatus = input.action === "archive" ? "ARCHIVED" : "ACTIVE";
    const updated = await db.$transaction(async (tx) => {
      const row = await tx.service.update({
        where: { id },
        data: { status: nextStatus },
        select: SERVICE_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action:
            input.action === "archive" ? "service.archived" : "service.restored",
          entityType: "Service",
          entityId: id,
          summary: `${input.action === "archive" ? "Archived" : "Restored"} service '${existing.name}'`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return row;
    });

    return serializeService(updated);
  }

  if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
    const duplicate = await db.service.findFirst({
      where: {
        id: { not: id },
        name: { equals: input.name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new CatalogServiceError(
        `A service named '${input.name}' already exists.`,
        409
      );
    }
  }

  const data: Prisma.ServiceUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.slug !== undefined) {
    data.slug = await resolveUniqueServiceSlug(input.slug, id);
  }
  if (input.description !== undefined) data.description = input.description;
  if (input.category !== undefined) data.category = input.category;
  if (input.deliverables !== undefined) data.deliverables = input.deliverables;
  if (input.workflowConfig !== undefined) {
    data.workflowConfig =
      input.workflowConfig === null
        ? undefined
        : (input.workflowConfig as unknown as Prisma.InputJsonValue);
  }
  if (input.billingType !== undefined) data.billingType = input.billingType;
  if (input.basePrice !== undefined) data.basePrice = input.basePrice;
  if (input.durationLabel !== undefined)
    data.durationLabel = input.durationLabel;
  if (input.status !== undefined) data.status = input.status;

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.service.update({
      where: { id },
      data,
      select: SERVICE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "service.updated",
        entityType: "Service",
        entityId: id,
        summary: `Updated service '${row.name}'`,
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

  return serializeService(updated);
}

export async function listPackages(
  query: Partial<PackagesQueryInput> = {}
): Promise<ListPackagesResult> {
  const where: Prisma.PackageWhereInput = {};

  if (query.status) {
    where.status = query.status;
  } else if (!query.includeArchived) {
    where.status = { not: "ARCHIVED" };
  }

  if (query.serviceId) {
    where.serviceId = query.serviceId;
  }

  if (query.billingFrequency) {
    where.billingFrequency = query.billingFrequency;
  }

  if (query.search) {
    const q = query.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { service: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [rows, services] = await Promise.all([
    db.package.findMany({
      where,
      orderBy: [{ service: { name: "asc" } }, { price: "asc" }],
      select: PACKAGE_SELECT,
    }),
    db.service.findMany({
      where: { status: { not: "ARCHIVED" } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        category: true,
        status: true,
      },
    }),
  ]);

  return {
    items: rows.map(serializePackage),
    total: rows.length,
    services,
  };
}

export async function createPackage(
  input: CreatePackageInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<PackageRecord> {
  const service = await db.service.findUnique({
    where: { id: input.serviceId },
    select: { id: true, name: true, status: true },
  });

  if (!service || service.status === "ARCHIVED") {
    throw new CatalogServiceError("Selected parent service is unavailable.", 400);
  }

  const slug = await resolveUniquePackageSlug(
    input.slug ?? `${service.name}-${input.name}`
  );

  const created = await db.$transaction(async (tx) => {
    const pkg = await tx.package.create({
      data: {
        serviceId: service.id,
        name: input.name,
        slug,
        description: input.description ?? null,
        price: input.price,
        durationMonths: input.durationMonths ?? null,
        durationLabel: input.durationLabel ?? null,
        deliverables: input.deliverables ?? [],
        billingFrequency: input.billingFrequency,
        status: input.status,
      },
      select: PACKAGE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "package.created",
        entityType: "Package",
        entityId: pkg.id,
        summary: `Created package '${pkg.name}' under '${service.name}'`,
        metadata: {
          serviceId: service.id,
          price: input.price,
          billingFrequency: pkg.billingFrequency,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return pkg;
  });

  return serializePackage(created);
}

export async function updatePackage(
  id: string,
  input: UpdatePackageInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<PackageRecord> {
  const existing = await db.package.findUnique({
    where: { id },
    select: { id: true, name: true, status: true },
  });

  if (!existing) {
    throw new CatalogServiceError("Package not found.", 404);
  }

  if (input.action === "archive" || input.action === "restore") {
    const nextStatus = input.action === "archive" ? "ARCHIVED" : "ACTIVE";
    const updated = await db.$transaction(async (tx) => {
      const row = await tx.package.update({
        where: { id },
        data: { status: nextStatus },
        select: PACKAGE_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action:
            input.action === "archive" ? "package.archived" : "package.restored",
          entityType: "Package",
          entityId: id,
          summary: `${input.action === "archive" ? "Archived" : "Restored"} package '${existing.name}'`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return row;
    });

    return serializePackage(updated);
  }

  if (input.serviceId) {
    const svc = await db.service.findUnique({
      where: { id: input.serviceId },
      select: { id: true, status: true },
    });
    if (!svc || svc.status === "ARCHIVED") {
      throw new CatalogServiceError(
        "Selected parent service is unavailable.",
        400
      );
    }
  }

  const data: Prisma.PackageUncheckedUpdateInput = {};
  if (input.serviceId !== undefined) data.serviceId = input.serviceId;
  if (input.name !== undefined) data.name = input.name;
  if (input.slug !== undefined) {
    data.slug = await resolveUniquePackageSlug(input.slug, id);
  }
  if (input.description !== undefined) data.description = input.description;
  if (input.price !== undefined) data.price = input.price;
  if (input.durationMonths !== undefined)
    data.durationMonths = input.durationMonths;
  if (input.durationLabel !== undefined)
    data.durationLabel = input.durationLabel;
  if (input.deliverables !== undefined) data.deliverables = input.deliverables;
  if (input.billingFrequency !== undefined)
    data.billingFrequency = input.billingFrequency;
  if (input.status !== undefined) data.status = input.status;

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.package.update({
      where: { id },
      data,
      select: PACKAGE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "package.updated",
        entityType: "Package",
        entityId: id,
        summary: `Updated package '${row.name}'`,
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

  return serializePackage(updated);
}
