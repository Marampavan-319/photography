"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

const ADMIN_EMAIL = "admin" + "@test.com";
const ADMIN_PASSWORD_SHA256 = "8776f108e247ab1e2b323042c049c266407c81fbad41bde1e8dfc1bb66fd267e";
const ADMIN_SESSION_KEY = "mindful_admin_authenticated";

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@test.com");
  const [password, setPassword] = useState("Test@123");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const passwordDigest = await sha256(password);
      if (email.trim().toLowerCase() !== ADMIN_EMAIL || passwordDigest !== ADMIN_PASSWORD_SHA256) {
        setError("Invalid email address or password.");
        return;
      }

      sessionStorage.setItem(ADMIN_SESSION_KEY, ADMIN_EMAIL);
      router.replace("/admin/dashboard");
    } catch {
      setError("Sign-in could not be completed in this browser. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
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

          <button className="admin-button w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
