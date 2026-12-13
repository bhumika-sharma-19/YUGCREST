import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ClientsWorkspace } from "@/components/admin/clients-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listClientCatalogs, listClients } from "@/lib/clients/service";

export const metadata: Metadata = {
  title: "Clients | YUGCREST",
  robots: { index: false, follow: false },
};

async function ClientsPageContent() {
  await connection();
  const session = await requirePermission("clients.read");

  const [initialData, catalogs] = await Promise.all([
    listClients({ page: 1, pageSize: 100 }),
    listClientCatalogs(),
  ]);

  return (
    <ClientsWorkspace
      initialData={initialData}
      catalogs={catalogs}
      canCreate={hasPermission(session, "clients.create")}
      canUpdate={hasPermission(session, "clients.update")}
      canArchive={hasPermission(session, "clients.archive")}
    />
  );
}

export default function AdminClientsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading client directory...
        </div>
      }
    >
      <ClientsPageContent />
    </Suspense>
  );
}
