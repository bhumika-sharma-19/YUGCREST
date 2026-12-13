import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

export const SEO_ITEM_TYPES = [
  "KEYWORD",
  "SITE_AUDIT",
  "CONTENT_OPTIMIZATION",
  "REPORT",
] as const;

export type SeoItemTypeValue = (typeof SEO_ITEM_TYPES)[number];

export const CAMPAIGN_PLATFORM_VALUES = [
  "META",
  "GOOGLE",
  "LINKEDIN",
  "SEO",
  "CONTENT",
  "LANDING_PAGE",
  "OTHER",
] as const;

export type CampaignPlatformValue = (typeof CAMPAIGN_PLATFORM_VALUES)[number];

export const CAMPAIGN_PLATFORM_META: Record<
  CampaignPlatformValue,
  { label: string; badgeClass: string }
> = {
  META: {
    label: "Meta Ads",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  GOOGLE: {
    label: "Google Ads",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  LINKEDIN: {
    label: "LinkedIn Ads",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  SEO: {
    label: "SEO",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  CONTENT: {
    label: "Content",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  LANDING_PAGE: {
    label: "Landing Page",
    badgeClass:
      "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  },
  OTHER: {
    label: "Other",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
};

export const CAMPAIGN_STATUS_VALUES = [
  "PLANNED",
  "ACTIVE",
  "PAUSED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type CampaignStatusValue = (typeof CAMPAIGN_STATUS_VALUES)[number];

export const CAMPAIGN_STATUS_META: Record<
  CampaignStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  PLANNED: {
    label: "Planned",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
  ACTIVE: {
    label: "Active",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
  PAUSED: {
    label: "Paused",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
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

const nullableTrimmedString = (maxLength: number) =>
  z
    .union([z.string().trim().max(maxLength), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val));

const optionalBudget = z
  .union([
    z.coerce
      .number({ error: "Planned ad budget must be a valid number" })
      .finite("Planned ad budget must be a valid number")
      .min(0, "Planned ad budget cannot be negative"),
    z.literal("").transform(() => undefined),
    z.null().transform(() => undefined),
  ])
  .optional();

const nullableBudget = z
  .union([
    z.coerce
      .number({ error: "Planned ad budget must be a valid number" })
      .finite("Planned ad budget must be a valid number")
      .min(0, "Planned ad budget cannot be negative"),
    z.literal("").transform(() => null),
    z.null(),
  ])
  .optional();

const optionalDateString = (label: string) =>
  z
    .string()
    .trim()
    .max(40)
    .refine(
      (val) => !val || !Number.isNaN(Date.parse(val)),
      `Please enter a valid ${label}`
    )
    .optional()
    .or(z.literal("").transform(() => undefined));

const nullableDateString = (label: string) =>
  z
    .union([z.string().trim().max(40), z.null()])
    .optional()
    .transform((val) => (val === "" ? null : val))
    .refine(
      (val) => !val || !Number.isNaN(Date.parse(val)),
      `Please enter a valid ${label}`
    );

export const campaignsQuerySchema = z.object({
  search: optionalTrimmedString(120),
  status: z.enum(CAMPAIGN_STATUS_VALUES).optional(),
  platform: z.enum(CAMPAIGN_PLATFORM_VALUES).optional(),
  clientId: optionalTrimmedString(64),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export const createCampaignSchema = z
  .object({
    name: nonEmptyString("Campaign name", 180),
    clientId: nonEmptyString("Client", 64),
    clientServiceId: optionalTrimmedString(64),
    assignedToId: optionalTrimmedString(64),
    platform: z.enum(CAMPAIGN_PLATFORM_VALUES),
    objective: optionalTrimmedString(240),
    plannedAdBudget: optionalBudget,
    startDate: optionalDateString("start date"),
    endDate: optionalDateString("end date"),
    status: z.enum(CAMPAIGN_STATUS_VALUES).default("PLANNED"),
    landingPageUrl: optionalTrimmedString(500).refine(
      (val) => !val || /^https?:\/\/.+/i.test(val),
      "Landing page URL must start with http:// or https://"
    ),
    notes: optionalTrimmedString(2000),
  })
  .refine(
    (data) =>
      !data.startDate ||
      !data.endDate ||
      Date.parse(data.endDate) >= Date.parse(data.startDate),
    {
      message: "End date must be on or after the start date.",
      path: ["endDate"],
    }
  );

export const updateCampaignSchema = z.object({
  action: z.enum(["update", "archive", "restore"]).default("update"),
  name: nonEmptyString("Campaign name", 180).optional(),
  clientServiceId: nullableTrimmedString(64),
  platform: z.enum(CAMPAIGN_PLATFORM_VALUES).optional(),
  objective: nullableTrimmedString(240),
  plannedAdBudget: nullableBudget,
  startDate: nullableDateString("start date"),
  endDate: nullableDateString("end date"),
  status: z.enum(CAMPAIGN_STATUS_VALUES).optional(),
  landingPageUrl: nullableTrimmedString(500).refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    "Landing page URL must start with http:// or https://"
  ),
  notes: nullableTrimmedString(2000),
});

export type CampaignsQueryInput = z.infer<typeof campaignsQuerySchema>;
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;

const nonNegativeInt = (label: string) =>
  z.coerce
    .number({ error: `${label} must be an integer` })
    .int(`${label} must be a whole number`)
    .min(0, `${label} cannot be negative`);

const nonNegativeDecimal = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a valid number` })
    .finite(`${label} must be a valid number`)
    .min(0, `${label} cannot be negative`);

const nullableDecimal = (label: string) =>
  z
    .union([
      z.coerce
        .number({ error: `${label} must be a valid number` })
        .finite(`${label} must be a valid number`)
        .min(0, `${label} cannot be negative`),
      z.literal("").transform(() => null),
      z.null(),
    ])
    .optional();

export const DATA_SOURCE_VALUES = ["MANUAL", "PLATFORM_INTEGRATION"] as const;

export const createCampaignMetricSchema = z.object({
  reportingDate: nonEmptyString("Reporting date", 40).refine(
    (val) => !Number.isNaN(Date.parse(val)),
    "Please enter a valid reporting date"
  ),
  source: z.enum(CAMPAIGN_PLATFORM_VALUES),
  dataSource: z.enum(DATA_SOURCE_VALUES).default("MANUAL"),
  adSpend: nonNegativeDecimal("Client ad spend").default(0),
  impressions: nonNegativeInt("Impressions").default(0),
  reach: nonNegativeInt("Reach").default(0),
  clicks: nonNegativeInt("Clicks").default(0),
  leadsCount: nonNegativeInt("Leads count").default(0),
  conversions: nonNegativeInt("Conversions").default(0),
  revenueAttributed: nullableDecimal("Attributed revenue"),
  notes: optionalTrimmedString(1000),
});

export const updateCampaignMetricSchema = z.object({
  adSpend: nonNegativeDecimal("Client ad spend").optional(),
  impressions: nonNegativeInt("Impressions").optional(),
  reach: nonNegativeInt("Reach").optional(),
  clicks: nonNegativeInt("Clicks").optional(),
  leadsCount: nonNegativeInt("Leads count").optional(),
  conversions: nonNegativeInt("Conversions").optional(),
  revenueAttributed: nullableDecimal("Attributed revenue"),
  notes: nullableTrimmedString(1000),
});

export type CreateCampaignMetricInput = z.infer<
  typeof createCampaignMetricSchema
>;
export type UpdateCampaignMetricInput = z.infer<
  typeof updateCampaignMetricSchema
>;

export const CREATIVE_TYPE_VALUES = [
  "IMAGE",
  "VIDEO",
  "CAROUSEL",
  "COPY",
  "REEL",
  "BLOG",
  "SEO_TASK",
  "LANDING_PAGE",
] as const;

export type CreativeTypeValue = (typeof CREATIVE_TYPE_VALUES)[number];

export const CREATIVE_TYPE_META: Record<CreativeTypeValue, string> = {
  IMAGE: "Static Image",
  VIDEO: "Video Ad",
  CAROUSEL: "Carousel",
  COPY: "Ad / Social Copy",
  REEL: "Short Reel",
  BLOG: "Blog Article",
  SEO_TASK: "SEO Deliverable",
  LANDING_PAGE: "Landing Page",
};

export const CREATIVE_STATUS_VALUES = [
  "IDEA",
  "IN_DESIGN",
  "REVIEW",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
] as const;

export type CreativeStatusValue = (typeof CREATIVE_STATUS_VALUES)[number];

export const CREATIVE_STATUS_META: Record<
  CreativeStatusValue,
  { label: string; badgeClass: string; dotClass: string }
> = {
  IDEA: {
    label: "Idea",
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-slate-400",
  },
  IN_DESIGN: {
    label: "In Design",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    dotClass: "bg-sky-500",
  },
  REVIEW: {
    label: "In Review",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500",
  },
  APPROVED: {
    label: "Approved",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
    dotClass: "bg-indigo-500",
  },
  SCHEDULED: {
    label: "Scheduled",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    dotClass: "bg-violet-500",
  },
  PUBLISHED: {
    label: "Published",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500",
  },
};

export const creativesQuerySchema = z.object({
  search: optionalTrimmedString(120),
  status: z.enum(CREATIVE_STATUS_VALUES).optional(),
  creativeType: z.enum(CREATIVE_TYPE_VALUES).optional(),
  platform: z.enum(CAMPAIGN_PLATFORM_VALUES).optional(),
  clientId: optionalTrimmedString(64),
  campaignId: optionalTrimmedString(64),
});

export const createCreativeSchema = z.object({
  title: nonEmptyString("Creative title", 180),
  clientId: nonEmptyString("Client", 64),
  campaignId: optionalTrimmedString(64),
  creativeType: z.enum(CREATIVE_TYPE_VALUES),
  platform: z
    .enum(CAMPAIGN_PLATFORM_VALUES)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  scheduledDate: optionalDateString("scheduled date"),
  status: z.enum(CREATIVE_STATUS_VALUES).default("IDEA"),
  assetUrl: optionalTrimmedString(500).refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    "Asset URL must start with http:// or https://"
  ),
  caption: optionalTrimmedString(2500),
  notes: optionalTrimmedString(2000),
});

export const updateCreativeSchema = z.object({
  title: nonEmptyString("Creative title", 180).optional(),
  campaignId: nullableTrimmedString(64),
  creativeType: z.enum(CREATIVE_TYPE_VALUES).optional(),
  platform: z
    .union([z.enum(CAMPAIGN_PLATFORM_VALUES), z.null()])
    .optional()
    .or(z.literal("").transform(() => null)),
  scheduledDate: nullableDateString("scheduled date"),
  status: z.enum(CREATIVE_STATUS_VALUES).optional(),
  assetUrl: nullableTrimmedString(500).refine(
    (val) => !val || /^https?:\/\/.+/i.test(val),
    "Asset URL must start with http:// or https://"
  ),
  caption: nullableTrimmedString(2500),
  notes: nullableTrimmedString(2000),
});

export type CreativesQueryInput = z.infer<typeof creativesQuerySchema>;
export type CreateCreativeInput = z.infer<typeof createCreativeSchema>;
export type UpdateCreativeInput = z.infer<typeof updateCreativeSchema>;
