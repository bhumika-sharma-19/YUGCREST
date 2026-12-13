import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { InvoiceDetailWorkspace } from "@/components/admin/invoice-detail-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  getInvoiceDetail,
  listInvoiceCatalogs,
} from "@/lib/invoices/service";

export const metadata: Metadata = {
  title: "Invoice Detail | YUGCREST",
  robots: { index: false, follow: false },
};

async function InvoiceDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await requirePermission("finance.read");
  const { id } = await params;

  const [invoice, catalogs] = await Promise.all([
    getInvoiceDetail(id),
    listInvoiceCatalogs(),
  ]);

  if (!invoice) {
    notFound();
  }

  return (
    <InvoiceDetailWorkspace
      initialInvoice={invoice}
      catalogs={catalogs}
      canUpdate={hasPermission(session, "finance.update")}
      canArchive={hasPermission(session, "finance.archive")}
      canRecordPayment={hasPermission(session, "finance.create")}
    />
  );
}

export default function AdminInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading invoice details...
        </div>
      }
    >
      <InvoiceDetailContent params={params} />
    </Suspense>
  );
}
