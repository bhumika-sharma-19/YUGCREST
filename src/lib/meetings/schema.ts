import { z } from "zod";
import { LEAD_STATUS_VALUES } from "@/lib/leads/schema";
import {
  nonEmptyString,
  nullableTrimmedString,
  optionalTrimmedString,
} from "@/lib/validation";

export const MEETING_METHOD_VALUES = [
  "GOOGLE_MEET",
  "ZOOM",
  "PHONE",
  "IN_PERSON",
  "WHATSAPP",
  "OTHER",
] as const;

export type MeetingMethodValue = (typeof MEETING_METHOD_VALUES)[number];

export const MEETING_STATUS_VALUES = [
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type MeetingStatusValue = (typeof MEETING_STATUS_VALUES)[number];

export const MEETING_METHOD_LABELS: Record<MeetingMethodValue, string> = {
  GOOGLE_MEET: "Google Meet",
  ZOOM: "Zoom",
  PHONE: "Phone Call",
  IN_PERSON: "In Person",
  WHATSAPP: "WhatsApp Call",
  OTHER: "Other",
};

export const MEETING_STATUS_META: Record<
  MeetingStatusValue,
  { label: string; badgeClass: string }
> = {
  SCHEDULED: {
    label: "Scheduled",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
};

const optionalDateString = (label: string) =>
  z
    .string()
    .trim()
    .max(50)
    .refine(
      (val) => val === "" || !Number.isNaN(Date.parse(val)),
      `Please enter a valid ${label}`
    )
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined));

const nullableDateString = (label: string) =>
  z
    .union([z.string().trim().max(50), z.null()])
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

const optionalMeetingLinkSchema = z
  .string()
  .trim()
  .max(500, "Meeting link must be at most 500 characters")
  .refine((val) => val === "" || /^https?:\/\/.+/i.test(val), {
    message: "Meeting link must start with http:// or https://",
  })
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

const nullableMeetingLinkSchema = z
  .union([z.string().trim().max(500), z.null()])
  .optional()
  .refine(
    (val) =>
      val === undefined ||
      val === null ||
      val === "" ||
      /^https?:\/\/.+/i.test(val),
    { message: "Meeting link must start with http:// or https://" }
  )
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === "") return null;
    return val;
  });

export const meetingsQuerySchema = z.object({
  leadId: optionalTrimmedString(64),
  clientId: optionalTrimmedString(64),
  organizerId: optionalTrimmedString(64),
  status: z.enum(MEETING_STATUS_VALUES).optional(),
});

export const createMeetingSchema = z.object({
  title: nonEmptyString("Meeting title", 180),
  leadId: optionalTrimmedString(64),
  clientId: optionalTrimmedString(64),
  organizerId: optionalTrimmedString(64),
  meetingMethod: z.enum(MEETING_METHOD_VALUES).default("GOOGLE_MEET"),
  meetingLink: optionalMeetingLinkSchema,
  scheduledAt: nonEmptyString("Scheduled date & time", 50).refine(
    (val) => !Number.isNaN(Date.parse(val)),
    "Please enter a valid scheduled date and time"
  ),
  durationMinutes: z.coerce.number().int().min(10).max(480).default(30),
  participants: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  agenda: optionalTrimmedString(2000),
  followUpDate: optionalDateString("follow-up date"),
  moveLeadToMeetingScheduled: z.boolean().default(true),
});

export const updateMeetingSchema = z.object({
  action: z.enum(["update", "complete", "cancel"]).default("update"),
  title: nonEmptyString("Meeting title", 180).optional(),
  meetingMethod: z.enum(MEETING_METHOD_VALUES).optional(),
  meetingLink: nullableMeetingLinkSchema,
  scheduledAt: nonEmptyString("Scheduled date & time", 50)
    .refine(
      (val) => !Number.isNaN(Date.parse(val)),
      "Please enter a valid scheduled date and time"
    )
    .optional(),
  durationMinutes: z.coerce.number().int().min(10).max(480).optional(),
  participants: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  agenda: nullableTrimmedString(2000),
  notes: nullableTrimmedString(4000),
  decisions: nullableTrimmedString(2000),
  nextAction: nullableTrimmedString(1000),
  followUpDate: nullableDateString("follow-up date"),
  leadStatus: z.enum(LEAD_STATUS_VALUES).optional(),
  createFollowUpTask: z.boolean().optional(),
  followUpTaskTitle: optionalTrimmedString(200),
});

export type MeetingsQueryInput = z.infer<typeof meetingsQuerySchema>;
export type CreateMeetingInput = z.infer<typeof createMeetingSchema>;
export type UpdateMeetingInput = z.infer<typeof updateMeetingSchema>;
