import type { Prisma } from "@/generated/prisma/client";
import { generatePrefixedCode, recordAuditLog } from "@/lib/audit";
import type { InternalSessionContext } from "@/lib/auth/session";
import { INTERACTIVE_TX_OPTIONS } from "@/lib/clients/lead-conversion";
import { db } from "@/lib/db";
import { round2 } from "@/lib/format";
import type { InvoiceStatusValue } from "@/lib/invoices/schema";
import type {
  CreatePaymentInput,
  PaymentMethodValue,
  PaymentsQueryInput,
} from "@/lib/payments/schema";
import { emitAndDispatchWorkflowEvent } from "@/lib/workflows/engine";
import { dispatchFilteredNotifications } from "@/lib/workflows/notifications";

export class PaymentServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "PaymentServiceError";
    this.status = status;
  }
}

export interface PaymentRecord {
  id: string;
  paymentNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: InvoiceStatusValue;
  invoiceTotal: number;
  invoiceBalanceDue: number;
  clientId: string;
  clientCode: string;
  clientName: string;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethodValue;
  referenceNumber: string | null;
  notes: string | null;
  recordedByUserName: string | null;
  createdAt: string;
}

export interface ReceivablesAgingBucket {
  key: "current" | "1_30" | "31_60" | "60_plus";
  label: string;
  count: number;
  amount: number;
}

export interface OpenReceivableInvoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  dueDate: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: InvoiceStatusValue;
  daysOverdue: number;
}

export interface PaymentsKpis {
  totalCollectedAllTime: number;
  collectedLast30Days: number;
  totalOutstanding: number;
  overdueReceivables: number;
}

export interface PaymentCatalogData {
  clients: Array<{
    id: string;
    clientCode: string;
    companyName: string;
  }>;
  openInvoices: OpenReceivableInvoice[];
}

export interface ListPaymentsResult {
  items: PaymentRecord[];
  total: number;
  kpis: PaymentsKpis;
  agingBuckets: ReceivablesAgingBucket[];
  openInvoices: OpenReceivableInvoice[];
}

const PAYMENT_SELECT = {
  id: true,
  paymentNumber: true,
  invoiceId: true,
  clientId: true,
  amount: true,
  paymentDate: true,
  paymentMethod: true,
  referenceNumber: true,
  notes: true,
  createdAt: true,
  invoice: {
    select: {
      invoiceNumber: true,
      status: true,
      totalAmount: true,
      balanceDue: true,
    },
  },
  client: {
    select: {
      clientCode: true,
      companyName: true,
    },
  },
  recordedByUser: {
    select: { name: true },
  },
} as const;

type PaymentRow = Prisma.PaymentGetPayload<{
  select: typeof PAYMENT_SELECT;
}>;

const generatePaymentNumber = () => generatePrefixedCode("YC-PAY");

function serializePayment(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    paymentNumber: row.paymentNumber,
    invoiceId: row.invoiceId,
    invoiceNumber: row.invoice.invoiceNumber,
    invoiceStatus: row.invoice.status,
    invoiceTotal: Number(row.invoice.totalAmount),
    invoiceBalanceDue: Number(row.invoice.balanceDue),
    clientId: row.clientId,
    clientCode: row.client.clientCode,
    clientName: row.client.companyName,
    amount: Number(row.amount),
    paymentDate: row.paymentDate.toISOString(),
    paymentMethod: row.paymentMethod,
    referenceNumber: row.referenceNumber,
    notes: row.notes,
    recordedByUserName: row.recordedByUser?.name ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listOpenReceivableInvoices(): Promise<
  OpenReceivableInvoice[]
> {
  const rows = await db.invoice.findMany({
    where: {
      archivedAt: null,
      status: { in: ["ISSUED", "UNPAID", "PARTIALLY_PAID", "OVERDUE"] },
      balanceDue: { gt: 0 },
    },
    orderBy: [{ dueDate: "asc" }, { invoiceDate: "asc" }],
    select: {
      id: true,
      invoiceNumber: true,
      clientId: true,
      dueDate: true,
      totalAmount: true,
      amountPaid: true,
      balanceDue: true,
      status: true,
      client: {
        select: { clientCode: true, companyName: true },
      },
    },
  });

  const nowMs = Date.now();
  return rows.map((row) => {
    const diffMs = nowMs - row.dueDate.getTime();
    const daysOverdue =
      diffMs > 0 ? Math.floor(diffMs / 86_400_000) : 0;
    return {
      id: row.id,
      invoiceNumber: row.invoiceNumber,
      clientId: row.clientId,
      clientCode: row.client.clientCode,
      clientName: row.client.companyName,
      dueDate: row.dueDate.toISOString(),
      totalAmount: Number(row.totalAmount),
      amountPaid: Number(row.amountPaid),
      balanceDue: Number(row.balanceDue),
      status: row.status,
      daysOverdue,
    };
  });
}

export async function listPaymentCatalogs(): Promise<PaymentCatalogData> {
  const [clients, openInvoices] = await Promise.all([
    db.client.findMany({
      where: { archivedAt: null },
      orderBy: { companyName: "asc" },
      select: {
        id: true,
        clientCode: true,
        companyName: true,
      },
    }),
    listOpenReceivableInvoices(),
  ]);

  return { clients, openInvoices };
}

export async function listPayments(
  query: Partial<PaymentsQueryInput> = {}
): Promise<ListPaymentsResult> {
  const where: Prisma.PaymentWhereInput = {};
  if (query.clientId) where.clientId = query.clientId;
  if (query.invoiceId) where.invoiceId = query.invoiceId;
  if (query.paymentMethod) where.paymentMethod = query.paymentMethod;

  if (query.fromDate || query.toDate) {
    where.paymentDate = {};
    if (query.fromDate && !Number.isNaN(Date.parse(query.fromDate))) {
      where.paymentDate.gte = new Date(query.fromDate);
    }
    if (query.toDate && !Number.isNaN(Date.parse(query.toDate))) {
      const end = new Date(query.toDate);
      end.setUTCHours(23, 59, 59, 999);
      where.paymentDate.lte = end;
    }
  }

  if (query.search?.trim()) {
    const q = query.search.trim();
    where.OR = [
      { paymentNumber: { contains: q, mode: "insensitive" } },
      { referenceNumber: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
      { invoice: { invoiceNumber: { contains: q, mode: "insensitive" } } },
      { client: { companyName: { contains: q, mode: "insensitive" } } },
      { client: { clientCode: { contains: q, mode: "insensitive" } } },
    ];
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

  const [rows, allTimeAgg, last30Agg, openInvoices] = await Promise.all([
    db.payment.findMany({
      where,
      orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
      take: 150,
      select: PAYMENT_SELECT,
    }),
    db.payment.aggregate({
      _sum: { amount: true },
    }),
    db.payment.aggregate({
      where: { paymentDate: { gte: thirtyDaysAgo } },
      _sum: { amount: true },
    }),
    listOpenReceivableInvoices(),
  ]);

  const buckets: Record<
    ReceivablesAgingBucket["key"],
    ReceivablesAgingBucket
  > = {
    current: { key: "current", label: "Current (Not Yet Due)", count: 0, amount: 0 },
    "1_30": { key: "1_30", label: "1–30 Days Overdue", count: 0, amount: 0 },
    "31_60": { key: "31_60", label: "31–60 Days Overdue", count: 0, amount: 0 },
    "60_plus": { key: "60_plus", label: "60+ Days Overdue", count: 0, amount: 0 },
  };

  let totalOutstanding = 0;
  let overdueReceivables = 0;

  for (const inv of openInvoices) {
    totalOutstanding = round2(totalOutstanding + inv.balanceDue);
    if (inv.daysOverdue > 0 || inv.status === "OVERDUE") {
      overdueReceivables = round2(overdueReceivables + inv.balanceDue);
    }

    if (inv.daysOverdue <= 0) {
      buckets.current.count += 1;
      buckets.current.amount = round2(buckets.current.amount + inv.balanceDue);
    } else if (inv.daysOverdue <= 30) {
      buckets["1_30"].count += 1;
      buckets["1_30"].amount = round2(buckets["1_30"].amount + inv.balanceDue);
    } else if (inv.daysOverdue <= 60) {
      buckets["31_60"].count += 1;
      buckets["31_60"].amount = round2(
        buckets["31_60"].amount + inv.balanceDue
      );
    } else {
      buckets["60_plus"].count += 1;
      buckets["60_plus"].amount = round2(
        buckets["60_plus"].amount + inv.balanceDue
      );
    }
  }

  return {
    items: rows.map(serializePayment),
    total: rows.length,
    kpis: {
      totalCollectedAllTime: Number(allTimeAgg._sum.amount ?? 0),
      collectedLast30Days: Number(last30Agg._sum.amount ?? 0),
      totalOutstanding,
      overdueReceivables,
    },
    agingBuckets: [
      buckets.current,
      buckets["1_30"],
      buckets["31_60"],
      buckets["60_plus"],
    ],
    openInvoices,
  };
}

export async function recordPayment(
  input: CreatePaymentInput,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<PaymentRecord> {
  const cleanAmount = round2(input.amount);
  if (cleanAmount <= 0) {
    throw new PaymentServiceError(
      "Payment amount must be greater than zero.",
      400
    );
  }

  const paymentId = await db.$transaction(async (tx) => {
    // Lock the invoice row to serialize concurrent payments and prevent overpayment.
    await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${input.invoiceId} FOR UPDATE`;

    const invoice = await tx.invoice.findUnique({
      where: { id: input.invoiceId },
      select: {
        id: true,
        invoiceNumber: true,
        clientId: true,
        status: true,
        archivedAt: true,
        totalAmount: true,
        amountPaid: true,
        balanceDue: true,
        client: {
          select: {
            companyName: true,
            accountManager: { select: { userId: true } },
          },
        },
      },
    });

    if (!invoice || invoice.archivedAt) {
      throw new PaymentServiceError("Selected invoice is unavailable.", 404);
    }
    if (invoice.status === "CANCELLED" || invoice.status === "DRAFT") {
      throw new PaymentServiceError(
        `Cannot record a payment against a ${invoice.status.toLowerCase()} invoice.`,
        400
      );
    }
    if (invoice.status === "PAID" || Number(invoice.balanceDue) <= 0) {
      throw new PaymentServiceError("This invoice is already fully paid.", 400);
    }

    const currentBalance = round2(Number(invoice.balanceDue));
    if (cleanAmount > currentBalance) {
      throw new PaymentServiceError(
        `Payment amount (₹${cleanAmount}) exceeds remaining balance due (₹${currentBalance}).`,
        400
      );
    }

    const nextAmountPaid = round2(Number(invoice.amountPaid) + cleanAmount);
    const nextBalanceDue = Math.max(
      0,
      round2(Number(invoice.totalAmount) - nextAmountPaid)
    );
    const nextStatus: InvoiceStatusValue =
      nextBalanceDue === 0
        ? "PAID"
        : invoice.status === "OVERDUE"
          ? "OVERDUE"
          : "PARTIALLY_PAID";

    if (input.referenceNumber?.trim()) {
      const dupRef = await tx.payment.findFirst({
        where: {
          invoiceId: invoice.id,
          referenceNumber: {
            equals: input.referenceNumber.trim(),
            mode: "insensitive",
          },
        },
        select: { paymentNumber: true },
      });
      if (dupRef) {
        throw new PaymentServiceError(
          `Duplicate payment blocked: reference '${input.referenceNumber.trim()}' already recorded as ${dupRef.paymentNumber}.`,
          409
        );
      }
    }

    let paymentNumber = generatePaymentNumber();
    const collision = await tx.payment.findUnique({
      where: { paymentNumber },
      select: { id: true },
    });
    if (collision) {
      paymentNumber = generatePaymentNumber();
    }

    const created = await tx.payment.create({
      data: {
        paymentNumber,
        invoiceId: invoice.id,
        clientId: invoice.clientId,
        amount: cleanAmount,
        paymentDate: new Date(input.paymentDate),
        paymentMethod: input.paymentMethod,
        referenceNumber: input.referenceNumber?.trim() || null,
        notes: input.notes ?? null,
        recordedByUserId: actor.user.id,
      },
      select: { id: true },
    });

    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        amountPaid: nextAmountPaid,
        balanceDue: nextBalanceDue,
        status: nextStatus,
      },
    });

    const financeRecipients = await tx.user.findMany({
      where: {
        isActive: true,
        archivedAt: null,
        role: { slug: { in: ["owner", "finance_manager"] } },
      },
      select: { id: true },
    });
    const notifyIds = financeRecipients
      .map((u) => u.id)
      .filter((uid) => uid !== actor.user.id);
    if (
      invoice.client.accountManager?.userId &&
      invoice.client.accountManager.userId !== actor.user.id
    ) {
      notifyIds.push(invoice.client.accountManager.userId);
    }

    await dispatchFilteredNotifications(tx, {
      recipientUserIds: notifyIds,
      category: "finance",
      title: `Payment Received: ${paymentNumber}`,
      message: `₹${cleanAmount.toLocaleString("en-IN")} received for ${invoice.invoiceNumber} (${invoice.client.companyName}). Invoice status: ${nextStatus}.`,
      type: "INFO",
      priority: "HIGH",
      entityType: "Invoice",
      entityId: invoice.id,
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "payment.recorded",
        entityType: "Payment",
        entityId: created.id,
        summary: `Recorded payment ${paymentNumber} (₹${cleanAmount}) for ${invoice.invoiceNumber} — ${invoice.client.companyName}`,
        metadata: {
          paymentNumber,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          amount: cleanAmount,
          paymentMethod: input.paymentMethod,
          nextBalanceDue,
          nextInvoiceStatus: nextStatus,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );

    return {
      paymentId: created.id,
      paymentNumber,
      invoiceNumber: invoice.invoiceNumber,
      nextStatus,
    };
  }, INTERACTIVE_TX_OPTIONS);

  try {
    await emitAndDispatchWorkflowEvent({
      eventKey: "payment.received",
      idempotencyKey: `payment.received:${paymentId.paymentId}`,
      entityType: "Payment",
      entityId: paymentId.paymentId,
      payload: {
        summary: `Payment ${paymentId.paymentNumber} (₹${cleanAmount}) updated ${paymentId.invoiceNumber} to ${paymentId.nextStatus} and notified finance team.`,
        actionsPerformed: [
          `Saved payment ${paymentId.paymentNumber}`,
          `Updated ${paymentId.invoiceNumber} status to ${paymentId.nextStatus}`,
          "Dispatched Finance & Account notifications",
        ],
      },
      actor,
      ipAddress: meta?.ipAddress,
    });
  } catch (err) {
    console.error("payment.received workflow error:", err);
  }

  const saved = await db.payment.findUnique({
    where: { id: paymentId.paymentId },
    select: PAYMENT_SELECT,
  });

  if (!saved) {
    throw new PaymentServiceError("Unable to load recorded payment.", 500);
  }
  return serializePayment(saved);
}

export async function deletePayment(
  id: string,
  actor: InternalSessionContext,
  meta?: { ipAddress?: string }
): Promise<void> {
  await db.$transaction(async (tx) => {
    const existing = await tx.payment.findUnique({
      where: { id },
      include: {
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            dueDate: true,
            status: true,
          },
        },
        client: { select: { companyName: true } },
      },
    });

    if (!existing) {
      throw new PaymentServiceError("Payment record not found.", 404);
    }

    // Lock parent invoice row to serialize balance recomputation with concurrent payments.
    await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${existing.invoice.id} FOR UPDATE`;

    const deleted = await tx.payment.deleteMany({ where: { id } });
    if (deleted.count === 0) {
      throw new PaymentServiceError("Payment record not found.", 404);
    }

    const remainingAgg = await tx.payment.aggregate({
      where: { invoiceId: existing.invoice.id },
      _sum: { amount: true },
    });

    const totalAmount = round2(Number(existing.invoice.totalAmount));
    const nextAmountPaid = round2(Number(remainingAgg._sum.amount ?? 0));
    const nextBalanceDue = Math.max(0, round2(totalAmount - nextAmountPaid));

    let nextStatus: InvoiceStatusValue = existing.invoice.status;
    if (existing.invoice.status !== "CANCELLED") {
      if (nextBalanceDue === 0 && totalAmount > 0) {
        nextStatus = "PAID";
      } else if (existing.invoice.dueDate.getTime() < Date.now()) {
        nextStatus = "OVERDUE";
      } else if (nextAmountPaid > 0) {
        nextStatus = "PARTIALLY_PAID";
      } else {
        nextStatus = "UNPAID";
      }
    }

    await tx.invoice.update({
      where: { id: existing.invoice.id },
      data: {
        amountPaid: nextAmountPaid,
        balanceDue: nextBalanceDue,
        status: nextStatus,
      },
    });

    await recordAuditLog(
      {
        actorUserId: actor.user.id,
        action: "payment.deleted",
        entityType: "Payment",
        entityId: id,
        summary: `Reversed payment ${existing.paymentNumber} (₹${Number(existing.amount)}) from ${existing.invoice.invoiceNumber} — ${existing.client.companyName}`,
        metadata: {
          paymentNumber: existing.paymentNumber,
          invoiceId: existing.invoice.id,
          reversedAmount: Number(existing.amount),
          nextBalanceDue,
          nextInvoiceStatus: nextStatus,
        },
        ipAddress: meta?.ipAddress,
      },
      tx
    );
  });
}
