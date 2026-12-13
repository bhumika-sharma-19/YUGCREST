import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ProposalDetailWorkspace } from "@/components/admin/proposal-detail-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  getProposalDetail,
  listProposalCatalogs,
} from "@/lib/proposals/service";

export const metadata: Metadata = {
  title: "Proposal Detail | YUGCREST",
  robots: { index: false, follow: false },
};

async function ProposalDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await requirePermission("proposals.read");
  const { id } = await params;

  const [proposal, catalogs] = await Promise.all([
    getProposalDetail(id),
    listProposalCatalogs(),
  ]);

  if (!proposal) {
    notFound();
  }

  return (
    <ProposalDetailWorkspace
      initialProposal={proposal}
      catalogs={catalogs}
      canUpdate={hasPermission(session, "proposals.update")}
      canConvertToContract={
        hasPermission(session, "proposals.update") &&
        hasPermission(session, "contracts.create")
      }
    />
  );
}

export default function AdminProposalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading proposal details...
        </div>
      }
    >
      <ProposalDetailContent params={params} />
    </Suspense>
  );
}
