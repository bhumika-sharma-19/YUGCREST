import { z } from "zod";
import {
  emailSchema,
  nonEmptyString,
  optionalPhoneSchema,
  paginationQuerySchema,
} from "@/lib/validation";

export const LEAD_STATUS_VALUES = [
  "NEW_ENQUIRY",
  "CONTACTED",
  "QUALIFIED",
  "MEETING_SCHEDULED",
  "PROPOSAL_SENT",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const;

export type LeadStatusValue = (typeof LEAD_STATUS_VALUES)[number];

export const PREFERRED_CONTACT_METHOD_VALUES = [
  "EMAIL",
  "PHONE",
  "WHATSAPP",
] as const;

export const DEFAULT_LEAD_SOURCES = [
  "Website",
  "Referral",
  "LinkedIn",
  "Google Ads",
  "Cold Outreach",
  "Partner",
  "Manual",
  "Other",
] as const;

export const LEAD_STATUS_META: Record<
  LeadStatusValue,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  NEW_ENQUIRY: {
    label: "New Enquiry",
    shortLabel: "New",
    badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  CONTACTED: {
    label: "Contacted",
    shortLabel: "Contacted",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  QUALIFIED: {
    label: "Qualified",
    shortLabel: "Qualified",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    dotClass: "bg-violet-500",
  },
  MEETING_SCHEDULED: {
    label: "Meeting Scheduled",
    shortLabel: "Meeting",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  PROPOSAL_SENT: {
    label: "Proposal Sent",
    shortLabel: "Proposal",
    badgeClass:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    dotClass: "bg-orange-500",
  },
  NEGOTIATION: {
    label: "Negotiation",
    shortLabel: "Negotiation",
    badgeClass:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300",
    dotClass: "bg-purple-500",
  },
  WON: {
    label: "Won",
    shortLabel: "Won",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  LOST: {
    label: "Lost",
    shortLabel: "Lost",
    badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500",
  },
};

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .or(z.literal("").transform(() => undefined));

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
    if (val === undefined || val === null || val === "") {
      return undefined;
    }
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isFinite(num) || num < 0) {
      ctx.addIssue({
        code: "custom",
        message: "Estimated budget must be a valid non-negative amount",
      });
      return z.NEVER;
    }
    return num;
  });

export const leadsQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
  search: optionalTrimmedString(120),
  status: z.enum(LEAD_STATUS_VALUES).optional(),
  source: optionalTrimmedString(80),
  assignedToId: optionalTrimmedString(64),
  dateFrom: optionalDateString("start date"),
  dateTo: optionalDateString("end date"),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createLeadSchema = z.object({
  fullName: nonEmptyString("Full name", 120),
  businessName: optionalTrimmedString(160),
  email: emailSchema,
  phone: optionalPhoneSchema,
  interestedServiceId: optionalTrimmedString(64),
  interestedServiceText: optionalTrimmedString(160),
  estimatedBudget: optionalBudgetSchema,
  budgetLabel: optionalTrimmedString(80),
  projectDescription: optionalTrimmedString(2000),
  preferredContactMethod: z
    .enum(PREFERRED_CONTACT_METHOD_VALUES)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  source: z
    .string()
    .trim()
    .min(1, "Lead source is required")
    .max(80, "Lead source must be at most 80 characters")
    .default("Manual"),
  assignedToId: optionalTrimmedString(64),
  followUpDate: optionalDateString("follow-up date"),
  notes: optionalTrimmedString(2000),
  status: z.enum(LEAD_STATUS_VALUES).default("NEW_ENQUIRY"),
});

export const updateLeadSchema = z.object({
  action: z.enum(["update", "archive", "restore"]).default("update"),
  fullName: nonEmptyString("Full name", 120).optional(),
  businessName: z
    .union([z.string().trim().max(160), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  email: emailSchema.optional(),
  phone: z
    .union([z.string().trim().max(25), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  interestedServiceId: z
    .union([z.string().trim().max(64), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  interestedServiceText: z
    .union([z.string().trim().max(160), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  estimatedBudget: z
    .union([z.number(), z.string().trim(), z.null()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined) return undefined;
      if (val === null || val === "") return null;
      const num = typeof val === "number" ? val : Number(val);
      if (!Number.isFinite(num) || num < 0) {
        ctx.addIssue({
          code: "custom",
          message: "Estimated budget must be a valid non-negative amount",
        });
        return z.NEVER;
      }
      return num;
    }),
  budgetLabel: z
    .union([z.string().trim().max(80), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  projectDescription: z
    .union([z.string().trim().max(2000), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  preferredContactMethod: z
    .union([z.enum(PREFERRED_CONTACT_METHOD_VALUES), z.null()])
    .optional(),
  source: nonEmptyString("Lead source", 80).optional(),
  assignedToId: z
    .union([z.string().trim().max(64), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  followUpDate: nullableDateString("follow-up date"),
  notes: z
    .union([z.string().trim().max(2000), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
  status: z.enum(LEAD_STATUS_VALUES).optional(),
  lostReason: z
    .union([z.string().trim().max(500), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val)),
});

export const LEAD_ACTIVITY_TYPE_VALUES = [
  "NOTE",
  "CALL",
  "EMAIL",
  "MEETING",
] as const;

export type LeadActivityTypeInput = (typeof LEAD_ACTIVITY_TYPE_VALUES)[number];

export const createLeadActivitySchema = z.object({
  type: z.enum(LEAD_ACTIVITY_TYPE_VALUES),
  subject: nonEmptyString("Subject", 160),
  description: optionalTrimmedString(2000),
  scheduledAt: optionalDateString("scheduled date/time"),
  nextFollowUpDate: optionalDateString("next follow-up date"),
  markCompleted: z.boolean().optional(),
  moveToMeetingScheduled: z.boolean().optional(),
});

export const updateLeadActivitySchema = z.object({
  action: z.enum(["complete", "reopen"]),
});

export type LeadsQueryInput = z.infer<typeof leadsQuerySchema>;
export type CreateLeadInput = z.infer<typeof createLeadSchema>;
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>;
export type CreateLeadActivityInput = z.infer<typeof createLeadActivitySchema>;
export type UpdateLeadActivityInput = z.infer<typeof updateLeadActivitySchema>;
