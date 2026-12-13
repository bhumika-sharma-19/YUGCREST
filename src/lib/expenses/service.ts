import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import type {
  CreateExpenseInput,
  ExpensesQueryInput,
  UpdateExpenseInput,
} from "@/lib/expenses/schema";
import type { PaymentMethodValue } from "@/lib/payments/schema";

export class ExpenseServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ExpenseServiceError";
    this.status = status;
  }
}

export interface ExpenseRecord {
  id: string;
  title: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  clientId: string | null;
  clientCode: string | null;
  clientName: string | null;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  vendorName: string | null;
  amount: number;
  expenseDate: string;
  paymentMethod: PaymentMethodValue | null;
  referenceNumber: string | null;
  notes: string | null;
  recordedByUserName: string | null;
  createdAt: string;
}

export interface ExpenseCategorySummary {
  categoryId: string;
  categoryName: string;
  count: number;
  amount: number;
}

export interface ExpenseKpis {
  totalAllTime: number;
  thisMonthTotal: number;
  clientAllocatedTotal: number;
  topCategoryName: string | null;
  topCategoryAmount: number;
}

export interface ExpenseCatalogData {
  categories: Array<{
    id: string;
    name: string;
    slug: string;
  }>;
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
}

export interface ListExpensesResult {
  items: ExpenseRecord[];
  total: number;
  kpis: ExpenseKpis;
  categoryBreakdown: ExpenseCategorySummary[];
}

const EXPENSE_SELECT = {
  id: true,
  title: true,
  categoryId: true,
  clientId: true,
  projectId: true,
  vendorName: true,
  amount: true,
  expenseDate: true,
  paymentMethod: true,
  referenceNumber: true,
  notes: true,
  createdAt: true,
  category: {
    select: { name: true, slug: true },
  },
  client: {
    select: { clientCode: true, companyName: true },
  },
  project: {
    select: { projectCode: true, name: true },
  },
  recordedByUser: {
    select: { name: true },
  },
} as const;

type ExpenseRow = Prisma.ExpenseGetPayload<{
  select: typeof EXPENSE_SELECT;
}>;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function serializeExpense(row: ExpenseRow): ExpenseRecord {
  return {
    id: row.id,
    title: row.title,
    categoryId: row.categoryId,
    categoryName: row.category.name,
    categorySlug: row.category.slug,
    clientId: row.clientId,
    clientCode: row.client?.clientCode ?? null,
    clientName: row.client?.companyName ?? null,
    projectId: row.projectId,
    projectCode: row.project?.projectCode ?? null,
    projectName: row.project?.name ?? null,
    vendorName: row.vendorName,
    amount: Number(row.amount),
    expenseDate: row.expenseDate.toISOString(),
    paymentMethod: row.paymentMethod,
    referenceNumber: row.referenceNumber,
    notes: row.notes,
    recordedByUserName: row.recordedByUser?.name ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listExpenseCatalogs(): Promise<ExpenseCatalogData> {
  const [categories, clients, projects] = await Promise.all([
    db.expenseCategory.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    }),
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
  ]);

  return { categories, clients, projects };
}

export async function listExpenses(
  query: Partial<ExpensesQueryInput> = {}
): Promise<ListExpensesResult> {
  const where: Prisma.ExpenseWhereInput = {};
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.clientId) where.clientId = query.clientId;
  if (query.projectId) where.projectId = query.projectId;

  if (query.fromDate || query.toDate) {
    where.expenseDate = {};
    if (query.fromDate && !Number.isNaN(Date.parse(query.fromDate))) {
      where.expenseDate.gte = new Date(query.fromDate);
    }
    if (query.toDate && !Number.isNaN(Date.parse(query.toDate))) {
      const end = new Date(query.toDate);
      end.setUTCHours(23, 59, 59, 999);
      where.expenseDate.lte = end;
    }
  }

  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { vendorName: { contains: q, mode: "insensitive" } },
      { referenceNumber: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
      { project: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [rows, allTimeAgg, monthAgg, clientAgg, groupedCategories, categories] =
    await Promise.all([
      db.expense.findMany({
        where,
        orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
        take: 150,
        select: EXPENSE_SELECT,
      }),
      db.expense.aggregate({ _sum: { amount: true } }),
      db.expense.aggregate({
        where: { expenseDate: { gte: monthStart } },
        _sum: { amount: true },
      }),
      db.expense.aggregate({
        where: {
          OR: [{ clientId: { not: null } }, { projectId: { not: null } }],
        },
        _sum: { amount: true },
      }),
      db.expense.groupBy({
        by: ["categoryId"],
        _count: { _all: true },
        _sum: { amount: true },
      }),
      db.expenseCategory.findMany({
        select: { id: true, name: true },
      }),
    ]);

  const catNameMap = new Map(categories.map((c) => [c.id, c.name]));
  const categoryBreakdown: ExpenseCategorySummary[] = groupedCategories
    .map((g) => ({
      categoryId: g.categoryId,
      categoryName: catNameMap.get(g.categoryId) ?? "Uncategorized",
      count: g._count._all,
      amount: round2(Number(g._sum.amount ?? 0)),
    }))
    .sort((a, b) => b.amount - a.amount);

  const top = categoryBreakdown[0] ?? null;

  return {
    items: rows.map(serializeExpense),
    total: rows.length,
    kpis: {
      totalAllTime: round2(Number(allTimeAgg._sum.amount ?? 0)),
      thisMonthTotal: round2(Number(monthAgg._sum.amount ?? 0)),
      clientAllocatedTotal: round2(Number(clientAgg._sum.amount ?? 0)),
      topCategoryName: top ? top.categoryName : null,
      topCategoryAmount: top ? top.amount : 0,
    },
    categoryBreakdown,
  };
}

async function resolveExpenseLinks(
  categoryId: string,
  clientId: string | null | undefined,
  projectId: string | null | undefined
) {
  const category = await db.expenseCategory.findUnique({
    where: { id: categoryId },
    select: { id: true, name: true, isActive: true },
  });
  if (!category || !category.isActive) {
    throw new ExpenseServiceError("Selected expense category is invalid.", 400);
  }

  let resolvedClientId = clientId ?? null;
  if (resolvedClientId) {
    const client = await db.client.findUnique({
      where: { id: resolvedClientId },
      select: { id: true, archivedAt: true },
    });
    if (!client || client.archivedAt) {
      throw new ExpenseServiceError("Selected client is unavailable.", 400);
    }
  }

  const resolvedProjectId = projectId ?? null;
  if (resolvedProjectId) {
    const project = await db.project.findUnique({
      where: { id: resolvedProjectId },
      select: { id: true, clientId: true, archivedAt: true },
    });
    if (!project || project.archivedAt) {
      throw new ExpenseServiceError("Selected project is unavailable.", 400);
    }
    if (resolvedClientId && project.clientId !== resolvedClientId) {
      throw new ExpenseServiceError(
        "Selected project belongs to a different client.",
        400
      );
    }
    if (!resolvedClientId) {
      resolvedClientId = project.clientId;
    }
  }

  return { category, resolvedClientId, resolvedProjectId };
}

export async function createExpense(
  input: CreateExpenseInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ExpenseRecord> {
  const { category, resolvedClientId, resolvedProjectId } =
    await resolveExpenseLinks(input.categoryId, input.clientId, input.projectId);

  const cleanAmount = round2(input.amount);

  const created = await db.$transaction(async (tx) => {
    const row = await tx.expense.create({
      data: {
        title: input.title,
        categoryId: category.id,
        clientId: resolvedClientId,
        projectId: resolvedProjectId,
        vendorName: input.vendorName ?? null,
        amount: cleanAmount,
        expenseDate: new Date(input.expenseDate),
        paymentMethod: input.paymentMethod ?? null,
        referenceNumber: input.referenceNumber ?? null,
        notes: input.notes ?? null,
        recordedByUserId: actor.user.id,
      },
      select: EXPENSE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "expense.created",
        entityType: "Expense",
        entityId: row.id,
        summary: `Recorded expense '${row.title}' (₹${cleanAmount}) under ${category.name}`,
        metadata: {
          categoryId: category.id,
          amount: cleanAmount,
          clientId: resolvedClientId,
          projectId: resolvedProjectId,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeExpense(created);
}

export async function updateExpense(
  id: string,
  input: UpdateExpenseInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<ExpenseRecord> {
  const existing = await db.expense.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      categoryId: true,
      clientId: true,
      projectId: true,
      vendorName: true,
      amount: true,
      expenseDate: true,
      paymentMethod: true,
      referenceNumber: true,
      notes: true,
    },
  });

  if (!existing) {
    throw new ExpenseServiceError("Expense record not found.", 404);
  }

  const nextCategoryId = input.categoryId ?? existing.categoryId;
  const nextClientId =
    input.clientId === undefined ? existing.clientId : input.clientId;
  const nextProjectId =
    input.projectId === undefined ? existing.projectId : input.projectId;

  const { resolvedClientId, resolvedProjectId } = await resolveExpenseLinks(
    nextCategoryId,
    nextClientId,
    nextProjectId
  );

  const nextAmount =
    input.amount !== undefined ? round2(input.amount) : Number(existing.amount);

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.expense.update({
      where: { id },
      data: {
        title: input.title ?? existing.title,
        categoryId: nextCategoryId,
        clientId: resolvedClientId,
        projectId: resolvedProjectId,
        vendorName:
          input.vendorName === undefined ? existing.vendorName : input.vendorName,
        amount: nextAmount,
        expenseDate: input.expenseDate
          ? new Date(input.expenseDate)
          : existing.expenseDate,
        paymentMethod:
          input.paymentMethod === undefined
            ? existing.paymentMethod
            : input.paymentMethod,
        referenceNumber:
          input.referenceNumber === undefined
            ? existing.referenceNumber
            : input.referenceNumber,
        notes: input.notes === undefined ? existing.notes : input.notes,
      },
      select: EXPENSE_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "expense.updated",
        entityType: "Expense",
        entityId: row.id,
        summary: `Updated expense '${row.title}' (₹${nextAmount})`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeExpense(updated);
}

export async function deleteExpense(
  id: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<void> {
  const existing = await db.expense.findUnique({
    where: { id },
    select: { id: true, title: true, amount: true },
  });

  if (!existing) {
    throw new ExpenseServiceError("Expense record not found.", 404);
  }

  await db.$transaction(async (tx) => {
    await tx.expense.delete({ where: { id } });
    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "expense.deleted",
        entityType: "Expense",
        entityId: id,
        summary: `Deleted expense '${existing.title}' (₹${Number(existing.amount)})`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });
}
