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
  ExternalLink,
  Mail,
  MapPin,
  Package,
  RotateCcw,
  Truck,
  UserCheck,
  X,
} from "lucide-react";
import { formatINR, getProductById } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import {
  advanceManufacturerOrder,
  getManufacturerOrderById,
  MANUFACTURER_ORDER_STAGES,
  revertManufacturerOrder,
  type ManufacturerOrder,
} from "@/lib/portal-data";
import {
  downloadOrderPhotosZip,
  downloadSingleUploadedPhoto,
  extractOrderPhotoGroups,
} from "@/lib/orderPhotoZip";
import { ManufacturerShell } from "@/components/ManufacturerShell";
import type { UploadedCustomerPhoto } from "@/types/store";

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

function estimateDispatchDate(orderDate: string): string | null {
  const match = orderDate.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
  if (!match) return null;
  const monthIndex = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(match[2]);
  if (monthIndex < 0) return null;

  const date = new Date(Number(match[3]), monthIndex, Number(match[1]));
  let businessDays = 0;
  while (businessDays < 5) {
    date.setDate(date.getDate() + 1);
    if (date.getDay() !== 0 && date.getDay() !== 6) businessDays += 1;
  }
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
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
  const [lightboxPhoto, setLightboxPhoto] =
    useState<UploadedCustomerPhoto | null>(null);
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
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-10 text-center text-sm text-on-surface-variant">
          Loading order details...
        </div>
      </ManufacturerShell>
    );
  }

  if (!order) {
    return (
      <ManufacturerShell activeTab="orders">
        <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-10 text-center">
          <h1 className="font-headline text-2xl font-semibold text-primary">
            Order Not Found
          </h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            This customer order record could not be located in browser storage.
          </p>
          <Link
            href="/manufacturer/dashboard?tab=orders"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary"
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
    order.stageIndex >= MANUFACTURER_ORDER_STAGES.length - 1;

  function handleStageStep(direction: "advance" | "revert") {
    if (!order) return;
    const updated =
      direction === "advance"
        ? advanceManufacturerOrder(order)
        : revertManufacturerOrder(order);
    if (!updated) {
      setStatusNote(
        direction === "advance"
          ? "Order is already at the final production stage."
          : "Order is already at the first stage."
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

  async function handleDownloadSingle(photo: UploadedCustomerPhoto) {
    const res = await downloadSingleUploadedPhoto(photo);
    if (!res.ok) {
      setStatusNote(res.error);
    } else {
      setStatusNote(`Downloaded ${photo.fileName || "customer photo"}.`);
    }
  }

  return (
    <ManufacturerShell
      activeTab="orders"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      {/* Image Preview Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl w-full rounded-2xl bg-surface-container-lowest p-4 shadow-2xl border border-outline-variant"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-outline-variant">
              <p className="font-label text-sm font-semibold text-primary truncate">
                {lightboxPhoto.fileName}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(lightboxPhoto)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gold-shimmer px-4 py-1.5 font-label text-xs font-semibold text-on-tertiary cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download Original</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  aria-label="Close image preview"
                  className="rounded-full p-1.5 text-on-surface-variant hover:bg-primary-container hover:text-primary cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-center bg-[#FAF6EE] rounded-xl overflow-hidden max-h-[74vh]">
              <img
                src={lightboxPhoto.dataUrl}
                alt={lightboxPhoto.fileName}
                className="max-h-[72vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Top Navigation & Quick ZIP Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/manufacturer/dashboard?tab=orders"
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs font-semibold text-primary hover:bg-primary-container"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Orders</span>
          </Link>
          <span className="font-mono text-xs font-semibold text-secondary">
            Order #{order.orderNumber}
          </span>
        </div>

        {totalUploadedPhotos > 0 ? (
          <button
            type="button"
            onClick={handleDownloadAllZip}
            disabled={downloadingZip}
            className="inline-flex items-center gap-2 rounded-full bg-gold-shimmer px-5 py-2.5 font-label text-xs font-semibold text-on-tertiary shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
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
            className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low px-5 py-2.5 font-label text-xs font-semibold text-on-surface-variant opacity-60 cursor-not-allowed"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>No Customer Photos Uploaded</span>
          </button>
        )}
      </div>

      {statusNote && (
        <div className="p-3.5 rounded-xl bg-primary-container border border-tertiary text-xs font-semibold text-primary flex items-center justify-between">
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
      <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-outline-variant pb-4">
          <div>
            <p className="font-label text-xs font-semibold uppercase tracking-wider text-secondary">
              Manufacturer Order Details
            </p>
            <h1 className="font-headline text-3xl font-semibold text-primary mt-1">
              Order #{order.orderNumber}
            </h1>
          </div>
          <span className="px-4 py-1.5 rounded-full bg-primary text-on-primary font-label text-xs font-semibold">
            {order.status}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="rounded-xl bg-surface p-3.5 border border-outline-variant">
            <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
              Customer
            </p>
            <p className="font-semibold text-primary mt-1">
              {order.customerName}
            </p>
            <p className="text-xs text-on-surface-variant mt-0.5 flex items-center gap-1 break-all">
              <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
              {order.customerEmail}
            </p>
            <p className="text-xs text-on-surface-variant mt-1">
              Phone: <strong className="text-primary">{order.customerPhone || "Not provided"}</strong>
            </p>
          </div>

          <div className="rounded-xl bg-surface p-3.5 border border-outline-variant">
            <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
              Order Date &amp; Quantity
            </p>
            <p className="font-semibold text-primary mt-1">{order.date}</p>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Total Quantity: <strong className="text-primary">{totalQty}</strong>
            </p>
          </div>

          <div className="rounded-xl bg-surface p-3.5 border border-outline-variant">
            <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
              Amount &amp; Payment
            </p>
            <p className="font-headline text-xl font-bold text-primary tabular-nums mt-0.5">
              {formatINR(order.total)}
            </p>
            <p className="text-xs text-on-surface-variant font-semibold mt-0.5">
              Method: {order.paymentMethod}
            </p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              Payment status: Not recorded in this order record
            </p>
          </div>

          <div className="rounded-xl bg-surface p-3.5 border border-outline-variant">
            <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Ambassador Referral ID
            </p>
            <p className="font-semibold text-primary mt-1">
              {order.referralCode || "Direct Storefront Order"}
            </p>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Subtotal: {formatINR(order.subtotal)} · GST: {formatINR(order.gst)}
            </p>
          </div>
          <div className="rounded-xl bg-surface p-3.5 border border-outline-variant">
            <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Handling Manufacturer
            </p>
            <p className="font-semibold text-primary mt-1">
              Mindful Photography Bindery &amp; Print Lab
            </p>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Manufacturer facility
            </p>
          </div>

          <div className="rounded-xl bg-surface p-3.5 border border-outline-variant">
            <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
              Expected Dispatch
            </p>
            <p className="font-semibold text-primary mt-1">
              {estimateDispatchDate(order.date) || "To be confirmed"}
            </p>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {order.estimatedDispatch || "Dispatch estimate unavailable"} · Indicative
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-surface p-3.5 border border-outline-variant flex items-start gap-2.5 text-xs">
          <MapPin className="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold text-primary">Delivery Address: </span>
            <span className="text-on-surface-variant">
              {order.deliveryAddress}
            </span>
            {order.deliveryNotes && (
              <p className="mt-1 text-secondary font-medium">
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
          <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm space-y-4">
            <h2 className="font-headline text-2xl font-semibold text-primary flex items-center gap-2">
              <Package className="w-5 h-5 text-secondary" aria-hidden="true" />
              Ordered Product Details
            </h2>

            <div className="space-y-4">
              {order.items.map((item, idx) => {
                const comboMatch = findComboOption(item);
                const catalogueProduct = getProductById(item.productId);

                return (
                  <article
                    key={`${item.productId}-${idx}`}
                    className="rounded-xl border border-outline-variant bg-surface p-4 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row gap-4">
                      <img
                        src={catalogueProduct?.img || item.img}
                        alt={item.name}
                        className="w-24 h-24 rounded-lg object-contain bg-[#FAF6EE] border border-outline-variant shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-primary-container font-label text-[11px] font-semibold text-primary">
                            {item.category}
                          </span>
                          <span className="font-headline text-lg font-bold text-primary tabular-nums">
                            {formatINR(item.price * item.qty)}
                          </span>
                        </div>

                        <h3 className="font-headline text-xl font-semibold text-primary mt-1">
                          {item.name}
                        </h3>

                        <p className="text-xs text-on-surface-variant mt-1">
                          Qty: <strong className="text-primary">{item.qty}</strong> ·{" "}
                          {item.meta}
                        </p>

                        {item.options &&
                          Object.keys(item.options).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {Object.entries(item.options).map(([k, v]) => (
                                <span
                                  key={k}
                                  className="px-2 py-0.5 rounded-md bg-surface-container-lowest border border-outline-variant text-[11px] font-medium text-primary"
                                >
                                  {k}: <strong>{v}</strong>
                                </span>
                              ))}
                            </div>
                          )}

                        {item.monogram && (
                          <p className="mt-1.5 text-xs font-medium text-secondary">
                            Monogram / Album Title: &ldquo;{item.monogram}&rdquo;
                          </p>
                        )}

                        {item.priceNote && (
                          <p className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-label text-[11px] font-semibold">
                            {item.priceNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Combo Included Items Expanded Separately */}
                    {comboMatch && (
                      <div className="pt-3 border-t border-outline-variant space-y-2.5">
                        <p className="font-label text-xs font-semibold uppercase tracking-wider text-secondary">
                          Included Products in {comboMatch.combo.name} ({comboMatch.option.tierLabel})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {comboMatch.option.includedItems.map(
                            (comp, compIdx) => (
                              <div
                                key={`${comboMatch.option.id}-comp-${compIdx}`}
                                className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5"
                              >
                                <img
                                  src={resolveComboComponentImage(
                                    comp.name,
                                    comp.size
                                  )}
                                  alt={comp.name}
                                  className="w-12 h-12 rounded object-contain bg-[#FAF6EE] border border-outline-variant shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-primary leading-snug">
                                    {comp.name}
                                  </p>
                                  <p className="text-[11px] text-on-surface-variant mt-0.5">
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

          {/* C. Customer Uploaded Images Grouped by Product */}
          <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-2xl font-semibold text-primary flex items-center gap-2">
                <Camera className="w-5 h-5 text-secondary" aria-hidden="true" />
                Customer Uploaded Images
              </h2>
              <span className="rounded-full bg-primary-container px-3 py-1 font-label text-xs font-semibold text-primary">
                {totalUploadedPhotos} Total Photo
                {totalUploadedPhotos === 1 ? "" : "s"}
              </span>
            </div>

            {photoGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center">
                <p className="text-sm font-semibold text-primary">
                  No uploaded photos for this order
                </p>
                <p className="text-xs text-on-surface-variant mt-1">
                  This order does not contain customer-uploaded image files.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {photoGroups.map((group) => (
                  <div
                    key={group.folderName}
                    className="rounded-xl border border-outline-variant bg-surface p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-2">
                      <div>
                        <h3 className="font-headline text-base font-semibold text-primary">
                          {group.productLabel}
                        </h3>
                        <p className="font-mono text-[11px] text-on-surface-variant">
                          ZIP Folder: {group.folderName}/
                        </p>
                      </div>
                      <span className="rounded-full bg-primary-container px-2.5 py-0.5 font-label text-xs font-semibold text-secondary">
                        {group.photos.length} Photo
                        {group.photos.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {group.photos.map((entry, pIdx) => (
                        <div
                          key={`${group.folderName}-${pIdx}-${entry.zipFileName}`}
                          className="rounded-lg border border-outline-variant bg-surface-container-lowest overflow-hidden flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setLightboxPhoto(entry.photo)}
                            className="relative aspect-square w-full bg-[#FAF6EE] overflow-hidden group cursor-pointer"
                            title="Open full-size image"
                          >
                            <img
                              src={entry.photo.dataUrl}
                              alt={`${group.productLabel} #${pIdx + 1}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/65 text-white p-1 opacity-85 group-hover:opacity-100">
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                            </span>
                          </button>

                          <div className="p-2 flex flex-col gap-1.5">
                            <p className="text-[11px] font-medium text-primary truncate">
                              {entry.photo.fileName || entry.zipFileName}
                            </p>
                            <button
                              type="button"
                              onClick={() => handleDownloadSingle(entry.photo)}
                              className="w-full inline-flex items-center justify-center gap-1 rounded-md border border-outline-variant bg-surface px-2 py-1 font-label text-[11px] font-semibold text-primary hover:bg-primary-container cursor-pointer"
                            >
                              <Download className="w-3 h-3" aria-hidden="true" />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): D. Production Timeline & E. Stage Status Controls */}
        <aside className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm space-y-5">
            <div>
              <p className="font-label text-xs font-semibold uppercase tracking-wider text-secondary">
                Stage Controls
              </p>
              <h2 className="font-headline text-2xl font-semibold text-primary mt-0.5">
                Update Production Stage
              </h2>
              <p className="text-xs text-on-surface-variant mt-1">
                Advance or revert production status. Changes save immediately
                and sync with customer tracking and Orders &amp; Production.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleStageStep("advance")}
                disabled={isAtFinalStage}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gold-shimmer px-4 py-3 font-label text-xs font-semibold text-on-tertiary shadow-sm hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Truck className="w-4 h-4" aria-hidden="true" />
                <span>Advance Stage</span>
              </button>

              <button
                type="button"
                onClick={() => handleStageStep("revert")}
                disabled={isAtFirstStage}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-outline-variant bg-surface px-4 py-3 font-label text-xs font-semibold text-secondary hover:bg-primary-container disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Revert Stage</span>
              </button>
            </div>

            <div className="pt-4 border-t border-outline-variant">
              <h3 className="font-headline text-xl font-semibold text-primary mb-4">
                Production Progress Timeline
              </h3>

              <ol className="space-y-3">
                {MANUFACTURER_ORDER_STAGES.map((stageLabel, idx) => {
                  const isCompleted = idx < order.stageIndex;
                  const isCurrent = idx === order.stageIndex;
                  const recordedTs = order.stageHistory?.[idx];

                  return (
                    <li
                      key={stageLabel}
                      className={`rounded-xl border p-3.5 flex items-start gap-3 transition-colors ${
                        isCurrent
                          ? "border-primary bg-primary-container/60 ring-1 ring-tertiary/60"
                          : isCompleted
                          ? "border-emerald-300 bg-emerald-50/45"
                          : "border-outline-variant bg-surface opacity-70"
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 mt-0.5 ${
                          isCompleted
                            ? "bg-emerald-600 text-white"
                            : isCurrent
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container text-on-surface-variant"
                        }`}
                      >
                        {isCompleted ? (
                          <Check className="w-4 h-4" aria-hidden="true" />
                        ) : isCurrent ? (
                          <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-headline text-base font-semibold text-primary">
                            {stageLabel}
                          </span>
                          <span
                            className={`font-label text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                              isCompleted
                                ? "bg-emerald-100 text-emerald-800"
                                : isCurrent
                                ? "bg-primary text-on-primary"
                                : "bg-surface-container text-on-surface-variant"
                            }`}
                          >
                            {isCompleted
                              ? "Completed"
                              : isCurrent
                              ? "Current"
                              : "Pending"}
                          </span>
                        </div>

                        {recordedTs ? (
                          <p className="text-[11px] text-on-surface-variant mt-0.5">
                            {new Date(recordedTs).toLocaleString("en-IN")}
                          </p>
                        ) : isCompleted || isCurrent ? (
                          <p className="text-[11px] text-on-surface-variant mt-0.5">
                            Recorded on {order.date}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>
        </aside>
      </div>
    </ManufacturerShell>
  );
}
