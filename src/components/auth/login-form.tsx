"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, LockKeyhole, LogOut } from "lucide-react";
import { z } from "zod";
import { authClient } from "@/lib/auth/client";
import { emailSchema, nonEmptyString, parseInput } from "@/lib/validation";

const loginSchema = z.object({
  email: emailSchema,
  password: nonEmptyString("Password", 200),
});

function getSafeAdminRedirect(redirectTo: string | null): string {
  if (!redirectTo) return "/admin/dashboard";
  if (redirectTo.startsWith("/admin") && !redirectTo.startsWith("//")) {
    return redirectTo;
  }
  return "/admin/dashboard";
}

const INPUT_CLASS =
  "w-full rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] transition-colors focus-visible:border-[#7FB8A3] focus-visible:ring-3 focus-visible:ring-[#DDF2EA] focus-visible:outline-none";

interface LoginFormProps {
  forbiddenEmail?: string;
}

export function LoginForm({ forbiddenEmail }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSignOut() {
    setIsSubmitting(true);
    try {
      await authClient.signOut();
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = parseInput(loginSchema, { email, password });
    if (!parsed.success) {
      setErrorMessage(parsed.error);
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        setErrorMessage(error.message ?? "Invalid email or password.");
        return;
      }

      const target = getSafeAdminRedirect(searchParams.get("redirectTo"));
      router.replace(target);
      router.refresh();
    } catch {
      setErrorMessage("Unable to sign in right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (forbiddenEmail) {
    return (
      <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
        <div className="flex items-start gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#B91C1C]">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">Internal Access Required</p>
            <p className="text-xs leading-relaxed">
              The account <span className="font-mono">{forbiddenEmail}</span> is
              signed in, but it is not provisioned as an active YUGCREST staff
              user. Contact the Owner or Admin to grant access.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleSignOut}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-semibold text-[#111827] transition-colors hover:border-[#111827] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LogOut className="size-4" />
          <span>{isSubmitting ? "Signing out..." : "Sign Out"}</span>
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8"
    >
      <div className="space-y-1 border-b border-[#F3F4F6] pb-4">
        <div className="flex items-center gap-2 text-[#111827]">
          <span className="flex size-7 items-center justify-center rounded-lg bg-[#EAF6F1] text-[#4F9179]">
            <LockKeyhole className="size-3.5" />
          </span>
          <h1 className="text-xl font-bold tracking-tight">
            Internal Staff Sign In
          </h1>
        </div>
        <p className="text-sm text-[#4B5563]">
          Authorized YUGCREST team members only.
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-sm font-semibold text-[#111827]"
        >
          Work Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="name@yugcrest.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="password"
          className="block text-sm font-semibold text-[#111827]"
        >
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inline-flex min-h-[46px] w-full items-center justify-center rounded-lg border border-[#A5D1C1] bg-[#DDF2EA] px-5 py-2.5 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#CDEADF] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Signing in..." : "Sign In to Admin"}
      </button>
    </form>
  );
}
