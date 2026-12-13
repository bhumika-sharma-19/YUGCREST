import Link from "next/link";
import { BrandWordmark } from "@/components/public/brand-mark";
import {
  PUBLIC_COMPANY_LINKS,
  PUBLIC_PILLAR_LINKS,
  YUGCREST_BRAND,
} from "@/lib/public-navigation";

export function PublicFooter() {
  return (
    <footer className="border-t border-[#E5E7EB] bg-white">
      <div className="mx-auto max-w-[1240px] px-6 py-12 lg:px-10">
        <div className="grid gap-8 border-b border-[#E5E7EB] pb-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <BrandWordmark size={28} />
            <p className="max-w-[34ch] text-sm leading-relaxed text-[#4B5563]">
              {YUGCREST_BRAND.tagline}.
            </p>
            <p className="text-xs font-medium tracking-wider text-[#6B7280] uppercase">
              Serving Businesses Across {YUGCREST_BRAND.market}
            </p>
          </div>

          <div className="lg:col-span-3">
            <h2 className="text-xs font-semibold tracking-wider text-[#111827] uppercase">
              Services &amp; Solutions
            </h2>
            <ul className="mt-4 space-y-2.5">
              {PUBLIC_PILLAR_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-[#4B5563] transition-colors hover:text-[#111827]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h2 className="text-xs font-semibold tracking-wider text-[#111827] uppercase">
              Company
            </h2>
            <ul className="mt-4 space-y-2.5">
              {PUBLIC_COMPANY_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-[#4B5563] transition-colors hover:text-[#111827]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 lg:col-span-3">
            <h2 className="text-xs font-semibold tracking-wider text-[#111827] uppercase">
              Connect
            </h2>
            <p className="text-sm leading-relaxed text-[#4B5563]">
              Align performance marketing, CRM operations, and custom software under one accountable team.
            </p>
            <p className="text-xs text-[#6B7280]">
              Preferred contact options: Email · Phone · WhatsApp
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 pt-7 text-xs text-[#6B7280] md:flex-row md:items-center">
          <p>© 2026 {YUGCREST_BRAND.name}. All rights reserved.</p>
          <p>{YUGCREST_BRAND.motto}</p>
        </div>
      </div>
    </footer>
  );
}
