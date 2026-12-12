"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MapPin, Package, UserRound, CreditCard, Truck, CalendarDays, ClipboardList } from "lucide-react";

type OrderRecord = {
  id: string;
  customer: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  orderDate: string;
  item: string;
  productType: string;
  productVariant: string;
  quantity: string;
  unitPrice: string;
  productImage: string;
  amount: string;
  subtotal: string;
  tax: string;
  payment: string;
  paymentMethod: string;
  status: string;
  manufacturer: string;
  expected: string;
};

function DetailCard({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#EEEAE5] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#EFEBE6] text-[#756B63]"><Icon size={18}/></span><h2 className="text-base font-semibold text-[#34312E]">{title}</h2></div>{children}</section>;
}

function Field({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wider text-[#99938B]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#45413D]">{value || "—"}</p></div>;
}

function Status({ value }: { value: string }) {
  return <span className="inline-flex rounded-full border border-[#DED7CF] bg-[#F7F4EF] px-3 py-1.5 text-xs font-semibold text-[#625A53]">{value}</span>;
}

export default function AdminOrderDetailPage() {
  const params = useSearchParams();
  let order: OrderRecord | null = null;
  try {
    const raw = params.get("record");
    if (raw) order = JSON.parse(raw) as OrderRecord;
  } catch {
    order = null;
  }

  if (!order) return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E6E2DC] bg-white p-8 text-center"><h1 className="text-xl font-semibold text-[#34312E]">Order details unavailable</h1><p className="mt-2 text-sm text-[#77736D]">Return to the orders list and select an order to view its details.</p><Link href="/admin/dashboard/orders" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft size={15}/> Back to orders</Link></div>;

  return <div className="mx-auto max-w-5xl space-y-6">
    <div><Link href="/admin/dashboard/orders" className="inline-flex items-center gap-2 text-sm font-medium text-[#756B63] hover:text-[#34312E]"><ArrowLeft size={16}/> Back to all orders</Link><div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#99938B]">Order details</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{order.id}</h1><p className="mt-1 text-sm text-[#77736D]">Placed on {order.orderDate}</p></div><div className="flex flex-wrap gap-2"><Status value={order.status}/><Status value={order.payment}/></div></div></div>

    <div className="grid gap-4 sm:grid-cols-2">
      <DetailCard title="Customer information" icon={UserRound}><div className="grid gap-4 sm:grid-cols-2"><Field label="Customer name" value={order.customer}/><Field label="Phone number" value={order.customerPhone}/><div className="sm:col-span-2"><Field label="Email address" value={order.customerEmail}/></div></div></DetailCard>
      <DetailCard title="Product ordered" icon={Package}><div className="flex flex-col gap-4 sm:flex-row"><div className="h-40 w-full shrink-0 overflow-hidden rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] sm:w-40"><img src={order.productImage} alt={order.item} className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }}/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-lg font-semibold text-[#34312E]">{order.item}</h3><Status value={order.productType}/></div><p className="mt-1 text-sm text-[#77736D]">{order.productVariant}</p><div className="mt-4 grid grid-cols-2 gap-4"><Field label="Quantity" value={order.quantity}/><Field label="Unit price" value={order.unitPrice}/><Field label="Line total" value={order.subtotal}/><Field label="Order ID" value={order.id}/></div></div></div><p className="mt-4 border-t border-[#EEEAE5] pt-3 text-xs text-[#99938B]">Product image and item configuration are illustrative sample details. Combo contents/options should be loaded from the saved order line items in the live system.</p></DetailCard>
    </div>

    <div className="grid gap-4 sm:grid-cols-2">
      <DetailCard title="Pricing and payment" icon={CreditCard}><div className="space-y-3"><div className="flex justify-between gap-4 text-sm"><span className="text-[#77736D]">Subtotal</span><strong className="text-[#45413D]">{order.subtotal}</strong></div><div className="flex justify-between gap-4 text-sm"><span className="text-[#77736D]">Tax</span><strong className="text-[#45413D]">{order.tax}</strong></div><div className="flex justify-between gap-4 border-t border-[#EEEAE5] pt-3 text-base"><span className="font-semibold text-[#34312E]">Total amount</span><strong className="text-[#34312E]">{order.amount}</strong></div><div className="grid grid-cols-2 gap-4 border-t border-[#EEEAE5] pt-3"><Field label="Payment method" value={order.paymentMethod}/><div><p className="text-xs font-medium uppercase tracking-wider text-[#99938B]">Payment status</p><div className="mt-2"><Status value={order.payment}/></div></div></div></div></DetailCard>
      <DetailCard title="Manufacturing and fulfilment" icon={Truck}><div className="grid gap-4"><Field label="Assigned manufacturer" value={order.manufacturer}/><div><p className="text-xs font-medium uppercase tracking-wider text-[#99938B]">Order status</p><div className="mt-2"><Status value={order.status}/></div></div><Field label="Expected fulfilment date" value={order.expected}/></div></DetailCard>
    </div>

    <DetailCard title="Delivery address" icon={MapPin}><p className="max-w-2xl text-sm leading-7 text-[#45413D]">{order.deliveryAddress}</p></DetailCard>
    <p className="rounded-xl bg-[#F7F6F3] p-4 text-xs leading-5 text-[#77736D]">Sample order information for demonstration only. In the live application, customer, payment, manufacturer and delivery details should be loaded from the central order record.</p>
  </div>;
}
