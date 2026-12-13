import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .or(z.literal("").transform(() => undefined));

export const timeEntriesQuerySchema = z.object({
  taskId: optionalTrimmedString(64),
  projectId: optionalTrimmedString(64),
  employeeId: optionalTrimmedString(64),
  billableOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createTimeEntrySchema = z
  .object({
    taskId: optionalTrimmedString(64),
    projectId: optionalTrimmedString(64),
    employeeId: optionalTrimmedString(64),
    workDate: nonEmptyString("Work date", 40).refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid work date"
    ),
    durationMinutes: z.coerce
      .number({ error: "Duration must be a number of minutes" })
      .int("Duration must be a whole number of minutes")
      .min(1, "Duration must be at least 1 minute")
      .max(1440, "Single time entry cannot exceed 1440 minutes (24 hours)"),
    description: optionalTrimmedString(1000),
    isBillable: z.boolean().default(false),
  })
  .refine((data) => Boolean(data.taskId || data.projectId), {
    message: "Link this time entry to a Project or Task.",
    path: ["projectId"],
  });

export type TimeEntriesQueryInput = z.infer<typeof timeEntriesQuerySchema>;
export type CreateTimeEntryInput = z.infer<typeof createTimeEntrySchema>;
