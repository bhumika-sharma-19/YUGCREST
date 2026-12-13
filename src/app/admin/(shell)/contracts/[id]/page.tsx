import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ContractDetailWorkspace } from "@/components/admin/contract-detail-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { getContractDetail } from "@/lib/contracts/service";

export const metadata: Metadata = {
  title: "Contract Detail | YUGCREST",
  robots: { index: false, follow: false },
};

async function ContractDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await requirePermission("contracts.read");
  const { id } = await params;

  const contract = await getContractDetail(id, session);
  if (!contract) {
    notFound();
  }

  return (
    <ContractDetailWorkspace
      initialContract={contract}
      canUpdate={hasPermission(session, "contracts.update")}
      canArchive={hasPermission(session, "contracts.archive")}
    />
  );
}

export default function AdminContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading contract agreement...
        </div>
      }
    >
      <ContractDetailContent params={params} />
    </Suspense>
  );
}
