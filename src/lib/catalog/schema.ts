import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

export const SERVICE_CATEGORY_VALUES = [
  "DIGITAL_MARKETING",
  "BUSINESS_MANAGEMENT",
  "TECHNOLOGY_DEVELOPMENT",
] as const;

export type ServiceCategoryValue = (typeof SERVICE_CATEGORY_VALUES)[number];

export const SERVICE_CATEGORY_META: Record<
  ServiceCategoryValue,
  { label: string; badgeClass: string }
> = {
  DIGITAL_MARKETING: {
    label: "Digital Marketing",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  BUSINESS_MANAGEMENT: {
    label: "Business Management",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  TECHNOLOGY_DEVELOPMENT: {
    label: "Technology & Development",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
};

export const CATALOG_STATUS_VALUES = [
  "ACTIVE",
  "INACTIVE",
  "ARCHIVED",
] as const;

export type CatalogStatusValue = (typeof CATALOG_STATUS_VALUES)[number];

export const CATALOG_STATUS_META: Record<
  CatalogStatusValue,
  { label: string; badgeClass: string }
> = {
  ACTIVE: {
    label: "Active",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  INACTIVE: {
    label: "Inactive",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  ARCHIVED: {
    label: "Archived",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
};

export const CATALOG_BILLING_TYPE_VALUES = [
  "RETAINER",
  "ONE_TIME",
  "CUSTOM",
] as const;

export const CATALOG_BILLING_FREQUENCY_VALUES = [
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
  "ONE_TIME",
  "CUSTOM",
] as const;

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .or(z.literal("").transform(() => undefined));

const nullableTrimmedString = (maxLength: number) =>
  z
    .union([z.string().trim().max(maxLength), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val));

const deliverablesSchema = z
  .union([z.array(z.string().trim().max(200)), z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return [];
    const rawList = Array.isArray(val) ? val : val.split(/[\n,]/);
    return rawList
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .slice(0, 30);
  });

const serviceWorkflowTemplateSchema = z
  .object({
    milestones: z
      .array(
        z.object({
          title: nonEmptyString("Milestone title", 160),
          description: optionalTrimmedString(500).default(""),
          offsetDaysDue: z.coerce.number().int().min(0).max(365).default(7),
          isBillable: z.boolean().optional().default(false),
          tasks: z
            .array(
              z.object({
                title: nonEmptyString("Task title", 200),
                description: optionalTrimmedString(500).default(""),
                priority: z
                  .enum(["LOW", "MEDIUM", "HIGH", "URGENT"])
                  .default("MEDIUM"),
                estimatedMinutes: z.coerce
                  .number()
                  .int()
                  .min(15)
                  .max(10000)
                  .default(120),
                offsetDaysDue: z.coerce
                  .number()
                  .int()
                  .min(0)
                  .max(365)
                  .default(5),
              })
            )
            .max(20)
            .default([]),
        })
      )
      .max(25),
  })
  .nullable()
  .optional();

const optionalPriceSchema = z
  .union([z.number(), z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isFinite(num) || num < 0) {
      ctx.addIssue({
        code: "custom",
        message: "Price must be a valid non-negative number",
      });
      return z.NEVER;
    }
    return num;
  });

const requiredPriceSchema = z.coerce
  .number({ error: "Price must be a valid number" })
  .finite("Price must be a valid number")
  .min(0, "Price cannot be negative");

const optionalDurationMonthsSchema = z
  .union([z.number(), z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isInteger(num) || num < 1 || num > 120) {
      ctx.addIssue({
        code: "custom",
        message: "Duration months must be an integer between 1 and 120",
      });
      return z.NEVER;
    }
    return num;
  });

export const servicesQuerySchema = z.object({
  search: optionalTrimmedString(120),
  category: z.enum(SERVICE_CATEGORY_VALUES).optional(),
  status: z.enum(CATALOG_STATUS_VALUES).optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createServiceSchema = z.object({
  name: nonEmptyString("Service name", 140),
  slug: optionalTrimmedString(160),
  description: optionalTrimmedString(2000),
  category: z.enum(SERVICE_CATEGORY_VALUES),
  deliverables: deliverablesSchema,
  workflowConfig: serviceWorkflowTemplateSchema,
  billingType: z.enum(CATALOG_BILLING_TYPE_VALUES),
  basePrice: optionalPriceSchema,
  durationLabel: optionalTrimmedString(80),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const updateServiceSchema = z.object({
  action: z.enum(["update", "archive", "restore"]).default("update"),
  name: nonEmptyString("Service name", 140).optional(),
  slug: optionalTrimmedString(160),
  description: nullableTrimmedString(2000),
  category: z.enum(SERVICE_CATEGORY_VALUES).optional(),
  deliverables: deliverablesSchema,
  workflowConfig: serviceWorkflowTemplateSchema,
  billingType: z.enum(CATALOG_BILLING_TYPE_VALUES).optional(),
  basePrice: optionalPriceSchema,
  durationLabel: nullableTrimmedString(80),
  status: z.enum(CATALOG_STATUS_VALUES).optional(),
});

export const packagesQuerySchema = z.object({
  search: optionalTrimmedString(120),
  serviceId: optionalTrimmedString(64),
  billingFrequency: z.enum(CATALOG_BILLING_FREQUENCY_VALUES).optional(),
  status: z.enum(CATALOG_STATUS_VALUES).optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createPackageSchema = z.object({
  serviceId: nonEmptyString("Service", 64),
  name: nonEmptyString("Package name", 140),
  slug: optionalTrimmedString(160),
  description: optionalTrimmedString(2000),
  price: requiredPriceSchema,
  durationMonths: optionalDurationMonthsSchema,
  durationLabel: optionalTrimmedString(80),
  deliverables: deliverablesSchema,
  billingFrequency: z.enum(CATALOG_BILLING_FREQUENCY_VALUES),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const updatePackageSchema = z.object({
  action: z.enum(["update", "archive", "restore"]).default("update"),
  serviceId: nonEmptyString("Service", 64).optional(),
  name: nonEmptyString("Package name", 140).optional(),
  slug: optionalTrimmedString(160),
  description: nullableTrimmedString(2000),
  price: requiredPriceSchema.optional(),
  durationMonths: optionalDurationMonthsSchema,
  durationLabel: nullableTrimmedString(80),
  deliverables: deliverablesSchema,
  billingFrequency: z.enum(CATALOG_BILLING_FREQUENCY_VALUES).optional(),
  status: z.enum(CATALOG_STATUS_VALUES).optional(),
});

export type ServicesQueryInput = z.infer<typeof servicesQuerySchema>;
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type PackagesQueryInput = z.infer<typeof packagesQuerySchema>;
export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
