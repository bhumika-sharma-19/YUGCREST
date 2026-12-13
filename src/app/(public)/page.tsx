import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { HomeGoalSelector } from "@/components/public/home-goal-selector";
import { HomeHeroInteractive } from "@/components/public/home-hero-interactive";
import { SectionHeader } from "@/components/public/section-header";
import { YUGCREST_BRAND } from "@/lib/public-navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "YUGCREST | Digital Growth, Business Management & Technology Solutions",
  description:
    "YUGCREST helps Indian businesses grow with digital marketing, business management solutions, and custom technology development.",
};

const ENGAGEMENT_STEPS = [
  {
    step: "1",
    title: "Understand",
    badgeClass: "bg-[#EBF3FC]",
    detail:
      "We learn about your business goals, current marketing channels, and daily workflow bottlenecks.",
  },
  {
    step: "2",
    title: "Plan",
    badgeClass: "bg-[#F1EFFA]",
    detail:
      "You get a straightforward scope, timeline, and budget plan with zero hidden terms.",
  },
  {
    step: "3",
    title: "Build & Launch",
    badgeClass: "bg-[#EAF6F1]",
    detail:
      "We launch campaigns, organize your CRM pipeline, and build fast, dependable software.",
  },
  {
    step: "4",
    title: "Support & Grow",
    badgeClass: "bg-[#F3F4F6]",
    detail:
      "We track real enquiries, refine what converts, and support your team as you scale.",
  },
] as const;

export default function HomePage() {
  return (
    <>
      {/* 1. Hero — Outcome-Focused Positioning + Live Interactive Preview */}
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-10 px-6 lg:grid-cols-12 lg:gap-12 lg:px-10">
          <div className="lg:col-span-6">
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#4B5563] uppercase">
              <span
                aria-hidden="true"
                className="inline-block size-2 rounded-full bg-[#7FB8A3]"
              />
              Digital Growth &amp; Technology Studio · {YUGCREST_BRAND.market}
            </p>

            <h1 className="mt-4 text-4xl leading-[1.09] font-bold tracking-[-0.03em] text-[#111827] sm:text-5xl">
              Marketing that brings real leads. Technology that turns them into
              customers.
            </h1>

            <p className="mt-5 max-w-[54ch] text-base leading-relaxed text-[#4B5563] sm:text-lg">
              YUGCREST helps growing businesses across India run performance
              marketing, organize CRM and WhatsApp-ready follow-ups, and launch
              fast custom websites and software—without juggling three separate
              vendors.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                href="/services"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-6 py-3 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF]"
              >
                <span>Explore Services</span>
                <ArrowRight className="size-4" />
              </Link>
            </div>

            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 border-t border-[#F3F4F6] pt-5 text-xs font-medium text-[#4B5563]">
              {[
                "Email, Phone & WhatsApp follow-up",
                "Clear ₹ project & retainer scopes",
                "Ad spend kept separate from fees",
              ].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check className="size-3.5 text-[#7FB8A3]" />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <HomeHeroInteractive />
          </div>
        </div>
      </section>

      {/* 2. Interactive Customer Goal Matcher (Direct Gateway to Services) */}
      <section className="border-b border-[#E5E7EB] bg-[#F9FAFB] py-12 lg:py-16">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <div className="mb-9">
            <SectionHeader
              eyebrow="Find Your Starting Point"
              title="What are you looking to solve first?"
              description="Choose your immediate priority below to see how YUGCREST structures the right solution for your team."
            />
          </div>

          <HomeGoalSelector />
        </div>
      </section>

      {/* 3. About YUGCREST & Simple Working Process */}
      <section className="bg-white py-12 lg:py-16">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-6 lg:grid-cols-12 lg:items-start lg:gap-14 lg:px-10">
          <div className="space-y-4 lg:col-span-5">
            <SectionHeader
              eyebrow="Why YUGCREST"
              title="One team instead of fragmented freelancers"
              description="Growing businesses in India often lose momentum coordinating an ad agency, separate CRM spreadsheets, and a web developer. We keep your acquisition, follow-up, and engineering moving together."
            />
            <div className="flex flex-wrap gap-6 pt-2">
              <Link
                href="/about"
                className="group inline-flex items-center gap-2 text-sm font-semibold text-[#111827]"
              >
                <span>About YUGCREST</span>
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/portfolio"
                className="group inline-flex items-center gap-2 text-sm font-semibold text-[#4B5563] hover:text-[#111827]"
              >
                <span>View Portfolio</span>
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] lg:col-span-7">
            {ENGAGEMENT_STEPS.map((item) => (
              <div key={item.step} className="flex items-start gap-4 py-5">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-[#111827]",
                    item.badgeClass
                  )}
                >
                  {item.step}
                </span>
                <div>
                  <h3 className="text-base font-semibold text-[#111827]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#4B5563]">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
