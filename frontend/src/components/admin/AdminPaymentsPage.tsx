"use client";

import { useEffect, useState } from "react";
import { CreditCard, RefreshCw, Wallet, Clock3 } from "lucide-react";
import {backendAdminDashboardStats,refreshBackendAdminDashboardStats,backendAdminPayoutInfo,refreshBackendAdminPayouts,resolveBackendAdminPayout,refreshBackendOrders} from "@/lib/backend-v2";
import { formatINR } from "@/data/catalogue";
import {
  listManufacturerOrders,
  listAmbassadorPayouts,
  markAmbassadorPayoutPaid,
  updateManufacturerOrderPaymentStatus,
  type ManufacturerOrder,
  type AmbassadorPayout,
} from "@/lib/portal-data";

export function AdminPaymentsPage() {
  const [orders, setOrders] = useState<ManufacturerOrder[]>([]);
  const [payouts, setPayouts] = useState<AmbassadorPayout[]>([]);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payoutInfo,setPayoutInfo]=useState(backendAdminPayoutInfo);
  const [stats,setStats]=useState(backendAdminDashboardStats);

  function refresh() {
    setOrders(listManufacturerOrders());
    setPayouts(listAmbassadorPayouts());setPayoutInfo(backendAdminPayoutInfo());setStats(backendAdminDashboardStats());
  }

  useEffect(() => {
    const timer=window.setTimeout(()=>{refresh();void refreshBackendAdminPayouts().catch(()=>{});void refreshBackendAdminDashboardStats().catch(()=>{});},0);
    const onRefresh = () => refresh();
    window.addEventListener("mp-portal-data-updated", onRefresh);
    window.addEventListener("storage", onRefresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", onRefresh);
      window.removeEventListener("storage", onRefresh);
    };
  }, []);

  async function confirmIncoming(order: ManufacturerOrder) {
    if (order.paymentStatus === "Confirmed") return;
    if (!window.confirm(`Confirm that ${formatINR(order.total)} has actually been received for ${order.orderNumber} through ${order.paymentMethod}?`)) return;
    const result = await updateManufacturerOrderPaymentStatus(order.id, "Confirmed", "Admin");
    setNotice(result.ok ? `Incoming payment recorded for ${order.orderNumber}.` : result.error || "Payment could not be updated.");
    void refreshBackendAdminDashboardStats(true).catch(()=>{});
    refresh();
  }

  async function refundOrder(order: ManufacturerOrder) {
    if (order.paymentStatus !== "Confirmed") return;
    if (!window.confirm(`Record ${order.orderNumber} as refunded? Only do this after the refund is actually completed.`)) return;
    const result = await updateManufacturerOrderPaymentStatus(order.id, "Refunded", "Admin");
    setNotice(result.ok ? `Refund recorded for ${order.orderNumber}.` : result.error || "Refund could not be recorded.");
    void refreshBackendAdminDashboardStats(true).catch(()=>{});
    refresh();
  }

  async function payAmbassador(payout: AmbassadorPayout) {
    const reference = (references[payout.id] || "").trim();
    if (!reference) { setNotice("Enter the bank or UPI transaction reference first."); return; }
    if (!window.confirm(`Have you transferred ${formatINR(payout.amount)} to ${payout.ambassadorName}?`)) return;
    setBusyId(payout.id);
    const result = await markAmbassadorPayoutPaid(payout.id, reference, "Admin");
    setBusyId(null);
    setNotice(result.ok ? `Payout ${payout.id} recorded as paid.` : result.error || "Payout could not be processed.");
    void refreshBackendAdminDashboardStats(true).catch(()=>{});
    refresh();
  }

  const incomingTotal = stats?.confirmedRevenue;
  const pendingIncoming = stats?.pendingCustomerPayments;
  const pendingPayoutCount=stats?.pendingAmbassadorPayouts;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#6B7280]">Finance &amp; settlement</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">Payments Management</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#6B7280]">Review incoming customer payments and settle Ambassador commissions from one shared record.</p></div>
        <button type="button" onClick={()=>{void Promise.allSettled([refreshBackendOrders(true),refreshBackendAdminPayouts(true),refreshBackendAdminDashboardStats(true)]).then(refresh);}} className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA]"><RefreshCw size={14}/> Refresh</button>
      </header>
      <div className="rounded-xl border border-[#FF5C35]/25 bg-[#FFF4F0] p-3 text-xs leading-5 text-[#111827]">Manual payment recording only: verify the bank, UPI or payment-provider transaction before confirming receipt or marking an Ambassador payout as paid. This screen does not initiate real charges or bank transfers.</div>
      {notice && <div role="status" className="rounded-xl border border-[#1E9E63]/25 bg-[#E6F7EE] p-3 text-xs font-medium text-[#1E9E63]">{notice}</div>}
      <section className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4"><p className="text-xs text-[#6B7280]">Customer payments recorded</p><p className="mt-2 text-2xl font-semibold text-[#111827]">{incomingTotal===undefined?"-":formatINR(incomingTotal)}</p></article>
        <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4"><p className="text-xs text-[#6B7280]">Awaiting customer verification</p><p className="mt-2 text-2xl font-semibold text-[#111827]">{pendingIncoming??"-"}</p></article>
        <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4"><p className="text-xs text-[#6B7280]">Ambassador payouts awaiting action</p><p className="mt-2 text-2xl font-semibold text-[#111827]">{payoutInfo.state==="ready"?(pendingPayoutCount??0):"—"}</p></article>
      </section>
      <section className="space-y-3">
        <div className="flex items-center gap-2"><CreditCard size={18} className="text-[#4F46E5]"/><h2 className="text-lg font-semibold text-[#111827]">Incoming customer payments</h2></div>
        {orders.length === 0 ? <p className="rounded-xl border border-dashed border-[#E5E7EB] p-8 text-center text-sm text-[#6B7280]">No customer orders found.</p> : orders.map(order => (
          <article key={order.id} className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="font-semibold text-[#111827]">{order.orderNumber} · {order.customerName}</p><p className="mt-1 text-xs text-[#6B7280]">{order.customerEmail} · {order.paymentMethod}</p>{order.referralCode && <p className="mt-1 text-xs text-[#4F46E5]">Referral: {order.referralCode}</p>}</div>
              <div className="text-right"><p className="text-lg font-semibold text-[#111827]">{formatINR(order.total)}</p><span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${order.paymentStatus === "Confirmed" ? "bg-[#E6F7EE] text-[#1E9E63]" : "bg-[#F8F9FA] text-[#6B7280]"}`}>Payment: {order.paymentStatus || "Pending"}</span></div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3"><span className="text-xs text-[#6B7280]">Order status: {order.status}</span><div className="flex gap-2">{order.paymentStatus !== "Confirmed" && order.paymentStatus !== "Refunded" && <button type="button" onClick={() => confirmIncoming(order)} className="rounded-lg bg-[#FF5C35] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Confirm received</button>}{order.paymentStatus === "Confirmed" && <button type="button" onClick={() => refundOrder(order)} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA]">Record refund</button>}</div></div>
          </article>
        ))}
      </section>
      <section className="space-y-3">
        <div className="flex items-center gap-2"><Wallet size={18} className="text-[#4F46E5]"/><h2 className="text-lg font-semibold text-[#111827]">Outgoing Ambassador payouts</h2></div>
        {payoutInfo.state!=="ready"?<p role={payoutInfo.state==="error"?"alert":"status"}>{payoutInfo.state==="error"?payoutInfo.error:"Loading Ambassador payout requests..."}</p>:payouts.length === 0 ? <p className="rounded-xl border border-dashed border-[#E5E7EB] p-8 text-center text-sm text-[#6B7280]">No Ambassador payout requests yet.</p> : payouts.map(payout => (
          <article key={payout.id} className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-[#111827]">{payout.ambassadorName} · {payout.referralCode}</p><p className="mt-1 text-xs text-[#6B7280]">{payout.id} · Requested {new Date(payout.requestedAt).toLocaleString("en-IN")}</p></div><div className="text-right"><p className="text-lg font-semibold text-[#111827]">{formatINR(payout.amount)}</p><p className="text-xs text-[#6B7280]">Status: {payout.status}</p></div></div>
            {(payout.status === "Requested"||payout.status === "Processing") && <div className="mt-3 flex flex-col gap-2 border-t border-[#E5E7EB] pt-3 sm:flex-row"><input value={references[payout.id] || ""} onChange={event => setReferences(current => ({ ...current, [payout.id]: event.target.value }))} placeholder="Bank / UPI transaction reference" className="min-w-0 flex-1 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-xs text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]"/><button type="button" disabled={busyId === payout.id} onClick={() => payAmbassador(payout)} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26] disabled:opacity-50">Mark as paid</button><button type="button" disabled={busyId===payout.id} onClick={async()=>{if(!window.confirm("Reject this payout request? This does not transfer money."))return;setBusyId(payout.id);try{await resolveBackendAdminPayout(payout.id,"rejected");setNotice("Payout request rejected.");}catch(e){setNotice((e as Error).message);}finally{setBusyId(null);refresh();}}} className="rounded-lg border px-4 py-2 text-xs font-semibold">Reject</button></div>}
            {payout.transactionReference && <p className="mt-2 text-xs text-[#6B7280]">Transaction reference: {payout.transactionReference}</p>}
          </article>
        ))}
      </section>
      <p className="flex items-center gap-2 text-xs text-[#6B7280]"><Clock3 size={14}/> Ambassador commission is available only after the customer&apos;s payment is confirmed and the order reaches Delivered.</p>
    </div>
  );
}
