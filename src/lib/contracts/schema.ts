import { z } from "zod";
import {
  nonEmptyString,
  nullableTrimmedString,
  optionalTrimmedString,
} from "@/lib/validation";

export const CONTRACT_STATUS_VALUES = [
  "DRAFT",
  "ACTIVE",
  "EXPIRING_SOON",
  "COMPLETED",
  "TERMINATED",
  "EXPIRED",
] as const;

export type ContractStatusValue = (typeof CONTRACT_STATUS_VALUES)[number];

export const CONTRACT_STATUS_META: Record<
  ContractStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
  ACTIVE: {
    label: "Active",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  EXPIRING_SOON: {
    label: "Expiring Soon",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  TERMINATED: {
    label: "Terminated",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
  EXPIRED: {
    label: "Expired",
    badgeClass:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    dotClass: "bg-orange-500",
  },
};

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

const nullableDateString = (label: string) =>
  z
    .union([z.string().trim().max(40), z.null()])
    .optional()
    .refine(
      (val) =>
        val === undefined ||
        val === null ||
        val === "" ||
        !Number.isNaN(Date.parse(val)),
      `Please enter a valid ${label}`
    )
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === "") return null;
      return val;
    });

const optionalMoneySchema = z
  .union([z.number(), z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isFinite(num) || num < 0) {
      ctx.addIssue({
        code: "custom",
        message: "Total value must be a valid non-negative number",
      });
      return z.NEVER;
    }
    return num;
  });

export const contractsQuerySchema = z.object({
  search: optionalTrimmedString(120),
  status: z.enum(CONTRACT_STATUS_VALUES).optional(),
  clientId: optionalTrimmedString(64),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(500, "URL must be at most 500 characters")
  .refine((val) => val === "" || /^https?:\/\/.+/i.test(val), {
    message: "URL must start with http:// or https://",
  })
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

const nullableHttpUrlSchema = z
  .union([z.string().trim().max(500), z.null()])
  .optional()
  .refine(
    (val) =>
      val === undefined ||
      val === null ||
      val === "" ||
      /^https?:\/\/.+/i.test(val),
    { message: "URL must start with http:// or https://" }
  )
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    return val;
  });

export const createContractSchema = z.object({
  title: nonEmptyString("Contract title", 180),
  clientId: nonEmptyString("Client", 64),
  proposalId: optionalTrimmedString(64),
  startDate: nonEmptyString("Start date", 40).refine(
    (val) => !Number.isNaN(Date.parse(val)),
    "Please enter a valid start date"
  ),
  endDate: optionalDateString("end date"),
  totalValue: optionalMoneySchema,
  agreedTerms: optionalTrimmedString(8000),
  paymentTerms: optionalTrimmedString(1000),
  renewalTerms: optionalTrimmedString(1000),
  autoRenew: z.boolean().default(false),
  signedDocumentUrl: optionalHttpUrlSchema,
  notes: optionalTrimmedString(2000),
  status: z.enum(["DRAFT", "ACTIVE"]).default("DRAFT"),
  activateServices: z.boolean().default(true),
});

export const convertProposalToContractSchema = z.object({
  title: optionalTrimmedString(180),
  clientId: optionalTrimmedString(64),
  startDate: optionalDateString("start date"),
  endDate: optionalDateString("end date"),
  agreedTerms: optionalTrimmedString(8000),
  paymentTerms: optionalTrimmedString(1000),
  renewalTerms: optionalTrimmedString(1000),
  autoRenew: z.boolean().default(false),
  signedDocumentUrl: optionalHttpUrlSchema,
  notes: optionalTrimmedString(2000),
  status: z.enum(["DRAFT", "ACTIVE"]).default("ACTIVE"),
  activateServices: z.boolean().default(true),
});

export const updateContractSchema = z.object({
  action: z
    .enum(["update", "mark_signed", "archive", "restore"])
    .default("update"),
  title: nonEmptyString("Contract title", 180).optional(),
  startDate: optionalDateString("start date"),
  endDate: nullableDateString("end date"),
  totalValue: optionalMoneySchema,
  agreedTerms: nullableTrimmedString(8000),
  paymentTerms: nullableTrimmedString(1000),
  renewalTerms: nullableTrimmedString(1000),
  autoRenew: z.boolean().optional(),
  signedDocumentUrl: nullableHttpUrlSchema,
  notes: nullableTrimmedString(2000),
  status: z.enum(CONTRACT_STATUS_VALUES).optional(),
  activateLinkedServices: z.boolean().optional(),
});

export type ContractsQueryInput = z.infer<typeof contractsQuerySchema>;
export type CreateContractInput = z.infer<typeof createContractSchema>;
export type ConvertProposalToContractInput = z.infer<
  typeof convertProposalToContractSchema
>;
export type UpdateContractInput = z.infer<typeof updateContractSchema>;
