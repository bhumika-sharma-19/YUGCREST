import { z } from "zod";
import { emailSchema, nonEmptyString } from "@/lib/validation";

export const ENQUIRY_SERVICE_OPTIONS = [
  { key: "digital-marketing", label: "Digital Marketing" },
  { key: "business-management", label: "Business Management Solutions" },
  { key: "technology-development", label: "Technology & Development" },
  { key: "combined", label: "Combined Growth, Ops & Tech Retainer" },
  { key: "other", label: "Other / Need Consultation" },
] as const;

export const ENQUIRY_BUDGET_OPTIONS = [
  "Under ₹25,000",
  "₹25,000 – ₹75,000",
  "₹75,000 – ₹2,00,000",
  "₹2,00,000+",
  "Ongoing Monthly Retainer",
] as const;

export const PREFERRED_CONTACT_OPTIONS = [
  { value: "EMAIL", label: "Email" },
  { value: "PHONE", label: "Phone Call" },
  { value: "WHATSAPP", label: "WhatsApp" },
] as const;

const phoneSchema = z
  .string({ error: "Phone number is required" })
  .trim()
  .max(25, "Phone number must be at most 25 characters")
  .regex(
    /^[+\d\s().-]+$/,
    "Phone number may only contain digits, spaces, +, -, or parentheses"
  )
  .refine((val) => {
    const digits = val.replace(/\D/g, "").length;
    return digits >= 10 && digits <= 15;
  }, "Please enter a valid 10 to 15 digit phone number");

export const createEnquirySchema = z.object({
  fullName: nonEmptyString("Full name", 120),
  company: z
    .string()
    .trim()
    .max(150, "Company name must be at most 150 characters")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  email: emailSchema,
  phone: phoneSchema,
  serviceRequired: nonEmptyString("Service required", 120),
  estimatedBudget: nonEmptyString("Estimated budget", 100),
  projectDescription: nonEmptyString("Project description", 3000).min(
    10,
    "Please provide at least 10 characters describing your requirement"
  ),
  preferredContactMethod: z
    .enum(["EMAIL", "PHONE", "WHATSAPP"], {
      error: "Please choose a valid contact method",
    })
    .nullable()
    .optional(),
  website: z.string().max(200).optional(),
});

export type CreateEnquiryInput = z.infer<typeof createEnquirySchema>;

export function resolveServiceLabelFromKey(key?: string): string {
  if (!key) return "";
  const match = ENQUIRY_SERVICE_OPTIONS.find((option) => option.key === key);
  return match ? match.label : "";
}

export function resolveServiceSlugFromLabel(label: string): string | undefined {
  const normalized = label.trim().toLowerCase();
  const match = ENQUIRY_SERVICE_OPTIONS.find(
    (option) =>
      option.label.toLowerCase() === normalized || option.key === normalized
  );
  return match?.key;
}
