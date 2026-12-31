"use client";

import { backendSignIn, refreshBackendAdminDashboardStats } from "@/lib/backend-v2";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  useEffect(()=>{router.prefetch("/admin/dashboard");},[router]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const resetCredentials = () => { setEmail("");setPassword(""); };
    // Reset both React state and browser-restored DOM values.
    const clearRestoredForm = () => {
      resetCredentials();
      const form = document.querySelector<HTMLFormElement>('form[data-portal-login]');
      form?.reset();
      form?.querySelectorAll<HTMLInputElement>('input[autocomplete="username"], input[type="password"]').forEach(input => { input.value = ""; });
    };
    const restorePage = (event: PageTransitionEvent) => { if (event.persisted) clearRestoredForm(); };
    clearRestoredForm();
    const onSessionEnded = (event: Event) => { if ((event as CustomEvent).detail?.reason !== "login") clearRestoredForm(); };
    window.addEventListener("mp-session-ended", onSessionEnded);
    window.addEventListener("pageshow", restorePage);
    return () => {
      window.removeEventListener("mp-session-ended", onSessionEnded);
      window.removeEventListener("pageshow", restorePage);
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(isSubmitting)return;
    setError("");
    setIsSubmitting(true);

    try {
      await backendSignIn(email,password,"admin");
      // Start the one critical summary read while the dashboard route renders.
      void refreshBackendAdminDashboardStats().catch(()=>{});
    setEmail("");setPassword("");
      router.replace("/admin/dashboard");
    } catch(e) {
      setError((e as Error).message);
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

        <form data-portal-login onSubmit={handleSubmit} className="mt-7 space-y-4" autoComplete="off">
          <label className="block text-sm font-medium">
            Email address
            <input
              className="admin-input mt-2"
              type="email"
              name="admin-login-email"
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
