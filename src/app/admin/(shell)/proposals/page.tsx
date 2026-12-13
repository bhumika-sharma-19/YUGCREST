import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ProposalsWorkspace } from "@/components/admin/proposals-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listProposalCatalogs, listProposals } from "@/lib/proposals/service";

export const metadata: Metadata = {
  title: "Proposals & Quotes | YUGCREST",
  robots: { index: false, follow: false },
};

async function ProposalsPageContent() {
  await connection();
  const session = await requirePermission("proposals.read");

  const [initialData, catalogs] = await Promise.all([
    listProposals(),
    listProposalCatalogs(),
  ]);

  return (
    <ProposalsWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "proposals.create")}
      canUpdate={hasPermission(session, "proposals.update")}
      canArchive={hasPermission(session, "proposals.archive")}
    />
  );
}

export default function AdminProposalsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading commercial proposals...
        </div>
      }
    >
      <ProposalsPageContent />
    </Suspense>
  );
}
