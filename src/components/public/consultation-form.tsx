"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Send,
} from "lucide-react";
import {
  ENQUIRY_BUDGET_OPTIONS,
  ENQUIRY_SERVICE_OPTIONS,
  resolveServiceLabelFromKey,
} from "@/lib/enquiries/options";
import { cn } from "@/lib/utils";

interface FormValues {
  fullName: string;
  company: string;
  email: string;
  phone: string;
  serviceRequired: string;
  estimatedBudget: string;
  projectDescription: string;
  website: string;
}

const INITIAL_VALUES: FormValues = {
  fullName: "",
  company: "",
  email: "",
  phone: "",
  serviceRequired: "",
  estimatedBudget: "",
  projectDescription: "",
  website: "",
};

const INPUT_CLASS =
  "w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] transition-colors focus-visible:border-[#7FB8A3] focus-visible:ring-3 focus-visible:ring-[#DDF2EA] focus-visible:outline-none";

export function ConsultationForm() {
  const searchParams = useSearchParams();
  const serviceParam = searchParams.get("service") ?? undefined;

  const [values, setValues] = useState<FormValues>(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const selectedService =
    values.serviceRequired || resolveServiceLabelFromKey(serviceParam);

  function updateField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const [{ createEnquirySchema }, { parseInput }] = await Promise.all([
      import("@/lib/enquiries/schema"),
      import("@/lib/validation"),
    ]);

    const parsed = parseInput(createEnquirySchema, {
      ...values,
      serviceRequired: selectedService,
    });
    if (!parsed.success) {
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.error);
      return;
    }

    setIsSubmitting(true);
    setFieldErrors({});

    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        referenceCode?: string;
        error?: string;
        fieldErrors?: Record<string, string[]>;
      };

      if (!response.ok || !payload.ok) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        setFormError(
          payload.error ?? "Unable to submit your enquiry. Please try again."
        );
        return;
      }

      setSubmittedRef(payload.referenceCode ?? "Submitted");
      setValues(INITIAL_VALUES);
    } catch {
      setFormError("Network error while submitting your enquiry. Please retry.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submittedRef) {
    return (
      <div className="rounded-2xl border border-[#B8D8CC] bg-[#F2F9F6] p-7 sm:p-8">
        <div className="space-y-4">
          <div className="flex size-11 items-center justify-center rounded-full bg-[#DDF2EA] text-[#111827]">
            <CheckCircle2 className="size-6 text-[#4F9179]" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-[#111827]">
            Consultation Request Received
          </h2>
          <p className="text-sm leading-relaxed text-[#4B5563]">
            Thank you for reaching out to YUGCREST. Your enquiry has been
            recorded with our team and we will follow up via your preferred
            contact method.
          </p>
          <div className="rounded-xl border border-[#CFE6DC] bg-white px-4 py-3 text-sm">
            <span className="text-[#6B7280]">Reference ID: </span>
            <span className="font-mono font-semibold text-[#111827]">
              {submittedRef}
            </span>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setSubmittedRef(null)}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-[#D1D5DB] bg-white px-5 py-2 text-sm font-semibold text-[#111827] transition-colors hover:border-[#111827]"
            >
              Submit Another Enquiry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8"
    >
      <div className="space-y-1 border-b border-[#F3F4F6] pb-4">
        <h2 className="text-xl font-bold tracking-tight text-[#111827]">
          Share Your Details
        </h2>
        <p className="text-sm text-[#4B5563]">
          Share your business goals below—fields marked{" "}
          <span className="font-semibold text-[#DC2626]">*</span> are required.
        </p>
      </div>

      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{formError}</span>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="fullName"
            className="block text-sm font-semibold text-[#111827]"
          >
            Full Name <span className="text-[#DC2626]">*</span>
          </label>
          <input
            id="fullName"
            name="fullName"
            type="text"
            required
            placeholder="Your full name"
            value={values.fullName}
            onChange={(e) => updateField("fullName", e.target.value)}
            className={cn(
              INPUT_CLASS,
              fieldErrors.fullName?.[0] && "border-[#EF4444]"
            )}
          />
          {fieldErrors.fullName?.[0] ? (
            <p className="text-xs text-[#DC2626]">{fieldErrors.fullName[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="company"
            className="block text-sm font-semibold text-[#111827]"
          >
            Company / Business Name
          </label>
          <input
            id="company"
            name="company"
            type="text"
            placeholder="Optional company name"
            value={values.company}
            onChange={(e) => updateField("company", e.target.value)}
            className={cn(
              INPUT_CLASS,
              fieldErrors.company?.[0] && "border-[#EF4444]"
            )}
          />
          {fieldErrors.company?.[0] ? (
            <p className="text-xs text-[#DC2626]">{fieldErrors.company[0]}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="block text-sm font-semibold text-[#111827]"
          >
            Email <span className="text-[#DC2626]">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            placeholder="you@company.com"
            value={values.email}
            onChange={(e) => updateField("email", e.target.value)}
            className={cn(
              INPUT_CLASS,
              fieldErrors.email?.[0] && "border-[#EF4444]"
            )}
          />
          {fieldErrors.email?.[0] ? (
            <p className="text-xs text-[#DC2626]">{fieldErrors.email[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="phone"
            className="block text-sm font-semibold text-[#111827]"
          >
            Phone / WhatsApp <span className="text-[#DC2626]">*</span>
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            placeholder="+91 98765 43210"
            value={values.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            className={cn(
              INPUT_CLASS,
              fieldErrors.phone?.[0] && "border-[#EF4444]"
            )}
          />
          {fieldErrors.phone?.[0] ? (
            <p className="text-xs text-[#DC2626]">{fieldErrors.phone[0]}</p>
          ) : null}
        </div>
      </div>

      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input
          id="website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(e) => updateField("website", e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="serviceRequired"
            className="block text-sm font-semibold text-[#111827]"
          >
            Service Required <span className="text-[#DC2626]">*</span>
          </label>
          <select
            id="serviceRequired"
            name="serviceRequired"
            required
            value={selectedService}
            onChange={(e) => updateField("serviceRequired", e.target.value)}
            className={cn(
              INPUT_CLASS,
              fieldErrors.serviceRequired?.[0] && "border-[#EF4444]"
            )}
          >
            <option value="">Select a service</option>
            {ENQUIRY_SERVICE_OPTIONS.map((option) => (
              <option key={option.key} value={option.label}>
                {option.label}
              </option>
            ))}
          </select>
          {fieldErrors.serviceRequired?.[0] ? (
            <p className="text-xs text-[#DC2626]">
              {fieldErrors.serviceRequired[0]}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="estimatedBudget"
            className="block text-sm font-semibold text-[#111827]"
          >
            Estimated Budget <span className="text-[#DC2626]">*</span>
          </label>
          <select
            id="estimatedBudget"
            name="estimatedBudget"
            required
            value={values.estimatedBudget}
            onChange={(e) => updateField("estimatedBudget", e.target.value)}
            className={cn(
              INPUT_CLASS,
              fieldErrors.estimatedBudget?.[0] && "border-[#EF4444]"
            )}
          >
            <option value="">Select budget range</option>
            {ENQUIRY_BUDGET_OPTIONS.map((budget) => (
              <option key={budget} value={budget}>
                {budget}
              </option>
            ))}
          </select>
          {fieldErrors.estimatedBudget?.[0] ? (
            <p className="text-xs text-[#DC2626]">
              {fieldErrors.estimatedBudget[0]}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="projectDescription"
          className="block text-sm font-semibold text-[#111827]"
        >
          Project Description <span className="text-[#DC2626]">*</span>
        </label>
        <textarea
          id="projectDescription"
          name="projectDescription"
          rows={4}
          required
          placeholder="Describe your business goals, current challenges, or what you want to build..."
          value={values.projectDescription}
          onChange={(e) => updateField("projectDescription", e.target.value)}
          className={cn(
            INPUT_CLASS,
            fieldErrors.projectDescription?.[0] && "border-[#EF4444]"
          )}
        />
        {fieldErrors.projectDescription?.[0] ? (
          <p className="text-xs text-[#DC2626]">
            {fieldErrors.projectDescription[0]}
          </p>
        ) : null}
      </div>

      <div className="pt-1">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-6 py-3 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          <Send className="size-4" />
          <span>
            {isSubmitting ? "Submitting..." : "Submit Request"}
          </span>
        </button>
      </div>
    </form>
  );
}
