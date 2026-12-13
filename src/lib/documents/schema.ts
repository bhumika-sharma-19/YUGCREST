import { z } from "zod";
import { nonEmptyString } from "@/lib/validation";

export const DOCUMENT_CATEGORY_VALUES = [
  "PROPOSAL",
  "CONTRACT",
  "INVOICE",
  "PROJECT",
  "TASK",
  "CREATIVE",
  "REPORT",
  "CLIENT",
  "INTERNAL",
] as const;

export type DocumentCategoryValue = (typeof DOCUMENT_CATEGORY_VALUES)[number];

export const DOCUMENT_CATEGORY_META: Record<
  DocumentCategoryValue,
  { label: string; badgeClass: string }
> = {
  PROPOSAL: {
    label: "Proposal",
    badgeClass:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  CONTRACT: {
    label: "Contract",
    badgeClass:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300",
  },
  INVOICE: {
    label: "Invoice",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  PROJECT: {
    label: "Project",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  TASK: {
    label: "Task",
    badgeClass:
      "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300",
  },
  CREATIVE: {
    label: "Creative",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  },
  REPORT: {
    label: "Report",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  CLIENT: {
    label: "Client",
    badgeClass: "border-border bg-muted text-foreground",
  },
  INTERNAL: {
    label: "Internal",
    badgeClass: "border-border bg-muted text-muted-foreground",
  },
};

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .or(z.literal("").transform(() => undefined));

const optionalSizeBytes = z
  .union([
    z.coerce
      .number({ error: "Size in bytes must be an integer" })
      .int("Size in bytes must be a whole number")
      .min(0, "Size cannot be negative")
      .max(2_147_483_647, "Size exceeds 2GB limit"),
    z.literal("").transform(() => undefined),
    z.null().transform(() => undefined),
  ])
  .optional();

export const documentsQuerySchema = z.object({
  search: optionalTrimmedString(120),
  category: z.enum(DOCUMENT_CATEGORY_VALUES).optional(),
  clientId: optionalTrimmedString(64),
  projectId: optionalTrimmedString(64),
  contractId: optionalTrimmedString(64),
});

export const createDocumentSchema = z.object({
  title: nonEmptyString("Document title", 180),
  fileName: nonEmptyString("File name", 180),
  fileUrl: nonEmptyString("File URL", 600).refine(
    (val) => /^https?:\/\/.+/i.test(val),
    "File URL must start with http:// or https://"
  ),
  mimeType: optionalTrimmedString(120),
  sizeBytes: optionalSizeBytes,
  category: z.enum(DOCUMENT_CATEGORY_VALUES),
  clientId: optionalTrimmedString(64),
  projectId: optionalTrimmedString(64),
  taskId: optionalTrimmedString(64),
  contractId: optionalTrimmedString(64),
});

export type DocumentsQueryInput = z.infer<typeof documentsQuerySchema>;
export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;
