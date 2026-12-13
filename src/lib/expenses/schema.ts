import { z } from "zod";
import { PAYMENT_METHOD_VALUES } from "@/lib/payments/schema";
import { nonEmptyString } from "@/lib/validation";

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

export const expensesQuerySchema = z.object({
  search: optionalTrimmedString(120),
  categoryId: optionalTrimmedString(64),
  clientId: optionalTrimmedString(64),
  projectId: optionalTrimmedString(64),
  fromDate: optionalTrimmedString(40),
  toDate: optionalTrimmedString(40),
});

export const createExpenseSchema = z.object({
  title: nonEmptyString("Expense title", 180),
  categoryId: nonEmptyString("Expense category", 64),
  clientId: optionalTrimmedString(64),
  projectId: optionalTrimmedString(64),
  vendorName: optionalTrimmedString(120),
  amount: z.coerce
    .number({ error: "Expense amount must be a valid number" })
    .finite("Expense amount must be a valid number")
    .positive("Expense amount must be greater than zero"),
  expenseDate: nonEmptyString("Expense date", 40).refine(
    (val) => !Number.isNaN(Date.parse(val)),
    "Please enter a valid expense date"
  ),
  paymentMethod: z
    .enum(PAYMENT_METHOD_VALUES)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  referenceNumber: optionalTrimmedString(120),
  notes: optionalTrimmedString(1000),
});

export const updateExpenseSchema = z.object({
  title: nonEmptyString("Expense title", 180).optional(),
  categoryId: nonEmptyString("Expense category", 64).optional(),
  clientId: nullableTrimmedString(64),
  projectId: nullableTrimmedString(64),
  vendorName: nullableTrimmedString(120),
  amount: z.coerce
    .number({ error: "Expense amount must be a valid number" })
    .finite("Expense amount must be a valid number")
    .positive("Expense amount must be greater than zero")
    .optional(),
  expenseDate: nonEmptyString("Expense date", 40)
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid expense date"
    )
    .optional(),
  paymentMethod: z
    .union([z.enum(PAYMENT_METHOD_VALUES), z.null()])
    .optional()
    .or(z.literal("").transform(() => null)),
  referenceNumber: nullableTrimmedString(120),
  notes: nullableTrimmedString(1000),
});

export type ExpensesQueryInput = z.infer<typeof expensesQuerySchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
