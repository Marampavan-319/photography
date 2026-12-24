"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { ApiClientError } from "@/lib/apiClient";
import { readStoredCustomerAuthSession } from "@/lib/customerAuth";
import {
  fetchMyApplicationsFromApi,
  submitAmbassadorApplicationOnApi,
} from "@/lib/customerPortalApi";
import type { AmbassadorApplication, ApplicationStatus } from "@/types/store";

const PHONE_PATTERN = /^[+\d\s().-]+$/;

function StatusBadge({ status }: { status: ApplicationStatus }) {
  if (status === "Approved") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary text-on-primary font-label text-xs font-semibold">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        Approved
      </span>
    );
  }
  if (status === "Pending") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-shimmer text-on-tertiary font-label text-xs font-semibold">
        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        Pending Review
      </span>
    );
  }
  if (status === "Rejected") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-error-container text-on-error-container font-label text-xs font-semibold">
        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
      Not Applied
    </span>
  );
}

export default function ApplyAmbassadorPage() {
  const { hydrated } = useStore();
  return <ApplyAmbassadorInner key={hydrated ? "hydrated" : "ssr"} />;
}

function ApplyAmbassadorInner() {
  const { hydrated, isLoggedIn, profile } = useStore();

  const [fullName, setFullName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [socialLinks, setSocialLinks] = useState("");
  const [reason, setReason] = useState("");
  const [experience, setExperience] = useState("");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [latestApplication, setLatestApplication] =
    useState<AmbassadorApplication | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [hasValidAuth, setHasValidAuth] = useState(false);

  const loadApplicationStatus = useCallback(async () => {
    const storedAuth = readStoredCustomerAuthSession();
    if (!hydrated || !isLoggedIn || !storedAuth?.session?.accessToken) {
      setHasValidAuth(false);
      setLatestApplication(null);
      setStatusError(null);
      return;
    }

    setHasValidAuth(true);
    setIsLoadingStatus(true);
    setStatusError(null);

    try {
      const history = await fetchMyApplicationsFromApi(profile.email);
      setLatestApplication(history[0] ?? null);
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.code === "UNAUTHORIZED")
      ) {
        setHasValidAuth(false);
        setStatusError("Your session has expired. Please sign in again.");
      } else {
        setStatusError(
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to retrieve your application status from the server."
        );
      }
    } finally {
      setIsLoadingStatus(false);
    }
  }, [hydrated, isLoggedIn, profile.email]);

  useEffect(() => {
    if (!hydrated) return;
    setFullName((prev) => prev || profile.name);
    setPhone((prev) => prev || profile.phone);
  }, [hydrated, profile.name, profile.phone]);

  useEffect(() => {
    void loadApplicationStatus();
  }, [loadApplicationStatus]);

  const currentStatus: ApplicationStatus =
    latestApplication?.status ?? "Not Applied";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError("");

    const storedAuth = readStoredCustomerAuthSession();
    if (!isLoggedIn || !storedAuth?.session?.accessToken) {
      setHasValidAuth(false);
      setFormError("Please sign in with your Customer account before submitting.");
      return;
    }

    if (currentStatus === "Pending" || currentStatus === "Approved") {
      setFormError(
        "You already have a pending or approved ambassador application."
      );
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedSocial = socialLinks.trim();
    const trimmedReason = reason.trim();
    const trimmedExperience = experience.trim();

    if (trimmedName.length < 2 || trimmedName.length > 150) {
      setFormError("Full name must be between 2 and 150 characters.");
      return;
    }
    if (
      trimmedPhone.length < 7 ||
      trimmedPhone.length > 35 ||
      !PHONE_PATTERN.test(trimmedPhone)
    ) {
      setFormError(
        "Phone number must be 7–35 characters and contain only digits, spaces, +, -, (, ), or ."
      );
      return;
    }
    if (trimmedSocial.length < 1 || trimmedSocial.length > 500) {
      setFormError(
        "Social profile link or handle must be between 1 and 500 characters."
      );
      return;
    }
    if (trimmedReason.length < 3 || trimmedReason.length > 2000) {
      setFormError("Reason must be between 3 and 2000 characters.");
      return;
    }
    if (trimmedExperience.length > 1500) {
      setFormError("Experience must not exceed 1500 characters.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitAmbassadorApplicationOnApi({
        fullName: trimmedName,
        phone: trimmedPhone,
        socialLinks: trimmedSocial,
        reason: trimmedReason,
        experience: trimmedExperience,
      });

      const created = res.application;
      setLatestApplication({
        id: created.id,
        customerId: created.customerId,
        fullName: created.fullName,
        email: profile.email,
        phone: created.phone,
        socialLinks: created.social,
        reason: created.reason,
        experience: created.experience || undefined,
        status: created.status,
        submittedAt: created.createdAt,
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setFormError(
          err.message ||
            "You already have a pending or approved ambassador application."
        );
        void loadApplicationStatus();
      } else if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.code === "UNAUTHORIZED")
      ) {
        setHasValidAuth(false);
        setFormError("Your session has expired. Please sign in again.");
      } else {
        setFormError(
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to submit application. Please try again."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex-1 max-w-4xl mx-auto w-full px-4 md:px-8 py-12">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
            Mindful Photography Partner Program
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
            Apply to Become an Ambassador
          </h1>
          <p className="text-sm md:text-base text-on-surface-variant mt-1">
            Applications are reviewed by the Admin Team.
          </p>
        </div>
        {hydrated && hasValidAuth && !isLoadingStatus && !statusError && (
          <StatusBadge status={currentStatus} />
        )}
      </div>

      {!hydrated ? (
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-8 text-center text-sm text-on-surface-variant">
          Loading application portal...
        </div>
      ) : !isLoggedIn || !hasValidAuth ? (
        <div className="bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-8 shadow-sm text-center flex flex-col items-center gap-4">
          <span className="w-12 h-12 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
            <UserCheck className="w-6 h-6" aria-hidden="true" />
          </span>
          <h2 className="font-headline text-2xl font-semibold text-primary">
            Sign In to Apply as an Ambassador
          </h2>
          {statusError && (
            <p
              role="alert"
              className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold max-w-md"
            >
              {statusError}
            </p>
          )}
          <p className="text-sm text-on-surface-variant max-w-md">
            Please sign in with your registered Customer account so we can link
            your Ambassador application to your profile and notify you when the
            Admin Team reviews it.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/customer/auth"
              className="px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
            >
              Customer Login / Register
            </Link>
          </div>
        </div>
      ) : isLoadingStatus ? (
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-8 text-center text-sm text-on-surface-variant">
          Checking your Ambassador application status...
        </div>
      ) : statusError ? (
        <div className="bg-surface-container-lowest rounded-xl border border-error/40 p-8 shadow-sm text-center flex flex-col items-center gap-4">
          <ShieldAlert className="w-10 h-10 text-error" aria-hidden="true" />
          <h2 className="font-headline text-2xl font-semibold text-primary">
            Unable to Load Application Status
          </h2>
          <p role="alert" className="text-sm text-on-error-container max-w-md">
            {statusError}
          </p>
          <button
            type="button"
            onClick={() => void loadApplicationStatus()}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : currentStatus === "Pending" ? (
        <div className="bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-8 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
                <Clock className="w-6 h-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-headline text-2xl font-semibold text-primary">
                  Application Submitted &amp; Pending Review
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Submitted on{" "}
                  {latestApplication?.submittedAt
                    ? new Date(latestApplication.submittedAt).toLocaleDateString(
                        "en-IN"
                      )
                    : "Today"}{" "}
                  · Submitted to Admin Team for review
                </p>
              </div>
            </div>
            <StatusBadge status="Pending" />
          </div>

          <p className="text-sm text-on-surface leading-relaxed">
            Thank you for applying to represent Mindful Photography. Duplicate
            pending submissions are prevented while the Admin Team reviews
            your profile and social portfolio.
          </p>

          {latestApplication && (
            <div className="p-4 rounded-xl bg-surface border border-outline-variant text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="font-label font-semibold text-primary block">
                  Applicant
                </span>
                <span className="text-on-surface-variant">
                  {latestApplication.fullName} ({profile.email})
                </span>
              </div>
              <div>
                <span className="font-label font-semibold text-primary block">
                  Social Media Links
                </span>
                <span className="text-on-surface-variant">
                  {latestApplication.socialLinks}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="font-label font-semibold text-primary block">
                  Application Reason
                </span>
                <span className="text-on-surface-variant">
                  {latestApplication.reason}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/profile?tab=ambassador"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
            >
              <span>Track Application in My Profile</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/products"
              className="px-6 py-2.5 rounded-full border border-outline-variant text-primary font-label text-sm font-semibold hover:bg-primary-container"
            >
              Continue Browsing Products
            </Link>
          </div>
        </div>
      ) : currentStatus === "Approved" ? (
        <div className="bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-8 shadow-sm flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-full bg-primary text-on-primary inline-flex items-center justify-center">
                <Award className="w-6 h-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-headline text-2xl font-semibold text-primary">
                  Your Ambassador Application Is Approved
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Your Customer account &amp; order history remain preserved.
                </p>
              </div>
            </div>
            <StatusBadge status="Approved" />
          </div>

          <p className="text-sm text-on-surface leading-relaxed">
            You now have full Ambassador Portal access! Sign in to the
            Ambassador Portal with your email{" "}
            <strong className="text-primary">{profile.email}</strong> to view
            your referral code and commission dashboard.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/ambassador"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold hover:opacity-95"
            >
              <span>Open Ambassador Portal</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/profile?tab=ambassador"
              className="px-6 py-2.5 rounded-full border border-outline-variant text-primary font-label text-sm font-semibold hover:bg-primary-container"
            >
              View Status in My Profile
            </Link>
          </div>
        </div>
      ) : (
        <div className="bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-6 md:p-8 shadow-sm">
          {currentStatus === "Rejected" && latestApplication && (
            <div className="mb-6 p-4 rounded-xl bg-error-container/50 border border-error/40 flex items-start gap-3">
              <ShieldAlert
                className="w-5 h-5 text-error shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs">
                <p className="font-label font-semibold text-on-error-container">
                  Previous Application Not Approved (
                  {latestApplication.reviewedAt
                    ? new Date(latestApplication.reviewedAt).toLocaleDateString(
                        "en-IN"
                      )
                    : new Date(
                        latestApplication.submittedAt
                      ).toLocaleDateString("en-IN")}
                  )
                </p>
                {latestApplication.reviewNotes && (
                  <p className="text-on-error-container/90 mt-1">
                    Admin note: {latestApplication.reviewNotes}
                  </p>
                )}
                <p className="text-on-error-container/80 mt-1">
                  You may update your portfolio details and submit a new
                  application below.
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            {formError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold"
              >
                {formError}
              </div>
            )}

            <p className="text-xs text-on-surface-variant bg-surface p-3 rounded-lg border border-outline-variant">
              Your application is linked to your signed-in account email (
              <strong className="text-primary">{profile.email}</strong>). Full
              name, phone number, social handle/link, reason, and experience are
              submitted for review.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Full Name <span className="text-error">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Account Email
                </span>
                <input
                  type="email"
                  readOnly
                  disabled
                  value={profile.email}
                  className="rounded-md border border-outline-variant bg-surface/60 px-3.5 py-2.5 text-sm text-on-surface-variant cursor-not-allowed"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Phone Number <span className="text-error">*</span>
                </span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Social Media Links <span className="text-error">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={socialLinks}
                  onChange={(e) => setSocialLinks(e.target.value)}
                  placeholder="https://instagram.com/yourhandle"
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-primary">
                Reason for becoming an Ambassador{" "}
                <span className="text-error">*</span>
              </span>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Share how you connect with couples, families, or photography communities..."
                className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-primary">
                Previous Experience (Optional)
              </span>
              <textarea
                rows={2}
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="e.g., Campus photography club lead, wedding styling, portrait workshops..."
                className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Link
                href="/profile?tab=ambassador"
                className="text-xs font-label font-semibold text-primary hover:underline"
              >
                Track Status in My Profile →
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? "Submitting..."
                    : "Submit Application to Admin"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
