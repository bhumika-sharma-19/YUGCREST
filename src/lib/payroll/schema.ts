import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

export const SALARY_PAYMENT_STATUS_VALUES = ["PENDING", "PAID"] as const;

export type SalaryPaymentStatusValue =
  (typeof SALARY_PAYMENT_STATUS_VALUES)[number];

export const SALARY_STATUS_META: Record<
  SalaryPaymentStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  PENDING: {
    label: "Pending",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  PAID: {
    label: "Paid",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
};

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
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

const nonNegativeMoney = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a valid number` })
    .finite(`${label} must be a valid number`)
    .min(0, `${label} cannot be negative`);

export const payrollQuerySchema = z.object({
  search: optionalTrimmedString(120),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
  paymentStatus: z.enum(SALARY_PAYMENT_STATUS_VALUES).optional(),
  employeeId: optionalTrimmedString(64),
});

export const createSalarySchema = z.object({
  employeeId: nonEmptyString("Employee", 64),
  month: z.coerce
    .number({ error: "Month must be 1–12" })
    .int()
    .min(1, "Month must be between 1 and 12")
    .max(12, "Month must be between 1 and 12"),
  year: z.coerce
    .number({ error: "Year must be valid" })
    .int()
    .min(2020, "Year must be 2020 or later")
    .max(2100, "Year must be 2100 or earlier"),
  baseSalary: nonNegativeMoney("Base salary"),
  allowances: nonNegativeMoney("Allowances").default(0),
  deductions: nonNegativeMoney("Deductions").default(0),
  paymentStatus: z.enum(SALARY_PAYMENT_STATUS_VALUES).default("PENDING"),
  paidAt: optionalTrimmedString(40),
  notes: optionalTrimmedString(1000),
});

export const updateSalarySchema = z.object({
  action: z
    .enum(["update", "mark_paid", "mark_pending"])
    .default("update"),
  baseSalary: nonNegativeMoney("Base salary").optional(),
  allowances: nonNegativeMoney("Allowances").optional(),
  deductions: nonNegativeMoney("Deductions").optional(),
  paidAt: nullableTrimmedString(40),
  notes: nullableTrimmedString(1000),
});

export type PayrollQueryInput = z.infer<typeof payrollQuerySchema>;
export type CreateSalaryInput = z.infer<typeof createSalarySchema>;
export type UpdateSalaryInput = z.infer<typeof updateSalarySchema>;
