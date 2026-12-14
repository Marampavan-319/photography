"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Camera, Download, Package, UserRound, CreditCard, Truck, MapPin, Image as ImageIcon, X } from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { getManufacturerOrderById, MANUFACTURER_ORDER_STAGES, updateManufacturerOrderStage, updateManufacturerOrderPaymentStatus, type ManufacturerOrder } from "@/lib/portal-data";
import { downloadOrderPhotosZip, extractOrderPhotoGroups } from "@/lib/orderPhotoZip";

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
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<ManufacturerOrder | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const refresh = () => { setOrder(getManufacturerOrderById(params.id)); setLoaded(true); };
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [params.id]);

  const photoGroups = useMemo(() => order ? extractOrderPhotoGroups(order) : [], [order]);
  const photoCount = useMemo(() => photoGroups.reduce((total, group) => total + group.photos.length, 0), [photoGroups]);

  function advanceOrderStage() {
    if (!order) return;
    const nextStage = MANUFACTURER_ORDER_STAGES[MANUFACTURER_ORDER_STAGES.indexOf(order.status) + 1];
    if (!nextStage) return;
    const result = updateManufacturerOrderStage(order.id, nextStage);
    setNotice(result.ok ? `${order.orderNumber} advanced to ${nextStage}.` : result.error || "Order stage could not be updated.");
    setOrder(getManufacturerOrderById(params.id));
  }

  function confirmCustomerPayment() {
    if (!order || order.paymentStatus === "Confirmed") return;
    if (!window.confirm(`Confirm that ${formatINR(order.total)} has actually been received for ${order.orderNumber}?`)) return;
    const result = updateManufacturerOrderPaymentStatus(order.id, "Confirmed", "Admin");
    setNotice(result.ok ? `Incoming payment confirmed for ${order.orderNumber}.` : result.error || "Payment could not be updated.");
    setOrder(getManufacturerOrderById(params.id));
  }

  async function handleDownloadAll() {
    if (!order || downloadingZip || photoCount === 0) return;
    setDownloadingZip(true); setZipProgress(0); setNotice("");
    const result = await downloadOrderPhotosZip(order, setZipProgress);
    setDownloadingZip(false); setZipProgress(0);
    setNotice(result.ok ? `Downloaded ${result.fileCount} customer photo(s) for ${order.orderNumber} as ${result.zipName}.` : result.error);
  }
  if (!loaded) return <div className="mx-auto max-w-5xl rounded-xl border border-[#E6E2DC] bg-white p-10 text-center text-sm text-[#77736D]">Loading order details...</div>;
  if (!order) return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E6E2DC] bg-white p-8 text-center"><h1 className="text-xl font-semibold text-[#34312E]">Order details unavailable</h1><p className="mt-2 text-sm text-[#77736D]">This order could not be found in the shared order records available in this browser.</p><Link href="/admin/dashboard/orders" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#756B63] px-4 py-2.5 text-sm font-semibold text-white"><ArrowLeft size={15}/> Back to orders</Link></div>;

  return <div className="mx-auto max-w-6xl space-y-6">
    <div>
      <Link href="/admin/dashboard/orders" className="inline-flex items-center gap-2 text-sm font-medium text-[#756B63] hover:text-[#34312E]"><ArrowLeft size={16}/> Back to all orders</Link>
      <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#99938B]">Order details</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{order.orderNumber}</h1><p className="mt-1 text-sm text-[#77736D]">Order ID: {order.id} · Placed on {order.date}</p></div>
        <div className="flex flex-wrap gap-2"><Status value={order.status}/><Status value={`Payment · ${order.paymentStatus || "Pending"}`}/></div>
      </div>
    </div>

    {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-[#DED7CF] bg-[#F5F2EE] p-3 text-xs leading-5 text-[#625A53]"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}

    <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-semibold text-[#34312E]">Order and payment controls</h2><p className="mt-1 text-xs text-[#77736D]">Admin updates are shared with the Manufacturer and Customer order views.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={confirmCustomerPayment} disabled={order.paymentStatus === "Confirmed" || order.paymentStatus === "Refunded"} className="rounded-lg border border-[#E6E2DC] px-3 py-2 text-xs font-semibold text-[#625A53] disabled:opacity-40">Confirm customer payment</button><button type="button" onClick={advanceOrderStage} disabled={order.status === "Delivered"} className="rounded-lg bg-[#756B63] px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{order.status === "Delivered" ? "Order delivered" : `Advance to ${MANUFACTURER_ORDER_STAGES[MANUFACTURER_ORDER_STAGES.indexOf(order.status) + 1]}`}</button></div></div>
    </section>

    <div className="grid gap-4 lg:grid-cols-2">
      <DetailCard title="Customer information" icon={UserRound}><div className="grid gap-4 sm:grid-cols-2"><Field label="Customer name" value={order.customerName}/><Field label="Phone number" value={order.customerPhone}/><div className="sm:col-span-2"><Field label="Email address" value={order.customerEmail}/></div></div></DetailCard>
      <DetailCard title="Pricing and payment" icon={CreditCard}><div className="space-y-3"><div className="flex justify-between text-sm"><span className="text-[#77736D]">Subtotal</span><strong>{formatINR(order.subtotal)}</strong></div><div className="flex justify-between text-sm"><span className="text-[#77736D]">Tax</span><strong>{formatINR(order.gst)}</strong></div><div className="flex justify-between border-t border-[#EEEAE5] pt-3 text-base"><span className="font-semibold">Total</span><strong>{formatINR(order.total)}</strong></div><div className="grid grid-cols-2 gap-4 border-t border-[#EEEAE5] pt-3"><Field label="Payment method" value={order.paymentMethod}/><Field label="Payment status" value={order.paymentStatus || "Pending"}/></div></div></DetailCard>
    </div>

    <DetailCard title="Ordered products and variants" icon={Package}>
      <div className="space-y-4">{order.items.map((item, index) => <div key={`${item.productId}-${index}`} className="flex flex-col gap-3 rounded-xl border border-[#EEEAE5] p-3 sm:flex-row"><img src={item.img} alt={item.name} className="h-24 w-24 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] object-cover"/><div className="min-w-0 flex-1"><h3 className="font-semibold text-[#34312E]">{item.name}</h3><p className="mt-1 text-xs text-[#77736D]">{item.category}{item.meta ? ` · ${item.meta}` : ""}</p><div className="mt-2 flex flex-wrap gap-3 text-xs text-[#625A53]"><span>Quantity: {item.qty}</span><span>Unit price: {formatINR(item.price)}</span><span>Line total: {formatINR(item.price * item.qty)}</span></div>{item.options && Object.keys(item.options).length > 0 && <p className="mt-2 text-xs text-[#77736D]">{Object.entries(item.options).map(([key, value]) => `${key}: ${value}`).join(" · ")}</p>}</div></div>)}</div>
    </DetailCard>

    <DetailCard title="Customer uploaded photos" icon={Camera}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-[#34312E]">{photoCount} uploaded photo{photoCount === 1 ? "" : "s"}</p><p className="mt-1 text-xs text-[#77736D]">Photos are grouped by the ordered product or combo component, using the same order record as Manufacturer.</p></div><button type="button" onClick={handleDownloadAll} disabled={photoCount === 0 || downloadingZip} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#756B63] px-4 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"><Download size={14}/>{downloadingZip ? `Preparing ZIP · ${zipProgress}%` : "Download all photos (ZIP)"}</button></div>
      {photoGroups.length === 0 ? <div className="rounded-xl border border-dashed border-[#DED7CF] p-8 text-center"><ImageIcon className="mx-auto h-7 w-7 text-[#99938B]"/><p className="mt-2 text-sm font-semibold text-[#45413D]">No customer-uploaded photos</p><p className="mt-1 text-xs text-[#77736D]">This order does not contain uploaded image files.</p></div> : <div className="space-y-2">{photoGroups.map((group) => <div key={group.folderName} className="flex items-center justify-between rounded-lg border border-[#E6E2DC] bg-[#FAF9F7] px-3 py-2.5"><span className="text-sm font-medium text-[#45413D]">{group.productLabel}</span><span className="text-xs text-[#77736D]">{group.photos.length} photo(s) included in ZIP</span></div>)}</div>}
    </DetailCard>

    <div className="grid gap-4 lg:grid-cols-2">
      <DetailCard title="Manufacturing and fulfilment" icon={Truck}><div className="grid gap-4 sm:grid-cols-2"><Field label="Current order stage" value={order.status}/><Field label="Expected dispatch" value={order.estimatedDispatch}/><Field label="Referral code" value={order.referralCode || "—"}/><Field label="Order number" value={order.orderNumber}/></div></DetailCard>
      <DetailCard title="Delivery address" icon={MapPin}><p className="text-sm leading-7 text-[#45413D]">{order.deliveryAddress || "No delivery address saved."}</p>{order.deliveryNotes && <div className="mt-3 border-t border-[#EEEAE5] pt-3"><Field label="Delivery notes" value={order.deliveryNotes}/></div>}</DetailCard>
    </div>

  </div>;
}
