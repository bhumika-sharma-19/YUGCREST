"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { BrandWordmark } from "@/components/public/brand-mark";
import {
  PUBLIC_NAV_ITEMS,
  PUBLIC_PRIMARY_CTA,
  type PublicNavItem,
} from "@/lib/public-navigation";
import { cn } from "@/lib/utils";

function isActiveRoute(pathname: string, item: PublicNavItem): boolean {
  if (item.href === "/") {
    return pathname === "/";
  }
  if (item.activeMatchPrefixes) {
    return item.activeMatchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function PublicHeader() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-[76px] max-w-[1240px] items-center justify-between gap-6 px-6 lg:px-10">
        <BrandWordmark onClick={() => setMobileMenuOpen(false)} />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 lg:flex"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const active = isActiveRoute(pathname, item);
            if (item.children) {
              return (
                <div key={item.href} className="group relative py-2">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative inline-flex items-center gap-1 py-1 text-sm font-medium transition-colors",
                      active
                        ? "text-[#111827]"
                        : "text-[#4B5563] hover:text-[#111827]"
                    )}
                  >
                    <span>{item.label}</span>
                    <ChevronDown className="size-3.5 text-[#6B7280] transition-transform duration-200 group-hover:rotate-180 group-focus-within:rotate-180" />
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#7FB8A3]"
                      />
                    ) : null}
                  </Link>

                  <div className="pointer-events-none invisible absolute top-full left-0 z-50 w-72 pt-2 opacity-0 transition-all duration-150 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100">
                    <div className="border border-[#E5E7EB] bg-white p-2 shadow-sm">
                      {item.children.map((child) => (
                        <Link
                          key={child.href}
                          href={child.href}
                          className="block px-3 py-2.5 transition-colors hover:bg-[#F9FAFB]"
                        >
                          <span className="block text-sm font-medium text-[#111827]">
                            {child.label}
                          </span>
                          <span className="mt-0.5 block text-xs text-[#6B7280]">
                            {child.description}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative py-1 text-sm font-medium transition-colors",
                  active
                    ? "text-[#111827]"
                    : "text-[#4B5563] hover:text-[#111827]"
                )}
              >
                {item.label}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#7FB8A3]"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center lg:flex">
          <Link
            href={PUBLIC_PRIMARY_CTA.href}
            className="inline-flex items-center gap-2 rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-4 py-2 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF]"
          >
            <span>{PUBLIC_PRIMARY_CTA.label}</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-[4px] border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold tracking-wider text-[#111827] uppercase transition-colors hover:border-[#111827] lg:hidden"
          aria-expanded={mobileMenuOpen}
          aria-controls="public-mobile-nav"
          aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          {mobileMenuOpen ? (
            <>
              <X className="size-4" />
              <span>Close</span>
            </>
          ) : (
            <>
              <Menu className="size-4" />
              <span>Menu</span>
            </>
          )}
        </button>
      </div>

      {mobileMenuOpen ? (
        <div
          id="public-mobile-nav"
          className="border-t border-[#E5E7EB] bg-white lg:hidden"
        >
          <nav
            aria-label="Mobile navigation"
            className="mx-auto flex max-w-[1240px] flex-col px-6 py-4"
          >
            {PUBLIC_NAV_ITEMS.map((item) => {
              const active = isActiveRoute(pathname, item);
              return (
                <div key={item.href} className="border-b border-[#E5E7EB]">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center justify-between py-3.5 text-[15px] font-medium transition-colors",
                      active ? "text-[#111827]" : "text-[#4B5563]"
                    )}
                  >
                    <span>{item.label}</span>
                    <ArrowRight
                      className={cn(
                        "size-4",
                        active ? "text-[#111827]" : "text-[#9CA3AF]"
                      )}
                    />
                  </Link>
                  {item.children ? (
                    <div className="mb-3 ml-3 space-y-1 border-l-2 border-[#B8D8CC] pl-3">
                      {item.children.map((child) => (
                        <Link
                          key={child.href}
                          href={child.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className="block py-1.5 text-xs font-medium text-[#4B5563] hover:text-[#111827]"
                        >
                          {child.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            <div className="pt-5 pb-2">
              <Link
                href={PUBLIC_PRIMARY_CTA.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-5 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF]"
              >
                <span>{PUBLIC_PRIMARY_CTA.label}</span>
                <ArrowRight className="size-4" />
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
