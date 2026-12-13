import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { InvoicesWorkspace } from "@/components/admin/invoices-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listInvoiceCatalogs, listInvoices } from "@/lib/invoices/service";

export const metadata: Metadata = {
  title: "Invoices & Client Billing | YUGCREST",
  robots: { index: false, follow: false },
};

async function InvoicesPageContent() {
  await connection();
  const session = await requirePermission("finance.read");

  const [initialData, catalogs] = await Promise.all([
    listInvoices(),
    listInvoiceCatalogs(),
  ]);

  return (
    <InvoicesWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "finance.create")}
      canUpdate={hasPermission(session, "finance.update")}
      canArchive={hasPermission(session, "finance.archive")}
    />
  );
}

export default function AdminInvoicesPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading client invoices...
        </div>
      }
    >
      <InvoicesPageContent />
    </Suspense>
  );
}
