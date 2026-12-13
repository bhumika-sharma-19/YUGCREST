import { z } from "zod";
import {
  emailSchema,
  nonEmptyString,
  optionalPhoneSchema,
  paginationQuerySchema,
} from "@/lib/validation";

export const EMPLOYMENT_STATUS_VALUES = [
  "ACTIVE",
  "ON_LEAVE",
  "INACTIVE",
  "TERMINATED",
] as const;

export const teamQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  departmentId: z.string().trim().optional(),
  status: z.enum(EMPLOYMENT_STATUS_VALUES).optional(),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createTeamMemberSchema = z.object({
  fullName: nonEmptyString("Full name", 120),
  email: emailSchema,
  phone: optionalPhoneSchema,
  departmentId: nonEmptyString("Department", 64),
  designation: nonEmptyString("Designation", 120),
  roleId: nonEmptyString("Role", 64),
  joiningDate: nonEmptyString("Joining date", 40).refine(
    (val) => !Number.isNaN(Date.parse(val)),
    "Please enter a valid joining date"
  ),
  employmentStatus: z.enum(EMPLOYMENT_STATUS_VALUES).default("ACTIVE"),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  initialPassword: z
    .string()
    .min(8, "Initial password must be at least 8 characters")
    .max(128)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const updateTeamMemberSchema = z.object({
  fullName: nonEmptyString("Full name", 120).optional(),
  phone: optionalPhoneSchema,
  departmentId: nonEmptyString("Department", 64).optional(),
  designation: nonEmptyString("Designation", 120).optional(),
  roleId: nonEmptyString("Role", 64).optional(),
  joiningDate: nonEmptyString("Joining date", 40)
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid joining date"
    )
    .optional(),
  employmentStatus: z.enum(EMPLOYMENT_STATUS_VALUES).optional(),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .or(z.literal("").transform(() => null)),
  action: z.enum(["update", "archive", "restore"]).default("update"),
});

export type CreateTeamMemberInput = z.infer<typeof createTeamMemberSchema>;
export type UpdateTeamMemberInput = z.infer<typeof updateTeamMemberSchema>;
export type TeamQueryInput = z.infer<typeof teamQuerySchema>;
