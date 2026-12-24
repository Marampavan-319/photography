"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { backendSignIn } from "@/lib/backend-v2";

export default function AmbassadorAuthPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const [showForgot, setShowForgot] = useState(false);


  useEffect(() => {
    const resetCredentials = () => { setEmail("");setPassword(""); };
    // Reset both React state and browser-restored DOM values.
    const clearRestoredForm = () => {
      resetCredentials();
      const form = document.querySelector<HTMLFormElement>('form[data-portal-login]');
      form?.reset();
      form?.querySelectorAll<HTMLInputElement>('input[autocomplete="username"], input[type="password"]').forEach(input => { input.value = ""; });
    };
    const restorePage = (event: PageTransitionEvent) => { if (event.persisted) clearRestoredForm(); };
    clearRestoredForm();
    const onSessionEnded = (event: Event) => { if ((event as CustomEvent).detail?.reason !== "login") clearRestoredForm(); };
    window.addEventListener("mp-session-ended", onSessionEnded);
    window.addEventListener("pageshow", restorePage);
    return () => {
      window.removeEventListener("mp-session-ended", onSessionEnded);
      window.removeEventListener("pageshow", restorePage);
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setIsSubmitting(true);
    setNotice("");
    try {
      await backendSignIn(email, password, "ambassador");
      router.replace("/ambassador/dashboard");
    } catch (e) {
      setNotice((e as Error).message);
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen w-full bg-[#FFFFFF] px-4 py-10">
      <div className="mx-auto max-w-2xl">
      <div className="mb-7 text-center">
        <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-[#18181B] text-sm font-bold text-white">MP</span>
        <h1 className="font-sans text-3xl md:text-4xl font-semibold text-[#111827] mt-1">
          Welcome Back
        </h1>
        <p className="text-sm text-[#6B7280] mt-2">
          Sign in to manage your referrals, promotional activity and commissions.
        </p>
      </div>

      <section className="bg-white rounded-xl border border-[#E5E7EB] p-6 sm:p-8">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-sans text-2xl font-semibold text-[#111827]">
              Ambassador Sign In
            </h2>
            <p className="text-sm text-[#6B7280] mt-1">
              Sign in with your registered email address or assigned username.
            </p>
          </div>

          {!showForgot ? (
            <>
            <form data-portal-login autoComplete="off" onSubmit={handleSubmit} className="flex flex-col gap-4">
              {notice && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-[#FFF4F0] border border-[#FF5C35]/30 text-[#FF5C35] text-xs font-semibold"
                >
                  {notice}
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-sans text-xs font-semibold text-[#111827]">
                  Email Address or Username
                </span>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com or username"
                  className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-3 text-sm text-[#111827] focus:border-[#FF5C35] focus:outline-none focus:ring-1 focus:ring-[#FF5C35]"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-sans text-xs font-semibold text-[#111827]">
                  Password
                </span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-3 text-sm text-[#111827] focus:border-[#FF5C35] focus:outline-none focus:ring-1 focus:ring-[#FF5C35]"
                />
              </label>

              <div className="flex justify-end -mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgot(true);
                  }}
                  className="text-xs font-sans font-semibold text-[#6B7280] hover:text-[#111827] underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="disabled:opacity-70 disabled:cursor-not-allowed mt-1 py-3 px-6 rounded-full bg-[#FF5C35] text-white font-sans text-sm font-semibold hover:bg-[#e84e29] transition-colors cursor-pointer"
              >
                {isSubmitting ? "Signing In..." : "Sign In"}
              </button>
            </form>

            </>
          ) : (
            <div className="flex flex-col gap-4 bg-[#F8F9FA] p-4 rounded-xl border border-[#E5E7EB]">
              <div className="flex items-center gap-2 text-[#111827]">
                <KeyRound className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                <h3 className="font-sans text-lg font-semibold">
                  Password Reset Unavailable
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[#6B7280]">
                Password recovery is not connected in this frontend preview. No reset email has been sent. Account recovery will be enabled when the account service is connected.
              </p>
              <button
                type="button"
                onClick={() => setShowForgot(false)}
                className="self-start px-4 py-2.5 rounded-full border border-[#E5E7EB] bg-white text-[#111827] font-sans text-xs font-semibold hover:bg-[#FFF4F0] hover:border-[#FF5C35] cursor-pointer"
              >
                Back to Sign In
              </button>
            </div>
          )}

        </div>

        <div className="mt-6 pt-4 border-t border-[#E5E7EB] flex items-center justify-center gap-2 text-xs text-[#6B7280]">
          <ShieldCheck className="w-4 h-4 text-[#1E9E63] shrink-0" aria-hidden="true" />
          <span>Frontend-only account flow. Secure authentication and shared data persistence will be connected by the backend.</span>
        </div>
      </section>
      </div>
    </main>
  );
}
