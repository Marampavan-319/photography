"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AMBASSADOR_SESSION_KEY,
  getAmbassadorSession,
  type AmbassadorSession,
} from "@/lib/ambassador-demo";
import {
  clearStoredAmbassadorAuthSession,
  fetchAmbassadorNotificationsFromApi,
  fetchAmbassadorProfileFromApi,
  fetchAmbassadorReferralsFromApi,
  isMatchingAmbassadorSession,
  mapServerAmbassadorToUiSession,
  readStoredAmbassadorAuthSession,
  updateAmbassadorProfileOnApi,
  type ServerAmbassadorNotificationItem,
  type ServerAmbassadorProfile,
  type ServerAmbassadorReferralItem,
} from "@/lib/ambassadorApi";
import { ApiClientError } from "@/lib/apiClient";
import { AmbassadorShell } from "@/components/AmbassadorShell";
import {
  Bell,
  CircleDollarSign,
  ClipboardList,
  Copy,
  Link2,
  Pencil,
  RefreshCw,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";

type Section =
  | "dashboard"
  | "profile"
  | "customers"
  | "orders"
  | "commissions"
  | "notifications"
  | "showcase";

const REFERRALS_PAGE_LIMIT = 20;
const NOTIFICATIONS_PAGE_LIMIT = 20;

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8F9FA] px-6 py-10 text-center">
      <Icon className="mx-auto h-7 w-7 text-[#6B7280]" aria-hidden="true" />
      <h3 className="mt-3 font-sans text-lg font-semibold text-[#111827]">
        {title}
      </h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-[#6B7280]">
        {description}
      </p>
    </div>
  );
}

export default function AmbassadorDashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [serverProfile, setServerProfile] =
    useState<ServerAmbassadorProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>("dashboard");
  const [copied, setCopied] = useState(false);
  const [copyNotice, setCopyNotice] = useState("");
  const [profileDraft, setProfileDraft] = useState({
    name: "",
    phone: "",
    city: "",
  });
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [serverReferrals, setServerReferrals] = useState<
    ServerAmbassadorReferralItem[]
  >([]);
  const [serverReferralTotal, setServerReferralTotal] = useState<number | null>(
    null
  );
  const [referralsPage, setReferralsPage] = useState(1);
  const [referralsTotalPages, setReferralsTotalPages] = useState(0);
  const [referralsLoading, setReferralsLoading] = useState(false);
  const [referralsError, setReferralsError] = useState<string | null>(null);

  const [serverNotifications, setServerNotifications] = useState<
    ServerAmbassadorNotificationItem[]
  >([]);
  const [notificationsPage, setNotificationsPage] = useState(1);
  const [notificationsTotalPages, setNotificationsTotalPages] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(
    null
  );

  const handleAuthRejection = useCallback(
    (err: unknown): boolean => {
      if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.status === 403)
      ) {
        clearStoredAmbassadorAuthSession();
        router.replace("/ambassador/auth");
        return true;
      }
      return false;
    },
    [router]
  );

  const loadReferrals = useCallback(
    async (page: number) => {
      if (!readStoredAmbassadorAuthSession()) {
        clearStoredAmbassadorAuthSession();
        router.replace("/ambassador/auth");
        return;
      }
      setReferralsLoading(true);
      setReferralsError(null);
      try {
        const res = await fetchAmbassadorReferralsFromApi(
          page,
          REFERRALS_PAGE_LIMIT
        );
        setServerReferrals(res.items);
        setServerReferralTotal(res.total);
        setReferralsPage(res.page);
        setReferralsTotalPages(res.totalPages);
      } catch (err) {
        if (handleAuthRejection(err)) return;
        setReferralsError(
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to load referred orders from the server."
        );
      } finally {
        setReferralsLoading(false);
      }
    },
    [handleAuthRejection, router]
  );

  const loadNotifications = useCallback(
    async (page: number) => {
      if (!readStoredAmbassadorAuthSession()) {
        clearStoredAmbassadorAuthSession();
        router.replace("/ambassador/auth");
        return;
      }
      setNotificationsLoading(true);
      setNotificationsError(null);
      try {
        const res = await fetchAmbassadorNotificationsFromApi(
          page,
          NOTIFICATIONS_PAGE_LIMIT
        );
        setServerNotifications(res.items);
        setNotificationsPage(res.page);
        setNotificationsTotalPages(res.totalPages);
      } catch (err) {
        if (handleAuthRejection(err)) return;
        setNotificationsError(
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to load notifications from the server."
        );
      } finally {
        setNotificationsLoading(false);
      }
    },
    [handleAuthRejection, router]
  );

  const loadProfile = useCallback(async () => {
    if (!readStoredAmbassadorAuthSession()) {
      clearStoredAmbassadorAuthSession();
      router.replace("/ambassador/auth");
      return;
    }
    setProfileLoading(true);
    setProfileLoadError(null);
    try {
      const srvProfile = await fetchAmbassadorProfileFromApi();
      const uiSession = mapServerAmbassadorToUiSession(srvProfile);
      window.localStorage.setItem(
        AMBASSADOR_SESSION_KEY,
        JSON.stringify(uiSession)
      );
      setSession(uiSession);
      setServerProfile(srvProfile);
      setProfileDraft({
        name: srvProfile.name || uiSession.name,
        phone: srvProfile.phone,
        city: srvProfile.city,
      });
    } catch (err) {
      if (handleAuthRejection(err)) return;
      setProfileLoadError(
        err instanceof Error && err.message.trim()
          ? err.message
          : "Unable to load your profile from the server."
      );
    } finally {
      setProfileLoading(false);
    }
  }, [handleAuthRejection, router]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const storedAuth = readStoredAmbassadorAuthSession();
      const parsed = getAmbassadorSession();
      if (!isMatchingAmbassadorSession(storedAuth, parsed)) {
        clearStoredAmbassadorAuthSession();
        router.replace("/ambassador/auth");
        return;
      }

      setSession(parsed);
      setProfileDraft({
        name: parsed.name,
        phone: "",
        city: "",
      });

      const urlSection = new URLSearchParams(window.location.search).get(
        "section"
      );
      if (
        urlSection === "dashboard" ||
        urlSection === "customers" ||
        urlSection === "orders" ||
        urlSection === "commissions" ||
        urlSection === "profile" ||
        urlSection === "notifications"
      ) {
        setActiveSection(urlSection);
      }
      setReady(true);

      void loadProfile();
      void loadReferrals(1);
      void loadNotifications(1);
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadNotifications, loadProfile, loadReferrals, router]);

  async function handleSaveProfile() {
    if (!session || isSavingProfile) return;
    setProfileError("");
    setProfileNotice("");

    if (!readStoredAmbassadorAuthSession()) {
      clearStoredAmbassadorAuthSession();
      router.replace("/ambassador/auth");
      return;
    }

    setIsSavingProfile(true);
    try {
      const updated = await updateAmbassadorProfileOnApi({
        name: profileDraft.name.trim(),
        phone: profileDraft.phone.trim(),
        city: profileDraft.city.trim(),
      });
      const uiSession = mapServerAmbassadorToUiSession(updated);
      window.localStorage.setItem(
        AMBASSADOR_SESSION_KEY,
        JSON.stringify(uiSession)
      );
      setSession(uiSession);
      setServerProfile(updated);
      setProfileDraft({
        name: updated.name || uiSession.name,
        phone: updated.phone,
        city: updated.city,
      });
      setProfileNotice("Profile details updated successfully.");
      setIsProfileModalOpen(false);
    } catch (err) {
      if (handleAuthRejection(err)) return;
      setProfileError(
        err instanceof Error ? err.message : "Profile could not be updated."
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function copyReferralLink() {
    if (!session?.referralCode) {
      setCopyNotice("Your referral link is not available right now.");
      return;
    }

    const referralUrl = new URL("/", window.location.origin);
    referralUrl.searchParams.set("ref", session.referralCode);
    const referralLink = referralUrl.toString();

    try {
      if (!navigator.clipboard?.writeText || !window.isSecureContext) {
        throw new Error("Clipboard access is unavailable.");
      }
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setCopyNotice("Referral link copied successfully.");
    } catch {
      try {
        const fallbackInput = document.createElement("textarea");
        fallbackInput.value = referralLink;
        fallbackInput.setAttribute("readonly", "");
        fallbackInput.style.position = "fixed";
        fallbackInput.style.opacity = "0";
        document.body.appendChild(fallbackInput);
        fallbackInput.select();
        const fallbackCopied = document.execCommand("copy");
        document.body.removeChild(fallbackInput);

        if (!fallbackCopied) throw new Error("Copy command was not accepted.");
        setCopied(true);
        setCopyNotice("Referral link copied successfully.");
      } catch {
        setCopied(false);
        setCopyNotice(
          "Copy is unavailable in this browser. Select the referral link below and copy it manually."
        );
      }
    }
  }

  if (!ready || !session) {
    return (
      <main className="min-h-[60vh] flex items-center justify-center px-4">
        <p className="text-base text-[#6B7280]">
          Opening your Ambassador workspace...
        </p>
      </main>
    );
  }

  const activeLabel =
    activeSection === "profile"
      ? "My Profile"
      : ({
          dashboard: "Dashboard",
          profile: "My Profile",
          customers: "Customer Details",
          orders: "Customer Orders",
          commissions: "Commission & Payments",
          notifications: "Notifications",
          showcase: "Our Product",
        } satisfies Record<Section, string>)[activeSection];

  const displayReferralCount = referralsLoading
    ? "..."
    : referralsError
      ? "Unavailable"
      : String(serverReferralTotal ?? 0);

  return (
    <AmbassadorShell
      session={session}
      activeNav={activeSection === "profile" ? null : activeSection}
      unreadNotifications={0}
      title={activeLabel}
      subtitle={`Welcome back, ${session.name}. Manage your Ambassador activity from here.`}
      onNavigate={(section) => {
        if (section === "showcase") {
          router.push("/ambassador/showcase");
          return;
        }
        setActiveSection(section);
      }}
      onProfileClick={() => setActiveSection("profile")}
    >
      {activeSection === "dashboard" && (
        <div className="space-y-6">
          <section
            className="grid w-full min-w-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 2xl:grid-cols-4"
            aria-label="Ambassador overview"
          >
            {[
              {
                label: "Referred Customers",
                value: "Unavailable",
                note: "Referred customer details require database view support.",
                icon: Users,
                accent: "bg-[#EEF2FF] text-[#4F46E5]",
              },
              {
                label: "Customer Orders",
                value: displayReferralCount,
                note: referralsError
                  ? "Unable to load attributed orders."
                  : "Attributed orders from server",
                icon: ClipboardList,
                accent: "bg-[#FDF2F8] text-[#DB2777]",
              },
              {
                label: "Pending Commission",
                value: "Unavailable",
                note: "Commission calculations require payment & order-total DB support.",
                icon: CircleDollarSign,
                accent: "bg-[#FFF4F0] text-[#FF5C35]",
              },
              {
                label: "Paid Commission",
                value: "Unavailable",
                note: "Payout history requires database payout table support.",
                icon: Wallet,
                accent: "bg-[#E6F7EE] text-[#1E9E63]",
              },
            ].map((metric) => {
              const Icon = metric.icon;
              return (
                <article
                  key={metric.label}
                  className="min-w-0 admin-card p-3 sm:p-4 xl:p-5"
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-xl sm:h-9 sm:w-9 xl:h-10 xl:w-10 ${metric.accent}`}
                  >
                    <Icon
                      className="h-4 w-4 sm:h-[18px] sm:w-[18px] xl:h-5 xl:w-5"
                      aria-hidden="true"
                    />
                  </span>
                  <p className="mt-3 break-words text-sm font-semibold text-[#6B7280] sm:mt-4 sm:text-base">
                    {metric.label}
                  </p>
                  <p className="mt-1 font-sans text-2xl font-semibold text-[#111827] sm:text-3xl">
                    {metric.value}
                  </p>
                  <p className="mt-1 break-words text-sm text-[#6B7280] sm:text-base">
                    {metric.note}
                  </p>
                </article>
              );
            })}
          </section>

          <section className="admin-card p-5">
            <div className="flex items-center gap-2">
              <Link2 className="h-5 w-5 text-[#4F46E5]" aria-hidden="true" />
              <h2 className="font-sans text-xl font-semibold text-[#111827]">
                Referral Link &amp; Code
              </h2>
            </div>
            <p className="mt-2 text-base text-[#6B7280]">
              Customers who register through your referral link and place orders
              will be attributed to your Ambassador account.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-sm font-semibold text-[#111827]">
                Code: {session.referralCode}
              </span>
              <button
                type="button"
                onClick={copyReferralLink}
                className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#e84e29]"
              >
                <Copy className="h-4 w-4" aria-hidden="true" /> Copy My
                Referral Link
              </button>
              {copied && (
                <span className="text-sm font-semibold text-[#1E9E63]">
                  Copied
                </span>
              )}
            </div>
            <label className="mt-3 block max-w-2xl">
              <span className="sr-only">Your referral link</span>
              <input
                type="text"
                readOnly
                value={
                  typeof window !== "undefined"
                    ? `${window.location.origin}/?ref=${encodeURIComponent(
                        session.referralCode
                      )}`
                    : `/?ref=${encodeURIComponent(session.referralCode)}`
                }
                onFocus={(event) => event.currentTarget.select()}
                className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-sm text-[#6B7280] outline-none focus:border-[#FF5C35]"
                aria-label="Your referral link; select to copy manually"
              />
            </label>
            {copyNotice && (
              <p role="status" className="mt-2 text-sm font-semibold text-[#1E9E63]">
                {copyNotice}
              </p>
            )}
          </section>
        </div>
      )}

      {activeSection === "customers" && (
        <section className="admin-card p-5">
          <div className="mb-4">
            <h2 className="font-sans text-xl font-semibold text-[#111827]">
              Referred Customers
            </h2>
            <p className="mt-1 text-sm text-[#6B7280]">
              Customers attributed to referral code {session.referralCode}.
            </p>
          </div>
          <EmptyState
            icon={Users}
            title="Referred customer details unavailable"
            description="Customer names, emails, and order spend require a dedicated database view under Ambassador RLS."
          />
        </section>
      )}

      {activeSection === "orders" && (
        <section className="admin-card p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-sans text-xl font-semibold text-[#111827]">
                Referred Customer Orders
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Order attributions recorded for referral code{" "}
                {session.referralCode}.
              </p>
            </div>
            {serverReferralTotal !== null && (
              <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-1 text-xs font-semibold text-[#111827]">
                Total: {serverReferralTotal}
              </span>
            )}
          </div>

          {referralsLoading ? (
            <p className="py-6 text-sm text-[#6B7280]">
              Loading attributed orders...
            </p>
          ) : referralsError ? (
            <div
              role="alert"
              className="rounded-lg border border-[#FF5C35]/30 bg-[#FFF4F0] p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-sm font-semibold text-[#FF5C35]">
                {referralsError}
              </p>
              <button
                type="button"
                onClick={() => void loadReferrals(referralsPage)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : serverReferrals.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No customer orders yet"
              description="Orders placed by customers using your referral code will appear here."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-3">
                {serverReferrals.map((ref) => (
                  <article
                    key={ref.orderId}
                    className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-[#6B7280]">
                          Order ID: {ref.orderId}
                        </p>
                        <p className="mt-1 text-xs text-[#6B7280]">
                          Attributed at{" "}
                          {new Date(ref.createdAt).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#FFF4F0] px-3 py-1 text-xs font-semibold text-[#FF5C35]">
                        Attributed
                      </span>
                    </div>
                  </article>
                ))}
              </div>

              {referralsTotalPages > 1 && (
                <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-4 text-sm">
                  <button
                    type="button"
                    disabled={referralsPage <= 1 || referralsLoading}
                    onClick={() => void loadReferrals(referralsPage - 1)}
                    className="rounded-full border border-[#E5E7EB] bg-white px-4 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="text-xs text-[#6B7280]">
                    Page {referralsPage} of {referralsTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={
                      referralsPage >= referralsTotalPages || referralsLoading
                    }
                    onClick={() => void loadReferrals(referralsPage + 1)}
                    className="rounded-full border border-[#E5E7EB] bg-white px-4 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {activeSection === "commissions" && (
        <div className="space-y-5">
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              "Earned Commission",
              "Pending Commission",
              "Available to Request",
              "Paid Commission",
            ].map((label) => (
              <article key={label} className="admin-card p-5">
                <p className="text-sm font-semibold text-[#6B7280]">{label}</p>
                <p className="mt-2 font-sans text-2xl font-semibold text-[#111827]">
                  Unavailable
                </p>
              </article>
            ))}
          </section>

          <section className="admin-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-sans text-xl font-semibold text-[#111827]">
                  Commission &amp; Payout Status
                </h2>
                <p className="mt-1 text-sm text-[#6B7280]">
                  Commission calculations and payout requests are unavailable
                  until database payment-status and payout tables are
                  configured.
                </p>
              </div>
              <button
                type="button"
                disabled
                className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
              >
                Request Payout
              </button>
            </div>
          </section>

          <section className="admin-card p-5 space-y-3">
            <h2 className="font-sans text-xl font-semibold text-[#111827]">
              Referred Order Commissions
            </h2>
            <EmptyState
              icon={Wallet}
              title="Commission breakdown unavailable"
              description="Order totals and payment statuses are not yet exposed to Ambassador accounts by the database."
            />
          </section>

          <section className="admin-card p-5 space-y-3">
            <h2 className="font-sans text-xl font-semibold text-[#111827]">
              Payout History
            </h2>
            <p className="text-sm text-[#6B7280]">
              Payout history is unavailable until database payout tracking is
              configured.
            </p>
          </section>
        </div>
      )}

      {activeSection === "profile" && (
        <section className="admin-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#18181B] text-white">
                <UserRound className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-sans text-xl font-semibold text-[#111827]">
                  Personal Details
                </h2>
                <p className="text-base text-[#6B7280]">
                  Your approved Ambassador account.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={!serverProfile || profileLoading}
              onClick={() => {
                setProfileNotice("");
                setProfileError("");
                setProfileDraft({
                  name: serverProfile?.name ?? "",
                  phone: serverProfile?.phone ?? "",
                  city: serverProfile?.city ?? "",
                });
                setIsProfileModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29] disabled:opacity-40"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit Profile
            </button>
          </div>

          {profileLoading && !serverProfile ? (
            <p className="mt-6 text-sm text-[#6B7280]">
              Loading profile details...
            </p>
          ) : profileLoadError ? (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-[#FF5C35]/30 bg-[#FFF4F0] p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-sm font-semibold text-[#FF5C35]">
                {profileLoadError}
              </p>
              <button
                type="button"
                onClick={() => void loadProfile()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            <>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              { label: "Name", value: serverProfile?.name ?? session.name },
              { label: "Phone", value: serverProfile?.phone },
              { label: "City", value: serverProfile?.city },
              { label: "Social links", value: serverProfile?.social },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4"
              >
                <p className="text-sm font-semibold text-[#6B7280]">
                  {item.label}
                </p>
                <p className="mt-2 break-words text-sm text-[#111827]">
                  {item.value || "Not provided"}
                </p>
              </div>
            ))}
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4 sm:col-span-2">
              <p className="text-sm font-semibold text-[#6B7280]">About</p>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#111827]">
                {serverProfile?.experience || "Not provided"}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <p className="text-sm font-semibold text-[#6B7280]">Email</p>
              <p className="mt-1 break-all text-sm font-semibold text-[#111827]">
                {serverProfile?.email ?? session.email}
              </p>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <p className="text-sm font-semibold text-[#6B7280]">
                College / Campus
              </p>
              <p className="mt-1 text-sm font-semibold text-[#111827]">
                Not assigned
              </p>
            </div>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <p className="text-sm font-semibold text-[#6B7280]">
                Referral identity
              </p>
              <p className="mt-1 text-sm font-semibold text-[#111827]">
                {serverProfile?.referralCode ?? session.referralCode}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Assigned by the platform; cannot be changed here.
              </p>
            </div>
          </div>
            </>
          )}
          {profileNotice && (
            <p
              role="status"
              className="mt-4 rounded-lg bg-[#E6F7EE] p-3 text-sm text-[#1E9E63]"
            >
              {profileNotice}
            </p>
          )}

          {isProfileModalOpen && (
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
              role="presentation"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget)
                  setIsProfileModalOpen(false);
              }}
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="ambassador-profile-dialog-title"
                className="my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl sm:p-7"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3
                      id="ambassador-profile-dialog-title"
                      className="font-sans text-xl font-semibold text-[#111827]"
                    >
                      Edit Personal Details
                    </h3>
                    <p className="mt-1 text-sm text-[#6B7280]">
                      Update your Name, Phone, and City. Application details
                      (Social links &amp; About) are read-only.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsProfileModalOpen(false)}
                    className="rounded-full p-2 text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]"
                    aria-label="Close edit profile"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-[#6B7280]">
                    Name
                    <input
                      value={profileDraft.name}
                      onChange={(event) =>
                        setProfileDraft((current) => ({
                          ...current,
                          name: event.target.value,
                        }))
                      }
                      className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#6B7280]">
                    Phone
                    <input
                      value={profileDraft.phone}
                      onChange={(event) =>
                        setProfileDraft((current) => ({
                          ...current,
                          phone: event.target.value,
                        }))
                      }
                      className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#6B7280]">
                    City
                    <input
                      value={profileDraft.city}
                      onChange={(event) =>
                        setProfileDraft((current) => ({
                          ...current,
                          city: event.target.value,
                        }))
                      }
                      className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#6B7280]">
                    Social links (Read-only)
                    <input
                      readOnly
                      disabled
                      value={serverProfile?.social ?? ""}
                      className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA]/70 px-3 py-3 text-sm text-[#6B7280] cursor-not-allowed"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-[#6B7280] sm:col-span-2">
                    About (Read-only)
                    <textarea
                      readOnly
                      disabled
                      value={serverProfile?.experience ?? ""}
                      rows={3}
                      className="mt-2 w-full resize-none rounded-lg border border-[#E5E7EB] bg-[#F8F9FA]/70 px-3 py-3 text-sm text-[#6B7280] cursor-not-allowed"
                    />
                  </label>
                </div>

                {profileError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg border border-[#FF5C35]/30 bg-[#FFF4F0] p-3 text-sm font-semibold text-[#FF5C35]"
                  >
                    {profileError}
                  </p>
                )}

                <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setIsProfileModalOpen(false)}
                    className="rounded-full border border-[#E5E7EB] bg-white px-5 py-3 text-sm font-semibold text-[#111827] hover:bg-[#F8F9FA]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSavingProfile}
                    onClick={handleSaveProfile}
                    className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29] disabled:opacity-60"
                  >
                    {isSavingProfile ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </section>
            </div>
          )}
        </section>
      )}

      {activeSection === "notifications" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-sans text-xl font-semibold text-[#111827]">
                Your Notifications
              </h2>
              <p className="text-xs text-[#6B7280]">
                Application status updates from the server. Persistent read
                tracking is not yet supported.
              </p>
            </div>
          </div>

          {notificationsLoading ? (
            <p className="py-6 text-sm text-[#6B7280]">
              Loading notifications...
            </p>
          ) : notificationsError ? (
            <div
              role="alert"
              className="rounded-lg border border-[#FF5C35]/30 bg-[#FFF4F0] p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-sm font-semibold text-[#FF5C35]">
                {notificationsError}
              </p>
              <button
                type="button"
                onClick={() => void loadNotifications(notificationsPage)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          ) : serverNotifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No notifications"
              description="Reviewed Ambassador application updates from the server will appear here."
            />
          ) : (
            <div className="space-y-3">
              {serverNotifications.map((notification) => (
                <article key={notification.id} className="admin-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-[#111827]">
                          {notification.title}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            notification.type === "approved"
                              ? "bg-[#E6F7EE] text-[#1E9E63]"
                              : "bg-[#FFF4F0] text-[#FF5C35]"
                          }`}
                        >
                          {notification.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-6 text-[#6B7280]">
                        {notification.message}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6B7280]">
                        Application ID: {notification.applicationId} ·{" "}
                        {new Date(notification.createdAt).toLocaleString(
                          "en-IN"
                        )}
                      </p>
                    </div>
                  </div>
                </article>
              ))}

              {notificationsTotalPages > 1 && (
                <div className="flex items-center justify-between pt-2 text-sm">
                  <button
                    type="button"
                    disabled={notificationsPage <= 1 || notificationsLoading}
                    onClick={() =>
                      void loadNotifications(notificationsPage - 1)
                    }
                    className="rounded-full border border-[#E5E7EB] bg-white px-4 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40 cursor-pointer"
                  >
                    Previous
                  </button>
                  <span className="text-xs text-[#6B7280]">
                    Page {notificationsPage} of {notificationsTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={
                      notificationsPage >= notificationsTotalPages ||
                      notificationsLoading
                    }
                    onClick={() =>
                      void loadNotifications(notificationsPage + 1)
                    }
                    className="rounded-full border border-[#E5E7EB] bg-white px-4 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <p className="mt-6 text-center text-sm text-[#6B7280]">
        Authenticated Ambassador workspace.
      </p>
    </AmbassadorShell>
  );
}
