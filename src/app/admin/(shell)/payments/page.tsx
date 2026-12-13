import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { PaymentsWorkspace } from "@/components/admin/payments-workspace";
import {
  hasAnyPermission,
  hasPermission,
  requirePermission,
} from "@/lib/auth/rbac";
import { listPaymentCatalogs, listPayments } from "@/lib/payments/service";

export const metadata: Metadata = {
  title: "Payments & Receivables | YUGCREST",
  robots: { index: false, follow: false },
};

async function PaymentsPageContent() {
  await connection();
  const session = await requirePermission("finance.read");

  const [initialData, catalogs] = await Promise.all([
    listPayments(),
    listPaymentCatalogs(),
  ]);

  return (
    <PaymentsWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "finance.create")}
      canReverse={hasAnyPermission(session, [
        "finance.manage",
        "finance.archive",
      ])}
    />
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading payments and receivables...
        </div>
      }
    >
      <PaymentsPageContent />
    </Suspense>
  );
}
