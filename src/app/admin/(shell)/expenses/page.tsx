import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ExpensesWorkspace } from "@/components/admin/expenses-workspace";
import {
  hasAnyPermission,
  hasPermission,
  requirePermission,
} from "@/lib/auth/rbac";
import { listExpenseCatalogs, listExpenses } from "@/lib/expenses/service";

export const metadata: Metadata = {
  title: "Expenses & Operating Spend | YUGCREST",
  robots: { index: false, follow: false },
};

async function ExpensesPageContent() {
  await connection();
  const session = await requirePermission("finance.read");

  const [initialData, catalogs] = await Promise.all([
    listExpenses(),
    listExpenseCatalogs(),
  ]);

  return (
    <ExpensesWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "finance.create")}
      canUpdate={hasPermission(session, "finance.update")}
      canDelete={hasAnyPermission(session, [
        "finance.manage",
        "finance.archive",
      ])}
    />
  );
}

export default function AdminExpensesPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading operating expenses...
        </div>
      }
    >
      <ExpensesPageContent />
    </Suspense>
  );
}
