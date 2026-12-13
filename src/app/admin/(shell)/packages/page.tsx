import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { PackagesWorkspace } from "@/components/admin/packages-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { listPackages } from "@/lib/catalog/service";

export const metadata: Metadata = {
  title: "Service Packages | YUGCREST",
  robots: { index: false, follow: false },
};

async function PackagesPageContent({
  searchParams,
}: {
  searchParams: Promise<{ serviceId?: string }>;
}) {
  await connection();
  const session = await requirePermission("packages.read");
  const { serviceId } = await searchParams;

  const initialData = await listPackages(
    serviceId ? { serviceId } : undefined
  );

  return (
    <PackagesWorkspace
      initialData={initialData}
      initialServiceFilter={serviceId ?? ""}
      canCreate={hasPermission(session, "packages.create")}
      canUpdate={hasPermission(session, "packages.update")}
      canArchive={hasPermission(session, "packages.archive")}
    />
  );
}

export default function AdminPackagesPage({
  searchParams,
}: {
  searchParams: Promise<{ serviceId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading packages catalog...
        </div>
      }
    >
      <PackagesPageContent searchParams={searchParams} />
    </Suspense>
  );
}
