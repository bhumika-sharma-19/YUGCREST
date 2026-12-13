import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { PayrollWorkspace } from "@/components/admin/payroll-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listPayroll, listPayrollCatalogs } from "@/lib/payroll/service";

export const metadata: Metadata = {
  title: "Payroll & Salary Management | YUGCREST",
  robots: { index: false, follow: false },
};

async function PayrollPageContent() {
  await connection();
  const session = await requirePermission("salaries.read");

  const [initialData, catalogs] = await Promise.all([
    listPayroll(),
    listPayrollCatalogs(),
  ]);

  return (
    <PayrollWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canManage={hasPermission(session, "salaries.manage")}
    />
  );
}

export default function AdminPayrollPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading payroll records...
        </div>
      }
    >
      <PayrollPageContent />
    </Suspense>
  );
}
