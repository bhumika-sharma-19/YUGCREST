import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

export const PAYMENT_METHOD_VALUES = [
  "BANK_TRANSFER",
  "UPI",
  "CARD",
  "CASH",
  "CHEQUE",
  "RAZORPAY",
  "OTHER",
] as const;

export type PaymentMethodValue = (typeof PAYMENT_METHOD_VALUES)[number];

export const PAYMENT_METHOD_META: Record<
  PaymentMethodValue,
  { label: string; badgeClass: string }
> = {
  BANK_TRANSFER: {
    label: "Bank Transfer (NEFT/RTGS/IMPS)",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  UPI: {
    label: "UPI",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  CARD: {
    label: "Card",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  CASH: {
    label: "Cash",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  CHEQUE: {
    label: "Cheque",
    badgeClass: "border-border bg-muted text-foreground",
  },
  RAZORPAY: {
    label: "Razorpay",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  OTHER: {
    label: "Other",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
};

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .or(z.literal("").transform(() => undefined));

export const paymentsQuerySchema = z.object({
  search: optionalTrimmedString(120),
  clientId: optionalTrimmedString(64),
  invoiceId: optionalTrimmedString(64),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
  fromDate: optionalTrimmedString(40),
  toDate: optionalTrimmedString(40),
});

export const createPaymentSchema = z.object({
  invoiceId: nonEmptyString("Invoice", 64),
  amount: z.coerce
    .number({ error: "Payment amount must be a valid number" })
    .finite("Payment amount must be a valid number")
    .positive("Payment amount must be greater than zero"),
  paymentDate: nonEmptyString("Payment date", 40).refine(
    (val) => !Number.isNaN(Date.parse(val)),
    "Please enter a valid payment date"
  ),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES).default("BANK_TRANSFER"),
  referenceNumber: optionalTrimmedString(120),
  notes: optionalTrimmedString(1000),
});

export type PaymentsQueryInput = z.infer<typeof paymentsQuerySchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
