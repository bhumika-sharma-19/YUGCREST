import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  FileText,
  Layers,
  MapPin,
  MessageSquare,
  PhoneCall,
  Search,
} from "lucide-react";
import {
  PORTFOLIO_ENTRIES,
  type PortfolioEntry,
} from "@/lib/portfolio-data";
import { cn } from "@/lib/utils";

const SERVICE_PAGE_LINKS: Record<string, { label: string; href: string }> = {
  "digital-marketing": {
    label: "See Digital Marketing",
    href: "/services",
  },
  "technology-development": {
    label: "See Technology & Dev",
    href: "/development",
  },
  "business-management": {
    label: "See Business Solutions",
    href: "/business-management",
  },
};

const CARD_THEMES: Record<
  string,
  {
    headerBg: string;
    headerBorder: string;
    categoryPill: string;
  }
> = {
  "realty-meta-crm-funnel-blueprint": {
    headerBg: "bg-[#F2F7FD]",
    headerBorder: "border-[#DCE9F8]",
    categoryPill: "bg-white/90 border-[#BFD7ED] text-[#111827]",
  },
  "yugcrest-connected-platform": {
    headerBg: "bg-[#F1F9F5]",
    headerBorder: "border-[#D4EAE1]",
    categoryPill: "bg-white/90 border-[#A5D1C1] text-[#111827]",
  },
  "multi-service-retainer-ops-blueprint": {
    headerBg: "bg-[#F6F4FC]",
    headerBorder: "border-[#E1DCF2]",
    categoryPill: "bg-white/90 border-[#D3CEE9] text-[#111827]",
  },
  "clinic-seo-booking-blueprint": {
    headerBg: "bg-[#F2F7FD]",
    headerBorder: "border-[#DCE9F8]",
    categoryPill: "bg-white/90 border-[#BFD7ED] text-[#111827]",
  },
};

function CardVisualHeader({ entry }: { entry: PortfolioEntry }) {
  if (entry.slug === "realty-meta-crm-funnel-blueprint") {
    return (
      <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-[#DCE9F8] bg-white px-4 py-3.5 shadow-[0_6px_18px_-12px_rgba(17,24,39,0.12)]">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#EBF3FC] px-2.5 py-1 text-xs font-semibold text-[#111827]">
          <Building2 className="size-3.5 text-[#5D94CC]" />
          Property Ad
        </span>
        <ArrowRight className="size-3.5 text-[#9CA3AF]" />
        <span className="rounded-md bg-[#F9FAFB] px-2.5 py-1 text-xs font-medium text-[#374151]">
          Focused Page · ₹85L+
        </span>
        <ArrowRight className="size-3.5 text-[#9CA3AF]" />
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#DDF2EA] px-2.5 py-1 text-xs font-semibold text-[#111827]">
          <MessageSquare className="size-3 text-[#4F9179]" />
          Site Visit Booked
        </span>
      </div>
    );
  }

  if (entry.slug === "yugcrest-connected-platform") {
    return (
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4EAE1] bg-white px-4 py-3.5 shadow-[0_6px_18px_-12px_rgba(17,24,39,0.12)]">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#EAF6F1] text-[#111827]">
            <Layers className="size-4 text-[#4F9179]" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#111827]">
              Website Enquiry → Team Portal
            </p>
            <p className="text-[11px] text-[#6B7280]">
              Sales · Delivery · Accounts synced cleanly
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#DDF2EA] px-2.5 py-1 text-[11px] font-semibold text-[#111827]">
          One Timeline
        </span>
      </div>
    );
  }

  if (entry.slug === "multi-service-retainer-ops-blueprint") {
    return (
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E1DCF2] bg-white px-4 py-3.5 shadow-[0_6px_18px_-12px_rgba(17,24,39,0.12)]">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-[#F1EFFA] text-[#111827]">
            <FileText className="size-4 text-[#7D73B5]" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#111827]">
              Meta Ads · Local SEO · Web Care
            </p>
            <p className="text-[11px] text-[#6B7280]">
              Clear ₹ retainers &amp; partial payments
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#F1EFFA] px-2.5 py-1 text-[11px] font-semibold text-[#111827]">
          Zero Spreadsheets
        </span>
      </div>
    );
  }

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE9F8] bg-white px-4 py-3.5 shadow-[0_6px_18px_-12px_rgba(17,24,39,0.12)]">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 items-center justify-center rounded-lg bg-[#EBF3FC] text-[#111827]">
          <Search className="size-4 text-[#5D94CC]" />
        </span>
        <div>
          <p className="inline-flex items-center gap-1 text-xs font-bold text-[#111827]">
            <span>Local Clinic Search</span>
            <MapPin className="size-3 text-[#6B7280]" />
          </p>
          <p className="text-[11px] text-[#6B7280]">
            Treatment info → Confirmed callback
          </p>
        </div>
      </div>
      <span className="inline-flex items-center gap-1 rounded-full bg-[#DDF2EA] px-2.5 py-1 text-[11px] font-semibold text-[#111827]">
        <PhoneCall className="size-3 text-[#4F9179]" />
        Call / WhatsApp
      </span>
    </div>
  );
}

export function PortfolioShowcase() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {PORTFOLIO_ENTRIES.map((entry) => {
        const theme =
          CARD_THEMES[entry.slug] ??
          CARD_THEMES["realty-meta-crm-funnel-blueprint"];
        const serviceLink = SERVICE_PAGE_LINKS[entry.serviceKey];

        return (
          <article
            key={entry.slug}
            className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white transition-all duration-200 hover:border-[#C5CDD6] hover:shadow-[0_12px_30px_-14px_rgba(17,24,39,0.08)]"
          >
            <div>
              {/* Soft Pastel Showcase Header */}
              <div
                className={cn(
                  "border-b px-6 py-5 sm:px-7",
                  theme.headerBg,
                  theme.headerBorder
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "rounded-full border px-3 py-0.5 text-xs font-semibold",
                      theme.categoryPill
                    )}
                  >
                    {entry.category}
                  </span>
                  <span className="text-xs font-semibold text-[#6B7280]">
                    {entry.status}
                  </span>
                </div>

                <CardVisualHeader entry={entry} />
              </div>

              {/* Clean Story & Key Functionality */}
              <div className="p-6 sm:p-7">
                <p className="text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
                  {entry.index} · {entry.industry}
                </p>

                <h2 className="mt-2 text-xl font-bold tracking-[-0.015em] text-[#111827]">
                  {entry.name}
                </h2>

                <p className="mt-2.5 text-sm leading-relaxed text-[#4B5563]">
                  {entry.description}
                </p>

                <ul className="mt-5 space-y-2 border-t border-[#F3F4F6] pt-4">
                  {entry.highlights.map((item) => (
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
            </div>

            {/* Grounded Action Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-[#F3F4F6] bg-[#FCFCFD] px-6 py-4 sm:px-7">
              {serviceLink ? (
                <Link
                  href={serviceLink.href}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111827] transition-colors hover:text-[#4B5563]"
                >
                  <span>{serviceLink.label}</span>
                  <ArrowRight className="size-4 text-[#7FB8A3] transition-transform group-hover:translate-x-0.5" />
                </Link>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
