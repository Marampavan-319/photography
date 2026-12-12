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

    // Frontend-only demo authentication. Each approved demo account has
    // its own identity and isolated workspace until backend auth is added.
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
    <main className="flex-1 w-full px-4 pt-2 pb-12 border-b-4 border-tertiary border-gold-frame">
      <div className="max-w-2xl mx-auto">
      <div className="mb-7 text-center">
        <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
          Welcome Back
        </h1>
        <p className="text-sm text-on-surface-variant mt-2">
          Sign in to manage your referrals, promotional activity and commissions.
        </p>
      </div>

      <section className="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm p-6 sm:p-8">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="font-headline text-2xl font-semibold text-primary">
              Ambassador Sign In
            </h2>
            <p className="text-sm text-on-surface-variant mt-1">
              Sign in to access your approved Ambassador workspace.
            </p>
          </div>

          {!showForgot ? (
            <>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {notice && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-primary-container/35 border border-outline-variant text-primary text-xs font-semibold"
                >
                  {notice}
                </div>
              )}

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-xs font-semibold text-primary">
                  Email Address
                </span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-xs font-semibold text-primary">
                  Password
                </span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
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
                  className="text-xs font-label font-semibold text-secondary hover:text-primary underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                className="mt-1 py-3 px-6 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors cursor-pointer"
              >
                Sign In
              </button>
            </form>
            <div className="rounded-xl border border-outline-variant bg-surface p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-secondary">Frontend demo accounts</p>
              <p className="mt-1 text-xs text-on-surface-variant">Choose an account to fill its sign-in details. Each account opens a separate workspace.</p>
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
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-3 text-left transition-colors hover:border-primary hover:bg-primary-container"
                  >
                    <span className="block text-xs font-semibold text-primary">{account.id}</span>
                    <span className="mt-1 block text-xs text-on-surface-variant">{account.name}</span>
                    <span className="mt-1 block break-all text-[11px] text-on-surface-variant">{account.email}</span>
                  </button>
                ))}
              </div>
            </div>
            </>
          ) : (
            <form
              onSubmit={handleForgotSubmit}
              className="flex flex-col gap-4 bg-primary-container/35 p-4 rounded-xl border border-outline-variant"
            >
              <div className="flex items-center gap-2 text-primary">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <h3 className="font-headline text-lg font-semibold">
                  Reset Password (Demo)
                </h3>
              </div>
              <p className="text-xs text-on-surface-variant">
                Enter your ambassador email to preview the password recovery flow. Actual recovery will be enabled with backend authentication.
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
                <div className="p-3 rounded-lg bg-surface-container-lowest border border-tertiary flex items-start gap-2 text-xs text-primary font-semibold">
                  <CheckCircle2
                    className="w-4 h-4 text-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    The demo recovery request is ready for {forgotEmail}. Actual password reset is not connected yet.
                  </span>
                </div>
              ) : (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-xs font-semibold text-primary">
                    Registered Email
                  </span>
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(event) => setForgotEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3.5 py-3 text-sm text-on-surface"
                  />
                </label>
              )}

              <div className="flex items-center gap-2">
                {!forgotSent && (
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer"
                  >
                    Send Reset Link
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="px-4 py-2.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-surface-container-lowest cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}

        </div>

        <div className="mt-6 pt-4 border-t border-outline-variant flex items-center justify-center gap-2 text-xs text-on-surface-variant">
          <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <span>Demo Ambassador access. This browser-only sign-in will be replaced by secure backend authentication.</span>
        </div>
      </section>
      </div>
    </main>
  );
}
