"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Mail,
  MapPin,
  Package,
  RotateCcw,
  Truck,
  UserCheck,
} from "lucide-react";
import { formatINR, getProductById } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import {
  advanceManufacturerOrder,
  getManufacturerOrderById,
  MANUFACTURER_ORDER_STAGES,
  revertManufacturerOrder,
  updateManufacturerOrderPaymentStatus,
  type ManufacturerOrder,
} from "@/lib/portal-data";
import {
  downloadOrderPhotosZip,
  extractOrderPhotoGroups,
} from "@/lib/orderPhotoZip";
import { ManufacturerShell } from "@/components/ManufacturerShell";

function resolveComboComponentImage(itemName: string, size?: string): string {
  const lower = `${itemName} ${size ?? ""}`.toLowerCase();
  if (lower.includes("polaroid")) return "/images/catalogue/polaroid_10.jpg";
  if (lower.includes("journey book")) return "/images/catalogue/journey_book.jpg";
  if (lower.includes("6-page")) return "/images/catalogue/calendar_6p.jpg";
  if (lower.includes("calendar")) return "/images/catalogue/calendar_3p.jpg";
  if (lower.includes("12 × 18") || lower.includes("12x18") || lower.includes("hero photo frame")) {
    return "/images/catalogue/frame_12x18.jpg";
  }
  if (lower.includes("frame") || lower.includes("portrait")) {
    return "/images/catalogue/frame_12x8.jpg";
  }
  if (lower.includes("signature")) return "/images/catalogue/album_signature.jpg";
  if (lower.includes("album")) return "/images/catalogue/album_premium.jpg";
  return "/images/catalogue/catalogue_showcase.jpg";
}

function findComboOption(item: ManufacturerOrder["items"][number]) {
  for (const combo of COMBO_COLLECTIONS) {
    if (item.comboSlug && combo.slug !== item.comboSlug) continue;
    const match = combo.options.find(
      (opt) => opt.id === item.comboOptionId || opt.id === item.productId
    );
    if (match) return { combo, option: match };
  }
  return null;
}

export default function ManufacturerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<ManufacturerOrder | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      setOrder(getManufacturerOrderById(params.id));
      setLoaded(true);
    };
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [params.id]);

  const photoGroups = useMemo(
    () => (order ? extractOrderPhotoGroups(order) : []),
    [order]
  );
  const totalUploadedPhotos = useMemo(
    () => photoGroups.reduce((sum, g) => sum + g.photos.length, 0),
    [photoGroups]
  );

  if (!loaded) {
    return (
      <ManufacturerShell activeTab="orders">
        <div className="rounded-xl border border-[#E6E2DC] bg-white p-10 text-center text-sm text-[#77736D]">
          Loading order details...
        </div>
      </ManufacturerShell>
    );
  }

  if (!order) {
    return (
      <ManufacturerShell activeTab="orders">
        <div className="rounded-2xl border border-[#E6E2DC] bg-white p-10 text-center">
          <h1 className="font-sans text-2xl font-semibold text-[#34312E]">
            Order Not Found
          </h1>
          <p className="mt-2 text-sm text-[#77736D]">
            This customer order record could not be located in browser storage.
          </p>
          <Link
            href="/manufacturer/dashboard?tab=orders"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#8B8178] px-5 py-2.5 text-sm font-semibold text-on-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Orders</span>
          </Link>
        </div>
      </ManufacturerShell>
    );
  }

  const totalQty = order.items.reduce((sum, item) => sum + item.qty, 0);
  const isAtFirstStage = order.stageIndex <= 0;
  const isAtFinalStage =
    order.stageIndex >= MANUFACTURER_ORDER_STAGES.length - 1 || order.status === "Delivered";

  function handleStageStep(direction: "advance" | "revert") {
    if (!order) return;
    let updated: ReturnType<typeof advanceManufacturerOrder> = null;
    if (direction === "advance") {
      updated = advanceManufacturerOrder(order);
    } else {
      const reason = window.prompt("Enter a reason for reverting this order stage:");
      if (!reason?.trim()) {
        setStatusNote("A reason is required. The order stage was not changed.");
        return;
      }
      updated = revertManufacturerOrder(order, reason.trim());
    }
    if (!updated) {
      setStatusNote(
        direction === "advance"
          ? "Order is already at the final production stage."
          : "The order could not be reverted. Check its current stage and try again."
      );
      return;
    }
    setOrder(getManufacturerOrderById(params.id));
    setStatusNote(
      `Order #${order.orderNumber} ${
        direction === "advance" ? "advanced" : "reverted"
      } to ${updated.status}.`
    );
  }

  function handlePaymentConfirmation() {
    if (!order) return;
    const result = updateManufacturerOrderPaymentStatus(order.id, "Confirmed");
    if (!result.ok) { setStatusNote(result.error || "Payment status could not be updated."); return; }
    setOrder(getManufacturerOrderById(params.id));
    setStatusNote("Customer payment marked as confirmed. Commission becomes eligible after delivery.");
  }

  async function handleDownloadAllZip() {
    if (!order || downloadingZip) return;
    setDownloadingZip(true);
    setZipProgress(0);
    const res = await downloadOrderPhotosZip(order, (pct) => {
      setZipProgress(pct);
    });
    setDownloadingZip(false);
    setZipProgress(0);

    if (!res.ok) {
      setStatusNote(res.error);
      return;
    }
    setStatusNote(
      `Downloaded ${res.fileCount} customer photo${
        res.fileCount === 1 ? "" : "s"
      } for Order #${order.orderNumber} (${res.zipName}).`
    );
  }

  return (
    <ManufacturerShell
      activeTab="orders"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      <section className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-sans text-xl font-semibold text-[#34312E]">Customer Payment</h2>
            <p className="mt-1 text-sm text-[#77736D]">Confirm only after checking the actual bank, UPI, or payment-provider record.</p>
            <p className="mt-2 text-sm font-semibold text-[#34312E]">Status: {order.paymentStatus || "Pending"}</p>
          </div>
          <button type="button" onClick={handlePaymentConfirmation} disabled={order.paymentStatus === "Confirmed" || order.paymentStatus === "Refunded"} className="rounded-lg bg-[#8B8178] px-5 py-3 text-sm font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-50">Confirm Customer Payment</button>
        </div>
        {order.paymentConfirmedAt && <p className="mt-2 text-xs text-[#77736D]">Confirmed {new Date(order.paymentConfirmedAt).toLocaleString("en-IN")}</p>}
      </section>
      {/* Top Navigation & Quick ZIP Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/manufacturer/dashboard?tab=orders"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-4 py-2 text-xs font-semibold text-[#34312E] hover:bg-[#EFEBE6]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Orders</span>
          </Link>
          <span className="font-mono text-xs font-semibold text-[#77736D]">
            Order #{order.orderNumber}
          </span>
        </div>

        {totalUploadedPhotos > 0 ? (
          <button
            type="button"
            onClick={handleDownloadAllZip}
            disabled={downloadingZip}
            className="inline-flex items-center gap-2 rounded-full bg-gold-shimmer px-5 py-2.5 font-sans text-xs font-semibold text-on-tertiary shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {downloadingZip
                ? `Creating ZIP (${zipProgress}%)...`
                : `Download All (${totalUploadedPhotos} Photos)`}
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-5 py-2.5 font-sans text-xs font-semibold text-[#77736D] opacity-60 cursor-not-allowed"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>No Customer Photos Uploaded</span>
          </button>
        )}
      </div>

      {statusNote && (
        <div className="p-3.5 rounded-xl bg-[#EFEBE6] border border-[#E6E2DC] text-xs font-semibold text-[#34312E] flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {statusNote}
          </span>
          <button
            type="button"
            onClick={() => setStatusNote(null)}
            className="underline cursor-pointer shrink-0 ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* A. Order Information Header Card */}
      <section className="rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6E2DC] pb-4">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#77736D]">
              Manufacturer Order Details
            </p>
            <h1 className="font-sans text-3xl font-semibold text-[#34312E] mt-1">
              Order #{order.orderNumber}
            </h1>
          </div>
          <span className="px-4 py-1.5 rounded-lg bg-[#8B8178] text-on-primary font-sans text-xs font-semibold">
            {order.status}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="rounded-xl bg-[#F7F6F3] p-3.5 border border-[#E6E2DC]">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#77736D] flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#77736D]" aria-hidden="true" />
              Customer
            </p>
            <p className="font-semibold text-[#34312E] mt-1">
              {order.customerName}
            </p>
            <p className="text-xs text-[#77736D] mt-0.5 flex items-center gap-1 break-all">
              <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
              {order.customerEmail}
            </p>
          </div>

          <div className="rounded-xl bg-[#F7F6F3] p-3.5 border border-[#E6E2DC]">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#77736D] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#77736D]" aria-hidden="true" />
              Order Date &amp; Quantity
            </p>
            <p className="font-semibold text-[#34312E] mt-1">{order.date}</p>
            <p className="text-xs text-[#77736D] mt-0.5">
              Total Quantity: <strong className="text-[#34312E]">{totalQty}</strong>
            </p>
          </div>

          <div className="rounded-xl bg-[#F7F6F3] p-3.5 border border-[#E6E2DC]">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#77736D] flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-[#77736D]" aria-hidden="true" />
              Amount &amp; Payment
            </p>
            <p className="font-sans text-xl font-bold text-[#34312E] tabular-nums mt-0.5">
              {formatINR(order.total)}
            </p>
            <p className="text-xs text-emerald-700 font-semibold mt-0.5">
              Paid · {order.paymentMethod}
            </p>
          </div>

          <div className="rounded-xl bg-[#F7F6F3] p-3.5 border border-[#E6E2DC]">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#77736D]">
              Ambassador Referral ID
            </p>
            <p className="font-semibold text-[#34312E] mt-1">
              {order.referralCode || "Direct Storefront Order"}
            </p>
            <p className="text-xs text-[#77736D] mt-0.5">
              Subtotal: {formatINR(order.subtotal)} · GST: {formatINR(order.gst)}
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#F7F6F3] p-3.5 border border-[#E6E2DC] flex items-start gap-2.5 text-xs">
          <MapPin className="w-4 h-4 text-[#77736D] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#34312E]">Delivery Address: </span>
            <span className="text-[#77736D]">
              {order.deliveryAddress}
            </span>
            {order.deliveryNotes && (
              <p className="mt-1 text-[#77736D] font-medium">
                Note: {order.deliveryNotes}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (7 cols): Ordered Products & Customer Uploaded Images */}
        <div className="lg:col-span-7 space-y-6">
          {/* B. Ordered Product Details */}
          <section className="rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-sm space-y-4">
            <h2 className="font-sans text-2xl font-semibold text-[#34312E] flex items-center gap-2">
              <Package className="w-5 h-5 text-[#77736D]" aria-hidden="true" />
              Ordered Product Details
            </h2>

            <div className="space-y-4">
              {order.items.map((item, idx) => {
                const comboMatch = findComboOption(item);
                const catalogueProduct = getProductById(item.productId);

                return (
                  <article
                    key={`${item.productId}-${idx}`}
                    className="rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] p-4 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row gap-4">
                      <img
                        src={catalogueProduct?.img || item.img}
                        alt={item.name}
                        className="w-24 h-24 rounded-lg object-contain bg-[#FAF6EE] border border-[#E6E2DC] shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EFEBE6] font-sans text-[11px] font-semibold text-[#34312E]">
                            {item.category}
                          </span>
                          <span className="font-sans text-lg font-bold text-[#34312E] tabular-nums">
                            {formatINR(item.price * item.qty)}
                          </span>
                        </div>

                        <h3 className="font-sans text-xl font-semibold text-[#34312E] mt-1">
                          {item.name}
                        </h3>

                        <p className="text-xs text-[#77736D] mt-1">
                          Qty: <strong className="text-[#34312E]">{item.qty}</strong> ·{" "}
                          {item.meta}
                        </p>

                        {item.options &&
                          Object.keys(item.options).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {Object.entries(item.options).map(([k, v]) => (
                                <span
                                  key={k}
                                  className="px-2 py-0.5 rounded-md bg-white border border-[#E6E2DC] text-[11px] font-medium text-[#34312E]"
                                >
                                  {k}: <strong>{v}</strong>
                                </span>
                              ))}
                            </div>
                          )}

                        {item.monogram && (
                          <p className="mt-1.5 text-xs font-medium text-[#77736D]">
                            Monogram / Album Title: &ldquo;{item.monogram}&rdquo;
                          </p>
                        )}

                        {item.priceNote && (
                          <p className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-sans text-[11px] font-semibold">
                            {item.priceNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Combo Included Items Expanded Separately */}
                    {comboMatch && (
                      <div className="pt-3 border-t border-[#E6E2DC] space-y-2.5">
                        <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#77736D]">
                          Included Products in {comboMatch.combo.name} ({comboMatch.option.tierLabel})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {comboMatch.option.includedItems.map(
                            (comp, compIdx) => (
                              <div
                                key={`${comboMatch.option.id}-comp-${compIdx}`}
                                className="flex items-center gap-3 rounded-lg border border-[#E6E2DC] bg-white p-2.5"
                              >
                                <img
                                  src={resolveComboComponentImage(
                                    comp.name,
                                    comp.size
                                  )}
                                  alt={comp.name}
                                  className="w-12 h-12 rounded object-contain bg-[#FAF6EE] border border-[#E6E2DC] shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#34312E] leading-snug">
                                    {comp.name}
                                  </p>
                                  <p className="text-[11px] text-[#77736D] mt-0.5">
                                    Qty: {comp.qty}
                                    {comp.size ? ` · ${comp.size}` : ""}
                                  </p>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* C. Customer Uploaded Photos: ZIP download only; no image previews */}
      <section className="rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-sans text-2xl font-semibold text-[#34312E] flex items-center gap-2">
              <Camera className="w-5 h-5 text-[#77736D]" aria-hidden="true" />
              Customer Uploaded Photos
            </h2>
            <p className="mt-1 text-sm text-[#77736D]">Photos are grouped by ordered product and included in the ZIP download.</p>
          </div>
          <span className="rounded-full bg-[#EFEBE6] px-3 py-1 font-sans text-xs font-semibold text-[#34312E]">
            {totalUploadedPhotos} Photo{totalUploadedPhotos === 1 ? "" : "s"}
          </span>
        </div>
        {photoGroups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E6E2DC] p-8 text-center">
            <p className="text-sm font-semibold text-[#34312E]">No uploaded photos for this order</p>
            <p className="text-xs text-[#77736D] mt-1">This order does not contain customer-uploaded image files.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {photoGroups.map((group) => (
              <div key={group.folderName} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] p-4">
                <div className="min-w-0">
                  <h3 className="font-sans text-sm font-semibold text-[#34312E]">{group.productLabel}</h3>
                  <p className="mt-1 text-xs text-[#77736D]">{group.photos.length} uploaded photo{group.photos.length === 1 ? "" : "s"}</p>
                </div>
                <span className="text-xs text-[#77736D]">Included in order ZIP</span>
              </div>
            ))}
          </div>
        )}
      </section>
        </div>

        {/* RIGHT COLUMN (5 cols): D. Production Timeline & E. Stage Status Controls */}
        <aside className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-sm space-y-5">
            <div>
              <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#77736D]">
                Stage Controls
              </p>
              <h2 className="font-sans text-2xl font-semibold text-[#34312E] mt-0.5">
                Update Production Stage
              </h2>
              <p className="text-xs text-[#77736D] mt-1">
                Advance or revert production status. Changes save immediately
                and sync with customer tracking and Orders &amp; Production.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleStageStep("advance")}
                disabled={isAtFinalStage}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gold-shimmer px-4 py-3 font-sans text-xs font-semibold text-on-tertiary shadow-sm hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Truck className="w-4 h-4" aria-hidden="true" />
                <span>Advance Stage</span>
              </button>

              <button
                type="button"
                onClick={() => handleStageStep("revert")}
                disabled={isAtFirstStage || isAtFinalStage}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-4 py-3 font-sans text-xs font-semibold text-[#77736D] hover:bg-[#EFEBE6] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Revert Stage</span>
              </button>
            </div>

            <div className="pt-4 border-t border-[#E6E2DC]">
              <h3 className="font-sans text-xl font-semibold text-[#34312E] mb-4">
                Production Progress
              </h3>
              <ol className="flex items-stretch gap-3 overflow-x-auto pb-4">
                {MANUFACTURER_ORDER_STAGES.map((stageLabel, idx) => {
                  const isCompleted = idx < order.stageIndex;
                  const isCurrent = idx === order.stageIndex;
                  const recordedTs = order.stageHistory?.[idx];

                  return (
                    <li
                      key={stageLabel}
                      className={`w-48 min-w-48 shrink-0 rounded-xl border p-3.5 flex flex-col gap-2 transition-colors ${
                        isCurrent
                          ? "border-[#8B8178] bg-[#EFEBE6]/60 ring-1 ring-tertiary/60"
                          : isCompleted
                          ? "border-emerald-300 bg-emerald-50/45"
                          : "border-[#E6E2DC] bg-[#F7F6F3] opacity-70"
                      }`}
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 ${
                            isCompleted
                              ? "bg-emerald-600 text-white"
                              : isCurrent
                              ? "bg-[#8B8178] text-on-primary"
                              : "bg-[#EFEBE6] text-[#77736D]"
                          }`}
                        >
                          {isCompleted ? (
                            <Check className="w-4 h-4" aria-hidden="true" />
                          ) : isCurrent ? (
                            <Truck className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Clock className="w-4 h-4" aria-hidden="true" />
                          )}
                        </span>
                        <span
                          className={`font-sans text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full ${
                            isCompleted
                              ? "bg-emerald-100 text-emerald-800"
                              : isCurrent
                              ? "bg-[#8B8178] text-on-primary"
                              : "bg-[#EFEBE6] text-[#77736D]"
                          }`}
                        >
                          {isCompleted ? "Completed" : isCurrent ? "Current" : "Pending"}
                        </span>
                      </div>
                      <span className="font-sans text-sm font-semibold leading-snug text-[#34312E]">
                        {stageLabel}
                      </span>
                      {recordedTs ? (
                        <p className="text-[11px] text-[#77736D]">
                          {new Date(recordedTs).toLocaleString("en-IN")}
                        </p>
                      ) : isCompleted || isCurrent ? (
                        <p className="text-[11px] text-[#77736D]">Recorded on {order.date}</p>
                      ) : (
                        <p className="text-[11px] text-[#77736D]">Waiting</p>
                      )}
                    </li>
                  );
                })}
              </ol>
              {isAtFinalStage && (
                <p className="mt-1 text-xs font-medium text-emerald-700">
                  This order has been delivered. Production-stage changes and reverts are locked.
                </p>
              )}
            </div>      </div>
          </section>
        </aside>
      </div>
    </ManufacturerShell>
  );
}
