"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Factory, ShieldCheck } from "lucide-react";
import { MANUFACTURER_SESSION_KEY, verifyManufacturerAccount } from "@/lib/portal-data";

export default function ManufacturerAuthPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setIsSubmitting(true);

    try {
      const account = verifyManufacturerAccount(email, password);
      if (!account) {
        setNotice("Invalid credentials or this manufacturer account has been deactivated. Contact Admin if you need access.");
        return;
      }
      window.localStorage.setItem(MANUFACTURER_SESSION_KEY, JSON.stringify({ manufacturerId: account.id, signedInAt: new Date().toISOString() }));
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
    <main className="flex-1 w-full max-w-xl mx-auto px-4 py-12">
      <div className="mb-7 mt-2 text-center">
        <span className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#EFEBE6] text-[#34312E]">
          <Factory className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#77736D]">Manufacturer Access</p>
        <h1 className="mt-1 font-sans text-3xl font-semibold text-[#34312E] sm:text-4xl">Manufacturer Sign In</h1>
        <p className="mt-2 text-sm text-[#77736D]">Secure access for authorized manufacturer staff.</p>
      </div>
      <section className="rounded-xl border border-[#E6E2DC] bg-white p-6 shadow-sm sm:p-8">
        <h2 className="font-sans text-2xl font-semibold text-[#34312E]">Staff Sign In</h2>
        <p className="mt-1 text-sm text-[#77736D]">Enter your authorized Manufacturer account credentials.</p>
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-sans text-xs font-semibold text-[#34312E]">Work Email</span>
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" placeholder="name@company.com" className="rounded-md border border-[#E6E2DC] bg-[#F7F6F3] px-3.5 py-3 text-sm text-[#34312E] focus:border-[#8B8178] focus:outline-none focus:ring-1 focus:ring-[#8B8178]" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-sans text-xs font-semibold text-[#34312E]">Password</span>
            <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="Enter your password" className="rounded-md border border-[#E6E2DC] bg-[#F7F6F3] px-3.5 py-3 text-sm text-[#34312E] focus:border-[#8B8178] focus:outline-none focus:ring-1 focus:ring-[#8B8178]" />
          </label>
          <button type="submit" disabled={isSubmitting} className="mt-1 rounded-lg bg-[#8B8178] px-6 py-3 font-sans text-sm font-semibold text-on-primary transition-colors hover:bg-[#756B63] disabled:cursor-not-allowed disabled:opacity-60">
            {isSubmitting ? "Signing In..." : "Sign In"}
          </button>
        </form>
        {notice && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-600">{notice}</p>}
        <div className="mt-6 flex items-center justify-center gap-2 border-t border-[#E6E2DC] pt-4 text-xs text-[#77736D]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#34312E]" aria-hidden="true" />
          <span>Only active accounts created by Admin can sign in.</span>
        </div>
      </section>
    </main>
  );
}
