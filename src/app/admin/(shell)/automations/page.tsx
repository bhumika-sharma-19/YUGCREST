import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { AutomationsWorkspace } from "@/components/admin/automations-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  getAutomationsOverview,
  getWorkflowEngineOverview,
} from "@/lib/automations/service";
import { isSignedContractRequiredForProject } from "@/lib/workflows/settings";

export const metadata: Metadata = {
  title: "Automations & Workflows | YUGCREST",
  robots: { index: false, follow: false },
};

async function AutomationsPageContent() {
  await connection();
  const session = await requirePermission("automations.read");
  const [initialData, initialWorkflowEngine, initialRequireSignedContract] =
    await Promise.all([
      getAutomationsOverview(),
      getWorkflowEngineOverview(),
      isSignedContractRequiredForProject(),
    ]);

  return (
    <AutomationsWorkspace
      initialData={initialData}
      initialWorkflowEngine={initialWorkflowEngine}
      initialRequireSignedContract={initialRequireSignedContract}
      canManage={hasPermission(session, "automations.manage")}
    />
  );
}

export default function AdminAutomationsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading operational automations...
        </div>
      }
    >
      <AutomationsPageContent />
    </Suspense>
  );
}
