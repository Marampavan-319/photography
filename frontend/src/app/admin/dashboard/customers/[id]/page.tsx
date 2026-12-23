"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { refreshBackendCustomers } from "@/lib/backend-v2";
import { ArrowLeft, UserRound, MapPin, ShoppingBag, CreditCard, PackageCheck } from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { listManufacturerCustomers, listManufacturerOrders } from "@/lib/portal-data";

type CustomerRecord = {
  id: string; name: string; email: string; phone: string; joined: string;
  orders: string; spent: string; status: string; deliveryAddress: string;
};

function Metric({label,value,description}:{label:string;value:string;description?:string}) {
  return <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4"><p className="text-xs text-[#6B7280]">{label}</p><p className="mt-2 text-2xl font-semibold text-[#111827]">{value}</p>{description&&<p className="mt-1 text-[11px] text-[#6B7280]">{description}</p>}</div>;
}
function Field({label,value}:{label:string;value:string}) {
  return <div><p className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#111827]">{value||"—"}</p></div>;
}
function Pill({value}:{value:string}) {
  const good=["Active","Paid","Confirmed","Delivered","Completed"].includes(value);
  const warn=["Pending","Order Placed","Order Confirmed","Manufacturer Processing","Production","Quality Check","Packaging","Dispatch","Delivery"].includes(value);
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${good?"border-[#E6F7EE] bg-[#E6F7EE] text-[#1E9E63]":warn?"border-[#FF5C35]/25 bg-[#FFF4F0] text-[#FF5C35]":"border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]"}`}>{value}</span>;
}

export default function AdminCustomerDetailPage() {
  const params=useParams<{id:string}>();
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let alive=true;
    const sync=()=>setRevision(v=>v+1);
    window.addEventListener("mp-portal-data-updated",sync);
    void refreshBackendCustomers().finally(()=>{if(alive){setLoading(false);sync();}});
    return ()=>{alive=false;window.removeEventListener("mp-portal-data-updated",sync);};
  },[params.id]);
  void revision;
  const p=listManufacturerCustomers().find(row=>row.id===params.id);
  const customer:CustomerRecord|null=p?{id:p.id,name:p.name,email:p.email,phone:p.phone,joined:p.registeredAt?new Date(p.registeredAt).toLocaleDateString("en-IN"):"",orders:String(p.orderCount),spent:formatINR(p.totalSpend),status:p.status||"Active",deliveryAddress:"Saved addresses are private to the customer account."}:null;
  if(loading&&!customer)return <p className="p-8 text-sm text-[#6B7280]">Loading customer details…</p>;

  if(!customer) return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-8 text-center"><h1 className="text-xl font-semibold text-[#111827]">Customer details unavailable</h1><p className="mt-2 text-sm text-[#6B7280]">Return to Customer Management and select a customer.</p><Link href="/admin/dashboard/customers" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]"><ArrowLeft size={15}/> Back to customers</Link></div>;

  const orders=listManufacturerOrders().filter(order=>order.customerId===customer.id);
  const delivered=orders.filter(order=>order.status==="Delivered").length;
  const pending=orders.filter(order=>order.status!=="Delivered").length;
  const refunded=orders.filter(order=>order.paymentStatus==="Refunded").length;
  const failed=orders.filter(order=>order.paymentStatus==="Failed").length;
  const cancelled=orders.filter(order=>(order.status as string)==="Cancelled").length;
  const totalSpent=orders.filter(order=>order.paymentStatus==="Confirmed").reduce((sum,order)=>sum+(Number(order.total)||0),0);
  const paymentSummary=`${orders.filter(order=>order.paymentStatus==="Confirmed").length} confirmed · ${orders.filter(order=>!order.paymentStatus||order.paymentStatus==="Pending").length} pending · ${failed} failed`;

  return <div className="mx-auto max-w-5xl space-y-6">
    <div><Link href="/admin/dashboard/customers" className="inline-flex items-center gap-2 text-sm font-medium text-[#6B7280] hover:text-[#111827]"><ArrowLeft size={16}/> Back to customers</Link><div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6B7280]">Customer profile</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">{customer.name}</h1><p className="mt-1 text-sm text-[#6B7280]">{customer.id} · Joined {customer.joined||"Date unavailable"}</p></div><Pill value={customer.status}/></div></div>

    <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#E5E7EB] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FFF4F0] text-[#FF5C35]"><UserRound size={18}/></span><h2 className="font-semibold text-[#111827]">Personal information</h2></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><Field label="Customer ID" value={customer.id}/><Field label="Full name" value={customer.name}/><Field label="Email address" value={customer.email}/><Field label="Phone number" value={customer.phone}/><Field label="Account created" value={customer.joined||"—"}/><Field label="Account status" value={customer.status}/><div className="sm:col-span-2 lg:col-span-3"><Field label="Saved delivery location" value={customer.deliveryAddress}/></div></div></section>

    <section><div className="mb-3 flex items-center gap-2"><ShoppingBag size={18} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Order activity</h2></div><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Total orders" value={String(orders.length)} description="Loaded from shared customer order records"/><Metric label="Pending / processing" value={String(pending)}/><Metric label="Delivered" value={String(delivered)}/><Metric label="Total confirmed spend" value={formatINR(totalSpent)}/></div></section>

    <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"><div className="mb-4 flex items-center gap-2"><PackageCheck size={18} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Customer order history</h2></div>{orders.length===0?<p className="rounded-xl bg-[#F8F9FA] p-4 text-sm text-[#6B7280]">No orders have been recorded for this customer.</p>:<div className="space-y-3">{orders.map(order=><div key={order.id} className="rounded-xl border border-[#E5E7EB] p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs text-[#6B7280]">{order.orderNumber} · {order.date}</p><h3 className="mt-1 font-semibold text-[#111827]">{order.items.map(item=>`${item.name} × ${item.qty}`).join(", ")||"Order"}</h3><p className="mt-1 text-xs text-[#6B7280]">{order.items.map(item=>item.meta).filter(Boolean).join(" · ")}</p></div><div className="flex flex-wrap items-center gap-2"><Pill value={order.status}/><Pill value={order.paymentStatus||"Pending"}/></div></div><div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#E5E7EB] pt-3 sm:grid-cols-3"><Field label="Order amount" value={formatINR(order.total)}/><Field label="Expected dispatch" value={order.estimatedDispatch||"—"}/><Field label="Payment method" value={order.paymentMethod||"—"}/></div></div>)}</div>}</section>

    <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"><div className="mb-3 flex items-center gap-2"><CreditCard size={17} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Payment summary</h2></div><div className="grid gap-4"><Field label="Payment records" value={paymentSummary}/><Field label="Refunded orders" value={String(refunded)}/><Field label="Cancelled orders" value={String(cancelled)}/><Field label="Confirmed spend" value={formatINR(totalSpent)}/></div></section><section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"><div className="mb-3 flex items-center gap-2"><MapPin size={17} className="text-[#FF5C35]"/><h2 className="font-semibold text-[#111827]">Delivery information</h2></div><Field label="Saved delivery location" value={customer.deliveryAddress}/><p className="mt-3 text-xs leading-5 text-[#6B7280]">The delivery address for each individual order is shown in its order record when available.</p></section></div>
    <p className="rounded-xl bg-[#F8F9FA] p-4 text-xs leading-5 text-[#6B7280]">Order history and payment summaries are calculated from the shared order records currently stored for this customer&apos;s account ID. Failed payments: {failed}.</p>
  </div>;
}
