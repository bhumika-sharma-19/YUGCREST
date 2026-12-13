import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PortfolioShowcase } from "@/components/public/portfolio-showcase";

export const metadata: Metadata = {
  title: "Portfolio",
  description:
    "Explore YUGCREST growth funnels, connected business websites, and CRM operations systems designed for businesses across India.",
};

export default function PortfolioPage() {
  return (
    <>
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#EAF6F1] px-3.5 py-1 text-xs font-semibold text-[#111827]">
              <span
                aria-hidden="true"
                className="inline-block size-1.5 rounded-full bg-[#7FB8A3]"
              />
              Selected Work &amp; Blueprints · India
            </span>

            <h1 className="mt-4 text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-[#111827] sm:text-4xl lg:text-[2.9rem]">
              Systems Built to Bring Leads &amp; Keep Teams Organized
            </h1>

            <p className="mt-4 text-base leading-relaxed text-[#4B5563] sm:text-lg">
              Explore our connected agency platform alongside ready-to-launch
              acquisition, CRM, and website blueprints designed for Indian
              businesses—honestly labelled with zero inflated numbers.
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
          </div>
        </div>
      </section>

      <section className="bg-[#F9FAFB] py-12 lg:py-16">
        <div className="mx-auto max-w-[1240px] px-6 lg:px-10">
          <PortfolioShowcase />
        </div>
      </section>
    </>
  );
}
