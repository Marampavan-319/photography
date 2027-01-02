"use client";

import { useAmbassadorSession } from "@/hooks/useAmbassadorSession";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";
import { useRouter } from "next/navigation";
import { getAmbassadorSession, getAmbassadorWorkspace, markAmbassadorNotificationRead, updateAmbassadorAccountProfile } from "@/lib/ambassador-demo";
import type { AmbassadorWorkspace } from "@/lib/ambassador-demo";
import { fetchAmbassadorReferralSummary, fetchAmbassadorReferredCustomers, fetchAmbassadorReferredOrders, fetchAmbassadorCommissionBreakdown, fetchAmbassadorPayoutRecords, submitAmbassadorPayoutRequest, type AmbassadorReferralSummary, type AmbassadorReferredCustomer, type AmbassadorReferredOrder, type AmbassadorCommissionBreakdown, type AmbassadorPayoutRecord } from "@/lib/ambassador-api";
import { AmbassadorShell } from "@/components/ambassador/AmbassadorShell";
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
  const {
    session,
    setSession,
    isError: sessionError,
    retry: retrySessionFn,
  } = useAmbassadorSession();
  const [workspace, setWorkspace] = useState<AmbassadorWorkspace | null>(null);
  const [ready, setReady] = useState(false);
  const [activeSection, setActiveSectionState] = useState<Section>("dashboard");
  function setActiveSection(section:Section){
    setActiveSectionState(section);
    const params=new URLSearchParams(window.location.search);params.set("section",section);window.history.replaceState(null,"","?"+params.toString());
  }
  const [copied, setCopied] = useState(false);
  const [copyNotice, setCopyNotice] = useState("");
  const [profileDraft, setProfileDraft] = useState({ name: "", phone: "", city: "", social: "", bio: "" });
  const [profileNotice, setProfileNotice] = useState("");
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileSaving,setProfileSaving]=useState(false);
  const [remote,setRemote]=useState<{owner:string;section:Section;status:"loading"|"ready"|"error";error?:string;summary?:AmbassadorReferralSummary;customers?:AmbassadorReferredCustomer[];orders?:AmbassadorReferredOrder[];commission?:AmbassadorCommissionBreakdown;payouts?:AmbassadorPayoutRecord[]}|null>(null);
  const [retryData,setRetryData]=useState(0);
  const [payoutBusy,setPayoutBusy]=useState(false);
  const dataReady=remote?.owner===session?.ambassadorId&&remote?.section===activeSection&&remote?.status==="ready";
  const commission=dataReady?remote?.commission:undefined;
  const remoteCustomers=dataReady?remote?.customers??[]:[];
  const remoteOrders=dataReady?remote?.orders??[]:[];
  const remotePayouts=dataReady?remote?.payouts??[]:[];
  const [commissionNotice, setCommissionNotice] = useState("");

  useEffect(() => {
    if (!session) return;
    const timer=window.setTimeout(()=>{
    const nextWorkspace = getAmbassadorWorkspace(session.ambassadorId);
    setWorkspace(nextWorkspace);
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
      setActiveSectionState(urlSection);
    }
    setReady(true);
    window.dispatchEvent(new Event("mp-ambassador-session-ready"));
    },0);return()=>window.clearTimeout(timer);
  }, [session]);

  useEffect(()=>{
    if(!session||!ready||activeSection==="profile"||activeSection==="showcase")return;
    const owner=session.ambassadorId,section=activeSection;let alive=true,busy=false;
    const load=async(force=false)=>{
      if(!alive||busy||document.visibilityState==="hidden")return;busy=true;
      try{
        const jobs=section==="dashboard"?[fetchAmbassadorReferralSummary(session.referralCode,force),fetchAmbassadorCommissionBreakdown(force)]
          :section==="customers"?[fetchAmbassadorReferredCustomers(force)]
          :section==="orders"?[fetchAmbassadorReferredOrders(force)]
          :section==="commissions"?[fetchAmbassadorCommissionBreakdown(force),fetchAmbassadorReferredOrders(force),fetchAmbassadorPayoutRecords(force)]
          :[fetchAmbassadorReferredCustomers(force),fetchAmbassadorReferredOrders(force)];
        const values=await Promise.all(jobs);if(!alive||getAmbassadorSession()?.ambassadorId!==owner)return;
        const failed=values.find(value=>value.status!=="ready");if(failed){setRemote({owner,section,status:"error",error:failed.error||"Unable to load Ambassador data."});return;}
        const [first,second,third]=values.map(v=>v.data);
        const result={owner,section,status:"ready" as const};
        switch(section){
          case "dashboard":setRemote({...result,summary:first as AmbassadorReferralSummary,commission:second as AmbassadorCommissionBreakdown});break;
          case "customers":setRemote({...result,customers:first as AmbassadorReferredCustomer[]});break;
          case "orders":setRemote({...result,orders:first as AmbassadorReferredOrder[]});break;
          case "commissions":setRemote({...result,commission:first as AmbassadorCommissionBreakdown,orders:second as AmbassadorReferredOrder[],payouts:third as AmbassadorPayoutRecord[]});break;
          case "notifications":setRemote({...result,customers:first as AmbassadorReferredCustomer[],orders:second as AmbassadorReferredOrder[]});setWorkspace(getAmbassadorWorkspace(owner,{customers:first as AmbassadorReferredCustomer[],orders:second as AmbassadorReferredOrder[]}));break;
        }
      }finally{busy=false;}
    };
    const kickoff=window.setTimeout(()=>{if(alive){setRemote({owner,section,status:"loading"});void load();}},0);
    const focus=()=>void load();const timer=window.setInterval(focus,section==="dashboard"||section==="notifications"?60000:120000);
    window.addEventListener("focus",focus);document.addEventListener("visibilitychange",focus);
    return()=>{alive=false;window.clearTimeout(kickoff);window.clearInterval(timer);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus);};
  },[session,ready,activeSection,retryData]);

  useEffect(()=>{if(!ready||!session||!performance.getEntriesByName("mp-ambassador-auth-complete","mark").length||!performance.getEntriesByName("mp-ambassador-sign-in-click","mark").length)return;let second=0;const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>{performance.mark("mp-ambassador-dashboard-ready");performance.measure("mp-ambassador-login-to-dashboard","mp-ambassador-sign-in-click","mp-ambassador-dashboard-ready");performance.clearMarks("mp-ambassador-auth-complete");performance.clearMarks("mp-ambassador-sign-in-click");});});return()=>{cancelAnimationFrame(first);if(second)cancelAnimationFrame(second);};},[ready,session]);

  async function handlePayout(){
    if(!session||!commission||payoutBusy||!dataReady)return;
    const amount=Math.floor(commission.availableBalance);if(amount<=0)return;
    if(!window.confirm("Request "+amount.toLocaleString("en-IN",{style:"currency",currency:"INR"})+" in available commission for Admin review? This does not transfer funds."))return;
    setPayoutBusy(true);setCommissionNotice("");
    try{const result=await submitAmbassadorPayoutRequest(session.ambassadorId,amount);setCommissionNotice(result.ok?"Payout request recorded for Admin review. No money has been transferred.":result.error);setRetryData(v=>v+1);}
    finally{setPayoutBusy(false);}
  }

  useEffect(() => {
    if (!ready) return;
    window.dispatchEvent(new CustomEvent("mp-ambassador-section-change", { detail: { section: activeSection } }));
  }, [activeSection, ready]);

  useEffect(() => {
    if (!session) return;
    const refreshWorkspace = () => {
      const currentSession = getAmbassadorSession();
      if (!currentSession) {
        setSession(null);
        router.replace("/ambassador/auth");
        return;
      }
      const nextWorkspace = getAmbassadorWorkspace(currentSession.ambassadorId);
      setWorkspace(nextWorkspace);
    };
    window.addEventListener("mp-portal-data-updated", refreshWorkspace);
    window.addEventListener("storage", refreshWorkspace);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refreshWorkspace);
      window.removeEventListener("storage", refreshWorkspace);
    };
  }, [session, router, setSession]);

  function handleMarkNotificationRead(notificationId?: string) {
    if (!session) return;
    setWorkspace(markAmbassadorNotificationRead(session.ambassadorId, notificationId));
  }

  async function handleSaveProfile() {
    if (!session||profileSaving) return;
    setProfileNotice("");setProfileSaving(true);
    const result = await updateAmbassadorAccountProfile(session.ambassadorId, profileDraft);
    setProfileSaving(false);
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

  useEffect(() => {
    const ended=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.reason==="login"||(detail?.portal&&detail.portal!=="ambassador"))return;setSession(null);setReady(false);router.replace("/ambassador/auth");};
    window.addEventListener("mp-session-ended",ended);
    window.addEventListener("mp-account-access-revoked",ended);
    return()=>{window.removeEventListener("mp-session-ended",ended);window.removeEventListener("mp-account-access-revoked",ended);};
  },[router,setSession]);

  if (!ready || !session) {
    return (
      <main className="min-h-[60vh] flex items-center justify-center px-4">
        {sessionError ? <div role="alert" className="text-center text-[#6B7280]"><p>Unable to verify your session. Check your connection and retry.</p><button className="mt-3 underline" onClick={retrySessionFn}>Retry</button><button className="ml-4 underline" onClick={()=>router.replace("/ambassador/auth")}>Sign in</button></div> : <p className="text-base text-[#6B7280]">Opening your Ambassador workspace...</p>}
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
          {activeSection!=="profile"&&activeSection!=="showcase"&&!dataReady&&<div role="status" className="mb-4 rounded-xl border border-[#E5E7EB] bg-white p-4 text-sm text-[#6B7280]">{remote?.owner===session.ambassadorId&&remote?.section===activeSection&&remote.status==="error"?<>{remote.error} <button type="button" className="ml-2 underline" onClick={()=>setRetryData(v=>v+1)}>Retry</button></>:"Loading Ambassador data..."}</div>}
          {activeSection === "dashboard" && (
            <div className="space-y-6">
              <section className="grid w-full min-w-0 grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 2xl:grid-cols-4" aria-label="Ambassador overview">
                {[
                  { label: "Referred Customers", value: dataReady?String(remote?.summary?.referredCustomersCount??"?"):"?", note: "Only your referred customers", icon: Users, accent: "bg-[#EEF2FF] text-[#4F46E5]" },
                  { label: "Customer Orders", value: dataReady?String(remote?.summary?.referredOrdersCount??"?"):"?", note: "Only your attributed orders", icon: ClipboardList, accent: "bg-[#FDF2F8] text-[#DB2777]" },
                  { label: "Pending Commission", value: commission?commission.pending.toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}):"?", note: commission? `${commission.commissionRate*100}% on referred orders awaiting delivery or payment confirmation`:"Commission rate loading", icon: CircleDollarSign, accent: "bg-[#FFF4F0] text-[#FF5C35]" },
                  { label: "Paid Commission", value: commission?commission.paid.toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}):"?", note: "Payouts marked paid by Admin", icon: Wallet, accent: "bg-[#E6F7EE] text-[#1E9E63]" },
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
                  Customers who register using your referral link or code are attributed to your account after server validation.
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
              {!dataReady ? null : remoteCustomers.length === 0 ? (
                <EmptyState icon={Users} title="No referred customers yet" description="Customers who register using your referral link will appear here." />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">City</th>
                        <th className="px-4 py-3">Registered</th>
                        <th className="px-4 py-3">Orders</th>
                        <th className="px-4 py-3">Order Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] bg-white">
                      {remoteCustomers.map((customer) => (
                        <tr key={customer.email} className="transition-colors hover:bg-[#FFF4F0]/50">
                          <td className="px-4 py-3 font-semibold text-[#111827]">{customer.name}</td>
                          <td className="px-4 py-3 text-[#6B7280]">{customer.email}</td>
                          <td className="px-4 py-3 text-[#6B7280]">{customer.city || "—"}</td>
                          <td className="px-4 py-3 text-[#6B7280]">{customer.registeredAt || "—"}</td>
                          <td className="px-4 py-3 tabular-nums text-[#111827]">{customer.orderCount}</td>
                          <td className="px-4 py-3 tabular-nums font-medium text-[#111827]">{customer.totalSpent.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</td>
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
              {!dataReady ? null : remoteOrders.length === 0 ? (
                <EmptyState icon={ClipboardList} title="No customer orders yet" description="Orders placed by customers who registered through your referral link will appear here." />
              ) : (
                <div className="flex flex-col gap-3">
                  {remoteOrders.map((order) => (
                    <article key={order.id} className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4 transition-colors hover:bg-[#FFF4F0]/40">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-[#6B7280]">{order.orderNumber}</p>
                          <h3 className="mt-1 font-semibold text-[#111827]">{order.customerName}</h3>
                          <p className="mt-1 text-xs text-[#6B7280]">{new Date(order.createdAt).toLocaleDateString("en-IN")}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-[#111827]">{order.totalAmount.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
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
                  { label: "Earned Commission", value: commission?.earned },
                  { label: "Pending Commission", value: commission?.pending },
                  { label: "Available to Request", value: commission?.availableBalance },
                  { label: "Paid Commission", value: commission?.paid },
                ].map((item) => (
                  <article key={item.label} className="admin-card p-5">
                    <p className="text-sm font-semibold text-[#6B7280]">{item.label}</p>
                    <p className="mt-2 font-sans text-2xl font-semibold text-[#111827]">{item.value===undefined?"?":item.value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p>
                  </article>
                ))}
              </section>
              <section className="admin-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="font-sans text-xl font-semibold text-[#111827]">Commission Rules</h2><p className="mt-1 text-sm text-[#6B7280]">{commission?`${commission.commissionRate*100}% of referred order value.`:"Commission rate unavailable."} Commission is earned only after customer payment is confirmed and the order reaches Delivered.</p></div>
                  <button type="button" disabled={!dataReady||!commission||commission.availableBalance<1||payoutBusy} onClick={handlePayout} className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29] disabled:opacity-40">Request Payout</button>
                </div>
                {commissionNotice && <p role="status" className="mt-3 rounded-lg bg-[#E6F7EE] p-3 text-sm text-[#1E9E63]">{commissionNotice}</p>}
              </section>
              <section className="admin-card p-5 space-y-3">
                <h2 className="font-sans text-xl font-semibold text-[#111827]">Referred Order Commissions</h2>
                {!dataReady?null:remoteOrders.length===0 ? <EmptyState icon={Wallet} title="No referred orders yet" description="Orders from customers using your referral code will appear here." /> : remoteOrders.map(order => (
                  <article key={order.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3 last:border-0">
                    <div><p className="font-mono text-xs text-[#6B7280]">{order.orderNumber}</p><p className="font-semibold text-[#111827]">{order.customerName} · {order.totalAmount.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className="text-xs text-[#6B7280]">Payment: {order.paymentStatus || "Pending"} · Order: {order.status}</p></div>
                    <div className="text-right"><p className="font-semibold text-[#111827]">{order.commissionAmount.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${order.commissionStatus === "earned" ? "bg-[#E6F7EE] text-[#1E9E63]" : "bg-[#FFF4F0] text-[#FF5C35]"}`}>{order.commissionStatus}</span></div>
                  </article>
                ))}
              </section>
              <section className="admin-card p-5 space-y-3">
                <h2 className="font-sans text-xl font-semibold text-[#111827]">Payout History</h2>
                {!dataReady?null:remotePayouts.length===0 ? <p className="text-sm text-[#6B7280]">No payout requests yet.</p> : remotePayouts.map(payout => (
                  <article key={payout.id} className="border-b border-[#E5E7EB] pb-3 last:border-0"><div className="flex justify-between gap-3"><div><p className="font-semibold text-[#111827]">{payout.id}</p><p className="text-xs text-[#6B7280]">{new Date(payout.requestedAt).toLocaleString("en-IN")}{payout.reference ? " · Ref: " + payout.reference : ""}</p></div><div className="text-right"><p className="font-semibold text-[#111827]">{payout.amount.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</p><p className={`text-xs font-semibold ${payout.status === "paid" ? "text-[#1E9E63]" : "text-[#FF5C35]"}`}>{payout.status}</p></div></div></article>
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
                <div className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-4"><p className="text-sm font-semibold text-[#6B7280]">Referral identity</p><p className="mt-1 text-sm font-semibold text-[#111827]">{session.referralCode}</p><p className="mt-1 text-xs text-[#6B7280]">Assigned by the Admin Team; cannot be changed here.</p></div>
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

                    {profileNotice&&<p role="alert" className="mt-4 rounded-lg bg-[#FFF4F0] p-3 text-sm text-[#FF5C35]">{profileNotice}</p>}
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

                    <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
                      <button type="button" onClick={() => setIsProfileModalOpen(false)} className="rounded-full border border-[#E5E7EB] bg-white px-5 py-3 text-sm font-semibold text-[#111827] hover:bg-[#F8F9FA]">
                        Cancel
                      </button>
                      <button type="button" onClick={handleSaveProfile} disabled={profileSaving} className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]">
                        {profileSaving?"Saving...":"Save Changes"}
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
              {!dataReady?null:(workspace?.notifications.length ?? 0) === 0 ? (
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
                        {notification.thumbnailUrl||notification.thumbnailPath ? (
                          <NativeMediaImage width={96} height={80}
                            src={notification.thumbnailUrl} privateMedia={notification.thumbnailPath?{bucket:"photo-campus-posts",path:notification.thumbnailPath}:undefined}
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
                                {notification.postType === "text" || !(notification.thumbnailUrl||notification.thumbnailPath)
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
            Referral data and commissions are loaded from your account. Notification read state remains browser-local.
          </p>
    </AmbassadorShell>
  );
}
