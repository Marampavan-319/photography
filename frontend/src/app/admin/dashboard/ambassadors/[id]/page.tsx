"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, UserRound, Users, Wallet, Activity, CalendarDays, CreditCard, Gift, Clock3, Eye, EyeOff, LockKeyhole, X } from "lucide-react";
import { formatINR } from "@/data/catalogue";
import {
  getAmbassadorCommissionSummary,
  listManufacturerCustomers,
  markAmbassadorPayoutPaid,
  readApprovedAmbassadors,
  type AmbassadorCommissionSummary,
} from "@/lib/portal-data";

const ADMIN_PASSWORD_SHA256 = "8776f108e247ab1e2b323042c049c266407c81fbad41bde1e8dfc1bb66fd267e";

async function verifyAdminPasswordInPrototype(password: string) {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(password));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex === ADMIN_PASSWORD_SHA256;
}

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
  const params = useSearchParams();
  const [summary, setSummary] = useState<AmbassadorCommissionSummary | null>(null);
  const [referralCount, setReferralCount] = useState(0);
  const [transactionReferences, setTransactionReferences] = useState<Record<string, string>>({});
  const [busyPayoutId, setBusyPayoutId] = useState<string | null>(null);
  const [payoutNotice, setPayoutNotice] = useState("");
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [passwordVerificationError, setPasswordVerificationError] = useState("");
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState("");
  let ambassador: Ambassador | null = null;
  try {
    const raw = params.get("record");
    if (raw) ambassador = JSON.parse(raw) as Ambassador;
  } catch {
    ambassador = null;
  }

  useEffect(() => {
    if (!revealedPassword) return;
    const timer = window.setTimeout(() => setRevealedPassword(""), 15000);
    return () => window.clearTimeout(timer);
  }, [revealedPassword]);

  useEffect(() => {
    if (!ambassador?.id || !ambassador.referralCode) return;
    const refresh = () => {
      setSummary(getAmbassadorCommissionSummary(ambassador!.id, ambassador!.referralCode!));
      setReferralCount(listManufacturerCustomers().filter(customer => customer.referredBy === ambassador!.referralCode).length);
    };
    refresh();
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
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

    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#E5E7EB] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]"><UserRound size={18} /></span><h2 className="font-semibold text-[#111827]">Personal information</h2></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><Field label="Ambassador ID" value={ambassador.id} /><Field label="Full name" value={ambassador.name} /><Field label="Email address" value={ambassador.email} /><Field label="Phone number" value={ambassador.phone} /><Field label="College" value={ambassador.college || "Not assigned"} /><Field label="College origin" value={ambassador.collegeType} /><Field label="Pincode" value={ambassador.pincode} /><Field label="Referral code" value={ambassador.referralCode} /><Field label="Account status" value={ambassador.status || "Active"} />
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">Password</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold tracking-widest text-[#111827]">{revealedPassword ? revealedPassword : "••••••••"}</span>
          <button type="button" onClick={()=>{setShowPasswordPrompt(true);setPasswordVerificationError("");}} className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#4F46E5] hover:bg-[#EEF2FF]">
            {revealedPassword ? <><EyeOff size={13}/> Verify again</> : <><Eye size={13}/> Reveal / Verify</>}
          </button>
        </div>
        <p className="mt-1 text-[10px] leading-4 text-[#9CA3AF]">Revealed password automatically hides after 15 seconds.</p>
      </div></div></section>

    <section><div className="mb-3 flex items-center gap-2"><Activity size={18} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Referral and commission overview</h2></div><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Total referrals" value={String(referralCount)} caption="Customers attributed to this code" icon={Users} /><Metric label="Commission generated" value={formatINR(total)} caption="2% of attributed order value" icon={Wallet} /><Metric label="Commission paid" value={formatINR(paid)} caption="Payouts recorded as paid" icon={CreditCard} /><Metric label="Pending commission" value={formatINR(pending)} caption="Waiting for payment confirmation and delivery" icon={Gift} /></div></section>

    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-4 flex items-center gap-2"><Users size={18} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Referral order activity</h2></div>{rows.length === 0 ? <p className="rounded-xl bg-[#F8F9FA] p-4 text-sm text-[#6B7280]">No referred orders have been recorded for this Ambassador yet.</p> : <div className="space-y-3">{rows.map(row => <div key={row.order.id} className="rounded-xl border border-[#E5E7EB] p-4 transition-colors hover:bg-[#FFF4F0]/40"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs text-[#6B7280]">{row.order.orderNumber} · {row.order.date}</p><h3 className="mt-1 font-semibold text-[#111827]">{row.order.customerName}</h3><p className="mt-1 text-xs text-[#6B7280]">{row.order.customerEmail} · {row.order.referralCode}</p></div><Pill value={row.status} /></div><div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#E5E7EB] pt-3 sm:grid-cols-4"><Field label="Order status" value={row.order.status} /><Field label="Payment status" value={row.order.paymentStatus || "Pending"} /><Field label="Order value" value={formatINR(row.order.total)} /><Field label="2% commission" value={formatINR(row.commission)} /></div></div>)}</div>}</section>

    <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-3 flex items-center gap-2"><Wallet size={17} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Commission and payout summary</h2></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Lifetime commission generated" value={formatINR(total)} /><Field label="Available to request" value={formatINR(summary?.availableBalance ?? 0)} /><Field label="Payout requests awaiting action" value={formatINR(requested)} /><Field label="Lifetime paid" value={formatINR(paid)} /></div></section><section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-3 flex items-center gap-2"><CalendarDays size={17} className="text-[#4F46E5]" /><h2 className="font-semibold text-[#111827]">Payout eligibility</h2></div><p className="text-sm leading-6 text-[#6B7280]">Commission becomes available only after the referred customer&apos;s payment is confirmed and the order reaches Delivered. Refunded orders are reversed. A payout is not marked paid until the actual transfer is completed and its transaction reference is recorded.</p></section></div>

    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><div className="mb-4 flex items-center gap-2"><Clock3 size={18} className="text-[#FF5C35]" /><h2 className="font-semibold text-[#111827]">Ambassador payout requests</h2></div>{payoutNotice && <p role="status" className="mb-3 rounded-lg border border-[#E6F7EE] bg-[#E6F7EE] p-3 text-xs text-[#1E9E63]">{payoutNotice}</p>}{payouts.length === 0 ? <p className="rounded-xl bg-[#F8F9FA] p-4 text-sm text-[#6B7280]">No payout requests have been recorded for this Ambassador.</p> : <div className="space-y-3">{payouts.map(payout => <article key={payout.id} className="rounded-xl border border-[#E5E7EB] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-[#111827]">{payout.id}</p><p className="mt-1 text-xs text-[#6B7280]">Requested {new Date(payout.requestedAt).toLocaleString("en-IN")}</p>{payout.transactionReference && <p className="mt-1 text-xs text-[#6B7280]">Transaction reference: {payout.transactionReference}</p>}</div><div className="text-right"><p className="font-semibold text-[#111827]">{formatINR(payout.amount)}</p><Pill value={payout.status} /></div></div>{payout.status === "Requested" && <div className="mt-4 flex flex-col gap-2 border-t border-[#E5E7EB] pt-3 sm:flex-row"><input value={transactionReferences[payout.id] || ""} onChange={event => setTransactionReferences(current => ({ ...current, [payout.id]: event.target.value }))} placeholder="Bank / UPI transaction reference" className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#FF5C35]" /><button type="button" disabled={busyPayoutId === payout.id} onClick={() => { const reference = (transactionReferences[payout.id] || "").trim(); if (!reference) { setPayoutNotice("Enter the bank or UPI transaction reference first."); return; } if (!window.confirm(`Have you transferred ${formatINR(payout.amount)} to ${ambassador!.name}?`)) return; setBusyPayoutId(payout.id); const result = markAmbassadorPayoutPaid(payout.id, reference, "Admin"); setBusyPayoutId(null); setPayoutNotice(result.ok ? `Payout ${payout.id} recorded as paid.` : result.error || "Payout could not be processed."); if (result.ok) setTransactionReferences(current => ({ ...current, [payout.id]: "" })); setSummary(getAmbassadorCommissionSummary(ambassador!.id, ambassador!.referralCode!)); }} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] disabled:cursor-not-allowed disabled:opacity-50">{busyPayoutId === payout.id ? "Processing…" : "Pay commission"}</button></div>}{payout.note && <p className="mt-2 text-xs text-[#6B7280]">{payout.note}</p>}</article>)}</div>}</section>
    {showPasswordPrompt && <div className="fixed inset-0 z-[120] grid place-items-center bg-[#111827]/50 p-4" onClick={()=>{setShowPasswordPrompt(false);setAdminPasswordInput("");setPasswordVerificationError("");}}>
      <div role="dialog" aria-modal="true" aria-labelledby="verify-admin-password-title" className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl" onClick={event=>event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EEF2FF] text-[#4F46E5]"><LockKeyhole size={17}/></span><div><h2 id="verify-admin-password-title" className="font-semibold text-[#111827]">Verify Admin password</h2><p className="mt-1 text-xs leading-5 text-[#6B7280]">Confirm your Admin password to reveal this Ambassador credential.</p></div></div>
          <button type="button" onClick={()=>{setShowPasswordPrompt(false);setAdminPasswordInput("");setPasswordVerificationError("");}} aria-label="Close" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA]"><X size={16}/></button>
        </div>
        <form className="mt-5 space-y-3" onSubmit={async event=>{
          event.preventDefault();
          setPasswordVerificationError("");
          setIsVerifyingPassword(true);
          try {
            const valid = await verifyAdminPasswordInPrototype(adminPasswordInput);
            if (!valid) { setPasswordVerificationError("The Admin password is incorrect."); return; }
            const account = readApprovedAmbassadors().find(item=>item.id===ambassador!.id);
            if (!account?.password) { setPasswordVerificationError("No retrievable password is available. Reset the Ambassador credentials instead."); return; }
            setRevealedPassword(account.password);
            setShowPasswordPrompt(false);
            setAdminPasswordInput("");
          } catch {
            setPasswordVerificationError("Verification could not be completed in this browser.");
          } finally {
            setIsVerifyingPassword(false);
          }
        }}>
          <label className="block text-xs font-semibold text-[#111827]">Admin password
            <input type="password" autoComplete="current-password" value={adminPasswordInput} onChange={event=>setAdminPasswordInput(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[#FF5C35]" placeholder="Enter your Admin password" required/>
          </label>
          {passwordVerificationError && <p role="alert" className="rounded-lg bg-[#FFF4F0] p-2.5 text-xs text-[#C2410C]">{passwordVerificationError}</p>}
          <p className="rounded-lg border border-[#FFE4D9] bg-[#FFF9F6] p-2.5 text-[10px] leading-4 text-[#9A3412]">Frontend prototype only: this check uses the browser-side Admin password digest. It is not backend re-authentication and must not be used as production security.</p>
          <div className="flex justify-end gap-2 pt-1"><button type="button" onClick={()=>{setShowPasswordPrompt(false);setAdminPasswordInput("");setPasswordVerificationError("");}} className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-xs font-medium text-[#6B7280]">Cancel</button><button type="submit" disabled={isVerifyingPassword||!adminPasswordInput} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{isVerifyingPassword?"Verifying...":"Verify & reveal"}</button></div>
        </form>
      </div>
    </div>}
  </div>;
}
