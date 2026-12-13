import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FinanceSummaryWorkspace } from "@/components/admin/finance-summary-workspace";
import {
  hasAnyPermission,
  hasPermission,
  requireAdminSession,
} from "@/lib/auth/rbac";
import { getFinanceSummary } from "@/lib/finance/service";

export const metadata: Metadata = {
  title: "Finance & Profit / Loss | YUGCREST",
  robots: { index: false, follow: false },
};

async function FinancePageContent() {
  await connection();
  const session = await requireAdminSession();

  if (!hasAnyPermission(session, ["finance.read", "salaries.read"])) {
    redirect("/admin/forbidden");
  }

  const summary = await getFinanceSummary({
    includeFinance: hasPermission(session, "finance.read"),
    includeSalaries: hasPermission(session, "salaries.read"),
  });

  return <FinanceSummaryWorkspace initialSummary={summary} />;
}

export default function AdminFinancePage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading financial summary...
        </div>
      }
    >
      <FinancePageContent />
    </Suspense>
  );
}
