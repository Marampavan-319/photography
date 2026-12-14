"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, KeyRound, ShieldCheck } from "lucide-react";
import { AMBASSADOR_ACCOUNTS, AMBASSADOR_SESSION_KEY, authenticateAmbassador, createAmbassadorSession, getAmbassadorAccounts } from "@/lib/ambassador-demo";

export default function AmbassadorAuthPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState(AMBASSADOR_ACCOUNTS);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotError, setForgotError] = useState("");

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

  function handleForgotSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setForgotError("");

    const value = forgotEmail.trim();
    if (!value || !value.includes("@")) {
      setForgotError("Please enter a valid registered email address.");
      return;
    }

    setForgotSent(true);
  }

  return (
    <main className="min-h-screen w-full bg-[#F7F6F3] px-4 py-10">
      <div className="mx-auto max-w-2xl">
      <div className="mb-7 text-center">
        <h1 className="font-sans text-3xl md:text-4xl font-semibold text-[#34312E] mt-1">
          Welcome Back
        </h1>
        <p className="text-sm text-[#77736D] mt-2">
          Sign in to manage your referrals, promotional activity and commissions.
        </p>
      </div>

      <section className="bg-white rounded-xl border border-[#E6E2DC] shadow-sm p-6 sm:p-8">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-sans text-2xl font-semibold text-[#34312E]">
              Ambassador Sign In
            </h2>
            <p className="text-sm text-[#77736D] mt-1">
              Sign in to access your approved Ambassador workspace.
            </p>
          </div>

          {!showForgot ? (
            <>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {notice && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-[#EFEBE6]/35 border border-[#E6E2DC] text-[#34312E] text-xs font-semibold"
                >
                  {notice}
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-sans text-xs font-semibold text-[#34312E]">
                  Email Address
                </span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="rounded-md border border-[#E6E2DC] bg-[#F7F6F3] px-3.5 py-3 text-sm text-[#34312E] focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-sans text-xs font-semibold text-[#34312E]">
                  Password
                </span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="rounded-md border border-[#E6E2DC] bg-[#F7F6F3] px-3.5 py-3 text-sm text-[#34312E] focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>

              <div className="flex justify-end -mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgot(true);
                    setForgotSent(false);
                    setForgotError("");
                    setForgotEmail(email);
                  }}
                  className="text-xs font-sans font-semibold text-[#77736D] hover:text-[#34312E] underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                className="mt-1 py-3 px-6 rounded-full bg-[#8B8178] text-on-primary font-sans text-sm font-semibold hover:bg-[#756B63] transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </form>
            <div className="rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#77736D]">Approved Ambassador accounts</p>
              <p className="mt-1 text-xs text-[#77736D]">Only approved Ambassador accounts can sign in.</p>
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
                    className="rounded-lg border border-[#E6E2DC] bg-white px-3 py-3 text-left transition-colors hover:border-[#8B8178] hover:bg-[#EFEBE6]"
                  >
                    <span className="block text-xs font-semibold text-[#34312E]">{account.id}</span>
                    <span className="mt-1 block text-xs text-[#77736D]">{account.name}</span>
                    <span className="mt-1 block break-all text-[11px] text-[#77736D]">{account.email}</span>
                  </button>
                ))}
              </div>
            </div>
            </>
          ) : (
            <form
              onSubmit={handleForgotSubmit}
              className="flex flex-col gap-4 bg-[#EFEBE6]/35 p-4 rounded-xl border border-[#E6E2DC]"
            >
              <div className="flex items-center gap-2 text-[#34312E]">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <h3 className="font-sans text-lg font-semibold">
                  Reset Password
                </h3>
              </div>
              <p className="text-xs text-[#77736D]">
                Password recovery will be available after account services are connected.
              </p>

              {forgotError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-semibold"
                >
                  {forgotError}
                </div>
              )}

              {forgotSent ? (
                <div className="p-3 rounded-lg bg-white border border-[#E6E2DC] flex items-start gap-2 text-xs text-[#34312E] font-semibold">
                  <CheckCircle2
                    className="w-4 h-4 text-[#34312E] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Password recovery will be available after account services are connected.
                  </span>
                </div>
              ) : (
                <label className="flex flex-col gap-1">
                  <span className="font-sans text-xs font-semibold text-[#34312E]">
                    Registered Email
                  </span>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(event) => setForgotEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="rounded-md border border-[#E6E2DC] bg-white px-3.5 py-3 text-sm text-[#34312E]"
                  />
                </label>
              )}

              <div className="flex items-center gap-2">
                {!forgotSent && (
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#8B8178] text-on-primary font-sans text-xs font-semibold hover:bg-[#756B63] cursor-pointer"
                  >
                    Send Reset Link
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="px-4 py-2.5 rounded-full border border-[#E6E2DC] text-[#34312E] font-sans text-xs font-semibold hover:bg-white cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

        </div>

        <div className="mt-6 pt-4 border-t border-[#E6E2DC] flex items-center justify-center gap-2 text-xs text-[#77736D]">
          <ShieldCheck className="w-4 h-4 text-[#34312E] shrink-0" aria-hidden="true" />
          <span>Frontend-only account flow. Secure authentication and shared data persistence will be connected by the backend.</span>
        </div>
      </section>
      </div>
    </main>
  );
}
