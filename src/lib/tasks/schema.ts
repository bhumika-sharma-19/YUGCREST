import { z } from "zod";
import { PROJECT_PRIORITY_VALUES } from "@/lib/projects/schema";
import { nonEmptyString } from "@/lib/validation";

export const TASK_STATUS_VALUES = [
  "TODO",
  "IN_PROGRESS",
  "REVIEW",
  "CHANGES_REQUESTED",
  "BLOCKED",
  "COMPLETED",
] as const;

export type TaskStatusValue = (typeof TASK_STATUS_VALUES)[number];

export const RECURRENCE_RULE_VALUES = [
  "DAILY",
  "WEEKLY",
  "BIWEEKLY",
  "MONTHLY",
] as const;

export type RecurrenceRuleValue = (typeof RECURRENCE_RULE_VALUES)[number];

export const TASK_STATUS_META: Record<
  TaskStatusValue,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  TODO: {
    label: "To Do",
    shortLabel: "To Do",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
  IN_PROGRESS: {
    label: "In Progress",
    shortLabel: "In Progress",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  REVIEW: {
    label: "In Review",
    shortLabel: "Review",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    dotClass: "bg-violet-500",
  },
  CHANGES_REQUESTED: {
    label: "Changes Requested",
    shortLabel: "Changes Req.",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  BLOCKED: {
    label: "Blocked",
    shortLabel: "Blocked",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
  COMPLETED: {
    label: "Completed",
    shortLabel: "Done",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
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

const optionalEstimatedMinutesSchema = z
  .union([z.number(), z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isInteger(num) || num < 1 || num > 100000) {
      ctx.addIssue({
        code: "custom",
        message: "Estimated minutes must be an integer between 1 and 100000",
      });
      return z.NEVER;
    }
    return num;
  });

export const tasksQuerySchema = z.object({
  search: optionalTrimmedString(120),
  status: z.enum(TASK_STATUS_VALUES).optional(),
  priority: z.enum(PROJECT_PRIORITY_VALUES).optional(),
  projectId: optionalTrimmedString(64),
  assigneeId: optionalTrimmedString(64),
  scope: z.enum(["all", "project", "internal"]).default("all"),
  overdueOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createTaskSchema = z.object({
  title: nonEmptyString("Task title", 200),
  description: optionalTrimmedString(4000),
  isInternal: z.boolean().default(false),
  projectId: optionalTrimmedString(64),
  milestoneId: optionalTrimmedString(64),
  assigneeId: optionalTrimmedString(64),
  reviewerId: optionalTrimmedString(64),
  priority: z.enum(PROJECT_PRIORITY_VALUES).default("MEDIUM"),
  status: z.enum(TASK_STATUS_VALUES).default("TODO"),
  startDate: optionalDateString("start date"),
  dueDate: optionalDateString("due date"),
  estimatedMinutes: optionalEstimatedMinutesSchema,
  isRecurring: z.boolean().default(false),
  recurrenceRule: optionalTrimmedString(60),
});

export const updateTaskSchema = z.object({
  action: z
    .enum([
      "update",
      "archive",
      "restore",
      "submit_review",
      "approve_review",
      "request_changes",
    ])
    .default("update"),
  title: nonEmptyString("Task title", 200).optional(),
  description: nullableTrimmedString(4000),
  isInternal: z.boolean().optional(),
  projectId: nullableTrimmedString(64),
  milestoneId: nullableTrimmedString(64),
  assigneeId: nullableTrimmedString(64),
  reviewerId: nullableTrimmedString(64),
  reviewFeedback: nullableTrimmedString(2000),
  priority: z.enum(PROJECT_PRIORITY_VALUES).optional(),
  status: z.enum(TASK_STATUS_VALUES).optional(),
  startDate: nullableDateString("start date"),
  dueDate: nullableDateString("due date"),
  estimatedMinutes: optionalEstimatedMinutesSchema,
  isRecurring: z.boolean().optional(),
  recurrenceRule: nullableTrimmedString(60),
});

export const createTaskCommentSchema = z.object({
  body: nonEmptyString("Comment", 2000),
});

export type TasksQueryInput = z.infer<typeof tasksQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateTaskCommentInput = z.infer<typeof createTaskCommentSchema>;
