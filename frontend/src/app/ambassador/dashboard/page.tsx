"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AMBASSADOR_SESSION_KEY, getAmbassadorSession, getAmbassadorWorkspace, updateAmbassadorAccountProfile } from "@/lib/ambassador-demo";
import type { AmbassadorSession, AmbassadorWorkspace } from "@/lib/ambassador-demo";
import { getAmbassadorCommissionSummary, requestAmbassadorPayout, type AmbassadorCommissionSummary } from "@/lib/portal-data";
import {
  Bell,
  CircleDollarSign,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Users,
  UserRound,
  Wallet,
  Link2,
  Copy,
  Menu,
  ArrowLeft,
  Package,
} from "lucide-react";

type Section =
  | "dashboard"
  | "customers"
  | "orders"
  | "commissions"
  | "profile"
  | "notifications"
  | "showcase";

const navigation: { id: Section; label: string; icon: React.ElementType }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "customers", label: "Customer Details", icon: Users },
  { id: "orders", label: "Customer Orders", icon: ClipboardList },
  { id: "commissions", label: "Commission & Payments", icon: Wallet },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "showcase", label: "Product Showcase", icon: Package },
];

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
    <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest px-6 py-14 text-center">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-primary">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </span>
      <h3 className="mt-4 font-headline text-xl font-semibold text-primary">{title}</h3>
      <p className="mx-auto mt-2 max-w-xl text-base leading-relaxed text-on-surface-variant">{description}</p>
    </div>
  );
}

export default function AmbassadorDashboardPage() {
  const router = useRouter();
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [workspace, setWorkspace] = useState<AmbassadorWorkspace | null>(null);
  const [ready, setReady] = useState(false);
  const [activeSection, setActiveSection] = useState<Section>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ name: "", phone: "", city: "", social: "", bio: "" });
  const [profileNotice, setProfileNotice] = useState("");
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
  }

  function handleLogout() {
    window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
    router.replace("/ambassador/auth");
  }

  async function copyReferralLink() {
    const referralLink = `${window.location.origin}/?ref=${session?.referralCode ?? ""}`;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  if (!ready || !session) {
    return (
      <main className="min-h-[60vh] flex items-center justify-center px-4">
        <p className="text-base text-on-surface-variant">Opening your Ambassador workspace...</p>
      </main>
    );
  }

  const activeLabel = activeSection === "profile" ? "My Profile" : navigation.find((item) => item.id === activeSection)?.label ?? "Dashboard";

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <header className="sticky top-0 z-30 h-[76px] border-b-4 border-tertiary border-gold-frame bg-surface-container-lowest">
        <div className="box-border flex h-full w-full min-w-0 items-center justify-between gap-4 pl-4 pr-8 md:pl-8 md:pr-12 lg:pl-8 lg:pr-16">
          <div>
            <p className="font-headline text-xl font-semibold text-primary">Mindful Photography</p>
            <p className="text-base font-semibold text-secondary">Ambassador Workspace</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveSection("profile");
              setMobileNavOpen(false);
            }}
            aria-label="Open my profile"
            className="flex shrink-0 items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary-container sm:px-4 sm:text-base"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container text-primary">
              <UserRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="max-w-[120px] truncate sm:max-w-none">{session.name}</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pt-5 md:px-8 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-expanded={mobileNavOpen}
          aria-controls="ambassador-main-menu"
          className="inline-flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 text-base font-semibold text-primary shadow-sm"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          Open Main Menu
        </button>
      </div>

      {mobileNavOpen && (
        <button
          type="button"
          aria-label="Close main menu overlay"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      <div className="grid w-full min-w-0 max-w-none grid-cols-1 gap-6 overflow-x-hidden px-4 py-6 md:px-8 lg:ml-[300px] lg:w-[calc(100%-300px)] lg:px-8 xl:px-10 2xl:px-14">
        <aside
          id="ambassador-main-menu"
          className={`fixed inset-y-0 left-0 z-50 w-[min(20rem,85vw)] overflow-y-auto rounded-r-2xl border-r border-outline-variant bg-surface-container-lowest p-3 shadow-xl transition-transform duration-300 ease-in-out lg:fixed lg:top-[76px] lg:bottom-0 lg:left-0 lg:z-40 lg:h-[calc(100vh-76px)] lg:w-[300px] lg:translate-x-0 lg:rounded-none lg:border-y-0 lg:border-l-0 lg:shadow-none ${mobileNavOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        >
          <div className="flex items-center justify-between px-3 py-3">
            <p className="text-base font-semibold uppercase tracking-wider text-on-surface-variant">Main menu</p>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close main menu"
              className="rounded-lg p-2 text-primary hover:bg-primary-container lg:hidden"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <nav className="grid gap-3" aria-label="Ambassador menu">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === "showcase") {
                      router.push("/ambassador/showcase");
                      return;
                    }
                    setActiveSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-4 text-left text-base font-semibold transition-colors ${active ? "bg-primary text-on-primary shadow-sm" : "text-on-surface-variant hover:bg-primary-container hover:text-primary"}`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </button>
              );
            })}
          </nav>
          <div className="mt-6 border-t border-outline-variant pt-4">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-4 text-left text-base font-semibold text-on-surface-variant transition-colors hover:bg-primary-container hover:text-primary"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </aside>

        <main className="w-full min-w-0">
          <div className="mb-6">
            <p className="text-base font-semibold uppercase tracking-wider text-secondary">Ambassador Portal</p>
            <h1 className="mt-1 font-headline text-4xl font-semibold text-primary">{activeLabel}</h1>
            <p className="mt-2 text-base text-on-surface-variant">
              Welcome back, {session.name}. Manage your Ambassador activity from here.
            </p>
          </div>

          {activeSection === "dashboard" && (
            <div className="space-y-6">
              <section className="rounded-2xl bg-gradient-to-br from-primary via-secondary to-primary p-6 text-on-primary shadow-sm sm:p-8">
                <p className="text-base font-semibold text-on-primary/80">Your Ambassador account</p>
                <h2 className="mt-2 font-headline text-2xl font-semibold sm:text-3xl">Welcome to your workspace</h2>
                <p className="mt-2 max-w-2xl text-base leading-relaxed text-on-primary/85">
                  Track referred customers and orders, view your 2% commission, and request payouts after customer payment is confirmed and delivery is complete.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="button" onClick={() => setActiveSection("customers")} className="rounded-full bg-gold-shimmer px-5 py-2.5 text-base font-semibold text-on-tertiary hover:opacity-95">View Customers</button>
                  <button type="button" onClick={() => setActiveSection("commissions")} className="rounded-full border border-tertiary px-5 py-2.5 text-base font-semibold text-on-primary hover:bg-white/10">Commission & Payments</button>
                </div>
              </section>

              <section className="grid w-full min-w-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 2xl:grid-cols-4" aria-label="Ambassador overview">
                {[
                  { label: "Referred Customers", value: String(workspace?.customers.length ?? 0), note: "Only your referred customers", icon: Users },
                  { label: "Customer Orders", value: String(workspace?.orders.length ?? 0), note: "Only your attributed orders", icon: ClipboardList },
                  { label: "Pending Commission", value: (commissionSummary?.pendingCommission ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }), note: "2% on referred orders awaiting delivery or payment confirmation", icon: CircleDollarSign },
                  { label: "Paid Commission", value: (commissionSummary?.paidCommission ?? 0).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }), note: "Payouts marked paid by the Manufacturer", icon: Wallet },
                ].map((metric) => {
                  const Icon = metric.icon;
                  return (
                    <article key={metric.label} className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 shadow-sm sm:p-4 xl:p-5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-container text-primary sm:h-9 sm:w-9 xl:h-10 xl:w-10"><Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px] xl:h-5 xl:w-5" aria-hidden="true" /></span>
                      <p className="mt-3 break-words text-sm font-semibold text-on-surface-variant sm:mt-4 sm:text-base">{metric.label}</p>
                      <p className="mt-1 font-headline text-2xl font-semibold text-primary sm:text-3xl">{metric.value}</p>
                      <p className="mt-1 break-words text-sm text-on-surface-variant sm:text-base">{metric.note}</p>
                    </article>
                  );
                })}
              </section>

              <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h2 className="font-headline text-xl font-semibold text-primary">Referral Link & Code</h2>
                </div>
                <p className="mt-2 text-base text-on-surface-variant">
                  Customers who register through your referral link and place orders will be listed in this workspace.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="rounded-lg bg-surface px-3 py-2 text-sm font-semibold text-primary">Code: {session.referralCode}</span>
                  <button type="button" onClick={copyReferralLink} className="inline-flex items-center gap-2 rounded-full border border-outline-variant px-4 py-2 text-sm font-semibold text-primary hover:bg-primary-container">
                    <Copy className="h-4 w-4" aria-hidden="true" /> Copy My Referral Link
                  </button>
                  {copied && <span className="text-sm font-semibold text-secondary">Copied</span>}
                </div>
              </section>
            </div>
          )}

          {activeSection === "customers" && (
            <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-headline text-xl font-semibold text-primary">Referred Customers</h2>
                <p className="mt-1 text-sm text-on-surface-variant">Customers attributed to referral code {session.referralCode}.</p>
              </div>
              {(workspace?.customers.length ?? 0) === 0 ? (
                <EmptyState icon={Users} title="No referred customers yet" description="Customers who register using your referral link will appear here." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-outline-variant text-xs text-secondary">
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
                          <td className="py-3 pr-3 font-semibold text-primary">{customer.name}</td>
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
            <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-headline text-xl font-semibold text-primary">Referred Customer Orders</h2>
                <p className="mt-1 text-sm text-on-surface-variant">Order progress for purchases attributed to {session.referralCode}.</p>
              </div>
              {(workspace?.orders.length ?? 0) === 0 ? (
                <EmptyState icon={ClipboardList} title="No customer orders yet" description="Orders placed by customers who registered through your referral link will appear here." />
              ) : (
                <div className="flex flex-col gap-3">
                  {workspace?.orders.map((order) => (
                    <article key={order.id} className="rounded-lg border border-outline-variant bg-surface p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-secondary">{order.orderNumber}</p>
                          <h3 className="mt-1 font-semibold text-primary">{order.items.map((item) => item.name).join(", ")}</h3>
                          <p className="mt-1 text-xs text-on-surface-variant">{order.customerName} · {order.customerEmail} · {order.date}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-primary">{order.total.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                          <span className="mt-1 inline-block rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary">{order.status}</span>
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
                  <article key={item.label} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
                    <p className="text-sm font-semibold text-on-surface-variant">{item.label}</p>
                    <p className="mt-2 font-headline text-2xl font-semibold text-primary">{item.value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                  </article>
                ))}
              </section>
              <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="font-headline text-xl font-semibold text-primary">Commission Rules</h2><p className="mt-1 text-sm text-on-surface-variant">2% of referred order value. Commission is earned only after customer payment is confirmed and the order reaches Delivered.</p></div>
                  <button type="button" disabled={!commissionSummary || commissionSummary.availableBalance <= 0} onClick={() => { if (!session) return; const result = requestAmbassadorPayout(session.ambassadorId, session.name, session.referralCode); setCommissionNotice(result.ok ? "Payout request submitted to Admin for processing." : result.error || "Payout request failed."); setCommissionSummary(getAmbassadorCommissionSummary(session.ambassadorId, session.referralCode)); }} className="rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-primary disabled:opacity-40">Request Payout</button>
                </div>
                {commissionNotice && <p role="status" className="mt-3 rounded-lg bg-primary-container p-3 text-sm text-primary">{commissionNotice}</p>}
              </section>
              <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-3">
                <h2 className="font-headline text-xl font-semibold text-primary">Referred Order Commissions</h2>
                {(commissionSummary?.rows.length ?? 0) === 0 ? <EmptyState icon={Wallet} title="No referred orders yet" description="Orders from customers using your referral code will appear here." /> : commissionSummary?.rows.map(row => (
                  <article key={row.order.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3 last:border-0">
                    <div><p className="font-mono text-xs text-secondary">{row.order.orderNumber}</p><p className="font-semibold text-primary">{row.order.customerName} · {row.order.total.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className="text-xs text-on-surface-variant">Payment: {row.order.paymentStatus || "Pending"} · Order: {row.order.status}</p></div>
                    <div className="text-right"><p className="font-semibold text-primary">{row.commission.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><span className="text-xs text-on-surface-variant">{row.status}</span></div>
                  </article>
                ))}
              </section>
              <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 space-y-3">
                <h2 className="font-headline text-xl font-semibold text-primary">Payout History</h2>
                {(commissionSummary?.payouts.length ?? 0) === 0 ? <p className="text-sm text-on-surface-variant">No payout requests yet.</p> : commissionSummary?.payouts.map(payout => (
                  <article key={payout.id} className="border-b border-outline-variant pb-3 last:border-0"><div className="flex justify-between gap-3"><div><p className="font-semibold text-primary">{payout.id}</p><p className="text-xs text-on-surface-variant">{new Date(payout.requestedAt).toLocaleString("en-IN")}{payout.transactionReference ? " · Ref: " + payout.transactionReference : ""}</p></div><div className="text-right"><p className="font-semibold text-primary">{payout.amount.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className="text-xs text-on-surface-variant">{payout.status}</p></div></div></article>
                ))}
              </section>
            </div>
          )}

          {activeSection === "profile" && (
            <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-primary"><UserRound className="h-6 w-6" aria-hidden="true" /></span>
                <div>
                  <h2 className="font-headline text-xl font-semibold text-primary">Personal Details</h2>
                  <p className="text-base text-on-surface-variant">Your approved Ambassador account.</p>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-on-surface-variant">Name
                  <input value={profileDraft.name} onChange={(event) => setProfileDraft((current) => ({ ...current, name: event.target.value }))} className="mt-2 w-full rounded-lg border border-outline-variant bg-surface px-3 py-3 text-sm text-on-surface outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-semibold text-on-surface-variant">Phone
                  <input value={profileDraft.phone} onChange={(event) => setProfileDraft((current) => ({ ...current, phone: event.target.value }))} className="mt-2 w-full rounded-lg border border-outline-variant bg-surface px-3 py-3 text-sm text-on-surface outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-semibold text-on-surface-variant">City
                  <input value={profileDraft.city} onChange={(event) => setProfileDraft((current) => ({ ...current, city: event.target.value }))} className="mt-2 w-full rounded-lg border border-outline-variant bg-surface px-3 py-3 text-sm text-on-surface outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-semibold text-on-surface-variant">Social links
                  <input value={profileDraft.social} onChange={(event) => setProfileDraft((current) => ({ ...current, social: event.target.value }))} className="mt-2 w-full rounded-lg border border-outline-variant bg-surface px-3 py-3 text-sm text-on-surface outline-none focus:border-primary" />
                </label>
                <label className="block text-sm font-semibold text-on-surface-variant sm:col-span-2">About
                  <textarea value={profileDraft.bio} onChange={(event) => setProfileDraft((current) => ({ ...current, bio: event.target.value }))} rows={3} className="mt-2 w-full resize-y rounded-lg border border-outline-variant bg-surface px-3 py-3 text-sm text-on-surface outline-none focus:border-primary" />
                </label>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-surface p-4"><p className="text-sm font-semibold text-on-surface-variant">Email</p><p className="mt-1 break-all text-sm font-semibold text-primary">{session.email}</p></div>
                <div className="rounded-lg bg-surface p-4"><p className="text-sm font-semibold text-on-surface-variant">Referral identity</p><p className="mt-1 text-sm font-semibold text-primary">{session.referralCode}</p><p className="mt-1 text-xs text-on-surface-variant">Assigned by the Manufacturer; cannot be changed here.</p></div>
              </div>
              {profileNotice && <p role="status" className="mt-4 rounded-lg bg-primary-container p-3 text-sm text-primary">{profileNotice}</p>}
              <div className="mt-4 flex justify-end"><button type="button" onClick={handleSaveProfile} className="rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-primary hover:bg-secondary">Save profile</button></div>
            </section>
          )}

          {activeSection === "notifications" && (
            <section className="space-y-3">
              {(workspace?.notifications.length ?? 0) === 0 ? (
                <EmptyState icon={Bell} title="No notifications" description="New referred customers and order-stage changes will appear here." />
              ) : (
                workspace?.notifications.map((notification) => (
                  <article key={notification.id} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-semibold text-primary">{notification.title}</h2>
                        <p className="mt-1 text-sm leading-6 text-on-surface-variant">{notification.message}</p>
                        <p className="mt-2 text-xs text-secondary">{new Date(notification.createdAt).toLocaleString("en-IN")}</p>
                      </div>
                      {!notification.read && <span className="rounded-full bg-primary-container px-2.5 py-1 text-[11px] font-semibold text-primary">New</span>}
                    </div>
                  </article>
                ))
              )}
            </section>
          )}

          <p className="mt-6 text-center text-base text-on-surface-variant">
            Frontend-only preview. Secure authentication and shared account data will be connected by the backend.
          </p>
        </main>
      </div>
    </div>
  );
}
