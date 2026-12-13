import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { LeadsWorkspace } from "@/components/admin/leads-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listLeadCatalogs, listLeads } from "@/lib/leads/service";

export const metadata: Metadata = {
  title: "Leads & CRM | YUGCREST",
  robots: { index: false, follow: false },
};

async function LeadsPageContent() {
  await connection();
  const session = await requirePermission("leads.read");

  const [initialData, catalogs] = await Promise.all([
    listLeads({ page: 1, pageSize: 100 }),
    listLeadCatalogs(),
  ]);

  return (
    <LeadsWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "leads.create")}
      canUpdate={hasPermission(session, "leads.update")}
      canArchive={hasPermission(session, "leads.archive")}
    />
  );
}

export default function AdminLeadsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading CRM leads pipeline...
        </div>
      }
    >
      <LeadsPageContent />
    </Suspense>
  );
}
