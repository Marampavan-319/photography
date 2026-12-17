"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldCheck } from "lucide-react";
import { AMBASSADOR_ACCOUNTS, AMBASSADOR_SESSION_KEY, authenticateAmbassador, createAmbassadorSession, getAmbassadorAccounts } from "@/lib/ambassador-demo";

export default function AmbassadorAuthPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState(AMBASSADOR_ACCOUNTS);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [showForgot, setShowForgot] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setAccounts(getAmbassadorAccounts());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    // Credentials are checked against approved Ambassador records.
    const account = authenticateAmbassador(email, password);
    if (!account) {
      setNotice("Invalid email address or password.");
      return;
    }

    window.localStorage.setItem(
      AMBASSADOR_SESSION_KEY,
      JSON.stringify(createAmbassadorSession(account))
    );
    router.push("/ambassador/dashboard");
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
              Sign in to access your approved Ambassador workspace.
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
                  Email Address
                </span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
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
                className="mt-1 py-3 px-6 rounded-full bg-[#FF5C35] text-white font-sans text-sm font-semibold hover:bg-[#e84e29] transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </form>
            {process.env.NODE_ENV !== "production" && (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Development demo accounts</p>
              <p className="mt-1 text-xs text-[#6B7280]">Only approved Ambassador accounts can sign in.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {accounts.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(account.password);
                      setNotice("");
                    }}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-3 text-left transition-colors hover:border-[#FF5C35] hover:bg-[#FFF4F0]"
                  >
                    <span className="block text-xs font-semibold text-[#111827]">{account.id}</span>
                    <span className="mt-1 block text-xs text-[#6B7280]">{account.name}</span>
                    <span className="mt-1 block break-all text-[11px] text-[#6B7280]">{account.email}</span>
                  </button>
                ))}
              </div>
            </div>
            )}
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
