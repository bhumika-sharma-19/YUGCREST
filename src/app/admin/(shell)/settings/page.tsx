import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { SettingsWorkspace } from "@/components/admin/settings-workspace";
import { hasPermission, requirePermission } from "@/lib/auth/rbac";
import {
  listAuditLogs,
  listRbacMatrix,
  listUserNotifications,
} from "@/lib/settings/service";
import { getUserNotificationPreferences } from "@/lib/workflows/notifications";
import { listAgencySettings } from "@/lib/workflows/settings";

export const metadata: Metadata = {
  title: "Settings & Audit Logs",
  robots: { index: false, follow: false },
};

async function SettingsPageContent() {
  await connection();
  const session = await requirePermission("settings.read");
  const canManageSettings = hasPermission(session, "settings.manage");

  const [notifications, rbacMatrix, auditData, notificationPreferences, agencySettings] =
    await Promise.all([
      listUserNotifications(session.user.id),
      listRbacMatrix(),
      listAuditLogs({ page: 1, pageSize: 25 }),
      getUserNotificationPreferences(session.user.id),
      canManageSettings ? listAgencySettings() : Promise.resolve([]),
    ]);

  return (
    <SettingsWorkspace
      initialNotifications={notifications}
      initialPreferences={notificationPreferences}
      initialAgencySettings={agencySettings}
      canManageSettings={canManageSettings}
      rbacMatrix={rbacMatrix}
      initialAuditLogs={auditData.items}
      initialAuditTotal={auditData.total}
    />
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Loading settings and audit logs...
        </div>
      }
    >
      <SettingsPageContent />
    </Suspense>
  );
}
