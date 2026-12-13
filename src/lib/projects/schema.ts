import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

export const PROJECT_STATUS_VALUES = [
  "NOT_STARTED",
  "PLANNING",
  "IN_PROGRESS",
  "ON_HOLD",
  "UNDER_REVIEW",
  "COMPLETED",
  "CANCELLED",
] as const;

export type ProjectStatusValue = (typeof PROJECT_STATUS_VALUES)[number];

export const PROJECT_PRIORITY_VALUES = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
] as const;

export type ProjectPriorityValue = (typeof PROJECT_PRIORITY_VALUES)[number];

export const MILESTONE_STATUS_VALUES = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
] as const;

export type MilestoneStatusValue = (typeof MILESTONE_STATUS_VALUES)[number];

export const PROJECT_STATUS_META: Record<
  ProjectStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  NOT_STARTED: {
    label: "Not Started",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
  PLANNING: {
    label: "Planning",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  IN_PROGRESS: {
    label: "In Progress",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  ON_HOLD: {
    label: "On Hold",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    dotClass: "bg-violet-500",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
};

export const PRIORITY_META: Record<
  ProjectPriorityValue,
  { label: string; badgeClass: string }
> = {
  LOW: {
    label: "Low",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
  MEDIUM: {
    label: "Medium",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  HIGH: {
    label: "High",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  URGENT: {
    label: "Urgent",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
};

export const MILESTONE_STATUS_META: Record<
  MilestoneStatusValue,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: "Pending",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
  IN_PROGRESS: {
    label: "In Progress",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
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

const optionalBudgetSchema = z
  .union([z.number(), z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isFinite(num) || num < 0) {
      ctx.addIssue({
        code: "custom",
        message: "Budget must be a valid non-negative number",
      });
      return z.NEVER;
    }
    return num;
  });

export const projectsQuerySchema = z.object({
  search: optionalTrimmedString(120),
  status: z.enum(PROJECT_STATUS_VALUES).optional(),
  priority: z.enum(PROJECT_PRIORITY_VALUES).optional(),
  clientId: optionalTrimmedString(64),
  managerId: optionalTrimmedString(64),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createProjectSchema = z.object({
  name: nonEmptyString("Project name", 180),
  description: optionalTrimmedString(4000),
  clientId: nonEmptyString("Client", 64),
  serviceId: optionalTrimmedString(64),
  clientServiceId: optionalTrimmedString(64),
  proposalId: optionalTrimmedString(64),
  contractId: optionalTrimmedString(64),
  managerId: optionalTrimmedString(64),
  memberIds: z.array(z.string().trim().max(64)).optional().default([]),
  startDate: optionalDateString("start date"),
  dueDate: optionalDateString("due date"),
  budget: optionalBudgetSchema,
  status: z.enum(PROJECT_STATUS_VALUES).default("NOT_STARTED"),
  priority: z.enum(PROJECT_PRIORITY_VALUES).default("MEDIUM"),
  applyServiceTemplate: z.boolean().default(true),
  progressPercent: z.coerce
    .number()
    .int()
    .min(0)
    .max(100)
    .default(0),
});

export const updateProjectSchema = z.object({
  action: z.enum(["update", "archive", "restore"]).default("update"),
  name: nonEmptyString("Project name", 180).optional(),
  description: nullableTrimmedString(4000),
  serviceId: nullableTrimmedString(64),
  clientServiceId: nullableTrimmedString(64),
  managerId: nullableTrimmedString(64),
  startDate: nullableDateString("start date"),
  dueDate: nullableDateString("due date"),
  budget: optionalBudgetSchema,
  status: z.enum(PROJECT_STATUS_VALUES).optional(),
  priority: z.enum(PROJECT_PRIORITY_VALUES).optional(),
  progressPercent: z.coerce.number().int().min(0).max(100).optional(),
});

export const createMilestoneSchema = z.object({
  title: nonEmptyString("Milestone title", 160),
  description: optionalTrimmedString(1000),
  dueDate: optionalDateString("due date"),
  status: z.enum(MILESTONE_STATUS_VALUES).default("PENDING"),
  isBillable: z.boolean().default(false),
  billingAmount: optionalBudgetSchema,
});

export const updateMilestoneSchema = z.object({
  action: z.enum(["update", "delete"]).default("update"),
  title: nonEmptyString("Milestone title", 160).optional(),
  description: nullableTrimmedString(1000),
  dueDate: nullableDateString("due date"),
  status: z.enum(MILESTONE_STATUS_VALUES).optional(),
  isBillable: z.boolean().optional(),
  billingAmount: optionalBudgetSchema,
});

export const projectMemberSchema = z.object({
  action: z.enum(["add", "remove"]).default("add"),
  employeeId: nonEmptyString("Team member", 64),
  roleInProject: optionalTrimmedString(100),
});

export type ProjectsQueryInput = z.infer<typeof projectsQuerySchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>;
export type ProjectMemberInput = z.infer<typeof projectMemberSchema>;
