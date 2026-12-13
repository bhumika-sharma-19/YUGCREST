import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export const metadata: Metadata = {
  title: "Access Denied",
  robots: { index: false, follow: false },
};

export default function AdminForbiddenPage() {
  return (
    <div className="public-editorial flex min-h-screen flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12 text-[#111827]">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
          <ShieldAlert className="size-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold tracking-tight text-[#111827]">
            Access Restricted
          </h1>
          <p className="text-sm leading-relaxed text-[#4B5563]">
            Your assigned role does not include permission to open this module.
            Contact your YUGCREST Owner or Admin if you need access.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/admin/dashboard"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-4 py-2 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF]"
          >
            Go to Dashboard
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#D1D5DB] bg-white px-4 py-2 text-xs font-semibold text-[#111827] transition-colors hover:border-[#111827]"
          >
            Switch Account
          </Link>
        </div>
      </div>
    </div>
  );
}
