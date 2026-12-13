import { Suspense } from "react";
import type { Metadata } from "next";
import { Clock, ShieldCheck } from "lucide-react";
import { ConsultationForm } from "@/components/public/consultation-form";
import { YUGCREST_BRAND } from "@/lib/public-navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Book a consultation with YUGCREST for digital marketing, business management solutions, or custom technology development across India.",
};

const NEXT_STEPS = [
  {
    number: "01",
    badgeBg: "bg-[#EBF3FC]",
    title: "Direct Team Intake",
    detail:
      "Your enquiry is recorded immediately with a confirmation reference code so nothing gets missed.",
  },
  {
    number: "02",
    badgeBg: "bg-[#F1EFFA]",
    title: "Careful Pre-Call Review",
    detail:
      "We review your business goal, chosen practice, and budget range before reaching out.",
  },
  {
    number: "03",
    badgeBg: "bg-[#EAF6F1]",
    title: "Discovery Call Your Way",
    detail:
      "Our team connects via Email, Phone Call, or WhatsApp—whichever fits your schedule best.",
  },
  {
    number: "04",
    badgeBg: "bg-[#F3F4F6]",
    title: "Clear Scope & ₹ Plan",
    detail:
      "You receive a straightforward scope, timeline, and fee breakdown with zero hidden surprises.",
  },
] as const;

export default function ContactPage() {
  return (
    <>
      {/* 1. Focused Contact Hero */}
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-14">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#EAF6F1] px-3.5 py-1 text-xs font-semibold text-[#111827]">
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full bg-[#7FB8A3]"
              />
              Contact · {YUGCREST_BRAND.market}
            </span>

            <h1 className="mt-4 text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-[#111827] sm:text-4xl lg:text-[2.9rem]">
              Tell us what you want to grow, organize, or build.
            </h1>

            <p className="mt-4 text-base leading-relaxed text-[#4B5563] sm:text-lg">
              Share your requirement below. Every consultation request receives a
              personal follow-up from our team via Email, Phone, or WhatsApp.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Consultation Layout */}
      <section className="border-b border-[#E5E7EB] bg-[#F9FAFB] py-12 lg:py-16">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-6 lg:grid-cols-12 lg:items-start lg:gap-12 lg:px-10">
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-7">
              <h2 className="text-lg font-bold text-[#111827]">
                What happens after you submit
              </h2>
              <p className="mt-1.5 text-sm text-[#4B5563]">
                A simple, accountable process from your first message to a clear
                proposal.
              </p>

              <ul className="mt-6 space-y-5">
                {NEXT_STEPS.map((item) => (
                  <li key={item.number} className="flex items-start gap-3.5">
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-[#111827]",
                        item.badgeBg
                      )}
                    >
                      {item.number}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#111827]">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 rounded-2xl border border-[#DCEAE3] bg-[#F2F9F6] p-6 text-xs leading-relaxed text-[#374151]">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                <Clock className="size-4 text-[#4F9179]" />
                <span>Serving Businesses Across {YUGCREST_BRAND.market}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#4F9179]" />
                <span>
                  Your business details stay private and are used strictly to
                  review your requirement and respond to your enquiry.
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <Suspense
              fallback={
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-sm text-[#6B7280]">
                  Loading consultation form...
                </div>
              }
            >
              <ConsultationForm />
            </Suspense>
          </div>
        </div>
      </section>
    </>
  );
}
