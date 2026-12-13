import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ReportsWorkspace } from "@/components/admin/reports-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import { generateAgencyReport } from "@/lib/reports/service";

export const metadata: Metadata = {
  title: "Reports & Analytics | YUGCREST",
  robots: { index: false, follow: false },
};

async function ReportsPageContent() {
  await connection();
  const session = await requirePermission("reports.read");
  const initialReport = await generateAgencyReport(session, "30d");

  return (
    <ReportsWorkspace
      initialReport={initialReport}
      canExport={hasPermission(session, "reports.export")}
    />
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Generating analytical reports...
        </div>
      }
    >
      <ReportsPageContent />
    </Suspense>
  );
}
