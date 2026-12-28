"use client";
import NextImage from "next/image";

import {backendAssignOrder,backendManufacturers,backendManufacturerDirectoryInfo,refreshBackendManufacturers,refreshBackendOrders} from "@/lib/backend-v2";
import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Camera, Download, Package, UserRound, CreditCard, Truck, MapPin, Image as ImageIcon, X } from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { getManufacturerOrderById, MANUFACTURER_ORDER_STAGES, updateManufacturerOrderStage, updateManufacturerOrderPaymentStatus, type ManufacturerOrder } from "@/lib/portal-data";
import { downloadOrderPhotosZip, extractOrderPhotoGroups } from "@/lib/orderPhotoZip";

function DetailCard({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-6"><div className="mb-4 flex items-center gap-3 border-b border-[#E5E7EB] pb-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#FFF4F0] text-[#FF5C35]"><Icon size={18}/></span><h2 className="text-base font-semibold text-[#111827]">{title}</h2></div>{children}</section>;
}
function Field({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wider text-[#6B7280]">{label}</p><p className="mt-1.5 break-words text-sm font-medium leading-6 text-[#111827]">{value || "—"}</p></div>;
}
function Status({ value }: { value: string }) {
  const positive = value === "Delivered" || /Confirmed/i.test(value);
  return <span className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold ${positive ? "border-[#E6F7EE] bg-[#E6F7EE] text-[#1E9E63]" : "border-[#E5E7EB] bg-[#F8F9FA] text-[#111827]"}`}>{value}</span>;
}

export default function AdminOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<ManufacturerOrder | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const [error,setError]=useState("");const [retry,setRetry]=useState(0);
  const [manufacturerInfo,setManufacturerInfo]=useState(backendManufacturerDirectoryInfo);const [manufacturers,setManufacturers]=useState(backendManufacturers);
  const [assignment,setAssignment]=useState<string|null>(null);const [assignBusy,setAssignBusy]=useState(false);

  useEffect(() => {
    let active=true;const refresh=()=>{if(active){setOrder(getManufacturerOrderById(params.id));setManufacturers(backendManufacturers());setManufacturerInfo(backendManufacturerDirectoryInfo());}};
    const timer=window.setTimeout(()=>{void refreshBackendOrders().then(()=>{if(active){refresh();setLoaded(true);}}).catch(e=>{if(active)setError(e.message);});void refreshBackendManufacturers().catch(()=>{});},0);
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      active=false;window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [params.id,retry]);

  const photoGroups = useMemo(() => order ? extractOrderPhotoGroups(order) : [], [order]);
  const photoCount = useMemo(() => photoGroups.reduce((total, group) => total + group.photos.length, 0), [photoGroups]);

  async function advanceOrderStage() {
    if (!order) return;
    const nextStage = MANUFACTURER_ORDER_STAGES[MANUFACTURER_ORDER_STAGES.indexOf(order.status) + 1];
    if (!nextStage) return;
    const result = await updateManufacturerOrderStage(order.id, nextStage);
    setNotice(result.ok ? `${order.orderNumber} advanced to ${nextStage}.` : result.error || "Order stage could not be updated.");
    setOrder(getManufacturerOrderById(params.id));
  }

  async function confirmCustomerPayment() {
    if (!order || order.paymentStatus === "Confirmed") return;
    if (!window.confirm(`Confirm that ${formatINR(order.total)} has actually been received for ${order.orderNumber}?`)) return;
    const result = await updateManufacturerOrderPaymentStatus(order.id, "Confirmed", "Admin");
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
  if(error)return <div role="alert" className="p-8">{error}<button onClick={()=>{setError("");setLoaded(false);setRetry(v=>v+1);}} className="ml-4 underline">Retry</button></div>;
  if (!loaded) return <div className="mx-auto max-w-5xl rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-10 text-center text-sm text-[#6B7280]">Loading order details...</div>;
  if (!order) return <div className="mx-auto max-w-4xl rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-8 text-center"><h1 className="text-xl font-semibold text-[#111827]">Order details unavailable</h1><p className="mt-2 text-sm text-[#6B7280]">This order is unavailable or no longer accessible.</p><Link href="/admin/dashboard/orders" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]"><ArrowLeft size={15}/> Back to orders</Link></div>;

  return <div className="mx-auto max-w-6xl space-y-6">
    <div>
      <Link href="/admin/dashboard/orders" className="inline-flex items-center gap-2 text-sm font-medium text-[#6B7280] hover:text-[#111827]"><ArrowLeft size={16}/> Back to all orders</Link>
      <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4F46E5]">Order details</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">{order.orderNumber}</h1><p className="mt-1 text-sm text-[#6B7280]">Order ID: {order.id} · Placed on {order.date}</p></div>
        <div className="flex flex-wrap gap-2"><Status value={order.status}/><Status value={`Payment · ${order.paymentStatus || "Pending"}`}/></div>
      </div>
    </div>

    {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-[#E6F7EE] bg-[#E6F7EE] p-3 text-xs font-medium leading-5 text-[#1E9E63]"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}

    <section className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="font-semibold text-[#111827]">Order and payment controls</h2><p className="mt-1 text-xs text-[#6B7280]">Admin updates are shared with the Manufacturer and Customer order views.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={confirmCustomerPayment} disabled={order.paymentStatus === "Confirmed" || order.paymentStatus === "Refunded"} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40">Confirm customer payment</button><button type="button" onClick={advanceOrderStage} disabled={order.status === "Delivered"} className="rounded-lg bg-[#FF5C35] px-3 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26] disabled:opacity-40">{order.status === "Delivered" ? "Order delivered" : `Advance to ${MANUFACTURER_ORDER_STAGES[MANUFACTURER_ORDER_STAGES.indexOf(order.status) + 1]}`}</button></div></div>
    </section>

    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5"><h2 className="font-semibold">Assign manufacturer</h2>{manufacturerInfo.error?<p role="alert" className="mt-2 text-sm text-red-700">{manufacturerInfo.error} <button className="underline" onClick={()=>void refreshBackendManufacturers(true).catch(()=>{})}>Retry</button></p>:!manufacturerInfo.ready?<p role="status">Loading manufacturer accounts...</p>:<div className="mt-3 flex flex-wrap gap-3"><select aria-label="Assigned manufacturer" value={assignment??order.manufacturerId??""} disabled={assignBusy} onChange={event=>setAssignment(event.target.value)} className="rounded-lg border p-2"><option value="">Unassigned</option>{manufacturers.filter(a=>a.active||a.id===order.manufacturerId).map(a=><option key={a.id} value={a.id} disabled={!a.active}>{a.name}</option>)}</select><button className="rounded-lg bg-[#FF5C35] text-white px-4 py-2 disabled:opacity-50" disabled={assignBusy||assignment===null} onClick={async()=>{setAssignBusy(true);try{await backendAssignOrder(order.id,assignment||null);setAssignment(null);setNotice("Manufacturer assignment saved.");}catch(e){setNotice((e as Error).message);}finally{setAssignBusy(false);}}}>Save assignment</button></div>}</section>
    <div className="grid gap-4 lg:grid-cols-2">
      <DetailCard title="Customer information" icon={UserRound}><div className="grid gap-4 sm:grid-cols-2"><Field label="Customer name" value={order.customerName}/><Field label="Phone number" value={order.customerPhone}/><div className="sm:col-span-2"><Field label="Email address" value={order.customerEmail}/></div></div></DetailCard>
      <DetailCard title="Pricing and payment" icon={CreditCard}><div className="space-y-3"><div className="flex justify-between text-sm"><span className="text-[#6B7280]">Subtotal</span><strong>{formatINR(order.subtotal)}</strong></div><div className="flex justify-between text-sm"><span className="text-[#6B7280]">Tax</span><strong>{formatINR(order.gst)}</strong></div><div className="flex justify-between border-t border-[#E5E7EB] pt-3 text-base"><span className="font-semibold">Total</span><strong>{formatINR(order.total)}</strong></div><div className="grid grid-cols-2 gap-4 border-t border-[#E5E7EB] pt-3"><Field label="Payment method" value={order.paymentMethod}/><Field label="Payment status" value={order.paymentStatus || "Pending"}/></div></div></DetailCard>
    </div>

    <DetailCard title="Ordered products and variants" icon={Package}>
      <div className="space-y-4">{order.items.map((item, index) => <div key={`${item.productId}-${index}`} className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] p-3 sm:flex-row"><NextImage unoptimized width={400} height={300} src={catalogueImageSrc(item.img, item.productId)} alt={item.name} className="h-24 w-24 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] object-cover"/><div className="min-w-0 flex-1"><h3 className="font-semibold text-[#111827]">{item.name}</h3><p className="mt-1 text-xs text-[#DB2777]">{item.category}{item.meta ? ` · ${item.meta}` : ""}</p><div className="mt-2 flex flex-wrap gap-3 text-xs text-[#6B7280]"><span>Quantity: {item.qty}</span><span>Unit price: {formatINR(item.price)}</span><span>Line total: {formatINR(item.price * item.qty)}</span></div>{item.options && Object.keys(item.options).length > 0 && <p className="mt-2 text-xs text-[#6B7280]">{Object.entries(item.options).map(([key, value]) => `${key}: ${value}`).join(" · ")}</p>}</div></div>)}</div>
    </DetailCard>

    <DetailCard title="Customer uploaded photos" icon={Camera}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold text-[#111827]">{photoCount} uploaded photo{photoCount === 1 ? "" : "s"}</p><p className="mt-1 text-xs text-[#6B7280]">Photos are grouped by the ordered product or combo component, using the same order record as Manufacturer.</p></div><button type="button" onClick={handleDownloadAll} disabled={photoCount === 0 || downloadingZip} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#E04A26] disabled:cursor-not-allowed disabled:opacity-40"><Download size={14}/>{downloadingZip ? `Preparing ZIP · ${zipProgress}%` : "Download all photos (ZIP)"}</button></div>
      {photoGroups.length === 0 ? <div className="rounded-xl border border-dashed border-[#E5E7EB] p-8 text-center"><ImageIcon className="mx-auto h-7 w-7 text-[#6B7280]"/><p className="mt-2 text-sm font-semibold text-[#111827]">No customer-uploaded photos</p><p className="mt-1 text-xs text-[#6B7280]">This order does not contain uploaded image files.</p></div> : <div className="space-y-2">{photoGroups.map((group) => <div key={group.folderName} className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2.5"><span className="text-sm font-medium text-[#111827]">{group.productLabel}</span><span className="text-xs text-[#6B7280]">{group.photos.length} photo(s) included in ZIP</span></div>)}</div>}
    </DetailCard>

    <div className="grid gap-4 lg:grid-cols-2">
      <DetailCard title="Manufacturing and fulfilment" icon={Truck}><div className="grid gap-4 sm:grid-cols-2"><Field label="Current order stage" value={order.status}/><Field label="Expected dispatch" value={order.estimatedDispatch}/><Field label="Referral code" value={order.referralCode || "—"}/><Field label="Order number" value={order.orderNumber}/></div></DetailCard>
      <DetailCard title="Delivery address" icon={MapPin}><p className="text-sm leading-7 text-[#111827]">{order.deliveryAddress || "No delivery address saved."}</p>{order.deliveryNotes && <div className="mt-3 border-t border-[#E5E7EB] pt-3"><Field label="Delivery notes" value={order.deliveryNotes}/></div>}</DetailCard>
    </div>

  </div>;
}
