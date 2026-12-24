"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";

type AuthView = "login" | "register";

export default function CustomerAuthPage() {
  const router = useRouter();
  const {
    hydrated,
    isLoggedIn,
    profile,
    login,

    registerCustomer,
    logout,
    showToast,
  } = useStore();

  const [authView, setAuthView] = useState<AuthView>("login");

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginError, setLoginError] = useState("");
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);

  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotError, setForgotError] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regReferralCode, setRegReferralCode] = useState("");
  const [regPass, setRegPass] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [regError, setRegError] = useState("");
  const [isSubmittingReg, setIsSubmittingReg] = useState(false);

  const [confirmLogout, setConfirmLogout] = useState(false);


  useEffect(() => {
    const resetCredentials = () => { setLoginEmail("");setLoginPass("");setForgotEmail("");setRegEmail("");setRegPass("");setRegConfirm(""); };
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

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmittingLogin) return;
    setLoginError("");
    setIsSubmittingLogin(true);
    try {
      const res = await login(loginEmail, loginPass);
      if (!res.ok) {
        setLoginError(res.error || "Unable to sign in.");
        setIsSubmittingLogin(false);
        return;
      }
      // Keep the submitting view until navigation unmounts this page.
      setLoginEmail("");setLoginPass("");
      router.replace("/");
    } catch {
      setLoginError("Unable to sign in. Please try again.");
      setIsSubmittingLogin(false);
    }
  }

  function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setForgotError("");
    const email = forgotEmail.trim();
    if (!email || !email.includes("@")) {
      setForgotError("Please enter a valid registered email address.");
      return;
    }
    setForgotSent(true);
    showToast("Password recovery is not available in this frontend-only prototype.", "info");
  }

  function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setRegError("");
    if (regPass !== regConfirm) {
      setRegError("Passwords do not match.");
      return;
    }
    setIsSubmittingReg(true);
    window.setTimeout(async () => {
      const res = await registerCustomer({
        name: regName,
        email: regEmail,
        phone: regPhone,
        password: regPass,
        referralCode: regReferralCode,
      });
      if (!res.ok) {
        setRegError(res.error || "Please review your registration details.");
        setIsSubmittingReg(false);
      } else {
        setRegEmail("");setRegPass("");setRegConfirm("");
        router.replace("/");
      }
    }, 250);
  }

  if (hydrated && isLoggedIn && !isSubmittingLogin && !isSubmittingReg) {
    return (
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-12">
        <div className="bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-8 shadow-sm text-center flex flex-col items-center gap-4">
          <span className="w-14 h-14 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
            <UserCheck className="w-7 h-7" aria-hidden="true" />
          </span>
          <h1 className="font-headline text-3xl font-semibold text-primary">
            Signed In as {profile.name}
          </h1>
          <p className="text-sm text-on-surface-variant max-w-md">
            Signed-in account for{" "}
            <strong className="text-primary">{profile.email}</strong>. Your account details and activity are available in this session.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/profile"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
            >
              <span>Go to My Profile</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/products"
              className="px-6 py-2.5 rounded-full border border-tertiary text-primary font-label text-sm font-semibold hover:bg-primary-container"
            >
              Browse Products
            </Link>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full border border-outline-variant text-error font-label text-sm font-semibold hover:bg-error-container/40 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
        <ConfirmDialog
          open={confirmLogout}
          title="Sign Out of Customer Account?"
          message="Your wishlist, cart, and order history will remain saved in this browser for your next visit."
          confirmLabel="Logout"
          onConfirm={() => {
            setConfirmLogout(false);
            logout();
          }}
          onCancel={() => setConfirmLogout(false)}
        />
      </main>
    );
  }

  return (
    <main className="flex-1 w-full max-w-xl mx-auto px-4 py-12">
      <div className="mb-7 text-center">
        <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
          Customer Access
        </p>
        <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
          {authView === "login" ? "Welcome Back" : "Create Your Account"}
        </h1>
        <p className="text-sm text-on-surface-variant mt-2">
          {authView === "login"
            ? "Sign in to access your keepsakes, wishlist and orders."
            : "Join Mindful Photography and keep your memories close."}
        </p>
      </div>

      <section className="bg-surface-container-lowest rounded-xl border border-outline-variant shadow-sm p-6 sm:p-8">
        {authView === "login" ? (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-headline text-2xl font-semibold text-primary">
                Customer Sign In
              </h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Access your saved wishlist, delivery addresses, and order tracking.
              </p>
            </div>

            {!showForgot ? (
              <>
              <form data-portal-login autoComplete="off" onSubmit={handleSignIn} className="flex flex-col gap-4">
                {loginError && (
                  <div role="alert" className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold">
                    {loginError}
                  </div>
                )}
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-primary">Email Address</span>
                  <input name="customer-login-email"
                    type="email"
                    required
                    value={loginEmail}
                    autoComplete="username" onChange={(e) => setLoginEmail(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-xs font-semibold text-primary">Password</span>
                  <input name="customer-login-password"
                    type="password"
                    required
                    value={loginPass}
                    autoComplete="new-password" onChange={(e) => setLoginPass(e.target.value)}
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
                      setForgotEmail(loginEmail);
                    }}
                    className="text-xs font-label font-semibold text-secondary hover:text-primary underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingLogin}
                  className="mt-1 py-3 px-6 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingLogin ? "Signing In..." : "Sign In"}
                </button>

              </form>

              </>
            ) : (
              <form autoComplete="off" onSubmit={handleForgotSubmit} className="flex flex-col gap-4 bg-primary-container/35 p-4 rounded-xl border border-outline-variant">
                <div className="flex items-center gap-2 text-primary">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <h3 className="font-headline text-lg font-semibold">Reset Password</h3>
                </div>
                <p className="text-xs text-on-surface-variant">
                  Password recovery will be available after account services are connected.
                </p>
                {forgotError && (
                  <div role="alert" className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-semibold">
                    {forgotError}
                  </div>
                )}
                {forgotSent ? (
                  <div className="p-3 rounded-lg bg-surface-container-lowest border border-tertiary flex items-start gap-2 text-xs text-primary font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Password recovery will be available after account services are connected.</span>
                  </div>
                ) : (
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-xs font-semibold text-primary">Registered Email</span>
                    <input name="customer-recovery-email"
                      type="email"
                      required
                      value={forgotEmail}
                      autoComplete="off" onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="rounded-md border border-outline-variant bg-surface-container-lowest px-3.5 py-3 text-sm text-on-surface"
                    />
                  </label>
                )}
                <div className="flex items-center gap-2">
                  {!forgotSent && (
                    <button type="submit" className="flex-1 py-2.5 px-4 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer">
                      Send Reset Link
                    </button>
                  )}
                  <button type="button" onClick={() => setShowForgot(false)} className="px-4 py-2.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-surface-container-lowest cursor-pointer">
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}

            <p className="text-center text-sm text-on-surface-variant pt-1">
              New to Mindful Photography?{" "}
              <button
                type="button"
                onClick={() => {
                  setAuthView("register");
                  setLoginError("");
                  setShowForgot(false);
                }}
                className="font-semibold text-secondary hover:text-primary underline underline-offset-2 cursor-pointer"
              >
                Create an Account
              </button>
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-headline text-2xl font-semibold text-primary">Create Account</h2>
              <p className="text-sm text-on-surface-variant mt-1">
                Register to preserve your keepsakes and manage your orders.
              </p>
            </div>
            <form autoComplete="off" onSubmit={handleRegister} className="flex flex-col gap-3.5">
              {regError && (
                <div role="alert" className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold">
                  {regError}
                </div>
              )}
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">Full Name</span>
                <input name="customer-registration-name" type="text" required value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="Aarav Sharma" className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">Email Address</span>
                <input name="customer-registration-email" type="email" required value={regEmail} autoComplete="off" onChange={(e) => setRegEmail(e.target.value)} placeholder="aarav@example.in" className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">Phone Number</span>
                <input name="customer-registration-phone" type="tel" required value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="+91 98450 00000" className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">Ambassador Referral Code <span className="font-normal text-on-surface-variant">(Optional)</span></span>
                <input name="customer-registration-referral-code"
                  type="text"
                  value={regReferralCode}
                  onChange={(e) => setRegReferralCode(e.target.value)}
                  placeholder="Enter the code shared by your Ambassador"
                  autoComplete="off"
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <span className="text-xs text-on-surface-variant">Have a referral code? Enter it to connect your account with that Ambassador.</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-xs font-semibold text-primary">Password</span>
                  <input name="customer-registration-password" type="password" required minLength={6} value={regPass} autoComplete="new-password" onChange={(e) => setRegPass(e.target.value)} placeholder="Min. 6 characters" className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-xs font-semibold text-primary">Confirm Password</span>
                  <input name="customer-registration-confirm-password" type="password" required value={regConfirm} autoComplete="new-password" onChange={(e) => setRegConfirm(e.target.value)} placeholder="Re-enter password" className="rounded-md border border-outline-variant bg-surface px-3.5 py-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary" />
                </label>
              </div>
              <button type="submit" disabled={isSubmittingReg} className="mt-2 py-3 px-6 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors cursor-pointer disabled:opacity-60">
                {isSubmittingReg ? "Creating Account..." : "Create Customer Account"}
              </button>
            </form>
            <p className="text-center text-sm text-on-surface-variant pt-1">
              Already have an account?{" "}
              <button type="button" onClick={() => setAuthView("login")} className="font-semibold text-secondary hover:text-primary underline underline-offset-2 cursor-pointer">
                Sign in
              </button>
            </p>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-outline-variant flex items-center justify-center gap-2 text-xs text-on-surface-variant">
          <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <span>Prototype authentication: one built-in account plus accounts saved in this browser.</span>
        </div>
      </section>
    </main>
  );
}
