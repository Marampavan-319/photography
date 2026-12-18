"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Factory, PackageCheck, Boxes, History, ClipboardCheck, ShoppingBag, CreditCard } from "lucide-react";
import { listManufacturerOrders, listPortalActivity, listStockMovements, readManufacturerAccounts } from "@/lib/portal-data";

type Manufacturer={id:string;name:string;email:string;phone:string;joined:string;activeOrders?:string;completed?:string;status:string};
function Metric({label,value,icon:Icon,caption}:{label:string;value:string;icon:React.ElementType;caption?:string}){
 return <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-4"><div className="flex items-center justify-between"><p className="text-xs text-[#6B7280]">{label}</p><Icon size={17} className="text-[#4F46E5]"/></div><p className="mt-2 text-2xl font-semibold text-[#111827]">{value}</p>{caption&&<p className="mt-1 text-[11px] text-[#6B7280]">{caption}</p>}</div>;
}
function Field({label,value}:{label:string;value:string}){
 return <div><p className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#111827]">{value||"—"}</p></div>;
}
function Pill({value}:{value:string}){
 const good=["Active","Completed","Delivered","Dispatched"].includes(value);
 const warn=["Pending","Pending application","Order Placed","Order Confirmed","Manufacturer Processing","Production","Quality Check"].includes(value);
 return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${good?"border-[#E6F7EE] bg-[#E6F7EE] text-[#1E9E63]":warn?"border-[#FF5C35]/25 bg-[#FFF4F0] text-[#FF5C35]":"border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]"}`}>{value}</span>;
}
export default function AdminManufacturerDetailPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-8 text-center text-sm text-[#6B7280]">Loading manufacturer details...</div>}>
      <AdminManufacturerDetailContent />
    </Suspense>
  );
}

function AdminManufacturerDetailContent(){
 const routeParams=useParams<{id:string}>();
 const params=useSearchParams();
 const [fallbackManufacturer,setFallbackManufacturer]=useState<Manufacturer|null>(null);
 const [allOrders,setAllOrders]=useState<ReturnType<typeof listManufacturerOrders>>([]);
 const [allStock,setAllStock]=useState<ReturnType<typeof listStockMovements>>([]);
 const [allHistory,setAllHistory]=useState<ReturnType<typeof listPortalActivity>>([]);

 let parsedManufacturer:Manufacturer|null=null;
 try{const raw=params.get("record");if(raw)parsedManufacturer=JSON.parse(raw) as Manufacturer;}catch{parsedManufacturer=null;}

 useEffect(()=>{
   const targetId=routeParams.id?decodeURIComponent(routeParams.id):"";
   const refresh=()=>{
     setAllOrders(listManufacturerOrders());
     setAllStock(listStockMovements());
     setAllHistory(listPortalActivity());
     if(parsedManufacturer||!targetId) return;
     const match=readManufacturerAccounts().find(account=>account.id===targetId);
     if(!match){setFallbackManufacturer(null);return;}
     setFallbackManufacturer({
       id:match.id,
       name:match.name,
       email:match.email,
       phone:match.phone||"",
       joined:match.createdAt?new Date(match.createdAt).toLocaleDateString("en-IN"):"—",
       status:match.active===false?"Inactive":"Active",
     });
   };
   const timer=window.setTimeout(refresh,0);
   window.addEventListener("mp-portal-data-updated",refresh);
   window.addEventListener("storage",refresh);
   return()=>{
     window.clearTimeout(timer);
     window.removeEventListener("mp-portal-data-updated",refresh);
     window.removeEventListener("storage",refresh);
   };
 },[parsedManufacturer,routeParams.id]);

 const manufacturer=parsedManufacturer??fallbackManufacturer;
 if(!manufacturer)return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-8 text-center"><h1 className="text-xl font-semibold text-[#111827]">Manufacturer details unavailable</h1><p className="mt-2 text-sm text-[#6B7280]">Return to Manufacturer Management and select a manufacturer.</p><Link href="/admin/dashboard/manufacturers" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]"><ArrowLeft size={15}/> Back to manufacturers</Link></div>;

 const identity=[manufacturer.id,manufacturer.name,manufacturer.email].map(value=>value.trim().toLowerCase());
 const orders=allOrders.filter(order=>{
   const linked=order as typeof order & {manufacturerId?:string;manufacturerName?:string};
   return [linked.manufacturerId,linked.manufacturerName].some(value=>!!value&&identity.includes(value.trim().toLowerCase()));
 });
 const unassignedOrders=allOrders.filter(order=>{
   const linked=order as typeof order & {manufacturerId?:string;manufacturerName?:string};
   return !linked.manufacturerId&&!linked.manufacturerName;
 });
 const stock=allStock.filter(item=>!!item.actor&&identity.includes(item.actor.trim().toLowerCase()));
 const history=allHistory.filter(item=>identity.includes(item.actor.trim().toLowerCase()));
 const active=orders.filter(order=>order.status!=="Delivered").length;
 const completed=orders.filter(order=>order.status==="Delivered").length;

 return <div className="mx-auto max-w-5xl space-y-6">
  <div><Link href="/admin/dashboard/manufacturers" className="inline-flex items-center gap-2 text-sm font-medium text-[#6B7280] hover:text-[#111827]"><ArrowLeft size={16}/> Back to manufacturers</Link><div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#6B7280]">Manufacturer profile</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">{manufacturer.name}</h1><p className="mt-1 text-sm text-[#6B7280]">{manufacturer.id} · Partner since {manufacturer.joined}</p></div><Pill value={manufacturer.status}/></div></div>
  <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#E5E7EB] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FFF4F0] text-[#FF5C35]"><Factory size={18}/></span><h2 className="font-semibold text-[#111827]">Business and contact information</h2></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><Field label="Manufacturer ID" value={manufacturer.id}/><Field label="Business / studio name" value={manufacturer.name}/><Field label="Contact email" value={manufacturer.email}/><Field label="Contact phone" value={manufacturer.phone}/><Field label="Partner since" value={manufacturer.joined}/><Field label="Account status" value={manufacturer.status}/></div></section>
  <section><div className="mb-3 flex items-center gap-2"><Factory size={18} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Production and operations overview</h2></div><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Assigned active orders" value={String(active)} icon={ShoppingBag} caption="Orders explicitly linked to this account"/><Metric label="Completed orders" value={String(completed)} icon={PackageCheck} caption="Derived from assigned orders"/><Metric label="Attributed stock changes" value={String(stock.length)} icon={Boxes} caption="Stock changes carrying this account identity"/><Metric label="Attributed audit activities" value={String(history.length)} icon={History} caption="Activity entries carrying this account identity"/></div></section>
  <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"><div className="mb-4 flex items-center gap-2"><PackageCheck size={18} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Assigned orders and production progress</h2></div>{orders.length===0?<p className="rounded-xl bg-[#F8F9FA] p-4 text-sm leading-6 text-[#6B7280]">No orders are explicitly assigned to this manufacturer. The current order record structure does not yet save a manufacturer ID or name, so orders cannot safely be attributed to this account. There are {unassignedOrders.length} orders without an assignment.</p>:<div className="space-y-3">{orders.map(order=><div key={order.id} className="rounded-xl border border-[#E5E7EB] p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs text-[#6B7280]">{order.orderNumber} · Expected {order.estimatedDispatch}</p><h3 className="mt-1 font-semibold text-[#111827]">{order.items.map(item=>item.name).join(", ")}</h3><p className="mt-1 text-xs text-[#6B7280]">Customer: {order.customerName} · Order value: ₹{Number(order.total||0).toLocaleString("en-IN")}</p></div><Pill value={order.status}/></div><p className="mt-3 border-t border-[#E5E7EB] pt-3 text-xs text-[#6B7280]">Payment status: {order.paymentStatus||"Pending"}</p></div>)}</div>}</section>
  <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"><div className="mb-3 flex items-center gap-2"><Boxes size={17} className="text-[#DB2777]"/><h2 className="font-semibold text-[#111827]">Inventory and stock activity</h2></div>{stock.length===0?<p className="text-sm leading-6 text-[#6B7280]">No stock movements are attributed to this manufacturer yet. New movements will be associated with the signed-in manufacturer account.</p>:stock.map(item=><div key={item.id} className="border-t border-[#E5E7EB] py-3 first:border-0"><p className="text-sm font-semibold text-[#111827]">{item.productId} · {item.change>0?"+":""}{item.change} units</p><p className="mt-1 text-xs text-[#6B7280]">{item.previousQuantity} → {item.newQuantity} · {new Date(item.createdAt).toLocaleString("en-IN")}</p><p className="mt-1 text-xs text-[#6B7280]">{item.reason}</p></div>)}</section>
   <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"><div className="mb-3 flex items-center gap-2"><CreditCard size={17} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Manufacturer payments</h2></div><p className="text-sm leading-6 text-[#6B7280]">Manufacturer payment and settlement records are not currently represented in the frontend data model. The existing payment module tracks customer payments and Ambassador commission payouts only. No manufacturer payment totals or transactions are displayed here to avoid misclassifying those records.</p></section></div>
  <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5"><div className="mb-4 flex items-center gap-2"><History size={18} className="text-[#4F46E5]"/><h2 className="font-semibold text-[#111827]">Manufacturer activity and audit history</h2></div>{history.length===0?<p className="text-sm leading-6 text-[#6B7280]">No audit entries are attributed to this manufacturer identity yet. Older entries recorded under the generic actor label “Manufacturer” cannot be reliably assigned to a particular account.</p>:<div className="space-y-3">{history.map(entry=><div key={entry.id} className="rounded-xl border border-[#E5E7EB] p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-[#111827]">{entry.action}</strong><span className="text-xs text-[#6B7280]">{new Date(entry.createdAt).toLocaleString("en-IN")}</span></div><p className="mt-1 text-xs text-[#6B7280]">{entry.id} · {entry.portal} · Related record: {entry.recordId}</p><p className="mt-2 text-sm text-[#6B7280]">{entry.details}</p></div>)}</div>}</section>
  <section className="rounded-2xl border border-[#E5E7EB] bg-[#F8F9FA] p-5"><div className="mb-2 flex items-center gap-2"><ClipboardCheck size={17} className="text-[#1E9E63]"/><h2 className="font-semibold text-[#111827]">Current data coverage</h2></div><div className="grid gap-3 sm:grid-cols-2"><Field label="Orders" value="Order records can be shown here once an Admin assignment is saved against a manufacturer account."/><Field label="Inventory" value="New stock movements are attributed to the signed-in manufacturer account."/><Field label="Payments" value="Manufacturer settlements require a separate payment record and are not yet tracked."/><Field label="Audit trail" value="New stock and application actions record the responsible portal identity; legacy generic entries remain unattributed."/></div></section>
 </div>;
}
