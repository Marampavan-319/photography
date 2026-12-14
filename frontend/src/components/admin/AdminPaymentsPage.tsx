"use client";

import { useEffect, useState } from "react";
import { CreditCard, RefreshCw, Wallet, CheckCircle2, Clock3 } from "lucide-react";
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

  function refresh() {
    setOrders(listManufacturerOrders());
    setPayouts(listAmbassadorPayouts());
  }

  useEffect(() => {
    refresh();
    const onRefresh = () => refresh();
    window.addEventListener("mp-portal-data-updated", onRefresh);
    window.addEventListener("storage", onRefresh);
    return () => {
      window.removeEventListener("mp-portal-data-updated", onRefresh);
      window.removeEventListener("storage", onRefresh);
    };
  }, []);

  function confirmIncoming(order: ManufacturerOrder) {
    if (order.paymentStatus === "Confirmed") return;
    if (!window.confirm(`Confirm that ${formatINR(order.total)} has actually been received for ${order.orderNumber} through ${order.paymentMethod}?`)) return;
    const result = updateManufacturerOrderPaymentStatus(order.id, "Confirmed", "Admin");
    setNotice(result.ok ? `Incoming payment recorded for ${order.orderNumber}.` : result.error || "Payment could not be updated.");
    refresh();
  }

  function refundOrder(order: ManufacturerOrder) {
    if (order.paymentStatus !== "Confirmed") return;
    if (!window.confirm(`Record ${order.orderNumber} as refunded? Only do this after the refund is actually completed.`)) return;
    const result = updateManufacturerOrderPaymentStatus(order.id, "Refunded", "Admin");
    setNotice(result.ok ? `Refund recorded for ${order.orderNumber}.` : result.error || "Refund could not be recorded.");
    refresh();
  }

  function payAmbassador(payout: AmbassadorPayout) {
    const reference = (references[payout.id] || "").trim();
    if (!reference) { setNotice("Enter the bank or UPI transaction reference first."); return; }
    if (!window.confirm(`Have you transferred ${formatINR(payout.amount)} to ${payout.ambassadorName}?`)) return;
    setBusyId(payout.id);
    const result = markAmbassadorPayoutPaid(payout.id, reference, "Admin");
    setBusyId(null);
    setNotice(result.ok ? `Payout ${payout.id} recorded as paid.` : result.error || "Payout could not be processed.");
    refresh();
  }

  const incomingTotal = orders.filter(order => order.paymentStatus === "Confirmed").reduce((sum, order) => sum + order.total, 0);
  const pendingIncoming = orders.filter(order => !order.paymentStatus || order.paymentStatus === "Pending").length;
  const pendingPayouts = payouts.filter(payout => payout.status === "Requested");

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">Finance & settlement</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">Payments Management</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#77736D]">Review incoming customer payments and settle 2% Ambassador commissions from one shared record.</p></div>
        <button type="button" onClick={refresh} className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs font-semibold text-[#625A53]"><RefreshCw size={14}/> Refresh</button>
      </header>
      <div className="rounded-xl border border-[#E8DFD2] bg-[#F8F4ED] p-3 text-xs leading-5 text-[#806E55]">Manual payment recording only: verify the bank, UPI or payment-provider transaction before confirming receipt or marking an Ambassador payout as paid. This screen does not initiate real charges or bank transfers.</div>
      {notice && <div role="status" className="rounded-xl border border-[#DED7CF] bg-[#F5F2EE] p-3 text-xs text-[#625A53]">{notice}</div>}
      <section className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-xl border border-[#E6E2DC] bg-white p-4"><p className="text-xs text-[#77736D]">Customer payments recorded</p><p className="mt-2 text-2xl font-semibold text-[#34312E]">{formatINR(incomingTotal)}</p></article>
        <article className="rounded-xl border border-[#E6E2DC] bg-white p-4"><p className="text-xs text-[#77736D]">Awaiting customer verification</p><p className="mt-2 text-2xl font-semibold text-[#34312E]">{pendingIncoming}</p></article>
        <article className="rounded-xl border border-[#E6E2DC] bg-white p-4"><p className="text-xs text-[#77736D]">Ambassador payouts awaiting action</p><p className="mt-2 text-2xl font-semibold text-[#34312E]">{pendingPayouts.length}</p></article>
      </section>
      <section className="space-y-3">
        <div className="flex items-center gap-2"><CreditCard size={18} className="text-[#756B63]"/><h2 className="text-lg font-semibold text-[#34312E]">Incoming customer payments</h2></div>
        {orders.length === 0 ? <p className="rounded-xl border border-dashed border-[#DED7CF] p-8 text-center text-sm text-[#77736D]">No customer orders found.</p> : orders.map(order => (
          <article key={order.id} className="rounded-xl border border-[#E6E2DC] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="font-semibold text-[#34312E]">{order.orderNumber} · {order.customerName}</p><p className="mt-1 text-xs text-[#77736D]">{order.customerEmail} · {order.paymentMethod}</p>{order.referralCode && <p className="mt-1 text-xs text-[#77736D]">Referral: {order.referralCode} · Commission at 2%: {formatINR(Math.round(order.total * 0.02))}</p>}</div>
              <div className="text-right"><p className="text-lg font-semibold text-[#34312E]">{formatINR(order.total)}</p><span className="text-xs text-[#77736D]">Payment: {order.paymentStatus || "Pending"}</span></div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEEAE5] pt-3"><span className="text-xs text-[#77736D]">Order status: {order.status}</span><div className="flex gap-2">{order.paymentStatus !== "Confirmed" && order.paymentStatus !== "Refunded" && <button type="button" onClick={() => confirmIncoming(order)} className="rounded-lg bg-[#756B63] px-3 py-2 text-xs font-semibold text-white">Confirm received</button>}{order.paymentStatus === "Confirmed" && <button type="button" onClick={() => refundOrder(order)} className="rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs font-semibold text-[#625A53]">Record refund</button>}</div></div>
          </article>
        ))}
      </section>
      <section className="space-y-3">
        <div className="flex items-center gap-2"><Wallet size={18} className="text-[#756B63]"/><h2 className="text-lg font-semibold text-[#34312E]">Outgoing Ambassador payouts</h2></div>
        {payouts.length === 0 ? <p className="rounded-xl border border-dashed border-[#DED7CF] p-8 text-center text-sm text-[#77736D]">No Ambassador payout requests yet.</p> : payouts.map(payout => (
          <article key={payout.id} className="rounded-xl border border-[#E6E2DC] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-[#34312E]">{payout.ambassadorName} · {payout.referralCode}</p><p className="mt-1 text-xs text-[#77736D]">{payout.id} · Requested {new Date(payout.requestedAt).toLocaleString("en-IN")}</p></div><div className="text-right"><p className="text-lg font-semibold text-[#34312E]">{formatINR(payout.amount)}</p><p className="text-xs text-[#77736D]">Status: {payout.status}</p></div></div>
            {payout.status === "Requested" && <div className="mt-3 flex flex-col gap-2 border-t border-[#EEEAE5] pt-3 sm:flex-row"><input value={references[payout.id] || ""} onChange={event => setReferences(current => ({ ...current, [payout.id]: event.target.value }))} placeholder="Bank / UPI transaction reference" className="min-w-0 flex-1 rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs outline-none focus:border-[#B9AFA5]"/><button type="button" disabled={busyId === payout.id} onClick={() => payAmbassador(payout)} className="rounded-lg bg-[#756B63] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Mark as paid</button></div>}
            {payout.transactionReference && <p className="mt-2 text-xs text-[#77736D]">Transaction reference: {payout.transactionReference}</p>}
          </article>
        ))}
      </section>
      <p className="flex items-center gap-2 text-xs text-[#8B8178]"><Clock3 size={14}/> Ambassador commission is available only after the customer's payment is confirmed and the order reaches Delivered.</p>
    </div>
  );
}
