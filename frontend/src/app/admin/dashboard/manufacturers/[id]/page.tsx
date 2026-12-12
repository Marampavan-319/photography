"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, UserRound, Factory, PackageCheck, Boxes, Wallet, History, ClipboardCheck, Truck, ShoppingBag, CreditCard } from "lucide-react";

type Manufacturer={id:string;name:string;email:string;phone:string;joined:string;activeOrders:string;completed:string;status:string};
const assignedOrders=[
 {id:"ORD-2048",manufacturer:"Studio North",customer:"Ananya R.",product:"Family Collection",amount:"₹2,799",status:"Order placed",expected:"Dec 16, 2026",stage:"Awaiting acceptance"},
 {id:"ORD-2046",manufacturer:"Studio North",customer:"Divya K.",product:"Photo Frame · 12 × 8",amount:"₹399",status:"Order confirmed",expected:"Dec 15, 2026",stage:"Order confirmed"},
 {id:"ORD-2047",manufacturer:"Print House",customer:"Rahul P.",product:"Photo Album · A4",amount:"₹2,399",status:"In production",expected:"Dec 14, 2026",stage:"Printing / bindery"},
 {id:"ORD-2044",manufacturer:"Print House",customer:"Meera V.",product:"Calendar · 6-page",amount:"₹649",status:"Delayed",expected:"Dec 11, 2026",stage:"Delayed · needs review"},
 {id:"ORD-2045",manufacturer:"Memories Lab",customer:"Karthik S.",product:"My Gang Combo",amount:"₹749",status:"Quality check",expected:"Dec 13, 2026",stage:"Quality check"},
 {id:"ORD-2043",manufacturer:"Memories Lab",customer:"Arjun M.",product:"Polaroids · Pack of 10",amount:"₹99",status:"Dispatched",expected:"Dec 12, 2026",stage:"Dispatched"},
];
const stockActivity=[
 {id:"STK-LOG-024",manufacturer:"Studio North",item:"Photo Frame · 12 × 8",change:"+24 units",previous:"24 units",current:"48 units",date:"Dec 11, 2026",reason:"New stock received"},
 {id:"STK-LOG-023",manufacturer:"Print House",item:"Photo Album · A3 Premium",change:"−5 units",previous:"5 units",current:"0 units",date:"Dec 10, 2026",reason:"Orders fulfilled"},
 {id:"STK-LOG-022",manufacturer:"Memories Lab",item:"Polaroids · Pack of 10",change:"+10 units",previous:"0 units",current:"10 units",date:"Dec 9, 2026",reason:"Restocked"},
];
const payments=[
 {id:"PAY-089",manufacturer:"Studio North",amount:"₹18,500",date:"Dec 10, 2026",reference:"TXN-982104",status:"Completed"},
 {id:"PAY-091",manufacturer:"Print House",amount:"₹12,800",date:"Dec 11, 2026",reference:"—",status:"Pending"},
 {id:"PAY-093",manufacturer:"Memories Lab",amount:"₹4,200",date:"Dec 8, 2026",reference:"TXN-981520",status:"Failed"},
];
const audit=[
 {id:"MFR-LOG-014",manufacturer:"Studio North",activity:"Production stage updated",related:"ORD-2048",date:"Dec 11, 2026 · 9:40 AM",change:"Order confirmed → Production"},
 {id:"MFR-LOG-013",manufacturer:"Print House",activity:"Stock added",related:"PRD-001",date:"Dec 10, 2026 · 4:20 PM",change:"24 → 48 units"},
 {id:"MFR-LOG-012",manufacturer:"Memories Lab",activity:"Quality check completed",related:"ORD-2045",date:"Dec 9, 2026 · 3:10 PM",change:"Quality check → Ready for dispatch"},
];
function Metric({label,value,icon:Icon,caption}:{label:string;value:string;icon:React.ElementType;caption?:string}){
 return <div className="rounded-2xl border border-[#E6E2DC] bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><p className="text-xs text-[#89837C]">{label}</p><Icon size={17} className="text-[#9B9188]"/></div><p className="mt-2 text-2xl font-semibold text-[#34312E]">{value}</p>{caption&&<p className="mt-1 text-[11px] text-[#99938B]">{caption}</p>}</div>;
}
function Field({label,value}:{label:string;value:string}){
 return <div><p className="text-[11px] font-medium uppercase tracking-wider text-[#99938B]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#45413D]">{value||"—"}</p></div>;
}
function Pill({value}:{value:string}){
 const good=["Active","Completed","Delivered","Dispatched"].includes(value);
 const warn=["Pending","Pending application","Order placed","Order confirmed","In production","Quality check"].includes(value);
 return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${good?"border-[#DCD6CF] bg-[#F4F1ED] text-[#625A53]":warn?"border-[#E8DFD2] bg-[#F8F4ED] text-[#806E55]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>{value}</span>;
}
export default function AdminManufacturerDetailPage(){
 const params=useSearchParams();let manufacturer:Manufacturer|null=null;
 try{const raw=params.get("record");if(raw)manufacturer=JSON.parse(raw) as Manufacturer;}catch{manufacturer=null;}
 if(!manufacturer)return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E6E2DC] bg-white p-8 text-center"><h1 className="text-xl font-semibold text-[#34312E]">Manufacturer details unavailable</h1><p className="mt-2 text-sm text-[#77736D]">Return to Manufacturer Management and select a manufacturer.</p><Link href="/admin/dashboard/manufacturers" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft size={15}/> Back to manufacturers</Link></div>;
 const orders=assignedOrders.filter(o=>o.manufacturer===manufacturer!.name);
 const stock=stockActivity.filter(x=>x.manufacturer===manufacturer!.name);
 const payout=payments.filter(x=>x.manufacturer===manufacturer!.name);
 const history=audit.filter(x=>x.manufacturer===manufacturer!.name);
 const paid=payout.filter(x=>x.status==="Completed").reduce((n,x)=>n+Number(x.amount.replace(/[^0-9]/g,"")),0);
 const pending=payout.filter(x=>x.status==="Pending").reduce((n,x)=>n+Number(x.amount.replace(/[^0-9]/g,"")),0);
 const failed=payout.filter(x=>x.status==="Failed").reduce((n,x)=>n+Number(x.amount.replace(/[^0-9]/g,"")),0);
 const money=(n:number)=>"₹"+n.toLocaleString("en-IN");
 const active=orders.filter(o=>!["Dispatched","Completed","Delivered"].includes(o.status)).length;
 const completed=Number(manufacturer.completed)||0;
 return <div className="mx-auto max-w-5xl space-y-6">
  <div><Link href="/admin/dashboard/manufacturers" className="inline-flex items-center gap-2 text-sm font-medium text-[#756B63] hover:text-[#34312E]"><ArrowLeft size={16}/> Back to manufacturers</Link><div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#99938B]">Manufacturer profile</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{manufacturer.name}</h1><p className="mt-1 text-sm text-[#77736D]">{manufacturer.id} · Partner since {manufacturer.joined}</p></div><Pill value={manufacturer.status}/></div></div>
  <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#EEEAE5] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><Factory size={18}/></span><h2 className="font-semibold text-[#34312E]">Business and contact information</h2></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><Field label="Manufacturer ID" value={manufacturer.id}/><Field label="Business / studio name" value={manufacturer.name}/><Field label="Contact email" value={manufacturer.email}/><Field label="Contact phone" value={manufacturer.phone}/><Field label="Partner since" value={manufacturer.joined}/><Field label="Account status" value={manufacturer.status}/></div></section>
  <section><div className="mb-3 flex items-center gap-2"><ActivityIcon/><h2 className="font-semibold text-[#34312E]">Production and operations overview</h2></div><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Active orders" value={String(active)} icon={ShoppingBag} caption="Matching visible order records"/><Metric label="Completed orders" value={manufacturer.completed} icon={PackageCheck} caption="Manufacturer account summary"/><Metric label="Stock changes" value={String(stock.length)} icon={Boxes} caption="Visible stock history entries"/><Metric label="Audit activities" value={String(history.length)} icon={History} caption="Visible activity records"/></div></section>
  <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><PackageCheck size={18} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Assigned orders and production progress</h2></div>{orders.length===0?<p className="rounded-xl bg-[#F7F6F3] p-4 text-sm text-[#77736D]">No matching assigned order records in this sample dataset.</p>:<div className="space-y-3">{orders.map(o=><div key={o.id} className="rounded-xl border border-[#EEEAE5] p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs text-[#99938B]">{o.id} · Expected {o.expected}</p><h3 className="mt-1 font-semibold text-[#34312E]">{o.product}</h3><p className="mt-1 text-xs text-[#77736D]">Customer: {o.customer} · Order value: {o.amount}</p></div><Pill value={o.status}/></div><p className="mt-3 border-t border-[#EEEAE5] pt-3 text-xs text-[#77736D]">Production stage: <strong className="text-[#45413D]">{o.stage}</strong></p></div>)}</div>}<p className="mt-4 text-xs text-[#99938B]">This links manufacturer assignment to the order lifecycle: order accepted → production → quality check → ready for dispatch → dispatched / completed.</p></section>
  <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><Boxes size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Inventory and stock activity</h2></div>{stock.length===0?<p className="text-sm text-[#77736D]">No stock activity records for this manufacturer in the visible sample.</p>:stock.map(x=><div key={x.id} className="border-t border-[#EEEAE5] py-3 first:border-0"><p className="text-sm font-semibold text-[#45413D]">{x.item} · {x.change}</p><p className="mt-1 text-xs text-[#77736D]">{x.previous} → {x.current} · {x.date}</p><p className="mt-1 text-xs text-[#99938B]">{x.reason}</p></div>)}</section><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><Wallet size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Manufacturer payments</h2></div><div className="grid grid-cols-2 gap-3"><Metric label="Paid" value={money(paid)} icon={Wallet}/><Metric label="Pending" value={money(pending)} icon={CreditCard}/><Metric label="Failed" value={money(failed)} icon={ClipboardCheck}/><Metric label="Payment records" value={String(payout.length)} icon={History}/></div>{payout.map(x=><div key={x.id} className="mt-3 border-t border-[#EEEAE5] pt-3"><div className="flex justify-between gap-2"><strong className="text-sm text-[#45413D]">{x.id} · {x.amount}</strong><Pill value={x.status}/></div><p className="mt-1 text-xs text-[#77736D]">{x.date} · Ref: {x.reference}</p></div>)}</section></div>
  <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><History size={18} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Manufacturer activity and audit history</h2></div>{history.length===0?<p className="text-sm text-[#77736D]">No manufacturer audit entries are available in this sample.</p>:<div className="space-y-3">{history.map(h=><div key={h.id} className="rounded-xl border border-[#EEEAE5] p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm text-[#45413D]">{h.activity}</strong><span className="text-xs text-[#99938B]">{h.date}</span></div><p className="mt-1 text-xs text-[#77736D]">{h.id} · Related record: {h.related}</p><p className="mt-2 text-sm text-[#625A53]">{h.change}</p></div>)}</div>}</section>
  <section className="rounded-2xl border border-[#E6E2DC] bg-[#FAF9F7] p-5"><div className="mb-2 flex items-center gap-2"><ClipboardCheck size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">How the manufacturer connects to the platform</h2></div><div className="grid gap-3 sm:grid-cols-2"><Field label="Orders" value="Customer order → Admin assignment → Manufacturer production updates → QC → Dispatch"/><Field label="Catalogue and products" value="Manufacturer works on products and variants from the shared catalogue; Admin catalogue remains read-only."/><Field label="Inventory" value="Manufacturer stock updates → Stock history → Admin read-only stock monitoring."/><Field label="Payments" value="Eligible completed work → Admin payment record → Manufacturer payout status and transaction reference."/><Field label="Customer uploads" value="Customer photo uploads attach to the order; manufacturer accesses order photos to fulfil production."/><Field label="Audit trail" value="Production, stock and dispatch actions should record actor, timestamp, previous value and new value." /></div></section>
  <p className="rounded-xl bg-[#F7F6F3] p-4 text-xs leading-5 text-[#77736D]">Sample manufacturer profile and operational records. Some counts come from the manufacturer account summary, while order, stock, payment and audit details are limited to the visible demo records. Live information should be joined by manufacturer ID in the central order, inventory, payment and audit records.</p>
 </div>;
}
function ActivityIcon(){return <Factory size={18} className="text-[#756B63}"/>;}
