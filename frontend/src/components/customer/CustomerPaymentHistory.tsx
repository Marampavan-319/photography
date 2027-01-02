"use client";

import {useMemo,useState} from "react";
import Link from "next/link";
import { PaymentFaqs } from "@/components/customer/PaymentFaqs";
import { ChevronRight, CreditCard } from "lucide-react";
import {useStore} from "@/context/StoreContext";
import {formatINR} from "@/data/catalogue";
import {formatStageTimestamp} from "@/lib/order-stage-progress";
import {filterPaymentOrders,PAYMENT_STATUSES,paymentAmountSummary,paymentRecordedAt,parsePaymentDateFilter,type PaymentStatus} from "@/lib/customer-payments";

const style:Record<PaymentStatus,string>={Pending:"bg-amber-100 text-amber-900",Confirmed:"bg-emerald-100 text-emerald-800",Failed:"bg-red-100 text-red-800",Refunded:"bg-slate-100 text-slate-700"};
const field="w-full min-w-0 rounded-md border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface focus:ring-1 focus:ring-primary";
export function CustomerPaymentHistory(){
  const {profile,orders,customerDataStatus,loadCustomerResource}=useStore();
  const [status,setStatus]=useState<PaymentStatus|"all">("all");
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  const start=parsePaymentDateFilter(from),end=parsePaymentDateFilter(to,true);
  const invalidRange=(start!==undefined&&!Number.isFinite(start))||(end!==undefined&&!Number.isFinite(end))||(start!==undefined&&end!==undefined&&start>end);
  const records=useMemo(()=>filterPaymentOrders(orders,profile.id,status,from,to),[orders,profile.id,status,from,to]);
  const loading=customerDataStatus.orders!=="ready";
  function clear(){setStatus("all");setFrom("");setTo("");}
  return <section data-payment-history className="min-w-0">
    <div className="mb-5"><h2 className="font-headline text-2xl font-semibold text-primary">Payment History</h2><p className="text-sm text-on-surface-variant mt-1">View your order payments, recorded amounts and latest payment status.</p></div>
    <div className="border border-outline-variant rounded-md bg-surface p-3 sm:p-4 mb-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <label className="block text-xs font-semibold text-primary min-w-0">Payment status<select aria-label="Payment status" className={field+" mt-1"} value={status} onChange={e=>setStatus(e.target.value as PaymentStatus|"all")}><option value="all">All statuses</option>{PAYMENT_STATUSES.map(s=><option key={s}>{s}</option>)}</select></label>
        <label className="block text-xs font-semibold text-primary min-w-0">From (IST)<input aria-label="Payment date and time from (IST)" type="datetime-local" value={from} onChange={e=>setFrom(e.target.value)} className={field+" mt-1"}/></label>
        <label className="block text-xs font-semibold text-primary min-w-0">To (IST)<input aria-label="Payment date and time to (IST)" type="datetime-local" value={to} onChange={e=>setTo(e.target.value)} className={field+" mt-1"}/></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3"><p className="text-xs text-on-surface-variant">Filter by the recorded payment status update time (India time).</p><button type="button" onClick={clear} className="font-semibold text-xs text-secondary hover:underline">Clear filters</button></div>
      {invalidRange&&<p role="alert" className="text-xs text-error mt-2">The end date and time must be after the start.</p>}
    </div>
    {customerDataStatus.orders==="error"?<p role="alert" className="p-4 text-sm border border-outline-variant rounded-md">Unable to load payment history. <button type="button" className="underline font-semibold text-primary" onClick={()=>void loadCustomerResource("orders").catch(()=>{})}>Retry</button></p>:loading?<p role="status" className="p-4 text-sm text-on-surface-variant">Loading payment history...</p>:records.length===0?<div className="border border-outline-variant rounded-md p-8 text-center"><CreditCard className="w-9 h-9 text-secondary mx-auto mb-2" aria-hidden="true"/><p className="font-semibold text-primary">{invalidRange?"Invalid date range":"No matching payment records"}</p><p className="text-xs text-on-surface-variant mt-1">Your order payments appear here when recorded.</p></div>:<>
      <p className="text-xs text-on-surface-variant mb-2">{records.length} {records.length===1?"record":"records"}</p>
      <div className="border border-outline-variant rounded-md divide-y divide-outline-variant overflow-hidden">
        {records.map(order=>{
          const amount=paymentAmountSummary(order),at=formatStageTimestamp(paymentRecordedAt(order)),state=order.paymentStatus!;
          return <Link data-payment-row key={order.id} href={"/orders/"+encodeURIComponent(order.id)} aria-label={"View order "+order.orderNumber} className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.6fr)_minmax(105px,.8fr)_minmax(100px,.6fr)_auto] items-start gap-3 px-3 sm:px-4 py-4 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
            <span className="min-w-0"><span className="block font-semibold text-sm text-primary break-words">{order.items.map(i=>i.name).join(", ")||order.orderNumber}</span><span className="block text-xs text-on-surface-variant mt-1">Order #{order.orderNumber}</span><span className="block text-xs text-on-surface-variant mt-1 break-words">{at||"Payment time not recorded"}</span></span>
            <span className="min-w-0 text-right md:text-left"><span className="block font-semibold text-primary text-sm">{amount.amount===null?"—":formatINR(amount.amount)}</span><span className="block text-xs text-on-surface-variant mt-1 break-words">{amount.label}</span><span className="block text-[11px] text-on-surface-variant mt-1">Order total: {formatINR(order.total)}</span></span>
            <span className="flex flex-col items-start min-w-0 gap-1"><span className={"px-2 py-1 rounded-full text-xs font-semibold "+style[state]}>{state}</span><span className="text-[11px] text-on-surface-variant break-words">{order.paymentMethod}</span></span>
            <ChevronRight className="w-4 h-4 justify-self-end self-center text-primary" aria-hidden="true"/>
          </Link>;
        })}
      </div>
      <p className="text-xs text-on-surface-variant mt-3">Online payments are currently in test mode. Confirmed records are not proof of a real charge; gateway-reconciled amounts will be available after integration.</p>
    </>}
    <PaymentFaqs section="history"/>
  </section>;
}
