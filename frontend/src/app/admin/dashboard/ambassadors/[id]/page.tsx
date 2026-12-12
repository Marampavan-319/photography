"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, UserRound, Users, Wallet, Activity, CalendarDays, CreditCard, Gift } from "lucide-react";

type Ambassador = {
  id:string; name:string; email:string; phone:string; joined:string;
  referrals:string; earnings:string; status:string;
};

const referralActivity = [
  {id:"REF-5018",customer:"Sanjay K.",email:"sanjay.k@example.com",date:"Dec 11, 2026",source:"Personal referral link",order:"ORD-2045",orderValue:"₹749",commission:"₹150",status:"Commission pending"},
  {id:"REF-5012",customer:"Meera V.",email:"meera.v@example.com",date:"Dec 9, 2026",source:"Referral code KART-HIK",order:"ORD-2039",orderValue:"₹2,399",commission:"₹480",status:"Commission paid"},
  {id:"REF-5006",customer:"Arjun M.",email:"arjun.m@example.com",date:"Dec 7, 2026",source:"Personal referral link",order:"ORD-2031",orderValue:"₹399",commission:"₹80",status:"Commission paid"},
  {id:"REF-4998",customer:"Divya R.",email:"divya.r@example.com",date:"Dec 5, 2026",source:"Referral code KART-HIK",order:"—",orderValue:"—",commission:"—",status:"Registered · no order"},
];

function Metric({label,value,caption,icon:Icon}:{label:string;value:string;caption?:string;icon:React.ElementType}) {
 return <div className="rounded-2xl border border-[#E6E2DC] bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><p className="text-xs text-[#89837C]">{label}</p><Icon size={17} className="text-[#9B9188]"/></div><p className="mt-2 text-2xl font-semibold text-[#34312E]">{value}</p>{caption&&<p className="mt-1 text-[11px] text-[#99938B]">{caption}</p>}</div>;
}
function Field({label,value}:{label:string;value:string}) {
 return <div><p className="text-[11px] font-medium uppercase tracking-wider text-[#99938B]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#45413D]">{value||"—"}</p></div>;
}
function Pill({value}:{value:string}) {
 const paid=value==="Active"||value==="Commission paid";
 const pending=value.includes("pending")||value==="Pending application";
 return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${paid?"border-[#DCD6CF] bg-[#F4F1ED] text-[#625A53]":pending?"border-[#E8DFD2] bg-[#F8F4ED] text-[#806E55]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>{value}</span>;
}

export default function AdminAmbassadorDetailPage() {
 const params=useSearchParams();
 let ambassador:Ambassador|null=null;
 try {const raw=params.get("record");if(raw) ambassador=JSON.parse(raw) as Ambassador;} catch {ambassador=null;}
 if(!ambassador) return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E6E2DC] bg-white p-8 text-center"><h1 className="text-xl font-semibold text-[#34312E]">Ambassador details unavailable</h1><p className="mt-2 text-sm text-[#77736D]">Return to Ambassador Management and select an ambassador.</p><Link href="/admin/dashboard/ambassadors" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft size={15}/> Back to ambassadors</Link></div>;

 const activities=ambassador.id==="AMB-014"?referralActivity:[];
 const referred=Number(ambassador.referrals)||0;
 const paid=activities.filter(a=>a.status==="Commission paid").reduce((sum,a)=>sum+Number(a.commission.replace(/[^0-9]/g,"")),0);
 const pending=activities.filter(a=>a.status==="Commission pending").reduce((sum,a)=>sum+Number(a.commission.replace(/[^0-9]/g,"")),0);
 const total=Number(ambassador.earnings.replace(/[^0-9]/g,""))||0;

 return <div className="mx-auto max-w-5xl space-y-6">
  <div><Link href="/admin/dashboard/ambassadors" className="inline-flex items-center gap-2 text-sm font-medium text-[#756B63] hover:text-[#34312E]"><ArrowLeft size={16}/> Back to ambassadors</Link><div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#99938B]">Ambassador profile</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{ambassador.name}</h1><p className="mt-1 text-sm text-[#77736D]">{ambassador.id} · Joined {ambassador.joined}</p></div><Pill value={ambassador.status}/></div></div>

  <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#EEEAE5] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><UserRound size={18}/></span><h2 className="font-semibold text-[#34312E]">Personal information</h2></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><Field label="Ambassador ID" value={ambassador.id}/><Field label="Full name" value={ambassador.name}/><Field label="Email address" value={ambassador.email}/><Field label="Phone number" value={ambassador.phone}/><Field label="Joined date" value={ambassador.joined}/><Field label="Account status" value={ambassador.status}/></div></section>

  <section><div className="mb-3 flex items-center gap-2"><Activity size={18} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Referral and commission overview</h2></div><div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label="Total referrals" value={ambassador.referrals} caption="Recorded referral count" icon={Users}/><Metric label="Total commission earned" value={ambassador.earnings} caption="Lifetime sample total" icon={Wallet}/><Metric label="Commission paid" value={`₹${paid.toLocaleString("en-IN")}`} caption="Visible activity records only" icon={CreditCard}/><Metric label="Pending commission" value={`₹${pending.toLocaleString("en-IN")}`} caption="Awaiting payout · visible records" icon={Gift}/></div></section>

  <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><Users size={18} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Referral activity</h2></div>{activities.length===0?<p className="rounded-xl bg-[#F7F6F3] p-4 text-sm text-[#77736D]">Detailed referral activity is not available for this sample ambassador. The referral total and lifetime earnings above are summary sample values.</p>:<div className="space-y-3">{activities.map(a=><div key={a.id} className="rounded-xl border border-[#EEEAE5] p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs text-[#99938B]">{a.id} · {a.date}</p><h3 className="mt-1 font-semibold text-[#34312E]">{a.customer}</h3><p className="mt-1 text-xs text-[#77736D]">{a.email} · {a.source}</p></div><Pill value={a.status}/></div><div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#EEEAE5] pt-3 sm:grid-cols-4"><Field label="Order ID" value={a.order}/><Field label="Order value" value={a.orderValue}/><Field label="Commission" value={a.commission}/><Field label="Referral date" value={a.date}/></div></div>)}</div>}</section>

  <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><Wallet size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Commission and payout summary</h2></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Lifetime commission" value={ambassador.earnings}/><Field label="Paid commission in visible activity" value={`₹${paid.toLocaleString("en-IN")}`}/><Field label="Pending commission in visible activity" value={`₹${pending.toLocaleString("en-IN")}`}/><Field label="Estimated outstanding from lifetime total" value={`₹${Math.max(0,total-paid).toLocaleString("en-IN")}`}/></div></section><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><CalendarDays size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Referral performance notes</h2></div><p className="text-sm leading-6 text-[#77736D]">Referral counts, conversions and commissions should be linked to attributed customer registrations and completed eligible orders. A commission should become payable only when the relevant order meets the configured payout conditions.</p></section></div>

  <p className="rounded-xl bg-[#F7F6F3] p-4 text-xs leading-5 text-[#77736D]">Sample ambassador data. Referral activity and payment figures shown here are illustrative; live referral attribution, commission calculations and payout status must come from the central referral and payment records. The visible referral activity list is not a complete ledger.</p>
 </div>;
}
