"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AMBASSADOR_SESSION_KEY, getAmbassadorSession, getAmbassadorWorkspace, markAmbassadorNotificationRead, updateAmbassadorAccountProfile } from "@/lib/ambassador-demo";
import type { AmbassadorSession, AmbassadorWorkspace } from "@/lib/ambassador-demo";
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
    <div className="rounded-2xl border border-dashed border-[#E6E2DC] bg-white px-6 py-14 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EFEBE6] text-[#34312E]">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-sans text-xl font-semibold text-[#34312E]">{title}</h3>
      <p className="mx-auto mt-2 max-w-xl text-base leading-relaxed text-[#77736D]">{description}</p>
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
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [commissionSummary, setCommissionSummary] = useState<AmbassadorCommissionSummary | null>(null);
  const [commissionNotice, setCommissionNotice] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      const parsed = getAmbassadorSession();
      if (!parsed) {
        window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
        router.replace("/ambassador/auth");
        return;
      }

      setSession(parsed);
      const nextWorkspace = getAmbassadorWorkspace(parsed.ambassadorId);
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
      const nextWorkspace = getAmbassadorWorkspace(currentSession.ambassadorId);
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

  function handleSaveProfile() {
    if (!session) return;
    const result = updateAmbassadorAccountProfile(session.ambassadorId, profileDraft);
    if (!result.ok) {
      setProfileNotice(result.error || "Profile could not be updated.");
      return;
    }
    const updatedSession = getAmbassadorSession();
    if (updatedSession) setSession(updatedSession);
    const nextWorkspace = getAmbassadorWorkspace(session.ambassadorId);
    setWorkspace(nextWorkspace);
    setProfileDraft({
      name: nextWorkspace.profile.name,
      phone: nextWorkspace.profile.phone,
      city: nextWorkspace.profile.city,
      social: nextWorkspace.profile.social,
      bio: nextWorkspace.profile.bio,
    });
    setProfileNotice("Profile details updated successfully.");
    setIsProfileModalOpen(false);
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
        <p className="text-base text-[#77736D]">Opening your Ambassador workspace...</p>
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
        showcase: "Product Showcase",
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
                  { label: "Referred Customers", value: String(workspace?.customers.length ?? 0), note: "Only your referred customers", icon: Users },
                  { label: "Customer Orders", value: String(workspace?.orders.length ?? 0), note: "Only your attributed orders", icon: ClipboardList },
                  { label: "Pending Commission", value: (commissionSummary?.pendingCommission ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }), note: "2% on referred orders awaiting delivery or payment confirmation", icon: CircleDollarSign },
                  { label: "Paid Commission", value: (commissionSummary?.paidCommission ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }), note: "Payouts marked paid by Admin", icon: Wallet },
                ].map((metric) => {
                  const Icon = metric.icon;
                  return (
                    <article key={metric.label} className="min-w-0 admin-card p-3 shadow-sm sm:p-4 xl:p-5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFEBE6] text-[#34312E] sm:h-9 sm:w-9 xl:h-10 xl:w-10"><Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px] xl:h-5 xl:w-5" aria-hidden="true" /></span>
                      <p className="mt-3 break-words text-sm font-semibold text-[#77736D] sm:mt-4 sm:text-base">{metric.label}</p>
                      <p className="mt-1 font-sans text-2xl font-semibold text-[#34312E] sm:text-3xl">{metric.value}</p>
                      <p className="mt-1 break-words text-sm text-[#77736D] sm:text-base">{metric.note}</p>
                    </article>
                  );
                })}
              </section>

              <section className="admin-card p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-[#34312E]" aria-hidden="true" />
                  <h2 className="font-sans text-xl font-semibold text-[#34312E]">Referral Link & Code</h2>
                </div>
                <p className="mt-2 text-base text-[#77736D]">
                  Customers who register through your referral link and place orders will be listed in this workspace.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-lg bg-[#F7F6F3] px-3 py-2 text-sm font-semibold text-[#34312E]">Code: {session.referralCode}</span>
                  <button type="button" onClick={copyReferralLink} className="inline-flex items-center gap-2 rounded-full border border-[#E6E2DC] px-4 py-2 text-sm font-semibold text-[#34312E] hover:bg-[#EFEBE6]">
                    <Copy className="h-4 w-4" aria-hidden="true" /> Copy My Referral Link
                  </button>
                  {copied && <span className="text-sm font-semibold text-[#77736D]">Copied</span>}
                </div>
                <label className="mt-3 block max-w-2xl">
                  <span className="sr-only">Your referral link</span>
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== "undefined" ? `${window.location.origin}/?ref=${encodeURIComponent(session.referralCode)}` : `/?ref=${encodeURIComponent(session.referralCode)}`}
                    onFocus={(event) => event.currentTarget.select()}
                    className="w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-2 text-sm text-[#77736D]"
                    aria-label="Your referral link; select to copy manually"
                  />
                </label>
                {copyNotice && <p role="status" className="mt-2 text-sm font-semibold text-[#77736D]">{copyNotice}</p>}
              </section>
            </div>
          )}

          {activeSection === "customers" && (
            <section className="admin-card p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-sans text-xl font-semibold text-[#34312E]">Referred Customers</h2>
                <p className="mt-1 text-sm text-[#77736D]">Customers attributed to referral code {session.referralCode}.</p>
              </div>
              {(workspace?.customers.length ?? 0) === 0 ? (
                <EmptyState icon={Users} title="No referred customers yet" description="Customers who register using your referral link will appear here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-[#E6E2DC] text-xs text-[#77736D]">
                      <tr>
                        <th className="py-3 pr-3">Customer</th>
                        <th className="py-3 pr-3">Email</th>
                        <th className="py-3 pr-3">Phone</th>
                        <th className="py-3 pr-3">City</th>
                        <th className="py-3 pr-3">Registered</th>
                        <th className="py-3 pr-3">Orders</th>
                        <th className="py-3">Order Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {workspace?.customers.map((customer) => (
                        <tr key={customer.email}>
                          <td className="py-3 pr-3 font-semibold text-[#34312E]">{customer.name}</td>
                          <td className="py-3 pr-3">{customer.email}</td>
                          <td className="py-3 pr-3">{customer.phone || "—"}</td>
                          <td className="py-3 pr-3">{customer.city || "—"}</td>
                          <td className="py-3 pr-3">{customer.registeredAt || "—"}</td>
                          <td className="py-3 pr-3 tabular-nums">{customer.orderCount}</td>
                          <td className="py-3 tabular-nums">{customer.totalSpend.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeSection === "orders" && (
            <section className="admin-card p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-sans text-xl font-semibold text-[#34312E]">Referred Customer Orders</h2>
                <p className="mt-1 text-sm text-[#77736D]">Order progress for purchases attributed to {session.referralCode}.</p>
              </div>
              {(workspace?.orders.length ?? 0) === 0 ? (
                <EmptyState icon={ClipboardList} title="No customer orders yet" description="Orders placed by customers who registered through your referral link will appear here." />
              ) : (
                <div className="flex flex-col gap-3">
                  {workspace?.orders.map((order) => (
                    <article key={order.id} className="rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#77736D]">{order.orderNumber}</p>
                          <h3 className="mt-1 font-semibold text-[#34312E]">{order.items.map((item) => item.name).join(", ")}</h3>
                          <p className="mt-1 text-xs text-[#77736D]">{order.customerName} · {order.customerEmail} · {order.date}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-[#34312E]">{order.total.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                          <span className="mt-1 inline-block rounded-full bg-[#EFEBE6] px-3 py-1 text-xs font-semibold text-[#34312E]">{order.status}</span>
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
                    <p className="text-sm font-semibold text-[#77736D]">{item.label}</p>
                    <p className="mt-2 font-sans text-2xl font-semibold text-[#34312E]">{item.value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                  </article>
                ))}
              </section>
              <section className="admin-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="font-sans text-xl font-semibold text-[#34312E]">Commission Rules</h2><p className="mt-1 text-sm text-[#77736D]">2% of referred order value. Commission is earned only after customer payment is confirmed and the order reaches Delivered.</p></div>
                  <button type="button" disabled={!commissionSummary || commissionSummary.availableBalance <= 0} onClick={() => { if (!session) return; const result = requestAmbassadorPayout(session.ambassadorId, session.name, session.referralCode); setCommissionNotice(result.ok ? "Payout request submitted to Admin for processing." : result.error || "Payout request failed."); setCommissionSummary(getAmbassadorCommissionSummary(session.ambassadorId, session.referralCode)); }} className="rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-primary disabled:opacity-40">Request Payout</button>
                </div>
                {commissionNotice && <p role="status" className="mt-3 rounded-lg bg-[#EFEBE6] p-3 text-sm text-[#34312E]">{commissionNotice}</p>}
              </section>
              <section className="admin-card p-5 space-y-3">
                <h2 className="font-sans text-xl font-semibold text-[#34312E]">Referred Order Commissions</h2>
                {(commissionSummary?.rows.length ?? 0) === 0 ? <EmptyState icon={Wallet} title="No referred orders yet" description="Orders from customers using your referral code will appear here." /> : commissionSummary?.rows.map(row => (
                  <article key={row.order.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E2DC] pb-3 last:border-0">
                    <div><p className="font-mono text-xs text-[#77736D]">{row.order.orderNumber}</p><p className="font-semibold text-[#34312E]">{row.order.customerName} · {row.order.total.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className="text-xs text-[#77736D]">Payment: {row.order.paymentStatus || "Pending"} · Order: {row.order.status}</p></div>
                    <div className="text-right"><p className="font-semibold text-[#34312E]">{row.commission.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><span className="text-xs text-[#77736D]">{row.status}</span></div>
                  </article>
                ))}
              </section>
              <section className="admin-card p-5 space-y-3">
                <h2 className="font-sans text-xl font-semibold text-[#34312E]">Payout History</h2>
                {(commissionSummary?.payouts.length ?? 0) === 0 ? <p className="text-sm text-[#77736D]">No payout requests yet.</p> : commissionSummary?.payouts.map(payout => (
                  <article key={payout.id} className="border-b border-[#E6E2DC] pb-3 last:border-0"><div className="flex justify-between gap-3"><div><p className="font-semibold text-[#34312E]">{payout.id}</p><p className="text-xs text-[#77736D]">{new Date(payout.requestedAt).toLocaleString("en-IN")}{payout.transactionReference ? " · Ref: " + payout.transactionReference : ""}</p></div><div className="text-right"><p className="font-semibold text-[#34312E]">{payout.amount.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className="text-xs text-[#77736D]">{payout.status}</p></div></div></article>
                ))}
              </section>
            </div>
          )}

          {activeSection === "profile" && (
            <section className="admin-card p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EFEBE6] text-[#34312E]"><UserRound className="h-6 w-6" aria-hidden="true" /></span>
                  <div>
                    <h2 className="font-sans text-xl font-semibold text-[#34312E]">Personal Details</h2>
                    <p className="text-base text-[#77736D]">Your approved Ambassador account.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileNotice("");
                    setProfileDraft({
                      name: workspace?.profile.name ?? "",
                      phone: workspace?.profile.phone ?? "",
                      city: workspace?.profile.city ?? "",
                      social: workspace?.profile.social ?? "",
                      bio: workspace?.profile.bio ?? "",
                    });
                    setIsProfileModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-primary hover:bg-secondary"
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
                  <div key={item.label} className="rounded-lg bg-[#F7F6F3] p-4">
                    <p className="text-sm font-semibold text-[#77736D]">{item.label}</p>
                    <p className="mt-2 break-words text-sm text-[#34312E]">{item.value || "Not provided"}</p>
                  </div>
                ))}
                <div className="rounded-lg bg-[#F7F6F3] p-4 sm:col-span-2">
                  <p className="text-sm font-semibold text-[#77736D]">About</p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#34312E]">{workspace?.profile.bio || "Not provided"}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-[#F7F6F3] p-4"><p className="text-sm font-semibold text-[#77736D]">Email</p><p className="mt-1 break-all text-sm font-semibold text-[#34312E]">{session.email}</p></div>
                <div className="rounded-lg bg-[#F7F6F3] p-4"><p className="text-sm font-semibold text-[#77736D]">College / Campus</p><p className="mt-1 text-sm font-semibold text-[#34312E]">{workspace?.profile.college || session.college || "Not assigned"}</p></div>
                <div className="rounded-lg bg-[#F7F6F3] p-4"><p className="text-sm font-semibold text-[#77736D]">Referral identity</p><p className="mt-1 text-sm font-semibold text-[#34312E]">{session.referralCode}</p><p className="mt-1 text-xs text-[#77736D]">Assigned by the Manufacturer; cannot be changed here.</p></div>
              </div>
              {profileNotice && <p role="status" className="mt-4 rounded-lg bg-[#EFEBE6] p-3 text-sm text-[#34312E]">{profileNotice}</p>}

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
                    className="my-auto max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 id="ambassador-profile-dialog-title" className="font-sans text-xl font-semibold text-[#34312E]">Edit Personal Details</h3>
                        <p className="mt-1 text-sm text-[#77736D]">Update your Ambassador profile information.</p>
                      </div>
                      <button type="button" onClick={() => setIsProfileModalOpen(false)} className="rounded-full p-2 text-[#77736D] hover:bg-[#F7F6F3] hover:text-[#34312E]" aria-label="Close edit profile">
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <label className="block text-sm font-semibold text-[#77736D]">Name
                        <input value={profileDraft.name} onChange={(event) => setProfileDraft((current) => ({ ...current, name: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-3 text-sm text-[#34312E] outline-none focus:border-primary" />
                      </label>
                      <label className="block text-sm font-semibold text-[#77736D]">Phone
                        <input value={profileDraft.phone} onChange={(event) => setProfileDraft((current) => ({ ...current, phone: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-3 text-sm text-[#34312E] outline-none focus:border-primary" />
                      </label>
                      <label className="block text-sm font-semibold text-[#77736D]">City
                        <input value={profileDraft.city} onChange={(event) => setProfileDraft((current) => ({ ...current, city: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-3 text-sm text-[#34312E] outline-none focus:border-primary" />
                      </label>
                      <label className="block text-sm font-semibold text-[#77736D]">Social links
                        <input value={profileDraft.social} onChange={(event) => setProfileDraft((current) => ({ ...current, social: event.target.value }))} className="mt-2 w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-3 text-sm text-[#34312E] outline-none focus:border-primary" />
                      </label>
                      <label className="block text-sm font-semibold text-[#77736D] sm:col-span-2">About
                        <textarea value={profileDraft.bio} onChange={(event) => setProfileDraft((current) => ({ ...current, bio: event.target.value }))} rows={4} className="mt-2 w-full resize-y rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-3 py-3 text-sm text-[#34312E] outline-none focus:border-primary" />
                      </label>
                    </div>

                    <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
                      <button type="button" onClick={() => setIsProfileModalOpen(false)} className="rounded-full border border-[#E6E2DC] px-5 py-3 text-sm font-semibold text-[#34312E] hover:bg-[#F7F6F3]">
                        Cancel
                      </button>
                      <button type="button" onClick={handleSaveProfile} className="rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-primary hover:bg-secondary">
                        Save Changes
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
                <h2 className="font-sans text-xl font-semibold text-[#34312E]">Your Notifications</h2>
                {(workspace?.notifications.some((notification) => !notification.read) ?? false) && (
                  <button
                    type="button"
                    onClick={() => handleMarkNotificationRead()}
                    className="rounded-full border border-[#E6E2DC] bg-white px-4 py-2 text-sm font-semibold text-[#34312E] hover:bg-[#EFEBE6]"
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
                    className={`admin-card p-4 shadow-sm ${
                      !notification.read ? "border-[#B9AFA5] bg-[#FAF9F7]" : ""
                    }`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        {notification.thumbnailUrl ? (
                          <img
                            src={notification.thumbnailUrl}
                            alt={notification.title}
                            className="h-20 w-24 shrink-0 rounded-lg border border-[#E6E2DC] bg-[#FAF6EE] object-contain"
                          />
                        ) : notification.kind === "post" ? (
                          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg border border-[#E6E2DC] bg-[#EFEBE6] text-[#756B63]">
                            <FileText className="h-6 w-6" aria-hidden="true" />
                          </span>
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-[#34312E]">
                              {notification.title}
                            </h3>
                            {notification.kind === "post" && (
                              <span className="rounded-full border border-[#DCD6CF] bg-[#F7F6F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#625A53]">
                                {notification.postType === "text" || !notification.thumbnailUrl
                                  ? "Text Post"
                                  : "Gallery Post"}
                              </span>
                            )}
                            {notification.college && (
                              <span className="rounded-full bg-[#EFEBE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#5E5751]">
                                {notification.college}
                              </span>
                            )}
                            {!notification.read && (
                              <span className="rounded-full bg-[#34312E] px-2 py-0.5 text-[10px] font-semibold text-white">
                                New
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm leading-6 text-[#77736D]">
                            {notification.message}
                          </p>
                          {notification.excerpt && notification.postType === "text" && (
                            <p className="mt-2 line-clamp-3 whitespace-pre-wrap rounded-lg border border-[#EEEAE5] bg-[#FAF9F7] px-3 py-2 text-xs leading-5 text-[#45413D]">
                              {notification.excerpt}
                            </p>
                          )}
                          <p className="mt-1.5 text-xs text-[#77736D]">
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
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#34312E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#756B63]"
                          >
                            View Post
                          </Link>
                        )}
                        {notification.read ? (
                          <span className="rounded-full bg-[#F7F6F3] px-2.5 py-1 text-[11px] font-semibold text-[#77736D]">
                            Read
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleMarkNotificationRead(notification.id)
                            }
                            className="shrink-0 rounded-full bg-[#EFEBE6] px-3 py-1.5 text-[11px] font-semibold text-[#34312E] hover:bg-[#E6E2DC]"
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

          <p className="mt-6 text-center text-sm text-[#77736D]">
            Frontend-only preview. Demo activity is currently stored in this browser.
          </p>
    </AmbassadorShell>
  );
}
