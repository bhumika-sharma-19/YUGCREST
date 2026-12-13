import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  Check,
  Code2,
} from "lucide-react";
import { SectionHeader } from "@/components/public/section-header";
import { ServiceFaqAccordion } from "@/components/public/service-faq-accordion";
import type { ServicePageData } from "@/lib/service-pages-data";
import { cn } from "@/lib/utils";

interface ServicePageViewProps {
  data: ServicePageData;
}

const PILLAR_STYLES = {
  "/services": {
    icon: BarChart3,
    badgeBg: "bg-[#EBF3FC]",
  },
  "/business-management": {
    icon: BriefcaseBusiness,
    badgeBg: "bg-[#F1EFFA]",
  },
  "/development": {
    icon: Code2,
    badgeBg: "bg-[#EAF6F1]",
  },
} as const;

const SERVICE_SWITCHER = [
  {
    slug: "/services",
    label: "Digital Marketing",
    icon: BarChart3,
  },
  {
    slug: "/development",
    label: "Technology & Development",
    icon: Code2,
  },
] as const;

const CAPABILITY_BADGES = [
  "bg-[#EBF3FC]",
  "bg-[#F1EFFA]",
  "bg-[#EAF6F1]",
  "bg-[#F3F4F6]",
] as const;

export function ServicePageView({ data }: ServicePageViewProps) {
  const activeStyle =
    PILLAR_STYLES[data.slug as keyof typeof PILLAR_STYLES] ??
    PILLAR_STYLES["/services"];
  const ActiveIcon = activeStyle.icon;
  const showServiceSwitcher = SERVICE_SWITCHER.some(
    (item) => item.slug === data.slug
  );

  return (
    <>
      {showServiceSwitcher ? (
        <div className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
          <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-2 px-6 py-3 lg:px-10">
            <span className="mr-2 text-xs font-medium text-[#6B7280]">
              Services:
            </span>
            {SERVICE_SWITCHER.map((item) => {
              const isActive = item.slug === data.slug;
              const Icon = item.icon;
              return (
                <Link
                  key={item.slug}
                  href={item.slug}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    isActive
                      ? "border-[#111827] bg-white text-[#111827] shadow-2xs"
                      : "border-transparent text-[#4B5563] hover:border-[#E5E7EB] hover:bg-white hover:text-[#111827]"
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 1. Focused Service Intro */}
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <div className="max-w-3xl">
            <span
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold text-[#111827]",
                activeStyle.badgeBg
              )}
            >
              <ActiveIcon className="size-3.5" />
              <span>{data.pillarLabel}</span>
            </span>

            <h1 className="mt-4 text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-[#111827] sm:text-4xl lg:text-[2.9rem]">
              {data.title}
            </h1>

            <p className="mt-4 text-base leading-relaxed text-[#4B5563] sm:text-lg">
              {data.intro}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                href="/portfolio"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-6 py-3 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF]"
              >
                <span>View Portfolio</span>
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Core Functionality & Capabilities */}
      <section className="border-b border-[#E5E7EB] bg-[#F9FAFB] py-12 lg:py-16">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <SectionHeader
            eyebrow="What We Deliver"
            title={`Core ${data.pillarLabel} capabilities`}
            description="Practical execution focused on what directly drives results for your business."
          />

          <div className="mt-9 grid gap-6 md:grid-cols-2">
            {data.capabilities.map((cap, idx) => (
              <article
                key={cap.title}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-7"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-[#111827]",
                      CAPABILITY_BADGES[idx % CAPABILITY_BADGES.length]
                    )}
                  >
                    0{idx + 1}
                  </span>
                  <h2 className="text-lg font-bold text-[#111827]">
                    {cap.title}
                  </h2>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
                  {cap.summary}
                </p>
                <ul className="mt-4 space-y-2 border-t border-[#F3F4F6] pt-4">
                  {cap.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm text-[#374151]"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-[#7FB8A3]" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Deliverables Summary */}
      <section className="border-b border-[#E5E7EB] bg-white py-12 lg:py-16">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <SectionHeader
            eyebrow="Scope & Outputs"
            title="Included deliverables"
            description="Clear outputs structured for one-time projects or monthly retainers."
          />

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {data.deliverables.map((group) => (
              <div
                key={group.group}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-6 sm:p-7"
              >
                <h3 className="text-base font-bold text-[#111827]">
                  {group.group}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {group.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm text-[#374151]"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-[#7FB8A3]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Interactive FAQs */}
      <section className="bg-[#F9FAFB] py-12 lg:py-16">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-6 lg:grid-cols-12 lg:items-start lg:gap-14 lg:px-10">
          <div className="lg:col-span-5">
            <SectionHeader
              eyebrow="FAQs"
              title="Common questions"
              description="Straight answers on pricing clarity, scope, and how our team works with yours."
            />
          </div>
          <div className="lg:col-span-7">
            <ServiceFaqAccordion faqs={data.faqs} />
          </div>
        </div>
      </section>
    </>
  );
}
