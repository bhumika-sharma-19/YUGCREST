import { z } from "zod";
import {
  CATALOG_BILLING_FREQUENCY_VALUES,
  CATALOG_BILLING_TYPE_VALUES,
} from "@/lib/catalog/schema";
import { nonEmptyString } from "@/lib/validation";

export const PROPOSAL_STATUS_VALUES = [
  "DRAFT",
  "SENT",
  "VIEWED",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
  "REVISED",
] as const;

export type ProposalStatusValue = (typeof PROPOSAL_STATUS_VALUES)[number];

export const PROPOSAL_STATUS_META: Record<
  ProposalStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
  SENT: {
    label: "Sent",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  VIEWED: {
    label: "Viewed",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  ACCEPTED: {
    label: "Accepted",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  REJECTED: {
    label: "Rejected",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
  EXPIRED: {
    label: "Expired",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  REVISED: {
    label: "Revised",
    badgeClass:
      "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
    dotClass: "bg-slate-500",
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

const nonNegativeMoney = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a valid number` })
    .finite(`${label} must be a valid number`)
    .min(0, `${label} cannot be negative`);

export const proposalItemInputSchema = z.object({
  serviceId: optionalTrimmedString(64),
  packageId: optionalTrimmedString(64),
  title: nonEmptyString("Line item title", 160),
  description: optionalTrimmedString(1000),
  billingType: z.enum(CATALOG_BILLING_TYPE_VALUES).default("RETAINER"),
  billingFrequency: z
    .enum(CATALOG_BILLING_FREQUENCY_VALUES)
    .default("MONTHLY"),
  quantity: z.coerce
    .number({ error: "Quantity must be an integer" })
    .int("Quantity must be an integer")
    .min(1, "Quantity must be at least 1")
    .max(1000, "Quantity cannot exceed 1000")
    .default(1),
  unitPrice: nonNegativeMoney("Unit price"),
  discount: nonNegativeMoney("Line discount").default(0),
});

export const proposalsQuerySchema = z.object({
  search: optionalTrimmedString(120),
  status: z.enum(PROPOSAL_STATUS_VALUES).optional(),
  leadId: optionalTrimmedString(64),
  clientId: optionalTrimmedString(64),
});

export const createProposalSchema = z.object({
  title: nonEmptyString("Proposal title", 180),
  leadId: optionalTrimmedString(64),
  clientId: optionalTrimmedString(64),
  scopeSummary: optionalTrimmedString(4000),
  paymentTerms: optionalTrimmedString(1000),
  termsAndConditions: optionalTrimmedString(4000),
  discountAmount: nonNegativeMoney("Proposal discount").default(0),
  taxAmount: nonNegativeMoney("Tax amount").default(0),
  validUntil: nonEmptyString("Valid until date", 40).refine(
    (val) => !Number.isNaN(Date.parse(val)),
    "Please enter a valid expiration date"
  ),
  status: z.enum(["DRAFT", "SENT"]).default("DRAFT"),
  notes: optionalTrimmedString(2000),
  items: z
    .array(proposalItemInputSchema)
    .min(1, "Add at least one proposal line item")
    .max(50, "Proposals can contain at most 50 line items"),
});

export const updateProposalSchema = z.object({
  action: z.enum(["update", "delete", "revise"]).default("update"),
  title: nonEmptyString("Proposal title", 180).optional(),
  leadId: nullableTrimmedString(64),
  clientId: nullableTrimmedString(64),
  scopeSummary: nullableTrimmedString(4000),
  paymentTerms: nullableTrimmedString(1000),
  termsAndConditions: nullableTrimmedString(4000),
  discountAmount: nonNegativeMoney("Proposal discount").optional(),
  taxAmount: nonNegativeMoney("Tax amount").optional(),
  validUntil: nonEmptyString("Valid until date", 40)
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid expiration date"
    )
    .optional(),
  status: z.enum(PROPOSAL_STATUS_VALUES).optional(),
  notes: nullableTrimmedString(2000),
  items: z
    .array(proposalItemInputSchema)
    .min(1, "Proposals must have at least one line item")
    .max(50, "Proposals can contain at most 50 line items")
    .optional(),
});

export type ProposalItemInput = z.infer<typeof proposalItemInputSchema>;
export type ProposalsQueryInput = z.infer<typeof proposalsQuerySchema>;
export type CreateProposalInput = z.infer<typeof createProposalSchema>;
export type UpdateProposalInput = z.infer<typeof updateProposalSchema>;
