"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AMBASSADOR_SESSION_KEY, getAmbassadorSession, getAmbassadorWorkspace, markAmbassadorNotificationRead } from "@/lib/ambassador-demo";
import type { AmbassadorSession, AmbassadorWorkspace } from "@/lib/ambassador-demo";
import {
  clearStoredAmbassadorAuthSession,
  fetchAmbassadorProfileFromApi,
  fetchAmbassadorReferralsFromApi,
  mapServerAmbassadorToUiSession,
  readStoredAmbassadorAuthSession,
  updateAmbassadorProfileOnApi,
  type ServerAmbassadorReferralItem,
} from "@/lib/ambassadorApi";
import { ApiClientError } from "@/lib/apiClient";
import { getAmbassadorCommissionSummary, requestAmbassadorPayout, type AmbassadorCommissionSummary } from "@/lib/portal-data";
import { AmbassadorShell } from "@/components/AmbassadorShell";
import {
  Bell,
  CircleDollarSign,
  ClipboardList,
  FileText,
  Users,
  UserRound,
  Wallet,
  Link2,
  Copy,
  Pencil,
  X,
} from "lucide-react";

type Section =
  | "dashboard"
  | "customers"
  | "orders"
  | "commissions"
  | "profile"
  | "notifications"
  | "showcase";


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
    <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white px-6 py-14 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF4F0] text-[#FF5C35]">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-sans text-xl font-semibold text-[#111827]">{title}</h3>
      <p className="mx-auto mt-2 max-w-xl text-base leading-relaxed text-[#6B7280]">{description}</p>
    </div>
  );
}

export default function AmbassadorDashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [workspace, setWorkspace] = useState<AmbassadorWorkspace | null>(null);
  const [ready, setReady] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>("dashboard");
  const [copied, setCopied] = useState(false);
  const [copyNotice, setCopyNotice] = useState("");
  const [profileDraft, setProfileDraft] = useState({ name: "", phone: "", city: "", social: "", bio: "" });
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [commissionSummary, setCommissionSummary] = useState<AmbassadorCommissionSummary | null>(null);
  const [commissionNotice, setCommissionNotice] = useState("");
  const [serverReferrals, setServerReferrals] = useState<ServerAmbassadorReferralItem[]>([]);
  const [serverReferralTotal, setServerReferralTotal] = useState<number | null>(null);
  const [referralsError, setReferralsError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const storedAuth = readStoredAmbassadorAuthSession();
      const parsed = getAmbassadorSession();
      if (!storedAuth || !parsed) {
        clearStoredAmbassadorAuthSession();
        router.replace("/ambassador/auth");
        return;
      }

      setSession(parsed);
      const nextWorkspace = getAmbassadorWorkspace(parsed.ambassadorId, parsed);
      setWorkspace(nextWorkspace);
      setCommissionSummary(getAmbassadorCommissionSummary(parsed.ambassadorId, parsed.referralCode));
      setProfileDraft({
        name: nextWorkspace.profile.name,
        phone: nextWorkspace.profile.phone,
        city: nextWorkspace.profile.city,
        social: nextWorkspace.profile.social,
        bio: nextWorkspace.profile.bio,
      });
      const urlSection = new URLSearchParams(window.location.search).get("section");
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

      if (readStoredAmbassadorAuthSession()) {
        setReferralsError(null);
        void Promise.all([
          fetchAmbassadorProfileFromApi(),
          fetchAmbassadorReferralsFromApi(1, 50).catch((err) => {
            setReferralsError(
              err instanceof Error && err.message.trim()
                ? err.message
                : "Unable to load referred orders from the server."
            );
            return null;
          }),
        ])
          .then(([srvProfile, srvReferrals]) => {
            const uiSession = mapServerAmbassadorToUiSession(srvProfile);
            window.localStorage.setItem(AMBASSADOR_SESSION_KEY, JSON.stringify(uiSession));
            setSession(uiSession);
            setWorkspace((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                profile: {
                  ...prev.profile,
                  id: srvProfile.userId,
                  name: srvProfile.name || uiSession.name,
                  email: srvProfile.email,
                  phone: srvProfile.phone,
                  city: srvProfile.city,
                  social: srvProfile.social || prev.profile.social,
                  bio: srvProfile.experience || prev.profile.bio,
                  referralCode: srvProfile.referralCode,
                },
              };
            });
            setProfileDraft((prev) => ({
              ...prev,
              name: srvProfile.name || uiSession.name,
              phone: srvProfile.phone,
              city: srvProfile.city,
              social: srvProfile.social || prev.social,
              bio: srvProfile.experience || prev.bio,
            }));
            if (srvReferrals) {
              setServerReferrals(srvReferrals.items);
              setServerReferralTotal(srvReferrals.total);
            }
          })
          .catch((err) => {
            if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
              clearStoredAmbassadorAuthSession();
              router.replace("/ambassador/auth");
            }
          });
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [router]);

  useEffect(() => {
    if (!session) return;
    const refreshWorkspace = () => {
      const currentSession = getAmbassadorSession();
      if (!currentSession) {
        window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
        setSession(null);
        router.replace("/ambassador/auth");
        return;
      }
      const nextWorkspace = getAmbassadorWorkspace(currentSession.ambassadorId, currentSession);
      setWorkspace(nextWorkspace);
      setCommissionSummary(getAmbassadorCommissionSummary(currentSession.ambassadorId, currentSession.referralCode));
      setProfileDraft({
        name: nextWorkspace.profile.name,
        phone: nextWorkspace.profile.phone,
        city: nextWorkspace.profile.city,
        social: nextWorkspace.profile.social,
        bio: nextWorkspace.profile.bio,
      });
    };
    window.addEventListener("mp-portal-data-updated", refreshWorkspace);
    window.addEventListener("storage", refreshWorkspace);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refreshWorkspace);
      window.removeEventListener("storage", refreshWorkspace);
    };
  }, [session, router]);

  function handleMarkNotificationRead(notificationId?: string) {
    if (!session) return;
    setWorkspace(markAmbassadorNotificationRead(session.ambassadorId, notificationId));
  }

  async function handleSaveProfile() {
    if (!session || isSavingProfile) return;
    setProfileError("");
    setProfileNotice("");
    if (readStoredAmbassadorAuthSession()) {
      setIsSavingProfile(true);
      try {
        const updated = await updateAmbassadorProfileOnApi({
          name: profileDraft.name.trim(),
          phone: profileDraft.phone.trim(),
          city: profileDraft.city.trim(),
        });
        const uiSession = mapServerAmbassadorToUiSession(updated);
        window.localStorage.setItem(AMBASSADOR_SESSION_KEY, JSON.stringify(uiSession));
        setSession(uiSession);
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                profile: {
                  ...prev.profile,
                  name: updated.name || uiSession.name,
                  phone: updated.phone,
                  city: updated.city,
                },
              }
            : prev
        );
        setProfileNotice("Profile details updated successfully.");
        setIsProfileModalOpen(false);
        return;
      } catch (err) {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          clearStoredAmbassadorAuthSession();
          router.replace("/ambassador/auth");
          return;
        }
        setProfileError(
          err instanceof Error ? err.message : "Profile could not be updated."
        );
        return;
      } finally {
        setIsSavingProfile(false);
      }
    }
    clearStoredAmbassadorAuthSession();
    router.replace("/ambassador/auth");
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
        setCopyNotice("Copy is unavailable in this browser. Select the referral link below and copy it manually.");
      }
    }
  }

  if (!ready || !session) {
    return (
      <main className="min-h-[60vh] flex items-center justify-center px-4">
        <p className="text-base text-[#6B7280]">Opening your Ambassador workspace...</p>
      </main>
    );
  }

  const activeLabel = activeSection === "profile"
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

  return (
    <AmbassadorShell
      session={session}
      activeNav={activeSection === "profile" ? null : activeSection}
      unreadNotifications={workspace?.notifications.filter((notification) => !notification.read).length ?? 0}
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
              <section className="grid w-full min-w-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 2xl:grid-cols-4" aria-label="Ambassador overview">
                {[
                  { label: "Referred Customers", value: String(workspace?.customers.length ?? 0), note: "Only your referred customers", icon: Users, accent: "bg-[#EEF2FF] text-[#4F46E5]" },
                  { label: "Customer Orders", value: String(serverReferralTotal ?? workspace?.orders.length ?? 0), note: "Only your attributed orders", icon: ClipboardList, accent: "bg-[#FDF2F8] text-[#DB2777]" },
                  { label: "Pending Commission", value: (commissionSummary?.pendingCommission ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }), note: "2% on referred orders awaiting delivery or payment confirmation", icon: CircleDollarSign, accent: "bg-[#FFF4F0] text-[#FF5C35]" },
                  { label: "Paid Commission", value: (commissionSummary?.paidCommission ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }), note: "Payouts marked paid by Admin", icon: Wallet, accent: "bg-[#E6F7EE] text-[#1E9E63]" },
                ].map((metric) => {
                  const Icon = metric.icon;
                  return (
                    <article key={metric.label} className="min-w-0 admin-card p-3 sm:p-4 xl:p-5">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-xl sm:h-9 sm:w-9 xl:h-10 xl:w-10 ${metric.accent}`}><Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px] xl:h-5 xl:w-5" aria-hidden="true" /></span>
                      <p className="mt-3 break-words text-sm font-semibold text-[#6B7280] sm:mt-4 sm:text-base">{metric.label}</p>
                      <p className="mt-1 font-sans text-2xl font-semibold text-[#111827] sm:text-3xl">{metric.value}</p>
                      <p className="mt-1 break-words text-sm text-[#6B7280] sm:text-base">{metric.note}</p>
                    </article>
                  );
                })}
              </section>

              <section className="admin-card p-5">
                <div className="flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-[#4F46E5]" aria-hidden="true" />
                  <h2 className="font-sans text-xl font-semibold text-[#111827]">Referral Link & Code</h2>
                </div>
                <p className="mt-2 text-base text-[#6B7280]">
                  Customers who register through your referral link and place orders will be listed in this workspace.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-sm font-semibold text-[#111827]">Code: {session.referralCode}</span>
                  <button type="button" onClick={copyReferralLink} className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#e84e29]">
                    <Copy className="h-4 w-4" aria-hidden="true" /> Copy My Referral Link
                  </button>
                  {copied && <span className="text-sm font-semibold text-[#1E9E63]">Copied</span>}
                </div>
                <label className="mt-3 block max-w-2xl">
                  <span className="sr-only">Your referral link</span>
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== "undefined" ? `${window.location.origin}/?ref=${encodeURIComponent(session.referralCode)}` : `/?ref=${encodeURIComponent(session.referralCode)}`}
                    onFocus={(event) => event.currentTarget.select()}
                    className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-sm text-[#6B7280] outline-none focus:border-[#FF5C35]"
                    aria-label="Your referral link; select to copy manually"
                  />
                </label>
                {copyNotice && <p role="status" className="mt-2 text-sm font-semibold text-[#1E9E63]">{copyNotice}</p>}
              </section>
            </div>
          )}

          {activeSection === "customers" && (
            <section className="admin-card p-5">
              <div className="mb-4">
                <h2 className="font-sans text-xl font-semibold text-[#111827]">Referred Customers</h2>
                <p className="mt-1 text-sm text-[#6B7280]">Customers attributed to referral code {session.referralCode}.</p>
              </div>
              {(workspace?.customers.length ?? 0) === 0 ? (
                <EmptyState icon={Users} title="No referred customers yet" description="Customers who register using your referral link will appear here." />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Phone</th>
                        <th className="px-4 py-3">City</th>
                        <th className="px-4 py-3">Registered</th>
                        <th className="px-4 py-3">Orders</th>
                        <th className="px-4 py-3">Order Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] bg-white">
                      {workspace?.customers.map((customer) => (
                        <tr key={customer.email} className="transition-colors hover:bg-[#FFF4F0]/50">
                          <td className="px-4 py-3 font-semibold text-[#111827]">{customer.name}</td>
                          <td className="px-4 py-3 text-[#6B7280]">{customer.email}</td>
                          <td className="px-4 py-3 text-[#6B7280]">{customer.phone || "—"}</td>
                          <td className="px-4 py-3 text-[#6B7280]">{customer.city || "—"}</td>
                          <td className="px-4 py-3 text-[#6B7280]">{customer.registeredAt || "—"}</td>
                          <td className="px-4 py-3 tabular-nums text-[#111827]">{customer.orderCount}</td>
                          <td className="px-4 py-3 tabular-nums font-medium text-[#111827]">{customer.totalSpend.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeSection === "orders" && (
            <section className="admin-card p-5">
              <div className="mb-4">
                <h2 className="font-sans text-xl font-semibold text-[#111827]">Referred Customer Orders</h2>
                <p className="mt-1 text-sm text-[#6B7280]">Order progress for purchases attributed to {session.referralCode}.</p>
              </div>
              {referralsError ? (
                <div role="alert" className="rounded-lg border border-[#FF5C35]/30 bg-[#FFF4F0] p-4 text-sm font-semibold text-[#FF5C35]">
                  {referralsError}
                </div>
              ) : (workspace?.orders.length ?? 0) === 0 && serverReferrals.length === 0 ? (
                <EmptyState icon={ClipboardList} title="No customer orders yet" description="Orders placed by customers who registered through your referral link will appear here." />
              ) : serverReferrals.length > 0 && (workspace?.orders.length ?? 0) === 0 ? (
                <div className="flex flex-col gap-3">
                  {serverReferrals.map((ref) => (
                    <article key={ref.orderId} className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#6B7280]">Order ID: {ref.orderId}</p>
                          <p className="mt-1 text-xs text-[#6B7280]">
                            Attributed at {new Date(ref.createdAt).toLocaleString("en-IN")}
                          </p>
                        </div>
                        <span className="rounded-full bg-[#FFF4F0] px-3 py-1 text-xs font-semibold text-[#FF5C35]">
                          Attributed
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {workspace?.orders.map((order) => (
                    <article key={order.id} className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4 transition-colors hover:bg-[#FFF4F0]/40">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#6B7280]">{order.orderNumber}</p>
                          <h3 className="mt-1 font-semibold text-[#111827]">{order.items.map((item) => item.name).join(", ")}</h3>
                          <p className="mt-1 text-xs text-[#6B7280]">{order.customerName} · {order.customerEmail} · {order.date}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-[#111827]">{order.total.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                          <span className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-semibold ${order.status === "Delivered" ? "bg-[#E6F7EE] text-[#1E9E63]" : "bg-[#FFF4F0] text-[#FF5C35]"}`}>{order.status}</span>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeSection === "commissions" && (
            <div className="space-y-5">
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "Earned Commission", value: commissionSummary?.earnedCommission ?? 0 },
                  { label: "Pending Commission", value: commissionSummary?.pendingCommission ?? 0 },
                  { label: "Available to Request", value: commissionSummary?.availableBalance ?? 0 },
                  { label: "Paid Commission", value: commissionSummary?.paidCommission ?? 0 },
                ].map((item) => (
                  <article key={item.label} className="admin-card p-5">
                    <p className="text-sm font-semibold text-[#6B7280]">{item.label}</p>
                    <p className="mt-2 font-sans text-2xl font-semibold text-[#111827]">{item.value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                  </article>
                ))}
              </section>
              <section className="admin-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="font-sans text-xl font-semibold text-[#111827]">Commission Rules</h2><p className="mt-1 text-sm text-[#6B7280]">2% of referred order value. Commission is earned only after customer payment is confirmed and the order reaches Delivered.</p></div>
                  <button type="button" disabled={!commissionSummary || commissionSummary.availableBalance <= 0} onClick={() => { if (!session) return; const result = requestAmbassadorPayout(session.ambassadorId, session.name, session.referralCode); setCommissionNotice(result.ok ? "Payout request submitted to Admin for processing." : result.error || "Payout request failed."); setCommissionSummary(getAmbassadorCommissionSummary(session.ambassadorId, session.referralCode)); }} className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29] disabled:opacity-40">Request Payout</button>
                </div>
                {commissionNotice && <p role="status" className="mt-3 rounded-lg bg-[#E6F7EE] p-3 text-sm text-[#1E9E63]">{commissionNotice}</p>}
              </section>
              <section className="admin-card p-5 space-y-3">
                <h2 className="font-sans text-xl font-semibold text-[#111827]">Referred Order Commissions</h2>
                {(commissionSummary?.rows.length ?? 0) === 0 ? <EmptyState icon={Wallet} title="No referred orders yet" description="Orders from customers using your referral code will appear here." /> : commissionSummary?.rows.map(row => (
                  <article key={row.order.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3 last:border-0">
                    <div><p className="font-mono text-xs text-[#6B7280]">{row.order.orderNumber}</p><p className="font-semibold text-[#111827]">{row.order.customerName} · {row.order.total.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className="text-xs text-[#6B7280]">Payment: {row.order.paymentStatus || "Pending"} · Order: {row.order.status}</p></div>
                    <div className="text-right"><p className="font-semibold text-[#111827]">{row.commission.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${row.status === "Earned" ? "bg-[#E6F7EE] text-[#1E9E63]" : "bg-[#FFF4F0] text-[#FF5C35]"}`}>{row.status}</span></div>
                  </article>
                ))}
              </section>
              <section className="admin-card p-5 space-y-3">
                <h2 className="font-sans text-xl font-semibold text-[#111827]">Payout History</h2>
                {(commissionSummary?.payouts.length ?? 0) === 0 ? <p className="text-sm text-[#6B7280]">No payout requests yet.</p> : commissionSummary?.payouts.map(payout => (
                  <article key={payout.id} className="border-b border-[#E5E7EB] pb-3 last:border-0"><div className="flex justify-between gap-3"><div><p className="font-semibold text-[#111827]">{payout.id}</p><p className="text-xs text-[#6B7280]">{new Date(payout.requestedAt).toLocaleString("en-IN")}{payout.transactionReference ? " · Ref: " + payout.transactionReference : ""}</p></div><div className="text-right"><p className="font-semibold text-[#111827]">{payout.amount.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className={`text-xs font-semibold ${payout.status === "Paid" ? "text-[#1E9E63]" : "text-[#FF5C35]"}`}>{payout.status}</p></div></div></article>
                ))}
              </section>
            </div>
          )}

          {activeSection === "profile" && (
            <section className="admin-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#18181B] text-white"><UserRound className="h-6 w-6" aria-hidden="true" /></span>
                  <div>
                    <h2 className="font-sans text-xl font-semibold text-[#111827]">Personal Details</h2>
                    <p className="text-base text-[#6B7280]">Your approved Ambassador account.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileNotice("");
                    setProfileError("");
                    setProfileDraft({
                      name: workspace?.profile.name ?? "",
                      phone: workspace?.profile.phone ?? "",
                      city: workspace?.profile.city ?? "",
                      social: workspace?.profile.social ?? "",
                      bio: workspace?.profile.bio ?? "",
                    });
                    setIsProfileModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  Edit Profile
                </button>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  { label: "Name", value: workspace?.profile.name },
                  { label: "Phone", value: workspace?.profile.phone },
                  { label: "City", value: workspace?.profile.city },
                  { label: "Social links", value: workspace?.profile.social },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4">
                    <p className="text-sm font-semibold text-[#6B7280]">{item.label}</p>
                    <p className="mt-2 break-words text-sm text-[#111827]">{item.value || "Not provided"}</p>
                  </div>
                ))}
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4 sm:col-span-2">
                  <p className="text-sm font-semibold text-[#6B7280]">About</p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#111827]">{workspace?.profile.bio || "Not provided"}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4"><p className="text-sm font-semibold text-[#6B7280]">Email</p><p className="mt-1 break-all text-sm font-semibold text-[#111827]">{session.email}</p></div>
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4"><p className="text-sm font-semibold text-[#6B7280]">College / Campus</p><p className="mt-1 text-sm font-semibold text-[#111827]">{workspace?.profile.college || session.college || "Not assigned"}</p></div>
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4"><p className="text-sm font-semibold text-[#6B7280]">Referral identity</p><p className="mt-1 text-sm font-semibold text-[#111827]">{session.referralCode}</p><p className="mt-1 text-xs text-[#6B7280]">Assigned by the Manufacturer; cannot be changed here.</p></div>
              </div>
              {profileNotice && <p role="status" className="mt-4 rounded-lg bg-[#E6F7EE] p-3 text-sm text-[#1E9E63]">{profileNotice}</p>}

              {isProfileModalOpen && (
                <div
                  className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4"
                  role="presentation"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setIsProfileModalOpen(false);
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
                        <h3 id="ambassador-profile-dialog-title" className="font-sans text-xl font-semibold text-[#111827]">Edit Personal Details</h3>
                        <p className="mt-1 text-sm text-[#6B7280]">Update your Ambassador profile information.</p>
                      </div>
                      <button type="button" onClick={() => setIsProfileModalOpen(false)} className="rounded-full p-2 text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]" aria-label="Close edit profile">
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="block text-sm font-semibold text-[#6B7280]">Name
                        <input value={profileDraft.name} onChange={(event) => setProfileDraft((current) => ({ ...current, name: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]" />
                      </label>
                      <label className="block text-sm font-semibold text-[#6B7280]">Phone
                        <input value={profileDraft.phone} onChange={(event) => setProfileDraft((current) => ({ ...current, phone: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]" />
                      </label>
                      <label className="block text-sm font-semibold text-[#6B7280]">City
                        <input value={profileDraft.city} onChange={(event) => setProfileDraft((current) => ({ ...current, city: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]" />
                      </label>
                      <label className="block text-sm font-semibold text-[#6B7280]">Social links
                        <input value={profileDraft.social} onChange={(event) => setProfileDraft((current) => ({ ...current, social: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]" />
                      </label>
                      <label className="block text-sm font-semibold text-[#6B7280] sm:col-span-2">About
                        <textarea value={profileDraft.bio} onChange={(event) => setProfileDraft((current) => ({ ...current, bio: event.target.value }))} rows={4} className="mt-2 w-full resize-y rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-3 text-sm text-[#111827] outline-none focus:border-[#FF5C35]" />
                      </label>
                    </div>

                    {profileError && (
                      <p role="alert" className="mt-4 rounded-lg border border-[#FF5C35]/30 bg-[#FFF4F0] p-3 text-sm font-semibold text-[#FF5C35]">
                        {profileError}
                      </p>
                    )}

                    <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
                      <button type="button" onClick={() => setIsProfileModalOpen(false)} className="rounded-full border border-[#E5E7EB] bg-white px-5 py-3 text-sm font-semibold text-[#111827] hover:bg-[#F8F9FA]">
                        Cancel
                      </button>
                      <button type="button" disabled={isSavingProfile} onClick={handleSaveProfile} className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29] disabled:opacity-60">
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
                <h2 className="font-sans text-xl font-semibold text-[#111827]">Your Notifications</h2>
                {(workspace?.notifications.some((notification) => !notification.read) ?? false) && (
                  <button
                    type="button"
                    onClick={() => handleMarkNotificationRead()}
                    className="rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
                  >
                    Mark all as read
                  </button>
                )}
              </div>
              {(workspace?.notifications.length ?? 0) === 0 ? (
                <EmptyState icon={Bell} title="No notifications" description="New college posts, referred customers, and order-stage changes will appear here." />
              ) : (
                workspace?.notifications.map((notification) => (
                  <article
                    key={notification.id}
                    className={`admin-card p-4 ${
                      !notification.read ? "border-[#FF5C35]/40 bg-[#FFF4F0]/40" : ""
                    }`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        {notification.thumbnailUrl ? (
                          <img
                            src={notification.thumbnailUrl}
                            alt={notification.title}
                            className="h-20 w-24 shrink-0 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] object-contain"
                          />
                        ) : notification.kind === "post" ? (
                          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg border border-[#E5E7EB] bg-[#EEF2FF] text-[#4F46E5]">
                            <FileText className="h-6 w-6" aria-hidden="true" />
                          </span>
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-[#111827]">
                              {notification.title}
                            </h3>
                            {notification.kind === "post" && (
                              <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-0.5 text-[11px] font-semibold text-[#4F46E5]">
                                {notification.postType === "text" || !notification.thumbnailUrl
                                  ? "Text Post"
                                  : "Gallery Post"}
                              </span>
                            )}
                            {notification.college && (
                              <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#4F46E5]">
                                {notification.college}
                              </span>
                            )}
                            {!notification.read && (
                              <span className="rounded-full bg-[#FF5C35] px-2 py-0.5 text-[10px] font-semibold text-white">
                                New
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm leading-6 text-[#6B7280]">
                            {notification.message}
                          </p>
                          {notification.excerpt && notification.postType === "text" && (
                            <p className="mt-2 line-clamp-3 whitespace-pre-wrap rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-xs leading-5 text-[#111827]">
                              {notification.excerpt}
                            </p>
                          )}
                          <p className="mt-1.5 text-xs text-[#6B7280]">
                            Posted:{" "}
                            {new Date(
                              notification.postedAt || notification.createdAt
                            ).toLocaleString("en-IN")}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {notification.postId && (
                          <Link
                            href={`/ambassador/posts/${encodeURIComponent(
                              notification.postId
                            )}`}
                            onClick={() =>
                              handleMarkNotificationRead(notification.id)
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29]"
                          >
                            View Post
                          </Link>
                        )}
                        {notification.read ? (
                          <span className="rounded-full bg-[#F8F9FA] px-2.5 py-1 text-[11px] font-semibold text-[#6B7280]">
                            Read
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleMarkNotificationRead(notification.id)
                            }
                            className="shrink-0 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
                          >
                            Mark as read
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))
              )}
            </section>
          )}

          <p className="mt-6 text-center text-sm text-[#6B7280]">
            Frontend-only preview. Demo activity is currently stored in this browser.
          </p>
    </AmbassadorShell>
  );
}
