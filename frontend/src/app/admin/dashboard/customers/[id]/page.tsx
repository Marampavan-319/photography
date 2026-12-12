"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, UserRound, MapPin, ShoppingBag, CreditCard, CalendarDays, PackageCheck } from "lucide-react";

type CustomerRecord = {
  id: string; name: string; email: string; phone: string; joined: string;
  orders: string; spent: string; status: string; deliveryAddress: string;
  paymentHistory: string; cancelledOrders: string; refunds: string;
};

type OrderRecord = {
  id: string; customer: string; customerEmail: string; item: string;
  amount: string; orderDate: string; payment: string; status: string;
  expected: string; productType: string; productVariant: string;
};

const sampleOrders: OrderRecord[] = [
  {id:"ORD-2048",customer:"Ananya R.",customerEmail:"ananya.r@example.com",item:"Family Collection",amount:"₹2,799",orderDate:"Dec 11, 2026",payment:"Paid",status:"Order placed",expected:"Dec 16, 2026",productType:"Combo",productVariant:"Selected option not recorded"},
  {id:"ORD-2047",customer:"Rahul P.",customerEmail:"rahul.p@example.com",item:"Photo Album",amount:"₹2,399",orderDate:"Dec 9, 2026",payment:"Paid",status:"In production",expected:"Dec 14, 2026",productType:"Product",productVariant:"A4 · 100 photos"},
  {id:"ORD-2046",customer:"Divya K.",customerEmail:"divya.k@example.com",item:"Photo Frame",amount:"₹399",orderDate:"Dec 10, 2026",payment:"Pending",status:"Order confirmed",expected:"Dec 15, 2026",productType:"Product",productVariant:"12 × 8"},
  {id:"ORD-2044",customer:"Meera V.",customerEmail:"meera.v@example.com",item:"Calendar",amount:"₹649",orderDate:"Dec 7, 2026",payment:"Failed",status:"Delayed",expected:"Dec 11, 2026",productType:"Product",productVariant:"6-page"},
];

function Metric({label,value,description}:{label:string;value:string;description?:string}) {
  return <div className="rounded-2xl border border-[#E6E2DC] bg-white p-4 shadow-sm"><p className="text-xs text-[#89837C]">{label}</p><p className="mt-2 text-2xl font-semibold text-[#34312E]">{value}</p>{description&&<p className="mt-1 text-[11px] text-[#99938B]">{description}</p>}</div>;
}
function Field({label,value}:{label:string;value:string}) {
  return <div><p className="text-[11px] font-medium uppercase tracking-wider text-[#99938B]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#45413D]">{value||"—"}</p></div>;
}
function Pill({value}:{value:string}) {
  const good=["Active","Paid","Delivered","Completed"].includes(value);
  const warn=["Pending","Order placed","Order confirmed","In production","Delayed"].includes(value);
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${good?"border-[#DCD6CF] bg-[#F4F1ED] text-[#625A53]":warn?"border-[#E8DFD2] bg-[#F8F4ED] text-[#806E55]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>{value}</span>;
}

export default function AdminCustomerDetailPage() {
  const params=useSearchParams();
  let customer:CustomerRecord|null=null;
  try { const raw=params.get("record"); if(raw) customer=JSON.parse(raw) as CustomerRecord; } catch { customer=null; }

  if(!customer) return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E6E2DC] bg-white p-8 text-center"><h1 className="text-xl font-semibold text-[#34312E]">Customer details unavailable</h1><p className="mt-2 text-sm text-[#77736D]">Return to Customer Management and select a customer.</p><Link href="/admin/dashboard/customers" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft size={15}/> Back to customers</Link></div>;

  const orders=sampleOrders.filter(order=>order.customerEmail.toLowerCase()===customer!.email.toLowerCase());
  const delivered=orders.filter(order=>["Delivered","Completed"].includes(order.status)).length;
  const pending=orders.filter(order=>!["Delivered","Completed","Cancelled"].includes(order.status)).length;
  const placed=orders.length;

  return <div className="mx-auto max-w-5xl space-y-6">
    <div><Link href="/admin/dashboard/customers" className="inline-flex items-center gap-2 text-sm font-medium text-[#756B63] hover:text-[#34312E]"><ArrowLeft size={16}/> Back to customers</Link><div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#99938B]">Customer profile</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{customer.name}</h1><p className="mt-1 text-sm text-[#77736D]">{customer.id} · Joined {customer.joined}</p></div><Pill value={customer.status}/></div></div>

    <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#EEEAE5] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><UserRound size={18}/></span><h2 className="font-semibold text-[#34312E]">Personal information</h2></div><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><Field label="Customer ID" value={customer.id}/><Field label="Full name" value={customer.name}/><Field label="Email address" value={customer.email}/><Field label="Phone number" value={customer.phone}/><Field label="Account created" value={customer.joined}/><Field label="Account status" value={customer.status}/><div className="sm:col-span-2 lg:col-span-3"><Field label="Saved delivery location" value={customer.deliveryAddress}/></div></div></section>

    <section><div className="mb-3 flex items-center gap-2"><ShoppingBag size={18} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Order activity</h2></div><div className="grid gap-3 grid-cols-2 xl:grid-cols-4"><Metric label="Total orders on account" value={customer.orders}/><Metric label="Pending delivery" value={String(pending)} description="From visible sample order records"/><Metric label="Delivered" value={String(delivered)} description="From visible sample order records"/><Metric label="Orders in sample list" value={String(placed)} description="Order records currently available"/></div></section>

    <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><PackageCheck size={18} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Customer order history</h2></div>{orders.length===0?<p className="rounded-xl bg-[#F7F6F3] p-4 text-sm text-[#77736D]">No matching order records are available in this sample dataset.</p>:<div className="space-y-3">{orders.map(order=><div key={order.id} className="rounded-xl border border-[#EEEAE5] p-4"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start"><div><p className="text-xs text-[#99938B]">{order.id} · {order.orderDate}</p><h3 className="mt-1 font-semibold text-[#34312E]">{order.item}</h3><p className="mt-1 text-xs text-[#77736D]">{order.productType} · {order.productVariant}</p></div><div className="flex flex-wrap items-center gap-2"><Pill value={order.status}/><Pill value={order.payment}/></div></div><div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#EEEAE5] pt-3 sm:grid-cols-3"><Field label="Order amount" value={order.amount}/><Field label="Expected date" value={order.expected}/><Field label="Payment status" value={order.payment}/></div></div>)}</div>}</section>

    <div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><CreditCard size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Payment summary</h2></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Total spent (account summary)" value={customer.spent}/><Field label="Payment history" value={customer.paymentHistory}/><Field label="Refunds recorded" value={customer.refunds}/><Field label="Cancelled orders" value={customer.cancelledOrders}/></div></section><section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><MapPin size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Delivery information</h2></div><Field label="Saved delivery location" value={customer.deliveryAddress}/><p className="mt-3 text-xs leading-5 text-[#99938B]">Delivery addresses and tracking should be loaded from each saved order in the live system.</p></section></div>
    <p className="rounded-xl bg-[#F7F6F3] p-4 text-xs leading-5 text-[#77736D]">Sample customer information. The account order total and spending summary are sample account-level figures; delivery counts and the order list are calculated from the limited order records shown in this demo. Live values should come from the central customer and order records.</p>
  </div>;
}
