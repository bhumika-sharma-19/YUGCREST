import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { SectionHeader } from "@/components/public/section-header";
import { YUGCREST_BRAND } from "@/lib/public-navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn about YUGCREST — how we bring digital marketing, CRM operations, and custom websites together for businesses across India.",
};

const OPERATING_STANDARDS = [
  {
    number: "01",
    badgeBg: "bg-[#EBF3FC]",
    title: "One Connected Source of Truth",
    description:
      "Customer enquiries, active scopes, team tasks, and billing stay connected so your staff never wastes hours matching scattered spreadsheets.",
  },
  {
    number: "02",
    badgeBg: "bg-[#F1EFFA]",
    title: "Honest, Transparent Reporting",
    description:
      "Your advertising budget stays 100% separate from our management fees, and every reported number comes straight from verified records.",
  },
  {
    number: "03",
    badgeBg: "bg-[#EAF6F1]",
    title: "Clear Scope & Commercial Trust",
    description:
      "Agreed deliverables, negotiated ₹ retainers, and milestone schedules are documented upfront—with zero surprise charges mid-project.",
  },
  {
    number: "04",
    badgeBg: "bg-[#F3F4F6]",
    title: "Simple, Practical Execution",
    description:
      "We prefer reliable websites, focused ad campaigns, and easy-to-follow workflows your whole team can use comfortably every day.",
  },
] as const;

const INDIA_INDUSTRIES = [
  {
    name: "Real Estate & Property",
    focus: "High-intent campaign funnels, site-visit capture, and sales follow-up tracking.",
  },
  {
    name: "Clinics & Healthcare",
    focus: "Local search visibility, treatment clarity, and Phone/WhatsApp booking flows.",
  },
  {
    name: "Retail & D2C Brands",
    focus: "Fast online storefronts, campaign attribution, and repeat-buyer retention.",
  },
  {
    name: "B2B & Service Firms",
    focus: "Multi-service retainers, proposal discipline, and milestone-based ₹ billing.",
  },
  {
    name: "Education & Institutes",
    focus: "Admission enquiry capture, counsellor routing, and seasonal campaign support.",
  },
  {
    name: "Consultants & Agencies",
    focus: "Authority websites, consultation booking, and organized team delivery.",
  },
] as const;

const PRACTICE_LINKS = [
  { label: "Digital Marketing", href: "/services" },
  { label: "Business Solutions", href: "/business-management" },
  { label: "Technology & Dev", href: "/development" },
] as const;

export default function AboutPage() {
  return (
    <>
      {/* 1. Editorial About Hero */}
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-10">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#EAF6F1] px-3.5 py-1 text-xs font-semibold text-[#111827]">
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full bg-[#7FB8A3]"
              />
              About {YUGCREST_BRAND.name} · {YUGCREST_BRAND.market}
            </span>

            <h1 className="mt-4 text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-[#111827] sm:text-4xl lg:text-[2.9rem]">
              One dedicated studio for your marketing, operations, and software.
            </h1>

            <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-[#4B5563] sm:text-lg">
              Growing businesses across India often lose momentum coordinating
              an ad agency, messy follow-up spreadsheets, and separate web
              freelancers. YUGCREST brings customer acquisition, CRM discipline,
              and custom web engineering under one accountable roof.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <Link
                href="/portfolio"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-6 py-3 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF]"
              >
                <span>Explore Portfolio</span>
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>

          <aside className="rounded-2xl border border-[#DCEAE3] bg-[#F2F9F6] p-6 sm:p-7 lg:col-span-5">
            <p className="text-xs font-semibold tracking-wider text-[#4B5563] uppercase">
              Studio Snapshot
            </p>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-[#111827]">
              Built for practical, measurable growth
            </h2>

            <dl className="mt-5 divide-y divide-[#CFE6DC] border-y border-[#CFE6DC] text-sm">
              <div className="py-3.5">
                <dt className="text-xs font-medium text-[#6B7280]">
                  Who We Serve
                </dt>
                <dd className="mt-1 font-semibold text-[#111827]">
                  Ambitious businesses &amp; founders across India
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-xs font-medium text-[#6B7280]">
                  How We Connect
                </dt>
                <dd className="mt-1 font-semibold text-[#111827]">
                  Email, Phone &amp; WhatsApp-ready team support
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-xs font-medium text-[#6B7280]">
                  Commercial Clarity
                </dt>
                <dd className="mt-1 font-semibold text-[#111827]">
                  Clear ₹ project scopes · Ad budgets kept separate
                </dd>
              </div>
            </dl>

            <p className="mt-4 flex items-center gap-2 text-xs font-medium text-[#374151]">
              <Check className="size-4 shrink-0 text-[#4F9179]" />
              <span>Engage one practice or combine all three together.</span>
            </p>
          </aside>
        </div>
      </section>

      {/* 2. Operating Standards */}
      <section className="border-b border-[#E5E7EB] bg-[#F9FAFB] py-12 lg:py-16">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <SectionHeader
            eyebrow="How We Work"
            title="Four standards behind every engagement"
            description="Whether we run your paid campaigns, structure your CRM, or launch a website, these commitments apply to every project."
          />

          <div className="mt-9 grid gap-6 md:grid-cols-2">
            {OPERATING_STANDARDS.map((item) => (
              <article
                key={item.number}
                className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-7"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-[#111827]",
                      item.badgeBg
                    )}
                  >
                    {item.number}
                  </span>
                  <h3 className="text-lg font-bold text-[#111827]">
                    {item.title}
                  </h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
                  {item.description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Industries & Practice Connections */}
      <section className="bg-white py-12 lg:py-16">
        <div className="mx-auto grid max-w-[1240px] gap-10 px-6 lg:grid-cols-12 lg:items-start lg:gap-12 lg:px-10">
          <div className="space-y-5 lg:col-span-5">
            <SectionHeader
              eyebrow="Sectors We Support"
              title="Shaped around how Indian teams actually sell"
              description="From high-touch consultations to multi-city sales desks, we structure funnels, CRMs, and websites around your real buyer journey."
            />

            <div className="flex flex-wrap gap-2 pt-1">
              {PRACTICE_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-xs font-semibold text-[#111827] transition-colors hover:border-[#111827] hover:bg-white"
                >
                  <span>{link.label}</span>
                  <ArrowRight className="size-3.5 text-[#7FB8A3]" />
                </Link>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
            {INDIA_INDUSTRIES.map((sector) => (
              <div
                key={sector.name}
                className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-5"
              >
                <p className="flex items-center gap-2 text-sm font-bold text-[#111827]">
                  <span
                    aria-hidden="true"
                    className="inline-block size-1.5 rounded-full bg-[#7FB8A3]"
                  />
                  <span>{sector.name}</span>
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">
                  {sector.focus}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
