import { hasAnyPermission } from "@/lib/auth/rbac";
import type { InternalSessionContext } from "@/lib/auth/session";

export type AdminIconName =
  | "layout-dashboard"
  | "users"
  | "building-2"
  | "briefcase"
  | "package"
  | "file-text"
  | "file-signature"
  | "folder-kanban"
  | "folder-open"
  | "check-square"
  | "user-cog"
  | "receipt"
  | "credit-card"
  | "trending-down"
  | "banknote"
  | "wallet"
  | "megaphone"
  | "bar-chart-3"
  | "zap"
  | "settings";

export interface AdminNavItem {
  label: string;
  href: string;
  group:
    | "Overview"
    | "CRM & Commercial"
    | "Delivery & Team"
    | "Finance & Growth"
    | "System";
  icon: AdminIconName;
  requiredPermissions: readonly string[];
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    label: "Dashboard",
    href: "/admin/dashboard",
    group: "Overview",
    icon: "layout-dashboard",
    requiredPermissions: ["dashboard.read"],
  },
  {
    label: "Leads & CRM",
    href: "/admin/leads",
    group: "CRM & Commercial",
    icon: "users",
    requiredPermissions: ["leads.read"],
  },
  {
    label: "Clients",
    href: "/admin/clients",
    group: "CRM & Commercial",
    icon: "building-2",
    requiredPermissions: ["clients.read"],
  },
  {
    label: "Services",
    href: "/admin/services",
    group: "CRM & Commercial",
    icon: "briefcase",
    requiredPermissions: ["services.read"],
  },
  {
    label: "Packages",
    href: "/admin/packages",
    group: "CRM & Commercial",
    icon: "package",
    requiredPermissions: ["packages.read"],
  },
  {
    label: "Proposals",
    href: "/admin/proposals",
    group: "CRM & Commercial",
    icon: "file-text",
    requiredPermissions: ["proposals.read"],
  },
  {
    label: "Contracts",
    href: "/admin/contracts",
    group: "CRM & Commercial",
    icon: "file-signature",
    requiredPermissions: ["contracts.read"],
  },
  {
    label: "Projects",
    href: "/admin/projects",
    group: "Delivery & Team",
    icon: "folder-kanban",
    requiredPermissions: ["projects.read"],
  },
  {
    label: "Tasks",
    href: "/admin/tasks",
    group: "Delivery & Team",
    icon: "check-square",
    requiredPermissions: ["tasks.read"],
  },
  {
    label: "Team & Roles",
    href: "/admin/team",
    group: "Delivery & Team",
    icon: "user-cog",
    requiredPermissions: ["team.read"],
  },
  {
    label: "Invoices",
    href: "/admin/invoices",
    group: "Finance & Growth",
    icon: "receipt",
    requiredPermissions: ["finance.read"],
  },
  {
    label: "Payments",
    href: "/admin/payments",
    group: "Finance & Growth",
    icon: "credit-card",
    requiredPermissions: ["finance.read"],
  },
  {
    label: "Expenses",
    href: "/admin/expenses",
    group: "Finance & Growth",
    icon: "trending-down",
    requiredPermissions: ["finance.read"],
  },
  {
    label: "Payroll",
    href: "/admin/payroll",
    group: "Finance & Growth",
    icon: "banknote",
    requiredPermissions: ["salaries.read"],
  },
  {
    label: "Finance & Billing",
    href: "/admin/finance",
    group: "Finance & Growth",
    icon: "wallet",
    requiredPermissions: ["finance.read", "salaries.read"],
  },
  {
    label: "Marketing Ops",
    href: "/admin/marketing",
    group: "Finance & Growth",
    icon: "megaphone",
    requiredPermissions: ["marketing.read"],
  },
  {
    label: "Reports",
    href: "/admin/reports",
    group: "Finance & Growth",
    icon: "bar-chart-3",
    requiredPermissions: ["reports.read"],
  },
  {
    label: "Automations",
    href: "/admin/automations",
    group: "System",
    icon: "zap",
    requiredPermissions: ["automations.read"],
  },
  {
    label: "Document Vault",
    href: "/admin/documents",
    group: "System",
    icon: "folder-open",
    requiredPermissions: [
      "clients.read",
      "projects.read",
      "contracts.read",
      "tasks.read",
      "finance.read",
      "marketing.read",
      "settings.read",
    ],
  },
  {
    label: "Settings & Audit",
    href: "/admin/settings",
    group: "System",
    icon: "settings",
    requiredPermissions: ["settings.read"],
  },
] as const;

export function getVisibleAdminNav(
  context: InternalSessionContext
): AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter((item) =>
    hasAnyPermission(context, item.requiredPermissions)
  );
}
