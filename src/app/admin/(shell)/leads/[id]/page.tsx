import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LeadDetailWorkspace } from "@/components/admin/lead-detail-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { getLeadDetail, listLeadCatalogs } from "@/lib/leads/service";

export const metadata: Metadata = {
  title: "Lead Detail | YUGCREST",
  robots: { index: false, follow: false },
};

async function LeadDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await requirePermission("leads.read");
  const { id } = await params;

  const [lead, catalogs] = await Promise.all([
    getLeadDetail(id),
    listLeadCatalogs(),
  ]);

  if (!lead) {
    notFound();
  }

  return (
    <LeadDetailWorkspace
      initialLead={lead}
      catalogs={catalogs}
      canUpdate={hasPermission(session, "leads.update")}
      canArchive={hasPermission(session, "leads.archive")}
      canConvert={
        hasPermission(session, "leads.update") &&
        hasPermission(session, "clients.create")
      }
    />
  );
}

export default function AdminLeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading lead timeline and profile...
        </div>
      }
    >
      <LeadDetailContent params={params} />
    </Suspense>
  );
}
