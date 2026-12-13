import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { BrandWordmark } from "@/components/public/brand-mark";
import { getInternalAuthState } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Internal Login",
  description: "Authorized internal login for YUGCREST team members.",
  robots: { index: false, follow: false },
};

async function LoginContent() {
  await connection();
  const authState = await getInternalAuthState();

  if (authState.status === "authenticated") {
    redirect("/admin/dashboard");
  }

  return (
    <LoginForm
      forbiddenEmail={
        authState.status === "forbidden" ? authState.authEmail : undefined
      }
    />
  );
}

export default function LoginPage() {
  return (
    <div className="public-editorial flex min-h-screen flex-col items-center justify-center bg-[#F9FAFB] px-4 py-12 text-[#111827]">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <BrandWordmark href="/login" size={32} />
          <span className="inline-flex items-center gap-2 rounded-full border border-[#B8D8CC] bg-[#EAF6F1] px-3 py-0.5 text-[11px] font-semibold tracking-wider text-[#111827] uppercase">
            <span
              aria-hidden="true"
              className="inline-block size-1.5 rounded-full bg-[#7FB8A3]"
            />
            Internal Agency Portal
          </span>
        </div>

        <Suspense
          fallback={
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280]">
              Checking session...
            </div>
          }
        >
          <LoginContent />
        </Suspense>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B5563] transition-colors hover:text-[#111827]"
          >
            <ArrowLeft className="size-3.5 text-[#7FB8A3]" />
            <span>Back to YUGCREST Public Website</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
