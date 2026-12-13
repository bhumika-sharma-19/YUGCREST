"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface CustomerGoal {
  id: string;
  question: string;
  tag: string;
  recommendationTitle: string;
  explanation: string;
  deliverables: readonly string[];
  badgeClass: string;
  learnMoreHref: string;
  learnMoreLabel: string;
  ctaHref: string;
}

const CUSTOMER_GOALS: readonly CustomerGoal[] = [
  {
    id: "leads",
    question: "We need more qualified leads & enquiries",
    tag: "Digital Marketing",
    recommendationTitle: "Performance Marketing & Conversion Tracking",
    explanation:
      "We structure Meta and Google Ads alongside search optimization and clean landing pages—so your ad budget generates genuine enquiries you can trace.",
    deliverables: [
      "Meta & Google Ads campaign setup",
      "Technical & local SEO optimization",
      "Pixel & conversion event tracking",
      "Dedicated landing pages for lead capture",
    ],
    badgeClass: "bg-[#EBF3FC] border-[#BFD7ED]",
    learnMoreHref: "/services",
    learnMoreLabel: "See Digital Marketing details",
    ctaHref: "/contact?service=digital-marketing",
  },
  {
    id: "software",
    question: "We need a modern website or custom web software",
    tag: "Technology & Development",
    recommendationTitle: "Custom Web Platforms & Application Engineering",
    explanation:
      "From fast business websites to custom client portals and API integrations, we engineer reliable software tailored to your team's real workflow.",
    deliverables: [
      "Fast, mobile-ready business websites",
      "Custom web apps, dashboards & portals",
      "Custom business data & tool integrations",
      "Ongoing performance & maintenance support",
    ],
    badgeClass: "bg-[#EAF6F1] border-[#B8D8CC]",
    learnMoreHref: "/development",
    learnMoreLabel: "See Technology & Dev details",
    ctaHref: "/contact?service=technology-development",
  },
  {
    id: "crm",
    question: "We lose enquiries or track work in messy spreadsheets",
    tag: "Business Management",
    recommendationTitle: "CRM Pipelines & Operational Workflow Setup",
    explanation:
      "Connect your website forms, WhatsApp/phone follow-ups, client proposals, and project milestones inside one structured system.",
    deliverables: [
      "End-to-end CRM & lead stage setup",
      "Sales funnel & enquiry routing rules",
      "Automated follow-ups & reminders",
      "Clear commercial & ₹ billing workflows",
    ],
    badgeClass: "bg-[#F1EFFA] border-[#B9B2D8]",
    learnMoreHref: "/business-management",
    learnMoreLabel: "See Business Solutions details",
    ctaHref: "/contact?service=business-management",
  },
  {
    id: "combined",
    question: "We want marketing, CRM & tech handled together",
    tag: "Integrated Partner",
    recommendationTitle: "Unified Growth, Operations & Tech Retainer",
    explanation:
      "Skip the coordination headache between three vendors. One team handles your customer acquisition, website engineering, and CRM pipeline.",
    deliverables: [
      "Aligned marketing + website + CRM roadmap",
      "Single point of accountability & reporting",
      "Transparent separation of ad spend & fees",
      "Continuous conversion & workflow improvements",
    ],
    badgeClass: "bg-[#EAF6F1] border-[#B8D8CC]",
    learnMoreHref: "/about",
    learnMoreLabel: "How our integrated model works",
    ctaHref: "/contact?service=combined",
  },
] as const;

/**
 * Interactive goal selector helping first-time visitors match their immediate
 * business priority to the right YUGCREST solution and pre-filled consultation form.
 */
export function HomeGoalSelector() {
  const [selectedId, setSelectedId] = useState<string>(CUSTOMER_GOALS[0].id);
  const selected =
    CUSTOMER_GOALS.find((goal) => goal.id === selectedId) ?? CUSTOMER_GOALS[0];

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
      {/* Left: Customer Goals */}
      <div className="flex flex-col justify-between gap-3 lg:col-span-5">
        {CUSTOMER_GOALS.map((goal) => {
          const isSelected = goal.id === selected.id;
          return (
            <button
              key={goal.id}
              type="button"
              onClick={() => setSelectedId(goal.id)}
              aria-pressed={isSelected}
              className={cn(
                "flex w-full items-center justify-between gap-4 rounded-xl border px-5 py-4 text-left transition-all",
                isSelected
                  ? "border-[#111827] bg-white shadow-xs"
                  : "border-[#E5E7EB] bg-white/70 hover:border-[#D1D5DB] hover:bg-white"
              )}
            >
              <div>
                <span className="block text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
                  {goal.tag}
                </span>
                <span className="mt-1 block text-sm font-semibold text-[#111827] sm:text-[15px]">
                  {goal.question}
                </span>
              </div>
              <ArrowRight
                className={cn(
                  "size-4 shrink-0 transition-transform",
                  isSelected
                    ? "translate-x-0.5 text-[#111827]"
                    : "text-[#9CA3AF]"
                )}
              />
            </button>
          );
        })}
      </div>

      {/* Right: Recommended Path */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-7 shadow-2xs sm:p-8 lg:col-span-7">
        <div>
          <span
            className={cn(
              "inline-flex rounded-full border px-3 py-1 text-xs font-semibold text-[#111827]",
              selected.badgeClass
            )}
          >
            Recommended · {selected.tag}
          </span>

          <h3 className="mt-4 text-2xl font-bold tracking-[-0.02em] text-[#111827]">
            {selected.recommendationTitle}
          </h3>
          <p className="mt-3 text-[15px] leading-relaxed text-[#4B5563]">
            {selected.explanation}
          </p>

          <div className="mt-6 grid gap-3 border-t border-[#F3F4F6] pt-5 sm:grid-cols-2">
            {selected.deliverables.map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 text-sm text-[#111827]"
              >
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#EAF6F1] text-[#111827]">
                  <Check className="size-3" />
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-7 flex items-center justify-between gap-4 border-t border-[#F3F4F6] pt-5">
          <Link
            href={selected.learnMoreHref}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827] underline decoration-[#B8D8CC] decoration-2 underline-offset-4 hover:opacity-80"
          >
            <span>{selected.learnMoreLabel}</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
