"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ServiceFaq } from "@/lib/service-pages-data";
import { cn } from "@/lib/utils";

/**
 * Interactive FAQ accordion for service detail pages.
 */
export function ServiceFaqAccordion({ faqs }: { faqs: readonly ServiceFaq[] }) {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] bg-white">
      {faqs.map((faq, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={faq.question}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? -1 : idx)}
              className="flex w-full items-center justify-between gap-4 py-5 text-left transition-colors hover:text-[#111827]"
            >
              <span className="text-base font-semibold text-[#111827]">
                {faq.question}
              </span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-[#6B7280] transition-transform duration-200",
                  isOpen && "rotate-180 text-[#111827]"
                )}
              />
            </button>
            {isOpen ? (
              <p className="pb-5 pr-8 text-sm leading-relaxed text-[#4B5563]">
                {faq.answer}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
