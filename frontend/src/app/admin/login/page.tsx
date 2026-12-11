"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";

// Temporary demo credentials only. Do not use this approach in production.
const ADMIN_EMAIL = "admin@test.com";
const ADMIN_PASSWORD = "Test@123";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (email.trim().toLowerCase() === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      setError("");
      router.push("/admin/dashboard");
      return;
    }

    setError("Invalid email address or password. Please try again.");
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-12">
      <section className="admin-card w-full max-w-md p-8 shadow-sm">
        <Link href="/admin" className="mb-8 inline-flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-white">
            <ShieldCheck size={21} />
          </span>
          <span>
            <span className="block font-semibold">Mindful Photography</span>
            <span className="block text-xs text-slate-500">Admin Portal</span>
          </span>
        </Link>

        <h1 className="text-2xl font-bold">Admin sign in</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Enter your Admin Portal credentials to continue.
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <label className="block text-sm font-medium">
            Email address
            <input
              className="admin-input mt-2"
              type="email"
              autoComplete="username"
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
              autoComplete="current-password"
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

        <Link href="/admin" className="mt-6 inline-block text-sm font-medium text-blue-700 hover:underline">
          Back to Admin Portal
        </Link>
      </section>
    </main>
  );
}
