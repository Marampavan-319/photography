"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Factory, ShieldCheck } from "lucide-react";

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
      const response = await fetch("/api/manufacturer/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();

      if (!response.ok) {
        setNotice(result.error || "Unable to sign in. Check your credentials and try again.");
        return;
      }

      router.replace("/manufacturer/dashboard");
      router.refresh();
    } catch {
      setNotice("Unable to connect. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex-1 w-full max-w-xl mx-auto px-4 py-12">
      <div className="mb-7 mt-2 text-center">
        <span className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-primary">
          <Factory className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="font-label text-xs font-semibold uppercase tracking-wider text-secondary">Manufacturer Access</p>
        <h1 className="mt-1 font-headline text-3xl font-semibold text-primary sm:text-4xl">Manufacturer Sign In</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Secure access for authorized manufacturer staff.</p>
      </div>
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:p-8">
        <h2 className="font-headline text-2xl font-semibold text-primary">Staff Sign In</h2>
        <p className="mt-1 text-sm text-on-surface-variant">Enter your authorized Manufacturer account credentials.</p>
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-xs font-semibold text-primary">Work Email</span>
            <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" placeholder="name@company.com" className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-xs font-semibold text-primary">Password</span>
            <input type="password" required value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="Enter your password" className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
          </label>
          <button type="submit" disabled={isSubmitting} className="mt-1 rounded-full bg-primary px-6 py-3 font-label text-sm font-semibold text-on-primary transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60">
            {isSubmitting ? "Signing In..." : "Sign In"}
          </button>
        </form>
        {notice && <p role="alert" className="mt-4 rounded-lg border border-error/40 bg-error-container/40 p-3 text-xs font-medium text-error">{notice}</p>}
        <div className="mt-6 flex items-center justify-center gap-2 border-t border-outline-variant pt-4 text-xs text-on-surface-variant">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>Credentials are verified securely. Your session expires after 8 hours.</span>
        </div>
      </section>
    </main>
  );
}
