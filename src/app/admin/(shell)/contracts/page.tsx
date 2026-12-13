import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ContractsWorkspace } from "@/components/admin/contracts-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  listContractCatalogs,
  listContracts,
} from "@/lib/contracts/service";

export const metadata: Metadata = {
  title: "Contracts | YUGCREST",
  robots: { index: false, follow: false },
};

async function ContractsPageContent() {
  await connection();
  const session = await requirePermission("contracts.read");

  const [initialData, catalogs] = await Promise.all([
    listContracts(),
    listContractCatalogs(),
  ]);

  return (
    <ContractsWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "contracts.create")}
      canUpdate={hasPermission(session, "contracts.update")}
      canArchive={hasPermission(session, "contracts.archive")}
    />
  );
}

export default function AdminContractsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading contracts directory...
        </div>
      }
    >
      <ContractsPageContent />
    </Suspense>
  );
}
