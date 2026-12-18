"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, UserRound, Users, Wallet, Activity, CalendarDays, CreditCard, Gift, Clock3 } from "lucide-react";
import { formatINR } from "@/data/catalogue";
import {
  getAmbassadorCollegeById,
  getAmbassadorCommissionSummary,
  listAvailableColleges,
  listManufacturerCustomers,
  markAmbassadorPayoutPaid,

  updateAmbassadorCollege,

  readApprovedAmbassadors,

  type AmbassadorCommissionSummary,
} from "@/lib/portal-data";

type Ambassador = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  college?: string;
  collegeType?: string;
  pincode?: string;
  joined?: string;
  referralCode?: string;
  status?: string;
};

function Metric({ label, value, caption, icon: Icon }: { label: string; value: string; caption?: string; icon: React.ElementType }) {
  return <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4"><div className="flex items-center justify-between"><p className="text-xs text-[#6B7280]">{label}</p><Icon size={17} className="text-[#4F46E5]" /></div><p className="mt-2 text-2xl font-semibold text-[#111827]">{value}</p>{caption && <p className="mt-1 text-[11px] text-[#6B7280]">{caption}</p>}</div>;
}
function Field({ label, value }: { label: string; value?: string }) {
  return <div><p className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#111827]">{value || "—"}</p></div>;
}
function Pill({ value }: { value: string }) {
  const paid = value === "Active" || value === "Paid" || value === "Earned";
  const pending = /pending|requested|processing/i.test(value);
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${paid ? "border-[#E6F7EE] bg-[#E6F7EE] text-[#1E9E63]" : pending ? "border-[#FFE4D9] bg-[#FFF4F0] text-[#FF5C35]" : "border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]"}`}>{value}</span>;
}

export default function AdminAmbassadorDetailPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl rounded-2xl border border-[#E6E2DC] bg-white p-8 text-center text-sm text-[#77736D]">Loading ambassador details...</div>}>
      <AdminAmbassadorDetailContent />
    </Suspense>
  );
}

function AdminAmbassadorDetailContent() {
  const routeParams = useParams<{ id: string }>();
  const params = useSearchParams();
  const [summary, setSummary] = useState<AmbassadorCommissionSummary | null>(null);
  const [referralCount, setReferralCount] = useState(0);
  const [transactionReferences, setTransactionReferences] = useState<Record<string, string>>({});
  const [busyPayoutId, setBusyPayoutId] = useState<string | null>(null);
  const [payoutNotice, setPayoutNotice] = useState("");
  const [assignedCollege, setAssignedCollege] = useState("");
  const [collegeNotice, setCollegeNotice] = useState("");

  const [fallbackAmbassador, setFallbackAmbassador] = useState<Ambassador | null>(null);

  let parsedRecord: Ambassador | null = null;

  try {
    const raw = params.get("record");
    if (raw) parsedRecord = JSON.parse(raw) as Ambassador;
  } catch {
    parsedRecord = null;
  }

  useEffect(() => {
    if (parsedRecord) return;
    const targetId = routeParams.id ? decodeURIComponent(routeParams.id) : "";
    if (!targetId) return;

    const loadFallback = () => {
      const approved = readApprovedAmbassadors().find(
        (account) => account.id === targetId
      );
      if (!approved) {
        setFallbackAmbassador(null);
        return;
      }
      let profiles: Array<Record<string, unknown>> = [];
      try {
        profiles = JSON.parse(
          window.localStorage.getItem("mp_ambassadors_v1") || "[]"
        ) as Array<Record<string, unknown>>;
      } catch {
        profiles = [];
      }
      const profile = profiles.find(
        (item) =>
          item.id === approved.id ||
          String(item.email || "").toLowerCase() === approved.email.toLowerCase()
      );
      setFallbackAmbassador({
        id: approved.id,
        name: approved.name,
        email: approved.email,
        phone: String(profile?.phone || ""),
        joined: approved.approvedAt
          ? new Date(approved.approvedAt).toLocaleDateString("en-IN")
          : String(profile?.registeredAt || ""),
        referralCode: approved.referralCode,
        status: approved.active === false ? "Inactive" : "Active",
      });
    };
    const timer = window.setTimeout(loadFallback, 0);
    window.addEventListener("mp-portal-data-updated", loadFallback);
    window.addEventListener("storage", loadFallback);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", loadFallback);
      window.removeEventListener("storage", loadFallback);
    };
  }, [parsedRecord, routeParams.id]);

  const ambassador = parsedRecord ?? fallbackAmbassador;

  useEffect(() => {
    if (!ambassador?.id || !ambassador.referralCode) return;
    const refresh = () => {
      setSummary(getAmbassadorCommissionSummary(ambassador.id, ambassador.referralCode!));
      setReferralCount(listManufacturerCustomers().filter(customer => customer.referredBy === ambassador.referralCode).length);
      setAssignedCollege(getAmbassadorCollegeById(ambassador.id) || ambassador.college || "");
    };
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [ambassador?.id, ambassador?.referralCode]);

  if (!ambassador) return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center"><h1 className="text-xl font-semibold text-[#111827]">Ambassador details unavailable</h1><p className="mt-2 text-sm text-[#6B7280]">Return to Ambassador Management and select an ambassador.</p><Link href="/admin/dashboard/ambassadors" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#e84e29]"><ArrowLeft size={15} /> Back to ambassadors</Link></div>;

  const rows = summary?.rows ?? [];
  const payouts = summary?.payouts ?? [];
  const requested = payouts.filter(payout => payout.status === "Requested").reduce((sum, payout) => sum + payout.amount, 0);
  const paid = summary?.paidCommission ?? 0;
  const pending = summary?.pendingCommission ?? 0;
  const total = summary?.totalCommission ?? 0;

  return <div className="mx-auto max-w-5xl space-y-6">
    <div><Link href="/admin/dashboard/ambassadors" className="inline-flex items-center gap-2 text-sm font-medium text-[#FF5C35] hover:text-[#111827]"><ArrowLeft size={16} /> Back to ambassadors</Link><div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4F46E5]">Ambassador profile</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">{ambassador.name}</h1><p className="mt-1 text-sm text-[#6B7280]">{ambassador.id} · Joined {ambassador.joined || "—"}</p></div><Pill value={ambassador.status || "Active"} /></div></div>

    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#E5E7EB] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]"><UserRound size={18} /></span><h2 className="font-semibold text-[#111827]">Personal information</h2></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><Field label="Ambassador ID" value={ambassador.id} /><Field label="Full name" value={ambassador.name} /><Field label="Email address" value={ambassador.email} /><Field label="Phone number" value={ambassador.phone} /><Field label="College" value={assignedCollege || ambassador.college || "Not assigned"} /><Field label="College origin" value={ambassador.collegeType} /><Field label="Pincode" value={ambassador.pincode} /><Field label="Referral code" value={ambassador.referralCode} /><Field label="Account status" value={ambassador.status || "Active"} /></div><div className="mt-5 flex flex-col gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row sm:items-end"><label className="flex-1 text-xs font-semibold text-[#6B7280]">Assign / update college<select value={assignedCollege} onChange={e => setAssignedCollege(e.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#FF5C35]"><option value="">Select college</option>{listAvailableColleges().map(col => <option key={col} value={col}>{col}</option>)}</select></label><button type="button" onClick={() => { const res = updateAmbassadorCollege(ambassador!.id, assignedCollege); setCollegeNotice(res.ok ? `Assigned to ${assignedCollege}.` : res.error || "Unable to update college."); }} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29]">Save College</button></div>{collegeNotice && <p role="status" className="mt-2 text-xs font-medium text-[#1E9E63]">{collegeNotice}</p>}</section>

    <section><div className="mb-3 flex items-center gap-2"><Activity size={18} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Referral and commission overview</h2></div><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Total referrals" value={String(referralCount)} caption="Customers attributed to this code" icon={Users} /><Metric label="Commission generated" value={formatINR(total)} caption="2% of attributed order value" icon={Wallet} /><Metric label="Commission paid" value={formatINR(paid)} caption="Payouts recorded as paid" icon={CreditCard} /><Metric label="Pending commission" value={formatINR(pending)} caption="Waiting for payment confirmation and delivery" icon={Gift} /></div></section>

    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-4 flex items-center gap-2"><Users size={18} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Referral order activity</h2></div>{rows.length === 0 ? <p className="rounded-xl bg-[#F8F9FA] p-4 text-sm text-[#6B7280]">No referred orders have been recorded for this Ambassador yet.</p> : <div className="space-y-3">{rows.map(row => <div key={row.order.id} className="rounded-xl border border-[#E5E7EB] p-4 transition-colors hover:bg-[#FFF4F0]/40"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs text-[#6B7280]">{row.order.orderNumber} · {row.order.date}</p><h3 className="mt-1 font-semibold text-[#111827]">{row.order.customerName}</h3><p className="mt-1 text-xs text-[#6B7280]">{row.order.customerEmail} · {row.order.referralCode}</p></div><Pill value={row.status} /></div><div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#E5E7EB] pt-3 sm:grid-cols-4"><Field label="Order status" value={row.order.status} /><Field label="Payment status" value={row.order.paymentStatus || "Pending"} /><Field label="Order value" value={formatINR(row.order.total)} /><Field label="2% commission" value={formatINR(row.commission)} /></div></div>)}</div>}</section>


    <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-3 flex items-center gap-2"><Wallet size={17} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Commission and payout summary</h2></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Lifetime commission generated" value={formatINR(total)} /><Field label="Available to request" value={formatINR(summary?.availableBalance ?? 0)} /><Field label="Payout requests awaiting action" value={formatINR(requested)} /><Field label="Lifetime paid" value={formatINR(paid)} /></div></section><section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-3 flex items-center gap-2"><CalendarDays size={17} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Payout eligibility</h2></div><p className="text-sm leading-6 text-[#6B7280]">Commission becomes available only after the referred customer&apos;s payment is confirmed and the order reaches Delivered. Refunded orders are reversed. A payout is not marked paid until the actual transfer is completed and its transaction reference is recorded.</p></section></div>

    <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><Wallet size={17} className="text-[#756B63]" /><h2 className="font-semibold text-[#34312E]">Commission and payout summary</h2></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Lifetime commission generated" value={formatINR(total)} /><Field label="Available to request" value={formatINR(summary?.availableBalance ?? 0)} /><Field label="Payout requests awaiting action" value={formatINR(requested)} /><Field label="Lifetime paid" value={formatINR(paid)} /></div></section><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><CalendarDays size={17} className="text-[#756B63]" /><h2 className="font-semibold text-[#34312E]">Payout eligibility</h2></div><p className="text-sm leading-6 text-[#77736D]">Commission becomes available only after the referred customer&apos;s payment is confirmed and the order reaches Delivered. Refunded orders are reversed. A payout is not marked paid until the actual transfer is completed and its transaction reference is recorded.</p></section></div>


    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-4 flex items-center gap-2"><Clock3 size={18} className="text-[#FF5C35]" /><h2 className="font-semibold text-[#111827]">Ambassador payout requests</h2></div>{payoutNotice && <p role="status" className="mb-3 rounded-lg border border-[#E6F7EE] bg-[#E6F7EE] p-3 text-xs text-[#1E9E63]">{payoutNotice}</p>}{payouts.length === 0 ? <p className="rounded-xl bg-[#F8F9FA] p-4 text-sm text-[#6B7280]">No payout requests have been recorded for this Ambassador.</p> : <div className="space-y-3">{payouts.map(payout => <article key={payout.id} className="rounded-xl border border-[#E5E7EB] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-[#111827]">{payout.id}</p><p className="mt-1 text-xs text-[#6B7280]">Requested {new Date(payout.requestedAt).toLocaleString("en-IN")}</p>{payout.transactionReference && <p className="mt-1 text-xs text-[#6B7280]">Transaction reference: {payout.transactionReference}</p>}</div><div className="text-right"><p className="font-semibold text-[#111827]">{formatINR(payout.amount)}</p><Pill value={payout.status} /></div></div>{payout.status === "Requested" && <div className="mt-4 flex flex-col gap-2 border-t border-[#E5E7EB] pt-3 sm:flex-row"><input value={transactionReferences[payout.id] || ""} onChange={event => setTransactionReferences(current => ({ ...current, [payout.id]: event.target.value }))} placeholder="Bank / UPI transaction reference" className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#FF5C35]" /><button type="button" disabled={busyPayoutId === payout.id} onClick={() => { const reference = (transactionReferences[payout.id] || "").trim(); if (!reference) { setPayoutNotice("Enter the bank or UPI transaction reference first."); return; } if (!window.confirm(`Have you transferred ${formatINR(payout.amount)} to ${ambassador!.name}?`)) return; setBusyPayoutId(payout.id); const result = markAmbassadorPayoutPaid(payout.id, reference, "Admin"); setBusyPayoutId(null); setPayoutNotice(result.ok ? `Payout ${payout.id} recorded as paid.` : result.error || "Payout could not be processed."); if (result.ok) setTransactionReferences(current => ({ ...current, [payout.id]: "" })); setSummary(getAmbassadorCommissionSummary(ambassador!.id, ambassador!.referralCode!)); }} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] disabled:cursor-not-allowed disabled:opacity-50">{busyPayoutId === payout.id ? "Processing…" : "Pay commission"}</button></div>}{payout.note && <p className="mt-2 text-xs text-[#6B7280]">{payout.note}</p>}</article>)}</div>}</section>
  </div>;
}
