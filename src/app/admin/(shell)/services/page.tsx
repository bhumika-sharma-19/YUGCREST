import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ServicesWorkspace } from "@/components/admin/services-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listServices } from "@/lib/catalog/service";

export const metadata: Metadata = {
  title: "Services Catalog | YUGCREST",
  robots: { index: false, follow: false },
};

async function ServicesPageContent() {
  await connection();
  const session = await requirePermission("services.read");
  const initialData = await listServices();

  return (
    <ServicesWorkspace
      initialData={initialData}
      canCreate={hasPermission(session, "services.create")}
      canUpdate={hasPermission(session, "services.update")}
      canArchive={hasPermission(session, "services.archive")}
    />
  );
}

export default function AdminServicesPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading services catalog...
        </div>
      }
    >
      <ServicesPageContent />
    </Suspense>
  );
}
