"use client";

import React, { useEffect, useState } from "react";
import { ManufacturerAmbassadorApplications } from "@/components/ManufacturerAmbassadorApplications";
import { ManufacturerSupportTickets } from "@/components/ManufacturerSupportTickets";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  PackageCheck,
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import {
  listManufacturerOrders,
  listAmbassadorPayouts,
  markAmbassadorPayoutPaid,
  type AmbassadorPayout,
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
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(
    null
  );
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [payouts, setPayouts] = useState<AmbassadorPayout[]>([]);
  const [payoutReferences, setPayoutReferences] = useState<Record<string, string>>({});

  function refreshPortalData() {
    setMfgOrders(listManufacturerOrders());
    setPayouts(listAmbassadorPayouts());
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
        "ambassadors",
        "payouts",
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

      {activeTab === "dashboard" && (
        <>
          {/* 6 Summary KPI Cards */}
          <section aria-label="Order summary metrics">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4 shadow-sm">
                <p className="font-label text-xs font-semibold text-on-surface-variant">
                  Total Orders
                </p>
                <p className="font-headline text-2xl font-semibold text-primary tabular-nums mt-1">
                  {mfgOrders.length}
                </p>
                <p className="font-label text-xs font-semibold text-secondary mt-1">
                  Across customer accounts
                </p>
              </article>
              <article className="bg-surface-container-lowest rounded-xl border-2 border-tertiary p-4 shadow-sm">
                <p className="font-label text-xs font-semibold text-secondary">
                  New Orders
                </p>
                <p className="font-headline text-2xl font-semibold text-primary tabular-nums mt-1">
                  {mfgOrders.filter((order) => order.stageIndex <= 1).length}
                </p>
                <p className="font-label text-xs font-semibold text-primary mt-1">
                  Awaiting acceptance
                </p>
              </article>
              <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4 shadow-sm">
                <p className="font-label text-xs font-semibold text-on-surface-variant">
                  Processing
                </p>
                <p className="font-headline text-2xl font-semibold text-primary tabular-nums mt-1">
                  {
                    mfgOrders.filter(
                      (order) => order.stageIndex >= 2 && order.stageIndex <= 3
                    ).length
                  }
                </p>
                <p className="font-label text-xs font-semibold text-on-surface-variant mt-1">
                  In bindery &amp; print
                </p>
              </article>
              <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4 shadow-sm">
                <p className="font-label text-xs font-semibold text-on-surface-variant">
                  Pending QC
                </p>
                <p className="font-headline text-2xl font-semibold text-primary tabular-nums mt-1">
                  {mfgOrders.filter((order) => order.stageIndex === 4).length}
                </p>
                <p className="font-label text-xs font-semibold text-secondary mt-1">
                  3-point check
                </p>
              </article>
              <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4 shadow-sm">
                <p className="font-label text-xs font-semibold text-on-surface-variant">
                  Ready Dispatch
                </p>
                <p className="font-headline text-2xl font-semibold text-primary tabular-nums mt-1">
                  {
                    mfgOrders.filter(
                      (order) => order.stageIndex >= 5 && order.stageIndex < 7
                    ).length
                  }
                </p>
                <p className="font-label text-xs font-semibold text-on-surface-variant mt-1">
                  Packed &amp; sealed
                </p>
              </article>
              <article className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4 shadow-sm">
                <p className="font-label text-xs font-semibold text-on-surface-variant">
                  Completed
                </p>
                <p className="font-headline text-2xl font-semibold text-primary tabular-nums mt-1">
                  {mfgOrders.filter((order) => order.stageIndex >= 7).length}
                </p>
                <p className="font-label text-xs font-semibold text-primary mt-1">
                  Delivered orders
                </p>
              </article>
            </div>
          </section>

          {/* Recent Studio Orders */}
          <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm overflow-x-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-headline text-xl font-semibold text-secondary">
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
                className="font-label text-xs font-semibold text-primary hover:text-secondary underline cursor-pointer"
              >
                Manage Orders →
              </button>
            </div>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-outline-variant font-label text-xs text-secondary">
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
                    className="hover:bg-primary-container/35 transition-colors cursor-pointer"
                  >
                    <td className="py-3 pr-3 font-mono text-xs text-primary font-semibold">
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
                      <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
                        {ord.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {mfgOrders.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-6 text-center text-xs text-on-surface-variant"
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
        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <PackageCheck
                className="w-5 h-5 text-primary"
                aria-hidden="true"
              />
              <div>
                <h1 className="font-headline text-2xl font-semibold text-primary">
                  Orders &amp; Production
                </h1>
                <p className="text-xs text-on-surface-variant">
                  Click any order card to view full details, uploaded photos, and
                  production timeline. Use Download All on any order card to fetch
                  that order&apos;s ZIP archive.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-primary-container px-3 py-1 font-label text-xs font-semibold text-primary">
              {mfgOrders.length} {mfgOrders.length === 1 ? "Order" : "Orders"}
            </span>
          </div>

          <div className="flex flex-col gap-3.5">
            {mfgOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-outline-variant p-10 text-center">
                <PackageCheck
                  className="mx-auto h-8 w-8 text-primary"
                  aria-hidden="true"
                />
                <h2 className="mt-3 font-headline text-xl font-semibold text-primary">
                  No orders in queue
                </h2>
                <p className="mt-1 text-sm text-on-surface-variant">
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
                    className="group p-4 sm:p-5 rounded-xl border border-outline-variant bg-surface hover:border-tertiary hover:shadow-md transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary bg-primary-container px-2.5 py-0.5 rounded-full">
                          #{ord.orderNumber}
                        </span>
                        <span className="px-3 py-0.5 rounded-full bg-primary text-on-primary font-label text-xs font-semibold">
                          {ord.status}
                        </span>
                        {ord.referralCode && (
                          <span className="text-xs font-semibold text-secondary">
                            Referral: {ord.referralCode}
                          </span>
                        )}
                      </div>

                      <h2 className="font-headline text-lg font-semibold text-primary group-hover:text-secondary transition-colors">
                        {ord.items.map((item) => item.name).join(", ")}
                      </h2>

                      <p className="text-xs text-on-surface-variant">
                        Customer:{" "}
                        <strong className="text-primary">
                          {ord.customerName}
                        </strong>{" "}
                        · {ord.customerEmail} · Qty: {totalQty} ·{" "}
                        <strong className="text-primary">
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
                          className="inline-flex items-center gap-1.5 rounded-full bg-gold-shimmer px-4 py-2 font-label text-xs font-semibold text-on-tertiary shadow-sm hover:opacity-95 transition-opacity disabled:opacity-60 cursor-pointer"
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
                            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 font-label text-xs font-semibold text-on-surface-variant opacity-60 cursor-not-allowed"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Download All</span>
                          </button>
                          <span className="text-[11px] font-medium text-on-surface-variant">
                            No uploaded photos
                          </span>
                        </div>
                      )}

                      <span className="inline-flex items-center gap-1 font-label text-xs font-semibold text-primary group-hover:text-secondary">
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

      {activeTab === "ambassadors" && <ManufacturerAmbassadorApplications />}
      {activeTab === "payouts" && (
        <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm space-y-4">
          <div><h1 className="font-headline text-2xl font-semibold text-primary">Ambassador Payouts</h1><p className="mt-1 text-sm text-on-surface-variant">Review requests and record the bank or UPI reference after transferring funds.</p></div>
          {payouts.length === 0 ? <p className="rounded-lg border border-dashed border-outline-variant p-8 text-center text-sm text-on-surface-variant">No Ambassador payout requests yet.</p> : payouts.map(payout => (
            <article key={payout.id} className="rounded-xl border border-outline-variant p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><p className="font-semibold text-primary">{payout.ambassadorName} · {payout.referralCode}</p><p className="text-xs text-on-surface-variant">{payout.id} · {new Date(payout.requestedAt).toLocaleString("en-IN")}</p><p className="mt-1 text-lg font-semibold text-primary">{formatINR(payout.amount)}</p><p className="text-xs text-on-surface-variant">Status: {payout.status}{payout.transactionReference ? " · Ref: " + payout.transactionReference : ""}</p></div>
              {payout.status === "Requested" && <div className="flex flex-col gap-2 sm:min-w-64"><input value={payoutReferences[payout.id] || ""} onChange={event => setPayoutReferences(current => ({ ...current, [payout.id]: event.target.value }))} placeholder="Bank / UPI transaction reference" className="rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm" /><button type="button" onClick={() => { const result = markAmbassadorPayoutPaid(payout.id, payoutReferences[payout.id] || ""); setStatusNote(result.ok ? "Payout marked as paid and synced to the Ambassador Portal." : result.error || "Payout could not be updated."); }} className="rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary">Mark as Paid</button></div>}
            </article>
          ))}
        </section>
      )}
      {activeTab === "support" && <ManufacturerSupportTickets />}

      {activeTab === "profile" && (
        <section className="max-w-2xl">
          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm">
            <h1 className="font-headline text-2xl font-semibold text-primary mb-2">
              Manufacturer Profile
            </h1>
            <p className="text-sm leading-relaxed text-on-surface-variant">
              Official organization and staff details have not been
              configured yet. Add verified organization information when the
              Manufacturer profile workflow is finalized.
            </p>
            <dl className="mt-5 flex flex-col gap-3 text-sm">
              <div className="flex justify-between gap-4 border-b border-outline-variant pb-2">
                <dt className="text-on-surface-variant">Organization</dt>
                <dd className="font-semibold text-primary">
                  Mindful Photography Bindery &amp; Print Lab
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-outline-variant pb-2">
                <dt className="text-on-surface-variant">Authorized contact</dt>
                <dd className="font-semibold text-primary">
                  Studio Operations Team
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">Facility location</dt>
                <dd className="font-semibold text-primary">
                  Bengaluru, Karnataka
                </dd>
              </div>
            </dl>
          </div>
        </section>
      )}
    </ManufacturerShell>
  );
}
