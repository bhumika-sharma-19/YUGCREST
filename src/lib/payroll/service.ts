import type { Prisma } from "@/generated/prisma/client";
import { recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isUniqueConstraintError } from "@/lib/prisma-errors";
import { round2 } from "@/lib/format";
import {
  MONTH_NAMES,
  type CreateSalaryInput,
  type PayrollQueryInput,
  type SalaryPaymentStatusValue,
  type UpdateSalaryInput,
} from "@/lib/payroll/schema";

export class PayrollServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "PayrollServiceError";
    this.status = status;
  }
}

export interface SalaryRecordItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  departmentName: string;
  month: number;
  year: number;
  baseSalary: number;
  allowances: number;
  deductions: number;
  netSalary: number;
  paymentStatus: SalaryPaymentStatusValue;
  paidAt: string | null;
  notes: string | null;
  createdByUserName: string | null;
  createdAt: string;
}

export interface PayrollKpis {
  totalNetPayroll: number;
  paidAmount: number;
  pendingAmount: number;
  staffCount: number;
}

export interface PayrollCatalogData {
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    designation: string;
    departmentName: string;
    employmentStatus: string;
  }>;
}

export interface ListPayrollResult {
  items: SalaryRecordItem[];
  total: number;
  kpis: PayrollKpis;
}

const SALARY_SELECT = {
  id: true,
  employeeId: true,
  month: true,
  year: true,
  baseSalary: true,
  allowances: true,
  deductions: true,
  netSalary: true,
  paymentStatus: true,
  paidAt: true,
  notes: true,
  createdAt: true,
  employee: {
    select: {
      employeeCode: true,
      fullName: true,
      designation: true,
      department: { select: { name: true } },
    },
  },
  createdByUser: {
    select: { name: true },
  },
} as const;

type SalaryRow = Prisma.SalaryRecordGetPayload<{
  select: typeof SALARY_SELECT;
}>;

export function computeNetSalary(
  baseSalary: number,
  allowances: number,
  deductions: number
): number {
  const net = round2(baseSalary + allowances - deductions);
  if (net < 0) {
    throw new PayrollServiceError(
      "Deductions cannot exceed base salary plus allowances.",
      400
    );
  }
  return net;
}

function serializeSalaryRecord(row: SalaryRow): SalaryRecordItem {
  return {
    id: row.id,
    employeeId: row.employeeId,
    employeeCode: row.employee.employeeCode,
    employeeName: row.employee.fullName,
    designation: row.employee.designation,
    departmentName: row.employee.department.name,
    month: row.month,
    year: row.year,
    baseSalary: Number(row.baseSalary),
    allowances: Number(row.allowances),
    deductions: Number(row.deductions),
    netSalary: Number(row.netSalary),
    paymentStatus: row.paymentStatus,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    notes: row.notes,
    createdByUserName: row.createdByUser?.name ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listPayrollCatalogs(): Promise<PayrollCatalogData> {
  const employees = await db.employee.findMany({
    where: { archivedAt: null },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      designation: true,
      employmentStatus: true,
      department: { select: { name: true } },
    },
  });

  return {
    employees: employees.map((emp) => ({
      id: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      designation: emp.designation,
      departmentName: emp.department.name,
      employmentStatus: emp.employmentStatus,
    })),
  };
}

export async function listPayroll(
  query: Partial<PayrollQueryInput> = {}
): Promise<ListPayrollResult> {
  const where: Prisma.SalaryRecordWhereInput = {};
  if (query.month) where.month = query.month;
  if (query.year) where.year = query.year;
  if (query.paymentStatus) where.paymentStatus = query.paymentStatus;
  if (query.employeeId) where.employeeId = query.employeeId;

  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { notes: { contains: q, mode: "insensitive" } },
      { employee: { fullName: { contains: q, mode: "insensitive" } } },
      { employee: { employeeCode: { contains: q, mode: "insensitive" } } },
      { employee: { designation: { contains: q, mode: "insensitive" } } },
    ];
  }

  const rows = await db.salaryRecord.findMany({
    where,
    orderBy: [
      { year: "desc" },
      { month: "desc" },
      { employee: { fullName: "asc" } },
    ],
    take: 200,
    select: SALARY_SELECT,
  });

  const items = rows.map(serializeSalaryRecord);
  let totalNetPayroll = 0;
  let paidAmount = 0;
  let pendingAmount = 0;
  const staffSet = new Set<string>();

  for (const item of items) {
    totalNetPayroll = round2(totalNetPayroll + item.netSalary);
    if (item.paymentStatus === "PAID") {
      paidAmount = round2(paidAmount + item.netSalary);
    } else {
      pendingAmount = round2(pendingAmount + item.netSalary);
    }
    staffSet.add(item.employeeId);
  }

  return {
    items,
    total: items.length,
    kpis: {
      totalNetPayroll,
      paidAmount,
      pendingAmount,
      staffCount: staffSet.size,
    },
  };
}

export async function createSalaryRecord(
  input: CreateSalaryInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<SalaryRecordItem> {
  const employee = await db.employee.findUnique({
    where: { id: input.employeeId },
    select: { id: true, fullName: true, archivedAt: true },
  });

  if (!employee || employee.archivedAt) {
    throw new PayrollServiceError("Selected employee is unavailable.", 400);
  }

  const existing = await db.salaryRecord.findUnique({
    where: {
      employeeId_month_year: {
        employeeId: employee.id,
        month: input.month,
        year: input.year,
      },
    },
    select: { id: true },
  });

  if (existing) {
    const monthLabel = MONTH_NAMES[input.month - 1] ?? `Month ${input.month}`;
    throw new PayrollServiceError(
      `A salary record already exists for ${employee.fullName} in ${monthLabel} ${input.year}.`,
      409
    );
  }

  const base = round2(input.baseSalary);
  const allowances = round2(input.allowances);
  const deductions = round2(input.deductions);
  const netSalary = computeNetSalary(base, allowances, deductions);
  let paidAt: Date | null = null;
  if (input.paymentStatus === "PAID") {
    if (input.paidAt) {
      if (Number.isNaN(Date.parse(input.paidAt))) {
        throw new PayrollServiceError("Please enter a valid payment date.", 400);
      }
      paidAt = new Date(input.paidAt);
    } else {
      paidAt = new Date();
    }
  }

  let created;
  try {
    created = await db.$transaction(async (tx) => {
      const row = await tx.salaryRecord.create({
        data: {
          employeeId: employee.id,
          month: input.month,
          year: input.year,
          baseSalary: base,
          allowances,
          deductions,
          netSalary,
          paymentStatus: input.paymentStatus,
          paidAt,
          notes: input.notes ?? null,
          createdByUserId: actor.user.id,
        },
        select: SALARY_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "salary.created",
          entityType: "SalaryRecord",
          entityId: row.id,
          summary: `Created payroll record for ${employee.fullName} (${input.month}/${input.year}, net ₹${netSalary})`,
          metadata: {
            employeeId: employee.id,
            month: input.month,
            year: input.year,
            netSalary,
            paymentStatus: input.paymentStatus,
          },
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return row;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const monthLabel = MONTH_NAMES[input.month - 1] ?? `Month ${input.month}`;
      throw new PayrollServiceError(
        `A salary record already exists for ${employee.fullName} in ${monthLabel} ${input.year}.`,
        409
      );
    }
    throw error;
  }

  return serializeSalaryRecord(created);
}

export async function updateSalaryRecord(
  id: string,
  input: UpdateSalaryInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<SalaryRecordItem> {
  const existing = await db.salaryRecord.findUnique({
    where: { id },
    include: {
      employee: { select: { fullName: true } },
    },
  });

  if (!existing) {
    throw new PayrollServiceError("Salary record not found.", 404);
  }

  if (input.action === "mark_paid") {
    if (existing.paymentStatus === "PAID") {
      throw new PayrollServiceError(
        "This salary record is already marked as paid.",
        409
      );
    }

    let paidAt: Date;
    if (input.paidAt) {
      if (Number.isNaN(Date.parse(input.paidAt))) {
        throw new PayrollServiceError("Please enter a valid payment date.", 400);
      }
      paidAt = new Date(input.paidAt);
    } else {
      paidAt = new Date();
    }

    const updated = await db.$transaction(async (tx) => {
      const row = await tx.salaryRecord.update({
        where: { id },
        data: {
          paymentStatus: "PAID",
          paidAt,
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        select: SALARY_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "salary.paid",
          entityType: "SalaryRecord",
          entityId: id,
          summary: `Marked salary PAID for ${existing.employee.fullName} (${existing.month}/${existing.year}, ₹${Number(existing.netSalary)})`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return row;
    });

    return serializeSalaryRecord(updated);
  }

  if (input.action === "mark_pending") {
    const updated = await db.$transaction(async (tx) => {
      const row = await tx.salaryRecord.update({
        where: { id },
        data: {
          paymentStatus: "PENDING",
          paidAt: null,
        },
        select: SALARY_SELECT,
      });

      await recordAuditLog(
        {
          actorUserId: actor.user.id,
          action: "salary.reopened",
          entityType: "SalaryRecord",
          entityId: id,
          summary: `Reverted salary status to PENDING for ${existing.employee.fullName} (${existing.month}/${existing.year})`,
          ipAddress: meta?.ipAddress,
        },
        tx
      );

      return row;
    });

    return serializeSalaryRecord(updated);
  }

  if (
    existing.paymentStatus === "PAID" &&
    (input.baseSalary !== undefined ||
      input.allowances !== undefined ||
      input.deductions !== undefined)
  ) {
    throw new PayrollServiceError(
      "Cannot modify salary amounts on an already paid record.",
      400
    );
  }

  const nextBase =
    input.baseSalary !== undefined
      ? round2(input.baseSalary)
      : Number(existing.baseSalary);
  const nextAllowances =
    input.allowances !== undefined
      ? round2(input.allowances)
      : Number(existing.allowances);
  const nextDeductions =
    input.deductions !== undefined
      ? round2(input.deductions)
      : Number(existing.deductions);
  const nextNet = computeNetSalary(nextBase, nextAllowances, nextDeductions);

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.salaryRecord.update({
      where: { id },
      data: {
        baseSalary: nextBase,
        allowances: nextAllowances,
        deductions: nextDeductions,
        netSalary: nextNet,
        notes: input.notes === undefined ? existing.notes : input.notes,
      },
      select: SALARY_SELECT,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "salary.updated",
        entityType: "SalaryRecord",
        entityId: id,
        summary: `Updated salary for ${existing.employee.fullName} (${existing.month}/${existing.year}, net ₹${nextNet})`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return row;
  });

  return serializeSalaryRecord(updated);
}

export async function deleteSalaryRecord(
  id: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<void> {
  const existing = await db.salaryRecord.findUnique({
    where: { id },
    include: { employee: { select: { fullName: true } } },
  });

  if (!existing) {
    throw new PayrollServiceError("Salary record not found.", 404);
  }

  if (existing.paymentStatus === "PAID") {
    throw new PayrollServiceError(
      "Mark this paid salary back to Pending before deleting.",
      400
    );
  }

  await db.$transaction(async (tx) => {
    await tx.salaryRecord.delete({ where: { id } });
    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "salary.deleted",
        entityType: "SalaryRecord",
        entityId: id,
        summary: `Deleted pending salary for ${existing.employee.fullName} (${existing.month}/${existing.year})`,
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });
}
