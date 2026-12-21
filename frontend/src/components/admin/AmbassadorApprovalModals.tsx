"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
  ArrowRight,
} from "lucide-react";
import {
  approveAmbassadorApplication,
  rejectAmbassadorApplication,
} from "@/lib/portal-data";

export type PendingApplicationTarget = {
  id: string;
  name: string;
  email: string;
  college?: string;
  pincode?: string;
};

type CreatedAccountPreview = {
  name: string;
  email: string;
  password: string;
  referralCode: string;
  accountId: string;
};

export function CreateAmbassadorAccountModal({
  application,
  onClose,
  onCreated,
}: {
  application: PendingApplicationTarget;
  onClose: () => void;
  onCreated: (summary: {
    name: string;
    email: string;
    referralCode: string;
  }) => void;
}) {
  const [fullName, setFullName] = useState(application.name);
  const [email, setEmail] = useState(application.email);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdPreview, setCreatedPreview] =
    useState<CreatedAccountPreview | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError("Full Name is required (minimum 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid Email Address.");
      return;
    }
    if (!password) {
      setError("Please enter a password for the Ambassador account.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (!confirmPassword) {
      setError("Please confirm the password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setIsSubmitting(true);
    window.setTimeout(() => {
      const result = approveAmbassadorApplication(application.id, "Admin", {
        name: trimmedName,
        email: trimmedEmail,
        password,
      });

      setIsSubmitting(false);

      if (!result.application || !result.account) {
        setError(
          result.error ||
            "This application could not be approved. Please refresh and try again."
        );
        return;
      }

      setCreatedPreview({
        name: result.account.name,
        email: result.account.email,
        password,
        referralCode: result.account.referralCode,
        accountId: result.account.id,
      });

      onCreated({
        name: result.account.name,
        email: result.account.email,
        referralCode: result.account.referralCode,
      });
    }, 450);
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
        aria-labelledby="create-ambassador-modal-title"
        className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl transition-all duration-200"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]">
              {createdPreview ? <Mail size={18} /> : <UserCheck size={18} />}
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
                {createdPreview
                  ? "Email Notification Preview"
                  : "Ambassador Approval"}
              </p>
              <h2
                id="create-ambassador-modal-title"
                className="mt-0.5 text-lg font-semibold text-[#111827] sm:text-xl"
              >
                {createdPreview
                  ? "Account Created Successfully"
                  : "Create Ambassador Account"}
              </h2>
              {!createdPreview && application.college && (
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Application {application.id} · {application.college}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-40 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {!createdPreview ? (
          <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#FF5C35]/30 bg-[#FFF4F0] p-3 text-xs font-medium text-[#FF5C35]"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-[#111827]">
                  Full Name <span className="text-[#FF5C35]">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  disabled={isSubmitting}
                  placeholder="Enter full name"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none transition-colors focus:border-[#FF5C35] focus:bg-[#FFFFFF]"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-[#111827]">
                  Email Address <span className="text-[#FF5C35]">*</span>
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={isSubmitting}
                  placeholder="ambassador@example.com"
                  className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm text-[#111827] outline-none transition-colors focus:border-[#FF5C35] focus:bg-[#FFFFFF]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[#111827]">
                  Password <span className="text-[#FF5C35]">*</span>
                </span>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={isSubmitting}
                    placeholder="Minimum 6 characters"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2.5 pl-3 pr-10 text-sm text-[#111827] outline-none transition-colors focus:border-[#FF5C35] focus:bg-[#FFFFFF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[#111827]">
                  Confirm Password <span className="text-[#FF5C35]">*</span>
                </span>
                <div className="relative mt-1.5">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    disabled={isSubmitting}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2.5 pl-3 pr-10 text-sm text-[#111827] outline-none transition-colors focus:border-[#FF5C35] focus:bg-[#FFFFFF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={16} />
                    ) : (
                      <Eye size={16} />
                    )}
                  </button>
                </div>
              </label>

              <label className="block sm:col-span-2">
                <span className="flex items-center justify-between text-xs font-semibold text-[#111827]">
                  <span>Role</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B7280]">
                    <Lock size={11} /> Read-only
                  </span>
                </span>
                <input
                  type="text"
                  value="Ambassador"
                  readOnly
                  aria-readonly="true"
                  className="mt-1.5 w-full cursor-not-allowed rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5 text-sm font-medium text-[#6B7280] outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col-reverse justify-end gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] transition-colors hover:bg-[#E04A26] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <span>Create Account</span>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 p-5 sm:p-6">
            {/* Success Confirmation Banner */}
            <div className="rounded-xl border border-[#1E9E63]/25 bg-[#E6F7EE] p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  size={20}
                  className="mt-0.5 shrink-0 text-[#1E9E63]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#1E9E63]">
                      Account Created Successfully
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E9E63]">
                      <Send size={11} /> Simulated Email Sent
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#111827]">
                    <strong>{createdPreview.name}</strong> has been approved and
                    activated in the Ambassador Portal.
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] font-semibold">
                    <span className="rounded-full bg-[#FFFFFF] px-2.5 py-1 text-[#1E9E63]">
                      Application: Approved
                    </span>
                    <span className="rounded-full bg-[#FFFFFF] px-2.5 py-1 text-[#1E9E63]">
                      Account: Active ({createdPreview.accountId})
                    </span>
                    <span className="rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[#4F46E5]">
                      Referral: {createdPreview.referralCode}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Frontend Email Notification Preview */}
            <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F8F9FA]">
              <div className="space-y-1.5 border-b border-[#E5E7EB] bg-[#F8F9FA] px-4 py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-wider text-[#6B7280]">
                    Email Notification Preview
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4F46E5]">
                    <ShieldCheck size={12} /> Frontend Simulation
                  </span>
                </div>
                <p className="text-[#6B7280]">
                  <span className="font-medium text-[#111827]">To:</span>{" "}
                  {createdPreview.email}
                </p>
                <p className="text-[#6B7280]">
                  <span className="font-medium text-[#111827]">Subject:</span>{" "}
                  Welcome to MindFul Photography – Your Ambassador Account is Ready!
                </p>
              </div>

              <div className="space-y-4 bg-[#FFFFFF] p-4 sm:p-5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#18181B] text-xs font-bold text-[#FFFFFF]">
                    MP
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">
                      MindFul Photography
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      Campus Ambassador Program
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-xs leading-6 text-[#6B7280] sm:text-sm">
                  <p className="font-semibold text-[#111827]">
                    Welcome, {createdPreview.name}!
                  </p>
                  <p>
                    Congratulations — your Campus Ambassador application for
                    MindFul Photography has been{" "}
                    <span className="font-semibold text-[#1E9E63]">
                      approved
                    </span>
                    , and your Ambassador account is now active.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5 text-xs">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    Your Sign-In Details
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-[#6B7280]">Login Email Address:</span>
                      <span className="font-semibold text-[#111827] select-all">
                        {createdPreview.email}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-[#6B7280]">Password:</span>
                      <span className="font-mono font-semibold text-[#111827] select-all">
                        {createdPreview.password}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-[#6B7280]">Role:</span>
                      <span className="font-semibold text-[#111827]">
                        Ambassador
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-1">
                  <Link
                    href="/ambassador/auth"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#E04A26] sm:text-sm"
                  >
                    <span>Ambassador Portal Login</span>
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3">
              <p className="text-[11px] text-[#6B7280]">
                Simulated email confirmation only. Live email delivery will be
                connected when backend services are integrated.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#111827] px-5 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#18181B] cursor-pointer"
              >
                Done
              </button>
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

  function handleConfirmReject() {
    setIsSubmitting(true);
    const trimmedReason = reason.trim();
    window.setTimeout(() => {
      rejectAmbassadorApplication(
        application.id,
        trimmedReason || undefined,
        "Admin"
      );
      setIsSubmitting(false);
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
