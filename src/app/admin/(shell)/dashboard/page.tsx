import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { DashboardOverview } from "@/components/admin/dashboard-overview";
import { requirePermission } from "@/lib/auth/rbac";
import {
  getDashboardOverview,
  getExtendedDashboardSignals,
} from "@/lib/dashboard/service";

export const metadata: Metadata = {
  title: "Admin Dashboard | YUGCREST",
  description:
    "Role-scoped executive and operational overview across CRM, delivery, and finance.",
};

async function AdminDashboardContent() {
  await connection();
  const session = await requirePermission("dashboard.read");
  const [data, signals] = await Promise.all([
    getDashboardOverview(session),
    getExtendedDashboardSignals(session),
  ]);

  return (
    <DashboardOverview
      userName={session.user.name}
      roleName={session.user.role.name}
      roleSlug={session.user.role.slug}
      permissionCount={session.permissions.size}
      data={data}
      signals={signals}
    />
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-36 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white p-6" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="h-28 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-28 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-28 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-28 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-56 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-56 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
