"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { AMBASSADOR_SESSION_KEY } from "@/lib/ambassador-demo";
import {
  loginAmbassadorWithApi,
  mapServerAmbassadorToUiSession,
  requestAmbassadorPasswordReset,
} from "@/lib/ambassadorApi";
import { formatAuthApiError } from "@/lib/customerAuth";

export default function AmbassadorAuthPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [resetError, setResetError] = useState("");
  const [isSendingReset, setIsSendingReset] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setIsSubmitting(true);

    try {
      const { profile } = await loginAmbassadorWithApi(email, password);
      window.localStorage.setItem(
        AMBASSADOR_SESSION_KEY,
        JSON.stringify(mapServerAmbassadorToUiSession(profile))
      );
      router.push("/ambassador/dashboard");
    } catch (err) {
      setNotice(
        formatAuthApiError(
          err,
          "Invalid email address or password, or account is not an active Ambassador."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleForgotSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResetError("");
    setResetMessage("");
    setIsSendingReset(true);
    try {
      await requestAmbassadorPasswordReset(resetEmail);
      setResetMessage("If an account matches this email, password reset instructions have been sent.");
    } catch (err) {
      setResetError(
        formatAuthApiError(err, "Unable to send password reset email right now.")
      );
    } finally {
      setIsSendingReset(false);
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
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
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
                  autoComplete="current-password"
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
                className="mt-1 py-3 px-6 rounded-full bg-[#FF5C35] text-white font-sans text-sm font-semibold hover:bg-[#e84e29] transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? "Signing In..." : "Sign In"}
              </button>
            </form>

            </>
          ) : (
            <form onSubmit={handleForgotSubmit} className="flex flex-col gap-4 bg-[#F8F9FA] p-4 rounded-xl border border-[#E5E7EB]">
              <div className="flex items-center gap-2 text-[#111827]">
                <KeyRound className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                <h3 className="font-sans text-lg font-semibold">
                  Reset Ambassador Password
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[#6B7280]">
                Enter your registered Ambassador email address to receive password recovery instructions.
              </p>
              {resetError && (
                <p role="alert" className="text-xs font-semibold text-[#FF5C35]">{resetError}</p>
              )}
              {resetMessage && (
                <p role="status" className="text-xs font-semibold text-[#1E9E63]">{resetMessage}</p>
              )}
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="you@example.com"
                className="rounded-md border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#FF5C35] focus:outline-none focus:ring-1 focus:ring-[#FF5C35]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={isSendingReset}
                  className="px-5 py-2.5 rounded-full bg-[#FF5C35] text-white font-sans text-xs font-semibold hover:bg-[#e84e29] cursor-pointer disabled:opacity-60"
                >
                  {isSendingReset ? "Sending..." : "Send Reset Link"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgot(false);
                    setResetError("");
                    setResetMessage("");
                  }}
                  className="px-4 py-2.5 rounded-full border border-[#E5E7EB] bg-white text-[#111827] font-sans text-xs font-semibold hover:bg-[#FFF4F0] hover:border-[#FF5C35] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

        </div>

        <div className="mt-6 pt-4 border-t border-[#E5E7EB] flex items-center justify-center gap-2 text-xs text-[#6B7280]">
          <ShieldCheck className="w-4 h-4 text-[#1E9E63] shrink-0" aria-hidden="true" />
          <span>Secured by Mindful Photography Ambassador Authentication.</span>
        </div>
      </section>
      </div>
    </main>
  );
}
