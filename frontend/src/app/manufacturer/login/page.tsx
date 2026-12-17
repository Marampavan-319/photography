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
      setAccounts(readManufacturerAccounts().filter((account) => account.active));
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
        setNotice(
          "Invalid email address or password, or this manufacturer account is inactive."
        );
        return;
      }
      window.localStorage.setItem(
        MANUFACTURER_SESSION_KEY,
        JSON.stringify({
          manufacturerId: account.id,
          signedInAt: new Date().toISOString(),
        })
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
    <main className="min-h-screen w-full bg-[#F8F9FA] px-4 py-10 font-sans text-[#111827]">
      <div className="mx-auto max-w-2xl">
        <div className="mb-7 text-center">
          <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#18181B] text-[#FFFFFF]">
            <Factory className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-1 font-sans text-3xl font-semibold text-[#111827] md:text-4xl">
            Welcome Back
          </h1>
          <p className="mt-2 text-sm text-[#6B7280]">
            Sign in to manage your production orders and manufacturer workspace.
          </p>
        </div>

        <section className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 sm:p-8">
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-sans text-2xl font-semibold text-[#111827]">
                Manufacturer Sign In
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Use the account credentials provided by the Administrator.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {notice && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#FF5C35]/40 bg-[#FFF4F0] p-3 text-xs font-semibold text-[#111827]"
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
                  className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-3 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#FF5C35] focus:bg-[#FFFFFF] focus:outline-none focus:ring-1 focus:ring-[#FF5C35]"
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
                  className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-3 text-sm text-[#111827] placeholder:text-[#6B7280] focus:border-[#FF5C35] focus:bg-[#FFFFFF] focus:outline-none focus:ring-1 focus:ring-[#FF5C35]"
                />
              </label>
              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-1 rounded-lg bg-[#FF5C35] px-6 py-3 font-sans text-sm font-semibold text-[#FFFFFF] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? "Signing In..." : "Sign In"}
              </button>
            </form>

            <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                Active Manufacturer Accounts
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Select a demo account to fill its email and password.
              </p>
              {accounts.length ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {accounts.map((account) => (
                    <button
                      key={account.id}
                      type="button"
                      onClick={() => {
                        setEmail(account.email);
                        setPassword(account.password);
                        setNotice("");
                      }}
                      className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-3 text-left transition-colors hover:border-[#FF5C35] hover:bg-[#FFF4F0] cursor-pointer"
                    >
                      <span className="block text-xs font-semibold text-[#111827]">
                        {account.id}
                      </span>
                      <span className="mt-1 block text-xs text-[#6B7280]">
                        {account.name}
                      </span>
                      <span className="mt-1 block break-all text-[11px] text-[#6B7280]">
                        {account.email}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-3 rounded-lg border border-dashed border-[#E5E7EB] bg-[#FFFFFF] p-3 text-xs text-[#6B7280]">
                  No active manufacturer accounts are available. Ask Admin to
                  create or reactivate an account.
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2 border-t border-[#E5E7EB] pt-4 text-xs text-[#6B7280]">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[#1E9E63]"
              aria-hidden="true"
            />
            <span>Only active accounts created by Admin can sign in.</span>
          </div>
        </section>
      </div>
    </main>
  );
}
