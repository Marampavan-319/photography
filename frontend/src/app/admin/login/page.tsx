"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { DEMO_ADMIN_ACCOUNTS } from "@/data/demo-accounts";

const ADMIN_SESSION_KEY = "mindful_admin_authenticated";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (DEMO_ADMIN_ACCOUNTS.some((account) => account.email.toLowerCase() === email.trim().toLowerCase() && account.password === password)) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, email.trim().toLowerCase());
      setError("");
      router.replace("/admin/dashboard");
      return;
    }

    setError("Invalid email address or password. Please try again.");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#FFFFFF] px-5 py-12 text-[#111827]">
      <section className="admin-card w-full max-w-md p-8">
        <div className="mb-8 inline-flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#18181B] text-[#FFFFFF]">
            <ShieldCheck size={21} />
          </span>
          <span>
            <span className="block font-semibold text-[#111827]">Mindful Photography</span>
            <span className="block text-xs text-[#6B7280]">Admin Portal</span>
          </span>
        </div>

        <h1 className="text-2xl font-bold text-[#111827]">Admin sign in</h1>
        <p className="mt-2 text-sm leading-6 text-[#6B7280]">
          Enter your Admin Portal credentials to continue.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4" autoComplete="off">
          <label className="block text-sm font-medium">
            Email address
            <input
              className="admin-input mt-2"
              type="email"
              name="admin-login-email"
              autoComplete="off"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>

          <label className="block text-sm font-medium">
            Password
            <input
              className="admin-input mt-2"
              type="password"
              name="admin-login-password"
              autoComplete="new-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-600">
              {error}
            </p>
          )}

          <button className="admin-button w-full" type="submit">
            Sign in
          </button>
        </form>

        <div className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Predefined demo accounts</p>
          <div className="mt-3 grid gap-2">
            {DEMO_ADMIN_ACCOUNTS.map((account) => (
              <button
                key={account.id}
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword(account.password);
                  setError("");
                }}
                className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-left hover:border-[#FF5C35]"
              >
                <span className="block text-xs font-semibold text-[#111827]">{account.name}</span>
                <span className="mt-1 block text-xs text-[#6B7280]">{account.email}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
