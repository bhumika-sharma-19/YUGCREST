import { db } from "@/lib/db";
import { round2 } from "@/lib/format";
import { INCOME_TYPE_META, type IncomeTypeValue } from "@/lib/invoices/schema";
import { MONTH_NAMES } from "@/lib/payroll/schema";

export interface MonthlyCashflowRow {
  month: number;
  label: string;
  invoiced: number;
  collected: number;
  expenses: number;
  payrollPaid: number;
  netCashflow: number;
}

export interface IncomeMixRow {
  incomeType: IncomeTypeValue;
  label: string;
  amount: number;
  sharePercent: number;
}

export interface ClientFinanceRow {
  clientId: string;
  clientCode: string;
  companyName: string;
  invoiced: number;
  collected: number;
  outstanding: number;
  directExpenses: number;
}

export interface FinanceSummaryResult {
  year: number;
  availableYears: number[];
  visibility: {
    finance: boolean;
    salaries: boolean;
  };
  kpis: {
    totalInvoiced: number;
    totalCollected: number;
    operatingExpenses: number;
    payrollPaid: number;
    payrollPending: number;
    netCashProfit: number;
    netMarginPercent: number;
    outstandingReceivables: number;
    overdueReceivables: number;
  };
  monthlyCashflow: MonthlyCashflowRow[];
  incomeMix: IncomeMixRow[];
  topClients: ClientFinanceRow[];
}

export async function getFinanceSummary(options: {
  year?: number;
  includeFinance: boolean;
  includeSalaries: boolean;
}): Promise<FinanceSummaryResult> {
  const currentYear = new Date().getUTCFullYear();
  const year =
    options.year && options.year >= 2020 && options.year <= 2100
      ? options.year
      : currentYear;

  const availableYears = [currentYear - 2, currentYear - 1, currentYear];
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year + 1, 0, 1));

  const [
    invoicesInYear,
    paymentsInYear,
    expensesInYear,
    openInvoicesAgg,
    overdueInvoicesAgg,
    invoiceItemsInYear,
    salariesInYear,
    clients,
  ] = await Promise.all([
    options.includeFinance
      ? db.invoice.findMany({
        where: {
          archivedAt: null,
          status: { notIn: ["CANCELLED", "DRAFT"] },
          invoiceDate: { gte: yearStart, lt: yearEnd },
        },
          select: {
            clientId: true,
            invoiceDate: true,
            totalAmount: true,
            balanceDue: true,
          },
        })
      : Promise.resolve([]),
    options.includeFinance
      ? db.payment.findMany({
          where: { paymentDate: { gte: yearStart, lt: yearEnd } },
          select: {
            clientId: true,
            paymentDate: true,
            amount: true,
          },
        })
      : Promise.resolve([]),
    options.includeFinance
      ? db.expense.findMany({
          where: {
            expenseDate: { gte: yearStart, lt: yearEnd },
            ...(options.includeSalaries
              ? { category: { slug: { not: "salaries" } } }
              : {}),
          },
          select: {
            clientId: true,
            expenseDate: true,
            amount: true,
          },
        })
      : Promise.resolve([]),
    options.includeFinance
      ? db.invoice.aggregate({
        where: {
          archivedAt: null,
          status: { in: ["ISSUED", "UNPAID", "PARTIALLY_PAID", "OVERDUE"] },
        },
          _sum: { balanceDue: true },
        })
      : Promise.resolve({ _sum: { balanceDue: null } }),
    options.includeFinance
      ? db.invoice.aggregate({
          where: {
            archivedAt: null,
            status: "OVERDUE",
          },
          _sum: { balanceDue: true },
        })
      : Promise.resolve({ _sum: { balanceDue: null } }),
    options.includeFinance
      ? db.invoiceItem.findMany({
          where: {
            invoice: {
              archivedAt: null,
              status: { notIn: ["CANCELLED", "DRAFT"] },
              invoiceDate: { gte: yearStart, lt: yearEnd },
            },
          },
          select: {
            incomeType: true,
            lineTotal: true,
          },
        })
      : Promise.resolve([]),
    options.includeSalaries
      ? db.salaryRecord.findMany({
          where: { year },
          select: {
            month: true,
            netSalary: true,
            paymentStatus: true,
          },
        })
      : Promise.resolve([]),
    options.includeFinance
      ? db.client.findMany({
          where: { archivedAt: null },
          select: {
            id: true,
            clientCode: true,
            companyName: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const months: MonthlyCashflowRow[] = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: MONTH_NAMES[idx]!.slice(0, 3),
    invoiced: 0,
    collected: 0,
    expenses: 0,
    payrollPaid: 0,
    netCashflow: 0,
  }));

  let totalInvoiced = 0;
  let totalCollected = 0;
  let operatingExpenses = 0;
  let payrollPaid = 0;
  let payrollPending = 0;

  const clientMap = new Map<string, ClientFinanceRow>();
  for (const c of clients) {
    clientMap.set(c.id, {
      clientId: c.id,
      clientCode: c.clientCode,
      companyName: c.companyName,
      invoiced: 0,
      collected: 0,
      outstanding: 0,
      directExpenses: 0,
    });
  }

  for (const inv of invoicesInYear) {
    const amt = Number(inv.totalAmount);
    const bal = Number(inv.balanceDue);
    const mIdx = inv.invoiceDate.getUTCMonth();
    if (months[mIdx]) months[mIdx]!.invoiced = round2(months[mIdx]!.invoiced + amt);
    totalInvoiced = round2(totalInvoiced + amt);

    const cRow = clientMap.get(inv.clientId);
    if (cRow) {
      cRow.invoiced = round2(cRow.invoiced + amt);
      cRow.outstanding = round2(cRow.outstanding + bal);
    }
  }

  for (const pay of paymentsInYear) {
    const amt = Number(pay.amount);
    const mIdx = pay.paymentDate.getUTCMonth();
    if (months[mIdx]) {
      months[mIdx]!.collected = round2(months[mIdx]!.collected + amt);
    }
    totalCollected = round2(totalCollected + amt);

    const cRow = clientMap.get(pay.clientId);
    if (cRow) {
      cRow.collected = round2(cRow.collected + amt);
    }
  }

  for (const exp of expensesInYear) {
    const amt = Number(exp.amount);
    const mIdx = exp.expenseDate.getUTCMonth();
    if (months[mIdx]) {
      months[mIdx]!.expenses = round2(months[mIdx]!.expenses + amt);
    }
    operatingExpenses = round2(operatingExpenses + amt);

    if (exp.clientId) {
      const cRow = clientMap.get(exp.clientId);
      if (cRow) {
        cRow.directExpenses = round2(cRow.directExpenses + amt);
      }
    }
  }

  for (const sal of salariesInYear) {
    const net = Number(sal.netSalary);
    if (sal.paymentStatus === "PAID") {
      payrollPaid = round2(payrollPaid + net);
      const mIdx = sal.month - 1;
      if (months[mIdx]) {
        months[mIdx]!.payrollPaid = round2(months[mIdx]!.payrollPaid + net);
      }
    } else {
      payrollPending = round2(payrollPending + net);
    }
  }

  for (const row of months) {
    row.netCashflow = round2(row.collected - row.expenses - row.payrollPaid);
  }

  const netCashProfit = round2(
    totalCollected - operatingExpenses - payrollPaid
  );
  const netMarginPercent =
    totalCollected > 0
      ? Math.round((netCashProfit / totalCollected) * 1000) / 10
      : 0;

  // Income Type Breakdown
  const incomeSums = new Map<IncomeTypeValue, number>();
  let totalItemValue = 0;
  for (const item of invoiceItemsInYear) {
    const val = Number(item.lineTotal);
    totalItemValue = round2(totalItemValue + val);
    incomeSums.set(
      item.incomeType,
      round2((incomeSums.get(item.incomeType) ?? 0) + val)
    );
  }

  const incomeMix: IncomeMixRow[] = Array.from(incomeSums.entries())
    .map(([incomeType, amount]) => ({
      incomeType,
      label: INCOME_TYPE_META[incomeType],
      amount,
      sharePercent:
        totalItemValue > 0
          ? Math.round((amount / totalItemValue) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const topClients = Array.from(clientMap.values())
    .filter((c) => c.invoiced > 0 || c.collected > 0 || c.directExpenses > 0)
    .sort((a, b) => b.collected - a.collected || b.invoiced - a.invoiced)
    .slice(0, 8);

  return {
    year,
    availableYears,
    visibility: {
      finance: options.includeFinance,
      salaries: options.includeSalaries,
    },
    kpis: {
      totalInvoiced,
      totalCollected,
      operatingExpenses,
      payrollPaid,
      payrollPending,
      netCashProfit,
      netMarginPercent,
      outstandingReceivables: round2(
        Number(openInvoicesAgg._sum.balanceDue ?? 0)
      ),
      overdueReceivables: round2(
        Number(overdueInvoicesAgg._sum.balanceDue ?? 0)
      ),
    },
    monthlyCashflow: months,
    incomeMix,
    topClients,
  };
}
