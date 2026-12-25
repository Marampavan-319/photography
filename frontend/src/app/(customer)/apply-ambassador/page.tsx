"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Send,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { UserAvatar } from "@/components/shared/UserAvatar";
import { processCustomerPhotoUpload } from "@/lib/photoUpload";
import { isIndianMobile, isIndianPin } from "@/lib/customer-contact-validation";
import { DEFAULT_COLLEGES, listAvailableColleges } from "@/lib/portal-data";
import type { ApplicationStatus } from "@/types/store";

const OTHER_COLLEGE_VALUE = "__OTHER__";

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
  const { hydrated,sessionReady,profile } = useStore();
  return <ApplyAmbassadorInner key={hydrated && sessionReady ? profile.id : "ssr"} />;
}

function ApplyAmbassadorInner() {
  const {
    hydrated,
    isLoggedIn,
    sessionReady,customerDataStatus,loadCustomerResource,
    profile,
    submitAmbassadorApplication,
    getCustomerApplicationStatus,
  } = useStore();

  const availableColleges = hydrated
    ? listAvailableColleges()
    : DEFAULT_COLLEGES;

  const [fullName, setFullName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [selectedCollegeOption, setSelectedCollegeOption] = useState(
    DEFAULT_COLLEGES[0]
  );
  const [customCollegeName, setCustomCollegeName] = useState("");
  const [pincode, setPincode] = useState("");
  const [pincodeTouched, setPincodeTouched] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(
    profile.avatarUrl
  );
  const [socialLinks, setSocialLinks] = useState("");
  const [reason, setReason] = useState("");
  const [experience, setExperience] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting,setSubmitting]=useState(false);
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);

  const effectiveCollege = selectedCollegeOption || availableColleges[0] || "";
  const isOtherSelected = effectiveCollege === OTHER_COLLEGE_VALUE;
  const resolvedCollege = isOtherSelected
    ? customCollegeName.trim()
    : effectiveCollege;
  const isPincodeValid = isIndianPin(pincode);

  const appInfo = getCustomerApplicationStatus(
    isLoggedIn ? profile.email : email
  );
  const currentStatus = appInfo.status;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setPincodeTouched(true);

    if (isOtherSelected && customCollegeName.trim().length < 2) {
      setFormError("Please enter your college name.");
      return;
    }
    if (!isIndianMobile(phone)) { setFormError("Please enter a valid Indian mobile number."); return; }
    if (!isPincodeValid) {
      setFormError("Please enter a valid six-digit PIN code (not starting with zero).");
      return;
    }

    if(submitting||customerDataStatus.applications!=="ready")return;
    setSubmitting(true);
    const res = await submitAmbassadorApplication({
      fullName,
      email,
      phone,
      college: resolvedCollege,
      pincode,
      isCustomCollege: isOtherSelected,
      avatarUrl,
      socialLinks,
      reason,
      experience,
    });
    setSubmitting(false);
    if (!res.ok) {
      setFormError(res.error || "Unable to submit application.");
      return;
    }
    setSubmittedAppId(res.application?.id || "submitted");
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
        {hydrated && sessionReady && (!isLoggedIn || customerDataStatus.applications==="ready") && <StatusBadge status={currentStatus} />}
      </div>

      {/* Require Customer Login before applying */}
      {!sessionReady || (isLoggedIn && customerDataStatus.applications!=="ready") ? (
        <p role="status" className="text-sm text-on-surface-variant">{customerDataStatus.applications==="error"?"Could not load your application. ":"Loading your application..."}{customerDataStatus.applications==="error"&&<button type="button" className="underline" onClick={()=>void loadCustomerResource("applications").catch(()=>{})}>Retry</button>}</p>
      ) : !isLoggedIn ? (
        <div className="bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-8 shadow-sm text-center flex flex-col items-center gap-4">
          <span className="w-12 h-12 rounded-full bg-primary-container text-primary inline-flex items-center justify-center">
            <UserCheck className="w-6 h-6" aria-hidden="true" />
          </span>
          <h2 className="font-headline text-2xl font-semibold text-primary">
            Sign In to Apply as an Ambassador
          </h2>
          <p className="text-sm text-on-surface-variant max-w-md">
            Please sign in with your registered Customer account so we can link
            your Ambassador application to your profile and notify you when the Admin Team reviews it.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/auth"
              className="px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
            >
              Customer Login / Register
            </Link>
          </div>
        </div>
      ) : currentStatus === "Pending" || submittedAppId ? (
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
                  Submitted on {appInfo.latest?.submittedAt || "Today"} ·
                  Submitted to Admin Team for review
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

          {appInfo.latest && (
            <div className="p-4 rounded-xl bg-surface border border-outline-variant text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="font-label font-semibold text-primary block">
                  Applicant
                </span>
                <span className="text-on-surface-variant">
                  {appInfo.latest.fullName} ({appInfo.latest.email})
                </span>
              </div>
              <div>
                <span className="font-label font-semibold text-primary block">
                  Social Media Links
                </span>
                <span className="text-on-surface-variant">
                  {appInfo.latest.socialLinks}
                </span>
              </div>
              {appInfo.latest.college && (
                <div>
                  <span className="font-label font-semibold text-primary block">
                    College Name
                  </span>
                  <span className="text-on-surface-variant">
                    {appInfo.latest.college}
                    {appInfo.latest.isCustomCollege ? " (Newly entered)" : ""}
                  </span>
                </div>
              )}
              {appInfo.latest.pincode && (
                <div>
                  <span className="font-label font-semibold text-primary block">
                    Pincode
                  </span>
                  <span className="text-on-surface-variant">
                    {appInfo.latest.pincode}
                  </span>
                </div>
              )}
              <div className="sm:col-span-2">
                <span className="font-label font-semibold text-primary block">
                  Application Reason
                </span>
                <span className="text-on-surface-variant">
                  {appInfo.latest.reason}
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
          {currentStatus === "Rejected" && appInfo.latest && (
            <div className="mb-6 p-4 rounded-xl bg-error-container/50 border border-error/40 flex items-start gap-3">
              <ShieldAlert
                className="w-5 h-5 text-error shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-xs">
                <p className="font-label font-semibold text-on-error-container">
                  Previous Application Not Approved ({appInfo.latest.reviewedAt || appInfo.latest.submittedAt})
                </p>
                {appInfo.latest.reviewNotes && (
                  <p className="text-on-error-container/90 mt-1">
                    Admin note: {appInfo.latest.reviewNotes}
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

            {/* Profile Picture Upload */}
            <div className="p-4 rounded-xl bg-primary-container/35 border border-outline-variant flex flex-wrap items-center gap-4">
              <UserAvatar avatarUrl={avatarUrl} name={fullName} size="lg" />
              <div className="flex-1 min-w-0">
                <p className="font-label text-sm font-semibold text-primary">
                  Applicant Profile Picture
                </p>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Shown to the Admin Team during application review (JPG,
                  PNG, WebP up to 5 MB).
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-2.5">
                  <label
                    htmlFor="applyAmbPhoto"
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{avatarUrl ? "Replace Photo" : "Upload Photo"}</span>
                  </label>
                  <input
                    id="applyAmbPhoto"
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setFormError("");
                      const res = await processCustomerPhotoUpload(file, { verifyImage: true });
                      if (!res.ok) {
                        setFormError(res.error);
                        return;
                      }
                      setAvatarUrl(res.photo.dataUrl);
                    }}
                  />
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(undefined)}
                      className="text-xs font-label font-semibold text-error hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Full Name <span className="text-error">*</span>
                </span>
                <input name="application-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Email <span className="text-error">*</span>
                </span>
                <input name="application-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Phone Number <span className="text-error">*</span>
                </span>
                <input name="application-phone"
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
                <input name="application-social-links"
                  type="text"
                  required
                  value={socialLinks}
                  onChange={(e) => setSocialLinks(e.target.value)}
                  placeholder="https://instagram.com/yourhandle"
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-label text-xs font-semibold text-primary">
                  College Name <span className="text-error">*</span>
                </span>
                <select name="application-college"
                  required
                  value={effectiveCollege}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSelectedCollegeOption(nextVal);
                    if (nextVal !== OTHER_COLLEGE_VALUE) {
                      setCustomCollegeName("");
                    }
                    setFormError("");
                  }}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                >
                  {availableColleges.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                  <option value={OTHER_COLLEGE_VALUE}>Other</option>
                </select>
              </label>

              {isOtherSelected && (
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-xs font-semibold text-primary">
                    Enter Your College Name <span className="text-error">*</span>
                  </span>
                  <input name="application-custom-college"
                    type="text"
                    required
                    value={customCollegeName}
                    onChange={(e) => {
                      setFormError("");
                      setCustomCollegeName(e.target.value);
                    }}
                    placeholder="Type your college name"
                    className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                  />
                </label>
              )}

              <label className="flex flex-col gap-1 sm:col-span-2">
                <span className="font-label text-xs font-semibold text-primary">
                  Pincode <span className="text-error">*</span>
                </span>
                <input name="application-postal-code"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={pincode}
                  onChange={(e) => {
                    setFormError("");
                    setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  }}
                  onBlur={() => setPincodeTouched(true)}
                  placeholder="Enter your 6-digit pincode"
                  aria-invalid={pincodeTouched && !isPincodeValid}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm"
                />
                {pincodeTouched && !isPincodeValid && (
                  <span className="text-xs text-error">
                    Please enter a valid six-digit PIN code (not starting with zero).
                  </span>
                )}
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold text-primary">
                Reason for becoming an Ambassador{" "}
                <span className="text-error">*</span>
              </span>
              <textarea name="application-reason"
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
              <textarea name="application-experience"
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
                type="submit" disabled={submitting}
                className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Submit Application to Admin</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
