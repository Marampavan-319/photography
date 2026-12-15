"use client";

import React, { useEffect, useState } from "react";
import { ManufacturerSupportTickets } from "@/components/ManufacturerSupportTickets";
import { useRouter } from "next/navigation";
import { formatINR } from "@/data/catalogue";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  PackageCheck,
} from "lucide-react";
import {
  listManufacturerOrders,
  getManufacturerSession,
  type ManufacturerAccount,
  type ManufacturerOrder,
} from "@/lib/portal-data";
import {
  countOrderUploadedPhotos,
  downloadOrderPhotosZip,
} from "@/lib/orderPhotoZip";
import {
  MANUFACTURER_ACTIVE_TAB_KEY,
  ManufacturerShell,
  type MfgTab,
} from "@/components/ManufacturerShell";

export default function ManufacturerPortalPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<MfgTab>("dashboard");
  const [mfgOrders, setMfgOrders] = useState<ManufacturerOrder[]>([]);
  const [manufacturerProfile, setManufacturerProfile] = useState<ManufacturerAccount | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(
    null
  );
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  function refreshPortalData() {
    setMfgOrders(listManufacturerOrders());
    setManufacturerProfile(getManufacturerSession());
  }

  useEffect(() => {
    const onRefresh = () => refreshPortalData();
    const timer = window.setTimeout(() => {
      const urlTab = new URLSearchParams(window.location.search).get("tab");
      const savedTab =
        urlTab || window.localStorage.getItem(MANUFACTURER_ACTIVE_TAB_KEY);
      if (savedTab === "products" || savedTab === "stock-history") {
        router.replace("/manufacturer/products");
        return;
      }
      const validTabs: MfgTab[] = [
        "dashboard",
        "orders",
        "support",
        "profile",
      ];
      if (savedTab && validTabs.includes(savedTab as MfgTab)) {
        setActiveTab(savedTab as MfgTab);
      }
      refreshPortalData();
    }, 0);
    window.addEventListener("mp-portal-data-updated", onRefresh);
    window.addEventListener("storage", onRefresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", onRefresh);
      window.removeEventListener("storage", onRefresh);
    };
  }, [router]);

  async function handleDownloadOrderZip(
    event: React.MouseEvent,
    order: ManufacturerOrder
  ) {
    event.stopPropagation();
    event.preventDefault();
    if (downloadingOrderId) return;

    setDownloadingOrderId(order.id);
    setDownloadProgress(0);
    const result = await downloadOrderPhotosZip(order, (pct) => {
      setDownloadProgress(pct);
    });
    setDownloadingOrderId(null);
    setDownloadProgress(0);

    if (!result.ok) {
      setStatusNote(result.error);
      return;
    }

    setStatusNote(
      `Downloaded ${result.fileCount} customer photo${
        result.fileCount === 1 ? "" : "s"
      } for Order #${order.orderNumber} (${result.zipName}).`
    );
  }

  function openOrderDetails(order: ManufacturerOrder) {
    router.push(`/manufacturer/orders/${encodeURIComponent(order.id)}`);
  }

  return (
    <ManufacturerShell
      activeTab={activeTab}
      onSelectTab={(tab) => setActiveTab(tab)}
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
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

      {activeTab === "dashboard" && (
        <>
          {/* 6 Summary KPI Cards */}
          <section aria-label="Order summary metrics">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-4">
              <article className="bg-white rounded-xl border border-[#E6E2DC] p-4 shadow-sm">
                <p className="font-sans text-xs font-semibold text-[#77736D]">
                  Total Orders
                </p>
                <p className="font-sans text-2xl font-semibold text-[#34312E] tabular-nums mt-1">
                  {mfgOrders.length}
                </p>
                <p className="font-sans text-xs font-semibold text-[#77736D] mt-1">
                  Across customer accounts
                </p>
              </article>
              <article className="bg-white rounded-xl border-2 border-[#E6E2DC] p-4 shadow-sm">
                <p className="font-sans text-xs font-semibold text-[#77736D]">
                  New Orders
                </p>
                <p className="font-sans text-2xl font-semibold text-[#34312E] tabular-nums mt-1">
                  {mfgOrders.filter((order) => order.stageIndex <= 1).length}
                </p>
                <p className="font-sans text-xs font-semibold text-[#34312E] mt-1">
                  Awaiting acceptance
                </p>
              </article>
              <article className="bg-white rounded-xl border border-[#E6E2DC] p-4 shadow-sm">
                <p className="font-sans text-xs font-semibold text-[#77736D]">
                  Processing
                </p>
                <p className="font-sans text-2xl font-semibold text-[#34312E] tabular-nums mt-1">
                  {
                    mfgOrders.filter(
                      (order) => order.stageIndex >= 2 && order.stageIndex <= 3
                    ).length
                  }
                </p>
                <p className="font-sans text-xs font-semibold text-[#77736D] mt-1">
                  In bindery &amp; print
                </p>
              </article>
              <article className="bg-white rounded-xl border border-[#E6E2DC] p-4 shadow-sm">
                <p className="font-sans text-xs font-semibold text-[#77736D]">
                  Pending QC
                </p>
                <p className="font-sans text-2xl font-semibold text-[#34312E] tabular-nums mt-1">
                  {mfgOrders.filter((order) => order.stageIndex === 4).length}
                </p>
                <p className="font-sans text-xs font-semibold text-[#77736D] mt-1">
                  3-point check
                </p>
              </article>
              <article className="bg-white rounded-xl border border-[#E6E2DC] p-4 shadow-sm">
                <p className="font-sans text-xs font-semibold text-[#77736D]">
                  Ready Dispatch
                </p>
                <p className="font-sans text-2xl font-semibold text-[#34312E] tabular-nums mt-1">
                  {
                    mfgOrders.filter(
                      (order) => order.stageIndex >= 5 && order.stageIndex < 7
                    ).length
                  }
                </p>
                <p className="font-sans text-xs font-semibold text-[#77736D] mt-1">
                  Packed &amp; sealed
                </p>
              </article>
              <article className="bg-white rounded-xl border border-[#E6E2DC] p-4 shadow-sm">
                <p className="font-sans text-xs font-semibold text-[#77736D]">
                  In Delivery
                </p>
                <p className="font-sans text-2xl font-semibold text-[#34312E] tabular-nums mt-1">
                  {mfgOrders.filter((order) => order.stageIndex === 7).length}
                </p>
                <p className="font-sans text-xs font-semibold text-[#77736D] mt-1">
                  With delivery partner
                </p>
              </article>
              <article className="bg-white rounded-xl border border-[#E6E2DC] p-4 shadow-sm">
                <p className="font-sans text-xs font-semibold text-[#77736D]">
                  Completed
                </p>
                <p className="font-sans text-2xl font-semibold text-[#34312E] tabular-nums mt-1">
                  {mfgOrders.filter((order) => order.stageIndex >= 8).length}
                </p>
                <p className="font-sans text-xs font-semibold text-[#34312E] mt-1">
                  Delivered orders
                </p>
              </article>
            </div>
          </section>

          {/* Recent Studio Orders */}
          <section className="bg-white rounded-xl border border-[#E6E2DC] p-6 shadow-sm overflow-x-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-sans text-xl font-semibold text-[#77736D]">
                Recent Studio Orders
              </h2>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  window.localStorage.setItem(
                    MANUFACTURER_ACTIVE_TAB_KEY,
                    "orders"
                  );
                }}
                className="font-sans text-xs font-semibold text-[#34312E] hover:text-[#77736D] underline cursor-pointer"
              >
                Manage Orders →
              </button>
            </div>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E6E2DC] font-sans text-xs text-[#77736D]">
                  <th className="py-2.5 pr-3">Order ID</th>
                  <th className="py-2.5 pr-3">Customer</th>
                  <th className="py-2.5 pr-3">Product</th>
                  <th className="py-2.5 pr-3">Amount</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {mfgOrders.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => openOrderDetails(ord)}
                    className="hover:bg-[#EFEBE6]/35 transition-colors cursor-pointer"
                  >
                    <td className="py-3 pr-3 font-mono text-xs text-[#34312E] font-semibold">
                      #{ord.orderNumber}
                    </td>
                    <td className="py-3 pr-3">{ord.customerName}</td>
                    <td className="py-3 pr-3">
                      {ord.items.map((item) => item.name).join(", ")}
                    </td>
                    <td className="py-3 pr-3 tabular-nums">
                      {formatINR(ord.total)}
                    </td>
                    <td className="py-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EFEBE6] text-[#34312E] font-sans text-xs font-semibold">
                        {ord.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {mfgOrders.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-6 text-center text-xs text-[#77736D]"
                    >
                      No customer orders have been placed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        </>
      )}

      {activeTab === "orders" && (
        <section className="bg-white rounded-xl border border-[#E6E2DC] p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <PackageCheck
                className="w-5 h-5 text-[#34312E]"
                aria-hidden="true"
              />
              <div>
                <h1 className="font-sans text-2xl font-semibold text-[#34312E]">
                  Orders &amp; Production
                </h1>
                <p className="text-xs text-[#77736D]">
                  Click any order card to view full details, uploaded photos, and
                  production timeline. Use Download All on any order card to fetch
                  that order&apos;s ZIP archive.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#EFEBE6] px-3 py-1 font-sans text-xs font-semibold text-[#34312E]">
              {mfgOrders.length} {mfgOrders.length === 1 ? "Order" : "Orders"}
            </span>
          </div>

          <div className="flex flex-col gap-3.5">
            {mfgOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E6E2DC] p-10 text-center">
                <PackageCheck
                  className="mx-auto h-8 w-8 text-[#34312E]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 font-sans text-xl font-semibold text-[#34312E]">
                  No orders in queue
                </h2>
                <p className="mt-1 text-sm text-[#77736D]">
                  Customer orders will appear here automatically once placed.
                </p>
              </div>
            ) : (
              mfgOrders.map((ord) => {
                const totalQty = ord.items.reduce(
                  (sum, item) => sum + item.qty,
                  0
                );
                const uploadedCount = countOrderUploadedPhotos(ord);
                const isDownloading = downloadingOrderId === ord.id;

                return (
                  <article
                    key={ord.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openOrderDetails(ord)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openOrderDetails(ord);
                      }
                    }}
                    className="group p-4 sm:p-5 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] hover:border-[#E6E2DC] hover:shadow-md transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#34312E] bg-[#EFEBE6] px-2.5 py-0.5 rounded-full">
                          #{ord.orderNumber}
                        </span>
                        <span className="px-3 py-0.5 rounded-lg bg-[#8B8178] text-on-primary font-sans text-xs font-semibold">
                          {ord.status}
                        </span>
                        {ord.referralCode && (
                          <span className="text-xs font-semibold text-[#77736D]">
                            Referral: {ord.referralCode}
                          </span>
                        )}
                      </div>

                      <h2 className="font-sans text-lg font-semibold text-[#34312E] group-hover:text-[#77736D] transition-colors">
                        {ord.items.map((item) => item.name).join(", ")}
                      </h2>

                      <p className="text-xs text-[#77736D]">
                        Customer:{" "}
                        <strong className="text-[#34312E]">
                          {ord.customerName}
                        </strong>{" "}
                        · {ord.customerEmail} · Qty: {totalQty} ·{" "}
                        <strong className="text-[#34312E]">
                          {formatINR(ord.total)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {uploadedCount > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => handleDownloadOrderZip(e, ord)}
                          disabled={Boolean(downloadingOrderId)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-gold-shimmer px-4 py-2 font-sans text-xs font-semibold text-on-tertiary shadow-sm hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isDownloading
                              ? `Preparing ZIP (${downloadProgress}%)`
                              : `Download All (${uploadedCount})`}
                          </span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled
                            onClick={(e) => e.stopPropagation()}
                            title="No customer uploaded images for this order"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] px-4 py-2 font-sans text-xs font-semibold text-[#77736D] opacity-60 cursor-not-allowed"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Download All</span>
                          </button>
                          <span className="text-[11px] font-medium text-[#77736D]">
                            No uploaded photos
                          </span>
                        </div>
                      )}

                      <span className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-[#34312E] group-hover:text-[#77736D]">
                        <span>View Order</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {activeTab === "support" && <ManufacturerSupportTickets />}

      {activeTab === "profile" && (
        <section className="max-w-2xl">
          <div className="bg-white rounded-xl border border-[#E6E2DC] p-6 shadow-sm">
            <h1 className="font-sans text-2xl font-semibold text-[#34312E] mb-2">
              Manufacturer Profile
            </h1>
            <p className="text-sm leading-relaxed text-[#77736D]">
              These details come from the account created and maintained by the Administrator.
              Contact Admin if your business information needs to be changed.
            </p>
            <dl className="mt-5 flex flex-col gap-3 text-sm">
              <div className="flex justify-between gap-4 border-b border-[#E6E2DC] pb-2">
                <dt className="text-[#77736D]">Manufacturer ID</dt>
                <dd className="font-semibold text-[#34312E]">{manufacturerProfile?.id || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E6E2DC] pb-2">
                <dt className="text-[#77736D]">Organization</dt>
                <dd className="font-semibold text-[#34312E]">{manufacturerProfile?.name || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E6E2DC] pb-2">
                <dt className="text-[#77736D]">Authorized email</dt>
                <dd className="font-semibold text-[#34312E]">{manufacturerProfile?.email || "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#77736D]">Phone number</dt>
                <dd className="font-semibold text-[#34312E]">{manufacturerProfile?.phone || "Not provided"}</dd>
              </div>
            </dl>
          </div>
        </section>
      )}
    </ManufacturerShell>
  );
}
