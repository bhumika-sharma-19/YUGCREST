import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ClientDetailWorkspace } from "@/components/admin/client-detail-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  getClientDetail,
  listClientCatalogs,
  listClientServiceCatalogs,
} from "@/lib/clients/service";

export const metadata: Metadata = {
  title: "Client Detail | YUGCREST",
  robots: { index: false, follow: false },
};

async function ClientDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await requirePermission("clients.read");
  const { id } = await params;

  const [client, catalogs, serviceCatalog] = await Promise.all([
    getClientDetail(id, session),
    listClientCatalogs(),
    listClientServiceCatalogs(),
  ]);

  if (!client) {
    notFound();
  }

  return (
    <ClientDetailWorkspace
      initialClient={client}
      catalogs={catalogs}
      serviceCatalog={serviceCatalog}
      canUpdate={hasPermission(session, "clients.update")}
      canArchive={hasPermission(session, "clients.archive")}
    />
  );
}

export default function AdminClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading client workspace...
        </div>
      }
    >
      <ClientDetailContent params={params} />
    </Suspense>
  );
}
