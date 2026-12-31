"use client";
import {useManufacturerResource} from "@/hooks/useManufacturerResource";
import {ManufacturerLoadingState} from "@/components/manufacturer/ManufacturerLoadingState";

import { catalogueAsset, catalogueImageSrc } from "@/lib/catalogue-image-src";
import { cartItemStockKey } from "@/lib/portal-data";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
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
  Link2,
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
  getManufacturerOrderById,
  MANUFACTURER_ORDER_STAGES,
  updateManufacturerOrderStage,
  type ManufacturerOrder,
} from "@/lib/portal-data";
import {
  downloadOrderPhotosZip,
  extractOrderDriveLinks,
  extractOrderPhotoGroups,
  openOrderDriveLinks,
} from "@/lib/orderPhotoZip";
import { formatStageTimestamp, orderStageEvents, stageEventLabel, stageTimestamp } from "@/lib/order-stage-progress";
import { ManufacturerShell } from "@/components/manufacturer/ManufacturerShell";

function resolveComboComponentImage(itemName: string, size?: string): string {
  const lower = `${itemName} ${size ?? ""}`.toLowerCase();
  if (lower.includes("polaroid")) return catalogueAsset("polaroid_10");
  if (lower.includes("journey book")) return catalogueAsset("journey_book");
  if (lower.includes("6-page")) return catalogueAsset("calendar_6p");
  if (lower.includes("calendar")) return catalogueAsset("calendar_3p");
  if (lower.includes("12 × 18") || lower.includes("12x18") || lower.includes("hero photo frame")) {
    return catalogueAsset("frame_12x18");
  }
  if (lower.includes("frame") || lower.includes("portrait")) {
    return catalogueAsset("frame_12x8");
  }
  if (lower.includes("signature")) return catalogueAsset("album_signature");
  if (lower.includes("album")) return catalogueAsset("album_premium");
  return catalogueAsset("catalogue_showcase");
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
  const resource=useManufacturerResource("orders");
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<ManufacturerOrder | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [stageBusy,setStageBusy]=useState(false);
  const stageSaving=React.useRef(false);
  const [revertOpen,setRevertOpen]=useState(false);
  const [revertReason,setRevertReason]=useState("");
  const [revertError,setRevertError]=useState("");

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
  const driveLinks = useMemo(
    () => (order ? extractOrderDriveLinks(order) : []),
    [order]
  );
  const totalUploadedPhotos = useMemo(
    () => photoGroups.reduce((sum, g) => sum + g.photos.length, 0),
    [photoGroups]
  );
  const hasAnyPhotoSubmission =
    totalUploadedPhotos > 0 || driveLinks.length > 0;

  if(resource.state!=="ready")return <ManufacturerShell activeTab="orders"><ManufacturerLoadingState {...resource}/></ManufacturerShell>;
  if (!loaded) {
    return (
      <ManufacturerShell activeTab="orders">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-10 text-center text-sm text-[#6B7280]">
          Loading order details...
        </div>
      </ManufacturerShell>
    );
  }

  if (!order) {
    return (
      <ManufacturerShell activeTab="orders">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-10 text-center">
          <h1 className="font-sans text-2xl font-semibold text-[#111827]">
            Order Not Found
          </h1>
          <p className="mt-2 text-sm text-[#6B7280]">
            This order is unavailable or is not assigned to your Manufacturer account.
          </p>
          <Link
            href="/manufacturer/dashboard?tab=orders"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:opacity-90"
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

  async function handleStageStep(direction: "advance" | "revert",reason?:string) {
    if (!order||stageSaving.current||isAtFinalStage) return;
    const currentIndex = MANUFACTURER_ORDER_STAGES.indexOf(order.status);
    const targetIndex = currentIndex + (direction === "advance" ? 1 : -1);
    const targetStage = MANUFACTURER_ORDER_STAGES[targetIndex];
    if (!targetStage) {
      setStatusNote(direction === "advance" ? "Order is already at the final production stage." : "Order is already at the first production stage.");
      return;
    }
    if(direction==="revert"&&(!reason||reason.trim().length<3)){setRevertError("Enter a reason of at least 3 characters.");return;}
    stageSaving.current=true;setStageBusy(true);
    try{const result=await updateManufacturerOrderStage(order.id,targetStage,reason?.trim(),"Manufacturer");
    if(!result.ok){const message=result.error||"Order stage could not be updated.";if(direction==="revert")setRevertError(message);else setStatusNote(message);return;}
    setOrder(getManufacturerOrderById(params.id));setRevertOpen(false);setRevertReason("");
    setStatusNote(`Order #${order.orderNumber} ${direction === "advance" ? "advanced" : "reverted"} to ${targetStage}.`);
    }finally{stageSaving.current=false;setStageBusy(false);}
  }

  async function handleDownloadAll() {
    if (!order || downloadingZip) return;

    if (driveLinks.length > 0 && totalUploadedPhotos === 0) {
      const { openedCount } = openOrderDriveLinks(driveLinks);
      setStatusNote(
        `Opened submitted Google Drive link${openedCount > 1 ? "s" : ""} in a new tab for Order #${order.orderNumber}.`
      );
      return;
    }

    if (driveLinks.length > 0) {
      openOrderDriveLinks(driveLinks);
    }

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
      driveLinks.length > 0
        ? `Opened ${driveLinks.length} Google Drive link${driveLinks.length === 1 ? "" : "s"} and downloaded ${res.fileCount} uploaded photo${res.fileCount === 1 ? "" : "s"} for Order #${order.orderNumber} (${res.zipName}).`
        : `Downloaded ${res.fileCount} customer photo${
            res.fileCount === 1 ? "" : "s"
          } for Order #${order.orderNumber} (${res.zipName}).`
    );
  }

  return (
    <ManufacturerShell
      activeTab="orders"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      <section className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-sans text-lg font-semibold text-[#111827]">Customer Payment</h2>
            <p className="mt-1 text-sm text-[#6B7280]">Payment verification and confirmation are managed by Admin.</p>
            <p className="mt-2 text-sm font-semibold text-[#111827]">
              Status:{" "}
              <span className={order.paymentStatus === "Confirmed" ? "text-[#1E9E63]" : "text-[#111827]"}>
                {order.paymentStatus || "Pending"}
              </span>
            </p>
            {order.paymentConfirmedAt && <p className="mt-1.5 text-xs text-[#6B7280]">Confirmed {new Date(order.paymentConfirmedAt).toLocaleString("en-IN")}</p>}
          </div>
          <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-1.5 text-xs font-medium text-[#6B7280]">Admin-managed</span>
        </div>
      </section>
      {/* Top Navigation & Quick ZIP / Drive Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/manufacturer/dashboard?tab=orders"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Orders</span>
          </Link>
          <span className="font-mono text-xs font-semibold text-[#6B7280]">
            Order #{order.orderNumber}
          </span>
        </div>

        {hasAnyPhotoSubmission ? (
          <button
            type="button"
            onClick={handleDownloadAll}
            disabled={downloadingZip}
            className="inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-5 py-2.5 font-sans text-xs font-semibold text-[#FFFFFF] hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {downloadingZip
                ? `Creating ZIP (${zipProgress}%)...`
                : totalUploadedPhotos > 0 && driveLinks.length === 0
                ? `Download All (${totalUploadedPhotos} Photos)`
                : "Download All"}
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-5 py-2.5 font-sans text-xs font-semibold text-[#6B7280] opacity-60 cursor-not-allowed"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Download All</span>
          </button>
        )}
      </div>

      {statusNote && (
        <div className="flex items-center justify-between rounded-xl border border-[#1E9E63]/30 bg-[#E6F7EE] p-3.5 text-xs font-semibold text-[#1E9E63]">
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
      <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
          <div>
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
              Manufacturer Order Details
            </p>
            <h1 className="mt-1 font-sans text-3xl font-semibold text-[#111827]">
              Order #{order.orderNumber}
            </h1>
          </div>
          <span
            className={`rounded-full px-3.5 py-1 font-sans text-xs font-semibold ${
              isAtFinalStage
                ? "bg-[#E6F7EE] text-[#1E9E63]"
                : "bg-[#FFF4F0] text-[#FF5C35]"
            }`}
          >
            {order.status}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
            <p className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <UserCheck className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
              Customer
            </p>
            <p className="mt-1 font-semibold text-[#111827]">
              {order.customerName}
            </p>
            <p className="mt-0.5 flex items-center gap-1 break-all text-xs text-[#6B7280]">
              <Mail className="w-3 h-3 shrink-0" aria-hidden="true" />
              {order.customerEmail}
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
            <p className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <Calendar className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
              Order Date &amp; Quantity
            </p>
            <p className="mt-1 font-semibold text-[#111827]">{order.date}</p>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Total Quantity: <strong className="text-[#111827]">{totalQty}</strong>
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
            <p className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <CreditCard className="w-3.5 h-3.5 text-[#6B7280]" aria-hidden="true" />
              Amount &amp; Payment
            </p>
            <p className="mt-0.5 font-sans text-xl font-bold text-[#111827] tabular-nums">
              {formatINR(order.total)}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-[#6B7280]">
              {order.paymentStatus || "Pending"} · {order.paymentMethod}
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
            <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Ambassador Referral ID
            </p>
            <p className="mt-1 font-semibold text-[#111827]">
              {order.referralCode || "Direct Storefront Order"}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5 text-xs">
          <MapPin className="w-4 h-4 text-[#6B7280] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold text-[#111827]">Delivery Address: </span>
            <span className="text-[#6B7280]">
              {order.deliveryAddress}
            </span>
            {order.deliveryNotes && (
              <p className="mt-1 font-medium text-[#6B7280]">
                Note: {order.deliveryNotes}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 items-start lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Ordered Products & Customer Uploaded Images */}
        <div className="space-y-6 lg:col-span-7">
          {/* B. Ordered Product Details */}
          <section className="space-y-4 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
            <h2 className="flex items-center gap-2 font-sans text-xl font-semibold text-[#111827]">
              <Package className="w-5 h-5 text-[#DB2777]" aria-hidden="true" />
              Ordered Product Details
            </h2>

            <div className="space-y-4">
              {order.items.map((item, idx) => {
                const comboMatch = findComboOption(item);
                const catalogueProduct = getProductById(item.productId);

                return (
                  <article
                    key={`${item.productId}-${idx}`}
                    className="space-y-4 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row">
                      <Image unoptimized width={96} height={96}
                        src={catalogueImageSrc(item.img || comboMatch?.option.img || catalogueProduct?.img || catalogueAsset("catalogue_showcase"), item.comboOptionId || item.productId, undefined, cartItemStockKey(item))}
                        alt={item.name}
                        className="h-24 w-24 shrink-0 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] object-contain"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[#111827]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#DB2777]" aria-hidden="true" />
                            {item.category}
                          </span>
                          <span className="font-sans text-lg font-bold text-[#111827] tabular-nums">
                            {formatINR(item.price * item.qty)}
                          </span>
                        </div>

                        <h3 className="mt-1 font-sans text-lg font-semibold text-[#111827]">
                          {item.name}
                        </h3>

                        <p className="mt-1 text-xs text-[#6B7280]">
                          Qty: <strong className="text-[#111827]">{item.qty}</strong> ·{" "}
                          {item.meta}
                        </p>

                        {item.options &&
                          Object.keys(item.options).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {Object.entries(item.options).map(([k, v]) => (
                                <span
                                  key={k}
                                  className="rounded-md border border-[#E5E7EB] bg-[#FFFFFF] px-2 py-0.5 text-[11px] font-medium text-[#111827]"
                                >
                                  {k}: <strong>{v}</strong>
                                </span>
                              ))}
                            </div>
                          )}

                        {item.monogram && (
                          <p className="mt-1.5 text-xs font-medium text-[#6B7280]">
                            Monogram / Album Title: &ldquo;{item.monogram}&rdquo;
                          </p>
                        )}

                        {item.priceNote && (
                          <p className="mt-1.5 inline-flex items-center rounded-full border border-[#FF5C35]/30 bg-[#FFF4F0] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[#FF5C35]">
                            {item.priceNote}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Combo Included Items Expanded Separately */}
                    {comboMatch && (
                      <div className="space-y-2.5 border-t border-[#E5E7EB] pt-3">
                        <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                          Included Products in {comboMatch.combo.name} ({comboMatch.option.tierLabel})
                        </p>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {comboMatch.option.includedItems.map(
                            (comp, compIdx) => (
                              <div
                                key={`${comboMatch.option.id}-comp-${compIdx}`}
                                className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-2.5"
                              >
                                <Image unoptimized width={96} height={96}
                                  src={catalogueImageSrc(resolveComboComponentImage(
                                    comp.name,
                                    comp.size
                                  ))}
                                  alt={comp.name}
                                  className="h-12 w-12 shrink-0 rounded border border-[#E5E7EB] bg-[#FFFFFF] object-contain"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold leading-snug text-[#111827]">
                                    {comp.name}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#6B7280]">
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

          {/* C. Customer Photo Submissions */}
      <section className="space-y-4 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-sans text-xl font-semibold text-[#111827]">
              <Camera className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
              Customer Photo Submissions
            </h2>
            <p className="mt-1 text-sm text-[#6B7280]">Uploaded photos are packaged in a ZIP archive; Google Drive links open directly via Download All.</p>
          </div>
          <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-1 font-sans text-xs font-semibold text-[#111827]">
            {totalUploadedPhotos > 0 && driveLinks.length > 0
              ? `${totalUploadedPhotos} Photo${totalUploadedPhotos === 1 ? "" : "s"} · ${driveLinks.length} Drive Link${driveLinks.length === 1 ? "" : "s"}`
              : driveLinks.length > 0
              ? `${driveLinks.length} Drive Link${driveLinks.length === 1 ? "" : "s"}`
              : `${totalUploadedPhotos} Photo${totalUploadedPhotos === 1 ? "" : "s"}`}
          </span>
        </div>
        {!hasAnyPhotoSubmission ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] p-8 text-center">
            <p className="text-sm font-semibold text-[#111827]">No photo submissions for this order</p>
            <p className="mt-1 text-xs text-[#6B7280]">This order does not contain customer-uploaded image files or Google Drive links.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {driveLinks.map((entry, idx) => (
              <div key={`${entry.url}-${idx}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
                <div className="min-w-0 flex-1">
                  <h3 className="flex items-center gap-1.5 font-sans text-sm font-semibold text-[#111827]">
                    <Link2 className="w-4 h-4 text-[#4F46E5] shrink-0" aria-hidden="true" />
                    <span>{entry.productLabel}</span>
                  </h3>
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 break-all text-xs font-medium text-[#4F46E5] underline hover:text-[#FF5C35]"
                  >
                    <span>{entry.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                </div>
                <span className="shrink-0 rounded-full bg-[#E6F7EE] px-2.5 py-0.5 text-xs font-semibold text-[#1E9E63]">Google Drive Link</span>
              </div>
            ))}
            {photoGroups.map((group) => (
              <div key={group.folderName} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
                <div className="min-w-0">
                  <h3 className="font-sans text-sm font-semibold text-[#111827]">{group.productLabel}</h3>
                  <p className="mt-1 text-xs text-[#6B7280]">{group.photos.length} uploaded photo{group.photos.length === 1 ? "" : "s"}</p>
                </div>
                <span className="text-xs font-medium text-[#6B7280]">Included in order ZIP</span>
              </div>
            ))}
          </div>
        )}
      </section>
        </div>

        {/* RIGHT COLUMN (5 cols): D. Production Timeline & E. Stage Status Controls */}
        <aside className="space-y-6 lg:col-span-5">
          <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
            <div>
              <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
                Stage Controls
              </p>
              <h2 className="mt-0.5 font-sans text-xl font-semibold text-[#111827]">
                Update Production Stage
              </h2>
              <p className="mt-1 text-xs text-[#6B7280]">
                Advance or revert production status. Changes save immediately
                and sync with customer tracking and Orders &amp; Production.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleStageStep("advance")}
                disabled={isAtFinalStage || stageBusy}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#FF5C35] px-4 py-3 font-sans text-xs font-semibold text-[#FFFFFF] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <Truck className="w-4 h-4" aria-hidden="true" />
                <span>Advance Stage</span>
              </button>

              <button
                type="button"
                onClick={()=>{setRevertReason("");setRevertError("");setRevertOpen(true);}}
                disabled={isAtFirstStage || isAtFinalStage || stageBusy}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3 font-sans text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Revert Stage</span>
              </button>
            </div>

            {revertOpen&&<div role="dialog" aria-modal="true" aria-label="Revert production stage" className="fixed inset-0 z-[100] grid place-items-center bg-black/40 p-4"><form className="w-full max-w-md rounded-xl bg-white p-6 space-y-4" onSubmit={event=>{event.preventDefault();void handleStageStep("revert",revertReason);}}><h2 className="text-lg font-semibold">Revert production stage</h2><label className="block text-sm">Reason<textarea aria-label="Reason for reverting" value={revertReason} onChange={event=>{setRevertReason(event.target.value);setRevertError("");}} className="mt-2 w-full rounded border p-2" /></label>{revertError&&<p role="alert" className="text-red-600 text-sm">{revertError}</p>}<div className="flex justify-end gap-3"><button type="button" disabled={stageBusy} onClick={()=>setRevertOpen(false)} className="rounded border px-4 py-2">Cancel</button><button type="submit" disabled={stageBusy} className="rounded bg-[#FF5C35] text-white px-4 py-2">Confirm Revert</button></div></form></div>}
            <div className="border-t border-[#E5E7EB] pt-4">
              <h3 className="mb-4 font-sans text-lg font-semibold text-[#111827]">
                Production Progress
              </h3>
              <ol className="flex items-stretch gap-3 overflow-x-auto pb-4">
                {MANUFACTURER_ORDER_STAGES.map((stageLabel, idx) => {
                  const isCompleted = idx < order.stageIndex;
                  const isCurrent = idx === order.stageIndex;
                  const recordedTs = (isCurrent || isCompleted) ? formatStageTimestamp(stageTimestamp(order,idx)) : "";

                  return (
                    <li
                      key={stageLabel}
                      className={`flex w-48 min-w-48 shrink-0 flex-col gap-2 rounded-xl border p-3.5 transition-colors ${
                        isCurrent
                          ? "border-[#FF5C35] bg-[#FFF4F0]"
                          : isCompleted
                          ? "border-[#1E9E63]/35 bg-[#E6F7EE]/55"
                          : "border-[#E5E7EB] bg-[#F8F9FA] opacity-80"
                      }`}
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                            isCompleted
                              ? "bg-[#1E9E63] text-[#FFFFFF]"
                              : isCurrent
                              ? "bg-[#FF5C35] text-[#FFFFFF]"
                              : "bg-[#E5E7EB] text-[#6B7280]"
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
                          className={`rounded-full px-2 py-0.5 font-sans text-[10px] font-bold uppercase tracking-wider ${
                            isCompleted
                              ? "bg-[#E6F7EE] text-[#1E9E63]"
                              : isCurrent
                              ? "bg-[#FF5C35] text-[#FFFFFF]"
                              : "bg-[#E5E7EB] text-[#6B7280]"
                          }`}
                        >
                          {isCompleted ? "Completed" : isCurrent ? "Current" : "Pending"}
                        </span>
                      </div>
                      <span className="font-sans text-sm font-semibold leading-snug text-[#111827]">
                        {stageLabel}
                      </span>
                      {recordedTs ? (
                        <p className="text-[11px] text-[#6B7280]">
                          {recordedTs}
                        </p>
                      ) : isCompleted || isCurrent ? (
                        <p className="text-[11px] text-[#6B7280]">Time not recorded</p>
                      ) : (
                        <p className="text-[11px] text-[#6B7280]">Waiting</p>
                      )}
                    </li>
                  );
                })}
              </ol>
              <section data-manufacturer-stage-history className="mt-4 border-t border-[#E5E7EB] pt-4">
                <h3 className="font-sans text-sm font-semibold text-[#111827] mb-2">Status update history</h3>
                {orderStageEvents(order).length ? <ol className="divide-y divide-[#E5E7EB]">{[...orderStageEvents(order)].reverse().map((event,index)=><li key={event.at+":"+index} data-stage-event className="py-2 first:pt-0"><p className={`text-sm font-semibold ${event.kind==="revert"?"text-[#B45309]":"text-[#111827]"}`}>{stageEventLabel(event,MANUFACTURER_ORDER_STAGES)}</p><p className="mt-0.5 text-xs text-[#6B7280]">{formatStageTimestamp(event.at)}</p></li>)}</ol>:<p className="text-xs text-[#6B7280]">No timestamped status updates recorded.</p>}
              </section>
              {isAtFinalStage && (
                <p className="mt-1 text-xs font-medium text-[#1E9E63]">
                  This order has been delivered. Production-stage changes and reverts are locked.
                </p>
              )}
            </div>
          </section>
        </aside>
      </div>
    </ManufacturerShell>
  );
}
