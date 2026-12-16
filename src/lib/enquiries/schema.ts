import { z } from "zod";
import { emailSchema, nonEmptyString } from "@/lib/validation";

export {
  ENQUIRY_BUDGET_OPTIONS,
  ENQUIRY_SERVICE_OPTIONS,
  PREFERRED_CONTACT_OPTIONS,
  resolveServiceLabelFromKey,
  resolveServiceSlugFromLabel,
} from "./options";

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
