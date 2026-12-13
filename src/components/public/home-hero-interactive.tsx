"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  CheckCircle2,
  Code2,
} from "lucide-react";
import { cn } from "@/lib/utils";

type PreviewModeId = "growth" | "tech" | "crm";

interface HeroPreviewMode {
  id: PreviewModeId;
  tabLabel: string;
  icon: typeof BarChart3;
  pillBg: string;
  accentColor: string;
  headline: string;
  subline: string;
  href: string;
  hrefLabel: string;
  highlights: readonly string[];
  footerNote: string;
}

const PREVIEW_MODES: readonly HeroPreviewMode[] = [
  {
    id: "growth",
    tabLabel: "Growth & Ads",
    icon: BarChart3,
    pillBg: "bg-[#EBF3FC]",
    accentColor: "#7EAEE0",
    headline: "Qualified Enquiry Pipeline",
    subline: "Meta Ads · Google Search · Dedicated Landing Pages",
    href: "/services",
    hrefLabel: "Explore Digital Marketing",
    highlights: [
      "Conversion tracking & event attribution before scaling budget",
      "Landing pages built for Indian mobile & WhatsApp enquiry speed",
      "Client ad spend kept 100% separate from management fees",
    ],
    footerNote: "Channel Attribution Ready",
  },
  {
    id: "tech",
    tabLabel: "Web & Software",
    icon: Code2,
    pillBg: "bg-[#EAF6F1]",
    accentColor: "#7FB8A3",
    headline: "Fast, Custom Web Engineering",
    subline: "Business Websites · Client Portals · Connected Integrations",
    href: "/development",
    hrefLabel: "Explore Technology & Dev",
    highlights: [
      "Custom websites, client portals & internal operations tools",
      "Reliable custom architecture built around your business workflow",
      "Built for fast loading, search visibility, and long-term growth",
    ],
    footerNote: "Built for Reliability",
  },
  {
    id: "crm",
    tabLabel: "CRM & Ops",
    icon: BriefcaseBusiness,
    pillBg: "bg-[#F1EFFA]",
    accentColor: "#9E95CE",
    headline: "Lead-to-Billing Discipline",
    subline: "Enquiry Capture → Follow-up → Proposal → Invoice",
    href: "/business-management",
    hrefLabel: "Explore Business Solutions",
    highlights: [
      "Website enquiries flow straight into tracked pipeline stages",
      "Email, Phone & WhatsApp follow-up workflows built for teams",
      "Clear proposals, service scopes & ₹ payment tracking",
    ],
    footerNote: "Zero Missed Follow-Ups",
  },
] as const;

function PreviewDiagram({ mode }: { mode: PreviewModeId }) {
  if (mode === "growth") {
    return (
      <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#4B5563]">
          <span>Campaign Funnel Flow</span>
          <span className="rounded-full bg-[#EBF3FC] px-2 py-0.5 text-[#111827]">
            Tracked Intake
          </span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-2.5 font-medium text-[#111827]">
            Meta / Search
          </div>
          <div className="rounded-lg border border-[#BFD7ED] bg-[#EBF3FC]/70 px-2 py-2.5 font-medium text-[#111827]">
            Landing Page
          </div>
          <div className="rounded-lg border border-[#B8D8CC] bg-[#EAF6F1]/80 px-2 py-2.5 font-semibold text-[#111827]">
            CRM Lead
          </div>
        </div>
      </div>
    );
  }

  if (mode === "tech") {
    return (
      <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#4B5563]">
          <span>Digital System Flow</span>
          <span className="rounded-full bg-[#EAF6F1] px-2 py-0.5 text-[#111827]">
            Fast &amp; Reliable
          </span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-2.5 font-medium text-[#111827]">
            Website / Portal
          </div>
          <div className="rounded-lg border border-[#B8D8CC] bg-[#EAF6F1]/80 px-2 py-2.5 font-medium text-[#111827]">
            Connected Tools
          </div>
          <div className="rounded-lg border border-[#BFD7ED] bg-[#EBF3FC]/70 px-2 py-2.5 font-semibold text-[#111827]">
            Business Data
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
      <div className="flex items-center justify-between text-[11px] font-medium text-[#4B5563]">
        <span>Operational Flow</span>
        <span className="rounded-full bg-[#F1EFFA] px-2 py-0.5 text-[#111827]">
          Connected Team
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg border border-[#E5E7EB] bg-white px-2 py-2.5 font-medium text-[#111827]">
          Enquiry In
        </div>
        <div className="rounded-lg border border-[#B9B2D8] bg-[#F1EFFA]/80 px-2 py-2.5 font-medium text-[#111827]">
          Proposal Sent
        </div>
        <div className="rounded-lg border border-[#B8D8CC] bg-[#EAF6F1]/80 px-2 py-2.5 font-semibold text-[#111827]">
          Active Client
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive Hero showcase letting prospective customers preview YUGCREST's
 * marketing, engineering, and CRM capabilities live above the fold.
 */
export function HomeHeroInteractive() {
  const [activeId, setActiveId] = useState<PreviewModeId>("growth");
  const current =
    PREVIEW_MODES.find((item) => item.id === activeId) ?? PREVIEW_MODES[0];
  const ActiveIcon = current.icon;

  return (
    <div className="relative rounded-3xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 shadow-[0_20px_50px_-28px_rgba(17,24,39,0.18)] sm:p-6">
      {/* Subtle architectural dot backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-3xl opacity-45"
        style={{
          backgroundImage:
            "radial-gradient(#D1D5DB 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />

      <div className="relative space-y-4">
        {/* Interactive Mode Switcher */}
        <div
          role="tablist"
          aria-label="Preview YUGCREST capabilities"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E5E7EB] bg-white p-1.5"
        >
          {PREVIEW_MODES.map((mode) => {
            const Icon = mode.icon;
            const selected = mode.id === current.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveId(mode.id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all",
                  selected
                    ? `${mode.pillBg} text-[#111827] shadow-2xs`
                    : "text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#111827]"
                )}
              >
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate">{mode.tabLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Active Preview Window */}
        <div
          role="tabpanel"
          aria-label={current.headline}
          className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl text-[#111827]",
                  current.pillBg
                )}
              >
                <ActiveIcon className="size-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#111827]">
                  {current.headline}
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  {current.subline}
                </p>
              </div>
            </div>
            <span
              aria-hidden="true"
              className="mt-1 size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: current.accentColor }}
            />
          </div>

          <PreviewDiagram mode={current.id} />

          <ul className="space-y-2.5 pt-1">
            {current.highlights.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2.5 text-xs leading-relaxed text-[#374151] sm:text-[13px]"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#7FB8A3]" />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-between gap-3 border-t border-[#F3F4F6] pt-4 text-xs">
            <span className="font-medium text-[#6B7280]">
              {current.footerNote}
            </span>
            <Link
              href={current.href}
              className="group inline-flex items-center gap-1.5 font-semibold text-[#111827]"
            >
              <span>{current.hrefLabel}</span>
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
