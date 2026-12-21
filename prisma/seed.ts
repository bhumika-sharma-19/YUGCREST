import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import {
  DEFAULT_AGENCY_SETTING_RECORDS,
  DEFAULT_WORKFLOW_RULES,
} from "../src/lib/workflows/defaults";

dotenv.config({ path: [".env.local", ".env"] });

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL must be set to seed.");
}

function normalizeConnectionString(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const sslMode = url.searchParams.get("sslmode")?.toLowerCase();
    const useLibpqCompat = url.searchParams.get("uselibpqcompat") === "true";
    if (
      !useLibpqCompat &&
      (sslMode === "prefer" || sslMode === "require" || sslMode === "verify-ca")
    ) {
      url.searchParams.set("sslmode", "verify-full");
      return url.toString();
    }
  } catch {
    // Fall back to raw connection string if URL parsing fails.
  }
  return rawUrl;
}

const pool = new Pool({ connectionString: normalizeConnectionString(connectionString) });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const ROLES = [
  {
    name: "Owner",
    slug: "owner",
    description: "Complete business control and financial visibility.",
    isSystem: true,
  },
  {
    name: "Admin",
    slug: "admin",
    description: "Manage overall business operations.",
    isSystem: true,
  },
  {
    name: "Account Manager",
    slug: "account_manager",
    description: "Manage clients, services and communication.",
    isSystem: true,
  },
  {
    name: "Sales Executive",
    slug: "sales_executive",
    description: "Manage leads, follow-ups and proposals.",
    isSystem: true,
  },
  {
    name: "Marketing / SEO Executive",
    slug: "marketing_seo_executive",
    description: "Manage marketing activities, campaigns and SEO work.",
    isSystem: true,
  },
  {
    name: "Designer / Developer",
    slug: "designer_developer",
    description: "Manage assigned creative or development tasks.",
    isSystem: true,
  },
  {
    name: "Finance Manager",
    slug: "finance_manager",
    description: "Manage invoices, expenses and payments.",
    isSystem: true,
  },
] as const;

const MODULE_ACTIONS: Record<string, readonly string[]> = {
  dashboard: ["read"],
  leads: ["read", "create", "update", "archive", "manage"],
  clients: ["read", "create", "update", "archive", "manage"],
  services: ["read", "create", "update", "archive"],
  packages: ["read", "create", "update", "archive"],
  proposals: ["read", "create", "update", "archive"],
  contracts: ["read", "create", "update", "archive"],
  projects: ["read", "create", "update", "archive", "manage"],
  tasks: ["read", "create", "update", "archive", "manage"],
  team: ["read", "create", "update", "archive"],
  salaries: ["read", "manage"],
  finance: ["read", "create", "update", "archive", "manage"],
  marketing: ["read", "create", "update", "archive"],
  reports: ["read", "export"],
  automations: ["read", "manage"],
  settings: ["read", "manage"],
};

const ROLE_PERMISSION_KEYS: Record<string, readonly string[] | "ALL"> = {
  owner: "ALL",
  admin: [
    "dashboard.read",
    "leads.read",
    "leads.create",
    "leads.update",
    "leads.archive",
    "leads.manage",
    "clients.read",
    "clients.create",
    "clients.update",
    "clients.archive",
    "clients.manage",
    "services.read",
    "services.create",
    "services.update",
    "services.archive",
    "packages.read",
    "packages.create",
    "packages.update",
    "packages.archive",
    "proposals.read",
    "proposals.create",
    "proposals.update",
    "proposals.archive",
    "contracts.read",
    "contracts.create",
    "contracts.update",
    "contracts.archive",
    "projects.read",
    "projects.create",
    "projects.update",
    "projects.archive",
    "projects.manage",
    "tasks.read",
    "tasks.create",
    "tasks.update",
    "tasks.archive",
    "tasks.manage",
    "team.read",
    "team.create",
    "team.update",
    "team.archive",
    "finance.read",
    "finance.create",
    "finance.update",
    "marketing.read",
    "marketing.create",
    "marketing.update",
    "marketing.archive",
    "reports.read",
    "reports.export",
    "automations.read",
    "automations.manage",
    "settings.read",
    "settings.manage",
  ],
  account_manager: [
    "dashboard.read",
    "leads.read",
    "clients.read",
    "clients.create",
    "clients.update",
    "services.read",
    "packages.read",
    "proposals.read",
    "proposals.create",
    "proposals.update",
    "contracts.read",
    "contracts.create",
    "contracts.update",
    "projects.read",
    "projects.create",
    "projects.update",
    "projects.manage",
    "tasks.read",
    "tasks.create",
    "tasks.update",
    "reports.read",
  ],
  sales_executive: [
    "dashboard.read",
    "leads.read",
    "leads.create",
    "leads.update",
    "clients.read",
    "services.read",
    "packages.read",
    "proposals.read",
    "proposals.create",
    "proposals.update",
    "contracts.read",
  ],
  marketing_seo_executive: [
    "dashboard.read",
    "clients.read",
    "projects.read",
    "tasks.read",
    "tasks.create",
    "tasks.update",
    "marketing.read",
    "marketing.create",
    "marketing.update",
    "marketing.archive",
    "reports.read",
  ],
  designer_developer: [
    "dashboard.read",
    "projects.read",
    "tasks.read",
    "tasks.update",
  ],
  finance_manager: [
    "dashboard.read",
    "clients.read",
    "contracts.read",
    "salaries.read",
    "salaries.manage",
    "finance.read",
    "finance.create",
    "finance.update",
    "finance.archive",
    "finance.manage",
    "reports.read",
    "reports.export",
  ],
};

const DEPARTMENTS = [
  { name: "Digital Marketing", slug: "digital-marketing" },
  { name: "SEO", slug: "seo" },
  { name: "Creative & Design", slug: "creative-design" },
  { name: "Development", slug: "development" },
  { name: "Sales & Business Development", slug: "sales-business-development" },
  { name: "Operations", slug: "operations" },
  { name: "Finance", slug: "finance" },
] as const;

const EXPENSE_CATEGORIES = [
  { name: "Salaries", slug: "salaries" },
  { name: "Software & Subscriptions", slug: "software" },
  { name: "Hosting & Domains", slug: "hosting-domains" },
  { name: "Freelancers & Contractors", slug: "freelancers" },
  { name: "Marketing & Advertising", slug: "marketing" },
  { name: "Office & Operations", slug: "office" },
  { name: "Other Expenses", slug: "other" },
] as const;

async function main() {
  const roleMap = new Map<string, string>();
  for (const role of ROLES) {
    const upserted = await prisma.role.upsert({
      where: { slug: role.slug },
      update: {
        name: role.name,
        description: role.description,
        isSystem: role.isSystem,
      },
      create: role,
    });
    roleMap.set(upserted.slug, upserted.id);
  }

  const permissionMap = new Map<string, string>();
  for (const [moduleName, actions] of Object.entries(MODULE_ACTIONS)) {
    for (const action of actions) {
      const key = `${moduleName}.${action}`;
      const upserted = await prisma.permission.upsert({
        where: { key },
        update: { module: moduleName, action },
        create: {
          module: moduleName,
          action,
          key,
          description: `${action} access for ${moduleName}`,
        },
      });
      permissionMap.set(key, upserted.id);
    }
  }

  const rolePermissionRows: Array<{ roleId: string; permissionId: string }> = [];
  for (const [roleSlug, allowedKeys] of Object.entries(ROLE_PERMISSION_KEYS)) {
    const roleId = roleMap.get(roleSlug);
    if (!roleId) continue;

    const keysToAssign =
      allowedKeys === "ALL" ? Array.from(permissionMap.keys()) : allowedKeys;

    for (const key of keysToAssign) {
      const permissionId = permissionMap.get(key);
      if (permissionId) {
        rolePermissionRows.push({ roleId, permissionId });
      }
    }
  }

  if (rolePermissionRows.length > 0) {
    await prisma.rolePermission.createMany({
      data: rolePermissionRows,
      skipDuplicates: true,
    });
  }

  for (const department of DEPARTMENTS) {
    await prisma.department.upsert({
      where: { slug: department.slug },
      update: { name: department.name },
      create: department,
    });
  }

  for (const category of EXPENSE_CATEGORIES) {
    await prisma.expenseCategory.upsert({
      where: { slug: category.slug },
      update: { name: category.name },
      create: category,
    });
  }

  for (const setting of DEFAULT_AGENCY_SETTING_RECORDS) {
    await prisma.agencySetting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        value: setting.value as unknown as Prisma.InputJsonValue,
        description: setting.description,
      },
    });
  }

  for (const rule of DEFAULT_WORKFLOW_RULES) {
    await prisma.workflowRule.upsert({
      where: { key: rule.key },
      update: {},
      create: {
        key: rule.key,
        name: rule.name,
        description: rule.description,
        category: rule.category,
        triggerEvent: rule.triggerEvent,
        isEnabled: rule.isEnabled,
        conditions: rule.conditions as Prisma.InputJsonValue,
        actions: rule.actions as Prisma.InputJsonValue,
        notificationConfig:
          rule.notificationConfig as Prisma.InputJsonValue,
      },
    });
  }

  console.log(
    `Seeded ${roleMap.size} roles, ${permissionMap.size} permissions, ${DEPARTMENTS.length} departments, ${EXPENSE_CATEGORIES.length} expense categories, ${DEFAULT_AGENCY_SETTING_RECORDS.length} settings, and ${DEFAULT_WORKFLOW_RULES.length} workflow rules.`
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
