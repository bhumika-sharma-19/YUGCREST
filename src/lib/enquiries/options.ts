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
