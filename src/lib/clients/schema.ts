import { z } from "zod";
import {
  emailSchema,
  nonEmptyString,
  optionalPhoneSchema,
  paginationQuerySchema,
} from "@/lib/validation";

export const CLIENT_STATUS_VALUES = [
  "ACTIVE",
  "PAUSED",
  "CHURNED",
  "ARCHIVED",
] as const;

export type ClientStatusValue = (typeof CLIENT_STATUS_VALUES)[number];

export const CLIENT_STATUS_META: Record<
  ClientStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  ACTIVE: {
    label: "Active",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  PAUSED: {
    label: "Paused",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  CHURNED: {
    label: "Churned",
    badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
  ARCHIVED: {
    label: "Archived",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
};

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

const optionalDateString = (label: string) =>
  z
    .string()
    .trim()
    .max(40)
    .refine(
      (val) => val === "" || !Number.isNaN(Date.parse(val)),
      `Please enter a valid ${label}`
    )
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined));

export const clientsQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
  search: optionalTrimmedString(120),
  status: z.enum(CLIENT_STATUS_VALUES).optional(),
  accountManagerId: optionalTrimmedString(64),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createClientSchema = z.object({
  companyName: nonEmptyString("Company name", 160),
  contactName: nonEmptyString("Primary contact name", 120),
  email: emailSchema,
  phone: optionalPhoneSchema,
  industry: optionalTrimmedString(100),
  address: optionalTrimmedString(500),
  gstNumber: optionalTrimmedString(30).transform((v) =>
    v ? v.toUpperCase() : undefined
  ),
  startDate: optionalDateString("start date"),
  accountManagerId: optionalTrimmedString(64),
  status: z.enum(["ACTIVE", "PAUSED", "CHURNED"]).default("ACTIVE"),
  notes: optionalTrimmedString(2000),
});

export const convertLeadToClientSchema = z.object({
  companyName: optionalTrimmedString(160),
  contactName: optionalTrimmedString(120),
  email: emailSchema.optional(),
  phone: optionalPhoneSchema,
  industry: optionalTrimmedString(100),
  address: optionalTrimmedString(500),
  gstNumber: optionalTrimmedString(30).transform((v) =>
    v ? v.toUpperCase() : undefined
  ),
  accountManagerId: z
    .union([z.string().trim().max(64), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  notes: optionalTrimmedString(2000),
});

export const updateClientSchema = z.object({
  action: z.enum(["update", "archive", "restore"]).default("update"),
  companyName: nonEmptyString("Company name", 160).optional(),
  contactName: nonEmptyString("Primary contact name", 120).optional(),
  email: emailSchema.optional(),
  phone: nullableTrimmedString(25),
  industry: nullableTrimmedString(100),
  address: nullableTrimmedString(500),
  gstNumber: z
    .union([z.string().trim().max(30), z.null()])
    .optional()
    .transform((val) => (val === "" || val === null ? null : val?.toUpperCase())),
  startDate: optionalDateString("start date"),
  accountManagerId: nullableTrimmedString(64),
  status: z.enum(CLIENT_STATUS_VALUES).optional(),
  notes: nullableTrimmedString(2000),
});

export const BILLING_TYPE_VALUES = ["RETAINER", "ONE_TIME", "CUSTOM"] as const;
export type BillingTypeValue = (typeof BILLING_TYPE_VALUES)[number];

export const BILLING_FREQUENCY_VALUES = [
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
  "ONE_TIME",
  "CUSTOM",
] as const;
export type BillingFrequencyValue = (typeof BILLING_FREQUENCY_VALUES)[number];

export const CLIENT_SERVICE_STATUS_VALUES = [
  "ACTIVE",
  "PAUSED",
  "COMPLETED",
  "CANCELLED",
] as const;
export type ClientServiceStatusValue =
  (typeof CLIENT_SERVICE_STATUS_VALUES)[number];

export const SERVICE_CATEGORY_LABELS: Record<string, string> = {
  DIGITAL_MARKETING: "Digital Marketing",
  BUSINESS_MANAGEMENT: "Business Management",
  TECHNOLOGY_DEVELOPMENT: "Technology & Development",
};

const nonNegativeAmountSchema = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a valid number` })
    .finite(`${label} must be a valid number`)
    .min(0, `${label} cannot be negative`);

export const assignClientServiceSchema = z.object({
  serviceId: nonEmptyString("Service", 64),
  packageId: optionalTrimmedString(64),
  customName: optionalTrimmedString(160),
  negotiatedPrice: nonNegativeAmountSchema("Negotiated price"),
  discountAmount: nonNegativeAmountSchema("Discount amount").default(0),
  additionalCharge: nonNegativeAmountSchema("Additional charge").default(0),
  billingType: z.enum(BILLING_TYPE_VALUES),
  billingFrequency: z.enum(BILLING_FREQUENCY_VALUES),
  startDate: optionalDateString("start date"),
  endDate: optionalDateString("end date"),
  status: z.enum(CLIENT_SERVICE_STATUS_VALUES).default("ACTIVE"),
  notes: optionalTrimmedString(1000),
});

export const updateClientServiceSchema = z.object({
  status: z.enum(CLIENT_SERVICE_STATUS_VALUES).optional(),
  negotiatedPrice: nonNegativeAmountSchema("Negotiated price").optional(),
  discountAmount: nonNegativeAmountSchema("Discount amount").optional(),
  additionalCharge: nonNegativeAmountSchema("Additional charge").optional(),
  endDate: z
    .union([z.string().trim().max(40), z.null()])
    .optional()
    .refine(
      (val) =>
        val === undefined ||
        val === null ||
        val === "" ||
        !Number.isNaN(Date.parse(val)),
      "Please enter a valid end date"
    )
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === "") return null;
      return val;
    }),
  notes: nullableTrimmedString(1000),
});

export type ClientsQueryInput = z.infer<typeof clientsQuerySchema>;
export type CreateClientInput = z.infer<typeof createClientSchema>;
export type ConvertLeadToClientInput = z.infer<typeof convertLeadToClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;
export type AssignClientServiceInput = z.infer<typeof assignClientServiceSchema>;
export type UpdateClientServiceInput = z.infer<typeof updateClientServiceSchema>;
