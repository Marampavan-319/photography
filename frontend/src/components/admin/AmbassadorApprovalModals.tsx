"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Mail,
  RefreshCw, ShieldCheck, UserCheck, X, XCircle, ArrowRight,
} from "lucide-react";
import {
  approveAmbassadorApplication,
  readApprovedAmbassadors,
  rejectAmbassadorApplication,
} from "@/lib/portal-data";

export type PendingApplicationTarget = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  college?: string;
  pincode?: string;
};

type CreatedAccountPreview = {
  name: string;
  email: string;
  username: string;
  password: string;
  referralCode: string;
  accountId: string;
};

function createReferralCode() {
  const used = new Set(readApprovedAmbassadors().map((account) => account.referralCode.trim().toUpperCase()));
  let code = "";
  do {
    code = "MP-" + Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
  } while (used.has(code));
  return code;
}

function createSuggestedUsername(email: string) {
  const base = (email.split("@")[0] || "ambassador")
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/^[^a-z]+/, "user")
    .slice(0, 16) || "ambassador";
  const normalizedBase = base.length >= 4 ? base : `${base}user`.slice(0, 16);
  const accounts = readApprovedAmbassadors();
  const used = (candidate: string) => accounts.some((account) =>
    (account.username || account.email.split("@")[0]).toLowerCase() === candidate.toLowerCase()
  );
  if (!used(normalizedBase) && /^[a-z][a-z0-9._-]{3,19}$/.test(normalizedBase)) return normalizedBase;
  let suffix = 1;
  while (used(`${normalizedBase.slice(0, 16)}${suffix}`)) suffix += 1;
  return `${normalizedBase.slice(0, 16)}${suffix}`;
}

function generateStrongPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(16);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (value) => chars[value % chars.length]).join("") + "9A!";
  }
  return "Mp!" + Math.random().toString(36).slice(2, 13) + "9A";
}

export function CreateAmbassadorAccountModal({
  application,
  onClose,
  onCreated,
}: {
  application: PendingApplicationTarget;
  onClose: () => void;
  onCreated: (summary: { name: string; email: string; referralCode: string }) => void;
}) {
  const [username, setUsername] = useState(() => createSuggestedUsername(application.email));
  const [referralCode, setReferralCode] = useState(() => createReferralCode());
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdPreview, setCreatedPreview] = useState<CreatedAccountPreview | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  const passwordChecks = useMemo(() => ({
    length: password.length >= 10,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
    noSpaces: !/\s/.test(password),
  }), [password]);
  const passwordValid = Object.values(passwordChecks).every(Boolean);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const cleanUsername = username.trim();
    const cleanReferralCode = referralCode.trim().toUpperCase();
    if (!/^[a-zA-Z][a-zA-Z0-9._-]{3,19}$/.test(cleanUsername)) {
      setError("Username must be 4–20 characters, start with a letter, and contain only letters, numbers, dots, underscores or hyphens.");
      return;
    }
    const accounts = readApprovedAmbassadors();
    const usernameTaken = accounts.some((account) =>
      account.email.toLowerCase() !== application.email.toLowerCase() &&
      (account.username || account.email.split("@")[0]).toLowerCase() === cleanUsername.toLowerCase()
    );
    if (usernameTaken) {
      setError("That username is already in use. Choose another username.");
      return;
    }
    if (!/^MP-[A-Z0-9]{6}$/.test(cleanReferralCode)) {
      setError("Referral code must use the format MP-XXXXXX.");
      return;
    }
    if (accounts.some((account) => account.referralCode.trim().toUpperCase() === cleanReferralCode)) {
      setError("That referral code is already assigned. Regenerate it or enter another code.");
      return;
    }
    if (!passwordValid) {
      setError("Password must be at least 10 characters and include uppercase, lowercase, a number and a symbol, with no spaces.");
      return;
    }

    setIsSubmitting(true);
    window.setTimeout(() => {
      const result = approveAmbassadorApplication(application.id, "Admin", {
        name: application.name,
        email: application.email,
        username: cleanUsername,
        password,
        referralCode: cleanReferralCode,
      });
      setIsSubmitting(false);
      if (!result.application || !result.account) {
        setError(result.error || "This application could not be approved. Please refresh and try again.");
        return;
      }
      setCreatedPreview({
        name: result.account.name,
        email: result.account.email,
        username: result.account.username || cleanUsername,
        password,
        referralCode: result.account.referralCode,
        accountId: result.account.id,
      });
      onCreated({
        name: result.account.name,
        email: result.account.email,
        referralCode: result.account.referralCode,
      });
    }, 250);
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#111827]/50 p-4"
      onClick={() => { if (!isSubmitting) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="approve-ambassador-modal-title"
        className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
              {createdPreview ? <Mail size={18} /> : <UserCheck size={18} />}
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
                {createdPreview ? "Approval complete" : "Ambassador application"}
              </p>
              <h2 id="approve-ambassador-modal-title" className="mt-0.5 text-lg font-semibold text-[#111827] sm:text-xl">
                {createdPreview ? "Ambassador account provisioned" : "Approve & Provision Ambassador"}
              </h2>
              <p className="mt-1 text-xs text-[#6B7280]">Application ID: {application.id}</p>
            </div>
          </div>
          <button type="button" disabled={isSubmitting} onClick={onClose} aria-label="Close modal"
            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA] disabled:opacity-40">
            <X size={18} />
          </button>
        </div>

        {!createdPreview ? (
          <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#FF5C35]/30 bg-[#FFF4F0] p-3 text-xs font-medium text-[#C2410C]"><AlertCircle size={16} className="mt-0.5 shrink-0" /><span>{error}</span></div>}

            <section className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Applicant details</h3>
                <span className="rounded-full bg-[#FFF4F0] px-2.5 py-1 text-[10px] font-semibold text-[#C2410C]">Pending review</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[["Full name", application.name], ["Email address", application.email], ["Phone number", application.phone || "Not provided"], ["College", application.college || "Not provided"]].map(([label, value]) => (
                  <div key={label}><p className="text-[10px] font-medium uppercase tracking-wide text-[#9CA3AF]">{label}</p><p className="mt-1 break-words text-sm font-medium text-[#111827]">{value}</p></div>
                ))}
              </div>
            </section>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-semibold text-[#111827]">Username <span className="text-[#FF5C35]">*</span></span>
                <input value={username} onChange={(event) => setUsername(event.target.value)} disabled={isSubmitting}
                  autoComplete="off" maxLength={20} placeholder="Choose a username"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm text-[#111827] outline-none focus:border-[#FF5C35]" />
                <span className="mt-1 block text-[10px] text-[#6B7280]">4–20 characters · starts with a letter · letters, numbers, . _ -</span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-[#111827]" htmlFor="ambassador-referral-code">Referral code <span className="text-[#FF5C35]">*</span></label>
                <div className="mt-1.5 flex gap-2">
                  <input id="ambassador-referral-code" value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
                    disabled={isSubmitting} maxLength={9}
                    className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-sm font-semibold tracking-wide text-[#111827] outline-none focus:border-[#FF5C35]" />
                  <button type="button" disabled={isSubmitting} onClick={() => { setReferralCode(createReferralCode()); setError(""); }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-semibold text-[#4F46E5] hover:bg-[#EEF2FF]">
                    <RefreshCw size={13} /> Regenerate
                  </button>
                </div>
                <p className="mt-1 text-[10px] text-[#6B7280]">Generated automatically. You can edit it before approval.</p>
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-semibold text-[#111827]">Password <span className="text-[#FF5C35]">*</span></span>
              <div className="relative mt-1.5">
                <input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)}
                  disabled={isSubmitting} autoComplete="new-password" placeholder="Create a strong password"
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white py-2.5 pl-3 pr-11 text-sm text-[#111827] outline-none focus:border-[#FF5C35]" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280] hover:text-[#111827]">
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                {Object.entries({ "10+ characters": passwordChecks.length, "Uppercase": passwordChecks.uppercase, "Lowercase": passwordChecks.lowercase, "Number": passwordChecks.number, "Symbol": passwordChecks.symbol, "No spaces": passwordChecks.noSpaces }).map(([label, valid]) => (
                  <span key={label} className={`text-[10px] ${valid ? "text-[#16834F]" : "text-[#9CA3AF]"}`}>{valid ? "✓" : "○"} {label}</span>
                ))}
              </div>
              <button type="button" disabled={isSubmitting} onClick={() => { setPassword(generateStrongPassword()); setShowPassword(true); }}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:underline">
                <RefreshCw size={12} /> Generate strong password
              </button>
            </label>

            <div className="flex flex-col-reverse justify-end gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row">
              <button type="button" disabled={isSubmitting} onClick={onClose} className="rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-sm font-medium text-[#6B7280] hover:bg-[#F8F9FA]">Cancel</button>
              <button type="submit" disabled={isSubmitting || !passwordValid} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E04A26] disabled:cursor-not-allowed disabled:opacity-60">
                {isSubmitting ? <><Loader2 size={16} className="animate-spin" /> Approving...</> : <><ShieldCheck size={16} /> Approve & Create Account</>}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 p-5 sm:p-6">
            <div className="rounded-xl border border-[#1E9E63]/25 bg-[#E6F7EE] p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[#1E9E63]" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#16834F]">Account created successfully</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#111827]"><strong>{createdPreview.name}</strong> has been approved and activated in the Ambassador Portal.</p>
                  <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                    <p><span className="text-[#6B7280]">Username:</span> <strong>{createdPreview.username}</strong></p>
                    <p><span className="text-[#6B7280]">Referral code:</span> <strong>{createdPreview.referralCode}</strong></p>
                    <p><span className="text-[#6B7280]">Email:</span> <strong>{createdPreview.email}</strong></p>
                    <p><span className="text-[#6B7280]">Account ID:</span> <strong>{createdPreview.accountId}</strong></p>
                  </div>
                </div>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
              <div className="border-b border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3 text-xs">
                <p className="font-semibold uppercase tracking-wider text-[#6B7280]">Frontend email preview · not sent</p>
                <p className="mt-1 text-[#6B7280]">To: <strong className="text-[#111827]">{createdPreview.email}</strong></p>
              </div>
              <div className="space-y-3 p-4 text-xs leading-5 text-[#6B7280]">
                <p className="font-semibold text-[#111827]">Welcome, {createdPreview.name}!</p>
                <p>Your Ambassador application has been approved. Your account is ready to use.</p>
                <div className="rounded-lg bg-[#F8F9FA] p-3">
                  <p>Username: <strong className="text-[#111827]">{createdPreview.username}</strong></p>
                  <p>Email: <strong className="text-[#111827]">{createdPreview.email}</strong></p>
                  <p>Password: <strong className="font-mono text-[#111827]">{createdPreview.password}</strong></p>
                  <p>Referral code: <strong className="text-[#111827]">{createdPreview.referralCode}</strong></p>
                </div>
                <Link href="/ambassador/auth" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E04A26]">
                  Ambassador Portal Login <ArrowRight size={14} />
                </Link>
              </div>
            </div>
            <div className="flex justify-end border-t border-[#E5E7EB] pt-3">
              <button type="button" onClick={onClose} className="rounded-lg bg-[#111827] px-5 py-2.5 text-xs font-semibold text-white hover:bg-black">Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function RejectApplicationModal({
  application,
  onClose,
  onRejected,
}: {
  application: PendingApplicationTarget;
  onClose: () => void;
  onRejected: (summary: { name: string; reason?: string }) => void;
}) {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rejectError, setRejectError] = useState("");

  function handleConfirmReject() {
    setIsSubmitting(true);
    setRejectError("");
    const trimmedReason = reason.trim();
    window.setTimeout(() => {
      const res = rejectAmbassadorApplication(
        application.id,
        trimmedReason || undefined,
        "Admin"
      );
      setIsSubmitting(false);
      if (!res.ok) {
        setRejectError(res.error);
        return;
      }
      onRejected({
        name: application.name,
        reason: trimmedReason || undefined,
      });
    }, 300);
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#111827]/45 p-4 transition-opacity duration-200"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reject-application-modal-title"
        className="my-auto w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-2xl transition-all duration-200 sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600">
              <XCircle size={18} />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-red-600">
                Confirm Decision
              </p>
              <h2
                id="reject-application-modal-title"
                className="mt-0.5 text-lg font-semibold text-[#111827]"
              >
                Reject Ambassador Application
              </h2>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close reject confirmation"
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-40 cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5 text-xs">
          <p className="font-semibold text-[#111827]">{application.name}</p>
          <p className="mt-0.5 text-[#6B7280]">{application.email}</p>
          {application.college && (
            <p className="mt-0.5 text-[#6B7280]">{application.college}</p>
          )}
        </div>

        <label className="mt-4 block">
          <span className="text-xs font-semibold text-[#111827]">
            Rejection Reason{" "}
            <span className="font-normal text-[#6B7280]">(Optional)</span>
          </span>
          <textarea
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={isSubmitting}
            placeholder="Optional note for rejecting this application..."
            className="mt-1.5 w-full resize-none rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none transition-colors focus:border-[#FF5C35] focus:bg-[#FFFFFF]"
          />
        </label>

        {rejectError && (
          <p role="alert" className="mt-3 rounded-lg border border-[#FEE2E2] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
            {rejectError}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse justify-end gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 cursor-pointer sm:text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirmReject}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-red-700 disabled:opacity-60 cursor-pointer sm:text-sm"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Rejecting...</span>
              </>
            ) : (
              <span>Confirm Reject</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
