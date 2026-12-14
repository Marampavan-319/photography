"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Factory, ShieldCheck } from "lucide-react";
import {
  MANUFACTURER_SESSION_KEY,
  readManufacturerAccounts,
  verifyManufacturerAccount,
  type ManufacturerAccount,
} from "@/lib/portal-data";

export default function ManufacturerAuthPage() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<ManufacturerAccount[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setAccounts(readManufacturerAccounts().filter(account => account.active));
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setIsSubmitting(true);
    try {
      const account = verifyManufacturerAccount(email, password);
      if (!account) {
        setNotice("Invalid email address or password, or this manufacturer account is inactive.");
        return;
      }
      window.localStorage.setItem(
        MANUFACTURER_SESSION_KEY,
        JSON.stringify({ manufacturerId: account.id, signedInAt: new Date().toISOString() })
      );
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      router.replace("/manufacturer/dashboard");
      router.refresh();
    } catch {
      setNotice("Unable to sign in. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen w-full bg-[#F7F6F3] px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-7 text-center">
          <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#EFEBE6] text-[#34312E]">
            <Factory className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-1 font-sans text-3xl font-semibold text-[#34312E] md:text-4xl">
            Welcome Back
          </h1>
          <p className="mt-2 text-sm text-[#77736D]">
            Sign in to manage your production orders and manufacturer workspace.
          </p>
        </div>

        <section className="rounded-xl border border-[#E6E2DC] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-sans text-2xl font-semibold text-[#34312E]">
                Manufacturer Sign In
              </h2>
              <p className="mt-1 text-sm text-[#77736D]">
                Use the account credentials provided by the Administrator.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {notice && (
                <div role="alert" className="rounded-lg border border-[#E6E2DC] bg-[#EFEBE6]/35 p-3 text-xs font-semibold text-[#34312E]">
                  {notice}
                </div>
              )}
              <label className="flex flex-col gap-1.5">
                <span className="font-sans text-xs font-semibold text-[#34312E]">Email Address</span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="rounded-md border border-[#E6E2DC] bg-[#F7F6F3] px-3.5 py-3 text-sm text-[#34312E] focus:border-[#8B8178] focus:outline-none focus:ring-1 focus:ring-[#8B8178]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-sans text-xs font-semibold text-[#34312E]">Password</span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="rounded-md border border-[#E6E2DC] bg-[#F7F6F3] px-3.5 py-3 text-sm text-[#34312E] focus:border-[#8B8178] focus:outline-none focus:ring-1 focus:ring-[#8B8178]"
                />
              </label>
              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-1 rounded-full bg-[#8B8178] px-6 py-3 font-sans text-sm font-semibold text-white transition-colors hover:bg-[#756B63] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? "Signing In..." : "Sign In"}
              </button>
            </form>

            <div className="rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#77736D]">
                Active Manufacturer Accounts
              </p>
              <p className="mt-1 text-xs text-[#77736D]">
                Select a demo account to fill its email and password, just like the Ambassador login.
              </p>
              {accounts.length ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {accounts.map(account => (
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
              ) : (
                <p className="mt-3 rounded-lg border border-dashed border-[#D8D1C9] bg-white p-3 text-xs text-[#77736D]">
                  No active manufacturer accounts are available. Ask Admin to create or reactivate an account.
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2 border-t border-[#E6E2DC] pt-4 text-xs text-[#77736D]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#34312E]" aria-hidden="true" />
            <span>Only active accounts created by Admin can sign in.</span>
          </div>
        </section>
      </div>
    </main>
  );
}
