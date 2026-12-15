import { z } from "zod";

export const nonEmptyString = (label: string, maxLength = 255) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(maxLength, `${label} must be at most ${maxLength} characters`);

export const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .or(z.literal("").transform(() => undefined));

export const nullableTrimmedString = (maxLength: number) =>
  z
    .union([z.string().trim().max(maxLength), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val));

export const emailSchema = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address");

export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(25, "Phone number is too long")
  .optional()
  .or(z.literal("").transform(() => undefined));

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ValidationFailure = {
  success: false;
  error: string;
  fieldErrors: Record<string, string[]>;
};

export type ValidationSuccess<T> = {
  success: true;
  data: T;
};

/**
 * Validates unknown input against a Zod schema and normalizes field-level errors
 * for API routes and Server Actions.
 */
export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown
): ValidationSuccess<z.infer<T>> | ValidationFailure {
  const result = schema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data };
  }

  const flattened = z.flattenError(result.error);
  const firstIssue = result.error.issues[0]?.message ?? "Validation failed";

  return {
    success: false,
    error: firstIssue,
    fieldErrors: flattened.fieldErrors as Record<string, string[]>,
  };
}
