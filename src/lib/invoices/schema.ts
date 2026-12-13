import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

export const INVOICE_STATUS_VALUES = [
  "DRAFT",
  "ISSUED",
  "UNPAID",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "CANCELLED",
] as const;

export type InvoiceStatusValue = (typeof INVOICE_STATUS_VALUES)[number];

export const INVOICE_STATUS_META: Record<
  InvoiceStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
  ISSUED: {
    label: "Issued",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  UNPAID: {
    label: "Unpaid",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  PARTIALLY_PAID: {
    label: "Partially Paid",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  PAID: {
    label: "Paid",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  OVERDUE: {
    label: "Overdue",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
};

export const INCOME_TYPE_VALUES = [
  "RETAINER",
  "ONE_TIME_PROJECT",
  "SETUP_FEE",
  "CONSULTING",
  "AGENCY_FEE",
  "OTHER",
] as const;

export type IncomeTypeValue = (typeof INCOME_TYPE_VALUES)[number];

export const INCOME_TYPE_META: Record<IncomeTypeValue, string> = {
  RETAINER: "Retainer",
  ONE_TIME_PROJECT: "One-Time Project",
  SETUP_FEE: "Setup Fee",
  CONSULTING: "Consulting",
  AGENCY_FEE: "Agency Fee",
  OTHER: "Other",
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

export const invoiceItemInputSchema = z.object({
  clientServiceId: optionalTrimmedString(64),
  serviceId: optionalTrimmedString(64),
  incomeType: z.enum(INCOME_TYPE_VALUES).default("RETAINER"),
  title: nonEmptyString("Line item title", 160),
  description: optionalTrimmedString(1000),
  quantity: z.coerce
    .number({ error: "Quantity must be an integer" })
    .int("Quantity must be an integer")
    .min(1, "Quantity must be at least 1")
    .max(1000, "Quantity cannot exceed 1000")
    .default(1),
  unitPrice: nonNegativeMoney("Unit price"),
  discount: nonNegativeMoney("Line discount").default(0),
});

export const invoicesQuerySchema = z.object({
  search: optionalTrimmedString(120),
  status: z.enum(INVOICE_STATUS_VALUES).optional(),
  clientId: optionalTrimmedString(64),
  contractId: optionalTrimmedString(64),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createInvoiceSchema = z
  .object({
    clientId: nonEmptyString("Client", 64),
    contractId: optionalTrimmedString(64),
    projectId: optionalTrimmedString(64),
    milestoneId: optionalTrimmedString(64),
    paymentTerms: optionalTrimmedString(1000),
    status: z.enum(["DRAFT", "ISSUED", "UNPAID"]).default("UNPAID"),
    invoiceDate: nonEmptyString("Invoice date", 40).refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid invoice date"
    ),
    dueDate: nonEmptyString("Due date", 40).refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid due date"
    ),
    discountAmount: nonNegativeMoney("Invoice discount").default(0),
    taxRatePercent: z.coerce
      .number({ error: "GST / Tax rate must be a valid percentage" })
      .finite("GST / Tax rate must be a valid percentage")
      .min(0, "Tax rate cannot be negative")
      .max(100, "Tax rate cannot exceed 100%")
      .default(18),
    notes: optionalTrimmedString(2000),
    items: z
      .array(invoiceItemInputSchema)
      .min(1, "Add at least one invoice line item")
      .max(50, "Invoices can contain at most 50 line items"),
  })
  .refine((data) => Date.parse(data.dueDate) >= Date.parse(data.invoiceDate), {
    message: "Due date must be on or after the invoice date.",
    path: ["dueDate"],
  });

export const updateInvoiceSchema = z.object({
  action: z
    .enum(["update", "issue", "mark_overdue", "cancel", "archive", "restore"])
    .default("update"),
  contractId: nullableTrimmedString(64),
  projectId: nullableTrimmedString(64),
  milestoneId: nullableTrimmedString(64),
  paymentTerms: nullableTrimmedString(1000),
  invoiceDate: nonEmptyString("Invoice date", 40)
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid invoice date"
    )
    .optional(),
  dueDate: nonEmptyString("Due date", 40)
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid due date"
    )
    .optional(),
  discountAmount: nonNegativeMoney("Invoice discount").optional(),
  taxRatePercent: z.coerce
    .number({ error: "GST / Tax rate must be a valid percentage" })
    .finite("GST / Tax rate must be a valid percentage")
    .min(0, "Tax rate cannot be negative")
    .max(100, "Tax rate cannot exceed 100%")
    .optional(),
  notes: nullableTrimmedString(2000),
  items: z
    .array(invoiceItemInputSchema)
    .min(1, "Invoices must have at least one line item")
    .max(50, "Invoices can contain at most 50 line items")
    .optional(),
});

export type InvoiceItemInput = z.infer<typeof invoiceItemInputSchema>;
export type InvoicesQueryInput = z.infer<typeof invoicesQuerySchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
