"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  History,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  AuditLogItem,
  NotificationItem,
  RoleMatrixEntry,
} from "@/lib/settings/service";
import type { NotificationPreferenceMap } from "@/lib/workflows/notifications";

interface AgencySettingRow {
  key: string;
  value: unknown;
  description: string | null;
  updatedAt: string;
}

interface SettingsWorkspaceProps {
  initialNotifications: NotificationItem[];
  initialPreferences: Required<NotificationPreferenceMap>;
  initialAgencySettings: AgencySettingRow[];
  canManageSettings: boolean;
  rbacMatrix: RoleMatrixEntry[];
  initialAuditLogs: AuditLogItem[];
  initialAuditTotal: number;
}

type SettingsTab = "notifications" | "preferences" | "rbac" | "audit";

export function SettingsWorkspace({
  initialNotifications,
  initialPreferences,
  initialAgencySettings,
  canManageSettings,
  rbacMatrix,
  initialAuditLogs,
  initialAuditTotal,
}: SettingsWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SettingsTab>("notifications");

  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);
  const [preferences, setPreferences] =
    useState<Required<NotificationPreferenceMap>>(initialPreferences);
  const [agencySettings, setAgencySettings] =
    useState<AgencySettingRow[]>(initialAgencySettings);
  const [prefFeedback, setPrefFeedback] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(initialAuditLogs);
  const [auditTotal, setAuditTotal] = useState(initialAuditTotal);
  const [entityFilter, setEntityFilter] = useState("");
  const [busy, setBusy] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  async function handleMarkRead(notificationId?: string) {
    setBusy(true);
    try {
      const response = await fetch("/api/admin/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          notificationId ? { notificationId } : { markAll: true }
        ),
      });

      if (response.ok) {
        const nowIso = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((item) =>
            !notificationId || item.id === notificationId
              ? { ...item, isRead: true, readAt: item.readAt ?? nowIso }
              : item
          )
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePreference(
    key: keyof Required<NotificationPreferenceMap>
  ) {
    setBusy(true);
    setPrefFeedback(null);
    const nextValue = !preferences[key];
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "notification_preferences",
          preferences: { [key]: nextValue },
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        preferences?: Required<NotificationPreferenceMap>;
      };
      if (response.ok && payload.ok && payload.preferences) {
        setPreferences(payload.preferences);
        setPrefFeedback("Notification preferences saved.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateAgencySetting(
    key: "require_signed_contract_for_project" | "auto_assign_website_enquiries",
    value: Record<string, unknown>
  ) {
    setBusy(true);
    setPrefFeedback(null);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "agency_setting",
          key,
          value,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        agencySettings?: AgencySettingRow[];
      };
      if (response.ok && payload.ok && payload.agencySettings) {
        setAgencySettings(payload.agencySettings);
        setPrefFeedback("Business workflow rule updated.");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAuditFilterChange(nextEntityType: string) {
    setEntityFilter(nextEntityType);
    setBusy(true);
    try {
      const params = new URLSearchParams();
      if (nextEntityType) params.set("entityType", nextEntityType);
      const response = await fetch(
        `/api/admin/audit-logs?${params.toString()}`
      );
      const payload = (await response.json()) as {
        ok?: boolean;
        items?: AuditLogItem[];
        total?: number;
      };
      if (response.ok && payload.ok && payload.items) {
        setAuditLogs(payload.items);
        setAuditTotal(payload.total ?? payload.items.length);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Settings, Notifications &amp; Audit Logs
        </h1>
        <p className="text-sm text-muted-foreground">
          Inspect your internal notifications, review the RBAC permission
          matrix, and trace recorded system edits.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "notifications" ? "default" : "outline"}
          onClick={() => setActiveTab("notifications")}
          className="gap-1.5"
        >
          <Bell className="size-4" />
          Notifications ({unreadCount} unread)
        </Button>

        <Button
          type="button"
          size="sm"
          variant={activeTab === "preferences" ? "default" : "outline"}
          onClick={() => setActiveTab("preferences")}
          className="gap-1.5"
        >
          <SlidersHorizontal className="size-4" />
          Preferences &amp; Workflow Rules
        </Button>

        <Button
          type="button"
          size="sm"
          variant={activeTab === "rbac" ? "default" : "outline"}
          onClick={() => setActiveTab("rbac")}
          className="gap-1.5"
        >
          <Shield className="size-4" />
          RBAC Roles &amp; Permissions ({rbacMatrix.length})
        </Button>

        <Button
          type="button"
          size="sm"
          variant={activeTab === "audit" ? "default" : "outline"}
          onClick={() => setActiveTab("audit")}
          className="gap-1.5"
        >
          <History className="size-4" />
          Audit Logs ({auditTotal})
        </Button>
      </div>

      {/* Tab 1: Notifications */}
      {activeTab === "notifications" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-foreground">
              Your Notifications
            </h2>
            {unreadCount > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void handleMarkRead()}
                className="gap-1.5"
              >
                <CheckCheck className="size-4" />
                Mark All Read
              </Button>
            ) : null}
          </div>

          {notifications.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No notifications yet. New website enquiries and workflow alerts
              will appear here.
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                    item.isRead
                      ? "border-border bg-card/60 opacity-80"
                      : "border-foreground/25 bg-card shadow-xs"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.isRead ? (
                        <span className="size-2 rounded-full bg-primary" />
                      ) : null}
                      <p className="text-sm font-semibold text-card-foreground">
                        {item.title}
                      </p>
                      <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {item.type}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {item.message}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.createdAt.slice(0, 19).replace("T", " ")} UTC
                    </p>
                  </div>

                  {!item.isRead ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleMarkRead(item.id)}
                    >
                      Mark Read
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">Read</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Tab 2: Notification Preferences & Agency Business Rules */}
      {activeTab === "preferences" ? (
        <div className="space-y-6">
          {prefFeedback ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {prefFeedback}
            </div>
          ) : null}

          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-card-foreground">
                Your Notification Preferences
              </h2>
              <p className="text-xs text-muted-foreground">
                Choose which business workflow alerts appear in your in-app inbox. Urgent system alerts remain active.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  { key: "inAppEnabled", label: "Master In-App Alerts" },
                  { key: "crm", label: "CRM, Enquiries & Meetings" },
                  { key: "onboarding", label: "Client Onboarding" },
                  { key: "delivery", label: "Projects, Milestones & Tasks" },
                  { key: "approvals", label: "Task Reviews & Approvals" },
                  { key: "finance", label: "Invoices & Payments" },
                  { key: "automations", label: "Automation Alerts" },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs"
                >
                  <span className="font-medium text-foreground">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(preferences[item.key])}
                    disabled={busy}
                    onChange={() => void handleTogglePreference(item.key)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              ))}
            </div>
          </div>

          {canManageSettings ? (
            <div className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-card-foreground">
                  Agency Business Rules
                </h2>
                <p className="text-xs text-muted-foreground">
                  Configure gating prerequisites and automatic routing rules enforced by the backend workflow engine.
                </p>
              </div>
              <div className="space-y-3">
                {(() => {
                  const contractSetting = agencySettings.find(
                    (s) => s.key === "require_signed_contract_for_project"
                  );
                  const contractEnabled = Boolean(
                    (contractSetting?.value as { enabled?: boolean } | undefined)?.enabled
                  );
                  const enquirySetting = agencySettings.find(
                    (s) => s.key === "auto_assign_website_enquiries"
                  );
                  const enquiryVal =
                    (enquirySetting?.value as
                      | { enabled?: boolean; defaultFollowUpHours?: number }
                      | undefined) ?? { enabled: true, defaultFollowUpHours: 24 };

                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-background p-4">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            Require Signed Contract Before Auto-Project Creation
                          </p>
                          <p className="text-xs text-muted-foreground">
                            When enabled, completing client onboarding waits for a signed contract before creating the project (Owners/Admins can still explicitly override).
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={contractEnabled ? "default" : "outline"}
                          disabled={busy}
                          onClick={() =>
                            void handleUpdateAgencySetting(
                              "require_signed_contract_for_project",
                              { enabled: !contractEnabled }
                            )
                          }
                        >
                          {contractEnabled ? "Required (Enabled)" : "Optional (Disabled)"}
                        </Button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-background p-4">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            Auto-Assign Website Enquiries &amp; Follow-Up SLA
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Automatically routes new website enquiries to the least-loaded sales employee with a {enquiryVal.defaultFollowUpHours ?? 24}h follow-up reminder.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={enquiryVal.enabled !== false ? "default" : "outline"}
                          disabled={busy}
                          onClick={() =>
                            void handleUpdateAgencySetting("auto_assign_website_enquiries", {
                              enabled: enquiryVal.enabled === false,
                              defaultFollowUpHours: enquiryVal.defaultFollowUpHours ?? 24,
                            })
                          }
                        >
                          {enquiryVal.enabled !== false ? "Enabled" : "Disabled"}
                        </Button>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Tab 3: RBAC Matrix */}
      {activeTab === "rbac" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {rbacMatrix.map((role) => {
            const modules = Object.entries(role.permissionsByModule).sort(
              ([a], [b]) => a.localeCompare(b)
            );
            return (
              <div
                key={role.id}
                className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-card-foreground">
                      {role.name}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {role.description ?? role.slug}
                    </p>
                  </div>
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                    {role.userCount}{" "}
                    {role.userCount === 1 ? "active user" : "active users"}
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {modules.map(([mod, actions]) => (
                    <div
                      key={mod}
                      className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs"
                    >
                      <p className="font-semibold text-foreground uppercase">
                        {mod}
                      </p>
                      <p className="mt-0.5 text-muted-foreground">
                        {actions.join(", ")}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Tab 3: Audit Logs */}
      {activeTab === "audit" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">
              Recent System Audit Trail
            </h2>
            <select
              value={entityFilter}
              disabled={busy}
              onChange={(e) => void handleAuditFilterChange(e.target.value)}
              className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">All Entities</option>
              <option value="User">User</option>
              <option value="Employee">Employee</option>
              <option value="Lead">Lead</option>
              <option value="Client">Client</option>
              <option value="Invoice">Invoice</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Timestamp (UTC)</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-sm text-muted-foreground"
                    >
                      No audit entries found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {log.createdAt.slice(0, 19).replace("T", " ")}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {log.entityType}
                      </td>
                      <td className="px-4 py-3 text-card-foreground">
                        {log.summary}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {log.actor
                          ? `${log.actor.name} (${log.actor.email})`
                          : "System / Public"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
