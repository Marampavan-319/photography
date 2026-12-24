"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ManufacturerSupportTickets } from "@/components/ManufacturerSupportTickets";
import { useRouter } from "next/navigation";
import { formatINR } from "@/data/catalogue";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  PackageCheck,
  Search,
} from "lucide-react";
import {
  type ManufacturerAccount,
  type ManufacturerOrder,
} from "@/lib/portal-data";
import {
  fetchManufacturerDashboardWithApi,
  fetchManufacturerProfileWithApi,
  ManufacturerAuthError,
  type ServerManufacturerDashboard,
} from "@/lib/manufacturerAuth";
import {
  backendOrders,
  ExpressApiError,
  refreshBackendOrders,
} from "@/lib/backend-v2";
import {
  countOrderUploadedPhotos,
  downloadOrderPhotosZip,
  extractOrderDriveLinks,
  openOrderDriveLinks,
} from "@/lib/orderPhotoZip";
import {
  MANUFACTURER_ACTIVE_TAB_KEY,
  ManufacturerShell,
  type MfgTab,
} from "@/components/ManufacturerShell";

function OrderStatusBadge({
  status,
  stageIndex,
}: {
  status: string;
  stageIndex: number;
}) {
  if (stageIndex >= 8 || status === "Delivered") {
    return (
      <span className="inline-flex items-center rounded-full bg-[#E6F7EE] px-2.5 py-0.5 text-xs font-semibold text-[#1E9E63]">
        {status}
      </span>
    );
  }
  if (stageIndex >= 2) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-0.5 text-xs font-semibold text-[#4F46E5]">
        <span
          className="h-1.5 w-1.5 rounded-full bg-[#4F46E5]"
          aria-hidden="true"
        />
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-0.5 text-xs font-semibold text-[#6B7280]">
      {status}
    </span>
  );
}

export default function ManufacturerPortalPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<MfgTab>("dashboard");
  const [mfgOrders, setMfgOrders] = useState<ManufacturerOrder[]>([]);
  const [manufacturerProfile, setManufacturerProfile] =
    useState<ManufacturerAccount | null>(null);
  const [dashboardStats, setDashboardStats] =
    useState<ServerManufacturerDashboard | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(
    null
  );
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);

  function refreshPortalData() {
    setMfgOrders(backendOrders() as ManufacturerOrder[]);
  }

  useEffect(() => {
    let mounted = true;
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

      void Promise.allSettled([
        fetchManufacturerDashboardWithApi(),
        fetchManufacturerProfileWithApi(),
        refreshBackendOrders(),
      ]).then(([dashRes, profileRes, ordersRes]) => {
        if (!mounted) return;
        if (
          (dashRes.status === "rejected" &&
            dashRes.reason instanceof ManufacturerAuthError &&
            dashRes.reason.status === 401) ||
          (profileRes.status === "rejected" &&
            profileRes.reason instanceof ManufacturerAuthError &&
            profileRes.reason.status === 401) ||
          (ordersRes.status === "rejected" &&
            ordersRes.reason instanceof ExpressApiError &&
            ordersRes.reason.status === 401)
        ) {
          router.replace("/manufacturer/login");
          return;
        }
        if (ordersRes.status === "fulfilled") {
          setMfgOrders(ordersRes.value as ManufacturerOrder[]);
        } else {
          setMfgOrders([]);
          setStatusNote(
            ordersRes.reason instanceof Error && ordersRes.reason.message.trim().length > 0
              ? ordersRes.reason.message
              : "Unable to load assigned orders from the server."
          );
        }
        if (dashRes.status === "fulfilled") {
          setDashboardStats(dashRes.value);
        }
        if (profileRes.status === "fulfilled") {
          const p = profileRes.value;
          setManufacturerProfile({
            id: p.userId,
            name: p.name,
            email: p.email ?? "",
            phone: p.phone ?? "",
            password: "",
            active: p.active,
            createdAt: "",
          });
        } else if (profileRes.reason instanceof ManufacturerAuthError) {
          setManufacturerProfile(null);
          setStatusNote(profileRes.reason.message);
        } else if (dashRes.status === "rejected" && dashRes.reason instanceof ManufacturerAuthError) {
          setStatusNote(dashRes.reason.message);
        }
      });
    }, 0);
    window.addEventListener("mp-portal-data-updated", onRefresh);
    window.addEventListener("storage", onRefresh);
    return () => {
      mounted = false;
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", onRefresh);
      window.removeEventListener("storage", onRefresh);
    };
  }, [router]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return mfgOrders;
    return mfgOrders.filter((ord) => {
      const productsText = ord.items.map((i) => i.name).join(" ");
      return `${ord.orderNumber} ${ord.customerName} ${ord.customerEmail} ${productsText} ${ord.status}`
        .toLowerCase()
        .includes(q);
    });
  }, [mfgOrders, orderSearch]);

  function toggleSelectOrder(orderId: string) {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId]
    );
  }

  function toggleSelectAllOrders() {
    if (
      filteredOrders.length > 0 &&
      filteredOrders.every((ord) => selectedOrderIds.includes(ord.id))
    ) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(filteredOrders.map((ord) => ord.id));
    }
  }

  async function handleDownloadAll(
    event: React.MouseEvent,
    order: ManufacturerOrder
  ) {
    event.stopPropagation();
    event.preventDefault();
    if (downloadingOrderId) return;

    const uploadedCount = countOrderUploadedPhotos(order);
    const driveLinks = extractOrderDriveLinks(order);

    if (driveLinks.length > 0 && uploadedCount === 0) {
      const { openedCount } = openOrderDriveLinks(driveLinks);
      setStatusNote(
        `Opened submitted Google Drive link${
          openedCount > 1 ? "s" : ""
        } in a new tab for Order #${order.orderNumber}.`
      );
      return;
    }

    if (driveLinks.length > 0) {
      openOrderDriveLinks(driveLinks);
    }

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
      driveLinks.length > 0
        ? `Opened ${driveLinks.length} Google Drive link${
            driveLinks.length === 1 ? "" : "s"
          } and downloaded ${result.fileCount} uploaded photo${
            result.fileCount === 1 ? "" : "s"
          } for Order #${order.orderNumber} (${result.zipName}).`
        : `Downloaded ${result.fileCount} customer photo${
            result.fileCount === 1 ? "" : "s"
          } for Order #${order.orderNumber} (${result.zipName}).`
    );
  }

  function openOrderDetails(order: ManufacturerOrder) {
    router.push(`/manufacturer/orders/${encodeURIComponent(order.id)}`);
  }

  const allSelected =
    filteredOrders.length > 0 &&
    filteredOrders.every((ord) => selectedOrderIds.includes(ord.id));

  return (
    <ManufacturerShell
      activeTab={activeTab}
      onSelectTab={(tab) => setActiveTab(tab)}
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      {statusNote && (
        <div className="flex items-center justify-between rounded-xl border border-[#1E9E63]/30 bg-[#E6F7EE] p-3.5 text-xs font-semibold text-[#1E9E63]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {statusNote}
          </span>
          <button
            type="button"
            onClick={() => setStatusNote(null)}
            className="ml-4 shrink-0 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === "dashboard" && (
        <>
          {/* 7 Summary KPI Cards */}
          <section aria-label="Order summary metrics">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
              <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                <p className="font-sans text-xs font-semibold text-[#6B7280]">
                  Total Orders
                </p>
                <p className="mt-1.5 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {dashboardStats ? dashboardStats.assignedOrders.total : mfgOrders.length}
                </p>
                <p className="mt-1 font-sans text-xs text-[#6B7280]">
                  Across customer accounts
                </p>
              </article>

              <article className="rounded-xl border border-[#FF5C35]/35 bg-[#FFF4F0] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-sans text-xs font-semibold text-[#111827]">
                    New Orders
                  </p>
                  <span
                    className="h-2 w-2 rounded-full bg-[#FF5C35]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {dashboardStats
                    ? (dashboardStats.assignedOrders.byStage[0] ?? 0) +
                      (dashboardStats.assignedOrders.byStage[1] ?? 0)
                    : mfgOrders.filter((order) => order.stageIndex <= 1).length}
                </p>
                <p className="mt-1 font-sans text-xs text-[#6B7280]">
                  Awaiting acceptance
                </p>
              </article>

              <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-sans text-xs font-semibold text-[#6B7280]">
                    Processing
                  </p>
                  <span
                    className="h-2 w-2 rounded-full bg-[#4F46E5]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {dashboardStats
                    ? (dashboardStats.assignedOrders.byStage[2] ?? 0) +
                      (dashboardStats.assignedOrders.byStage[3] ?? 0)
                    : mfgOrders.filter(
                        (order) => order.stageIndex >= 2 && order.stageIndex <= 3
                      ).length}
                </p>
                <p className="mt-1 font-sans text-xs text-[#6B7280]">
                  In bindery &amp; print
                </p>
              </article>

              <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                <p className="font-sans text-xs font-semibold text-[#6B7280]">
                  Pending QC
                </p>
                <p className="mt-1.5 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {mfgOrders.filter((order) => order.stageIndex === 4).length}
                </p>
                <p className="mt-1 font-sans text-xs text-[#6B7280]">
                  3-point check
                </p>
              </article>

              <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                <p className="font-sans text-xs font-semibold text-[#6B7280]">
                  Ready Dispatch
                </p>
                <p className="mt-1.5 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {
                    mfgOrders.filter(
                      (order) => order.stageIndex >= 5 && order.stageIndex < 7
                    ).length
                  }
                </p>
                <p className="mt-1 font-sans text-xs text-[#6B7280]">
                  Packed &amp; sealed
                </p>
              </article>

              <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                <p className="font-sans text-xs font-semibold text-[#6B7280]">
                  In Delivery
                </p>
                <p className="mt-1.5 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {mfgOrders.filter((order) => order.stageIndex === 7).length}
                </p>
                <p className="mt-1 font-sans text-xs text-[#6B7280]">
                  With delivery partner
                </p>
              </article>

              <article className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-sans text-xs font-semibold text-[#6B7280]">
                    Completed
                  </p>
                  <span
                    className="h-2 w-2 rounded-full bg-[#1E9E63]"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1.5 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {mfgOrders.filter((order) => order.stageIndex >= 8).length}
                </p>
                <p className="mt-1 font-sans text-xs font-medium text-[#1E9E63]">
                  Delivered orders
                </p>
              </article>
            </div>
          </section>

          {/* Recent Studio Orders */}
          <section className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
              <h2 className="font-sans text-lg font-semibold text-[#111827]">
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
                className="rounded-lg bg-[#FF5C35] px-4 py-2 font-sans text-xs font-semibold text-[#FFFFFF] transition-opacity hover:opacity-90 cursor-pointer"
              >
                Manage Orders →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F8F9FA]">
                  <tr className="font-sans text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="px-6 py-3">Order ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-6 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] bg-[#FFFFFF]">
                  {mfgOrders.map((ord) => (
                    <tr
                      key={ord.id}
                      onClick={() => openOrderDetails(ord)}
                      className="transition-colors hover:bg-[#FFF4F0] cursor-pointer"
                    >
                      <td className="px-6 py-3.5 font-mono text-xs font-semibold text-[#111827]">
                        #{ord.orderNumber}
                      </td>
                      <td className="px-4 py-3.5 text-[#111827]">
                        {ord.customerName}
                      </td>
                      <td className="px-4 py-3.5 text-[#6B7280]">
                        {ord.items.map((item) => item.name).join(", ")}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#111827] tabular-nums">
                        {formatINR(ord.total)}
                      </td>
                      <td className="px-6 py-3.5">
                        <OrderStatusBadge
                          status={ord.status}
                          stageIndex={ord.stageIndex}
                        />
                      </td>
                    </tr>
                  ))}
                  {mfgOrders.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-6 py-8 text-center text-xs text-[#6B7280]"
                      >
                        No customer orders have been placed yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {activeTab === "orders" && (
        <section className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] px-6 py-5">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#FFF4F0] text-[#FF5C35]">
                <PackageCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="font-sans text-xl font-semibold text-[#111827]">
                  Orders &amp; Production
                </h1>
                <p className="text-xs text-[#6B7280]">
                  Click any order row to view details and stage progress. Use
                  Download All to save uploaded photos or open Google Drive
                  links.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search orders..."
                  aria-label="Search orders and production"
                  className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2 pl-9 pr-3 text-xs text-[#111827] placeholder:text-[#6B7280] outline-none focus:border-[#FF5C35] focus:bg-[#FFFFFF] sm:w-56"
                />
              </label>
              <span className="rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-1.5 font-sans text-xs font-semibold text-[#111827]">
                {filteredOrders.length}{" "}
                {filteredOrders.length === 1 ? "Order" : "Orders"}
              </span>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-10 text-center">
              <PackageCheck
                className="mx-auto h-8 w-8 text-[#6B7280]"
                aria-hidden="true"
              />
              <h2 className="mt-3 font-sans text-lg font-semibold text-[#111827]">
                No orders in queue
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                {orderSearch.trim()
                  ? "No orders match your current search."
                  : "Customer orders will appear here automatically once placed."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead className="border-b border-[#E5E7EB] bg-[#F8F9FA]">
                  <tr className="divide-x divide-[#E5E7EB] text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="w-11 px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAllOrders}
                        aria-label="Select all orders"
                        className="h-4 w-4 rounded border-[#E5E7EB] accent-[#FF5C35] cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Products</th>
                    <th className="px-4 py-3">Qty / Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] bg-[#FFFFFF]">
                  {filteredOrders.map((ord) => {
                    const totalQty = ord.items.reduce(
                      (sum, item) => sum + item.qty,
                      0
                    );
                    const uploadedCount = countOrderUploadedPhotos(ord);
                    const driveLinks = extractOrderDriveLinks(ord);
                    const hasSubmission =
                      uploadedCount > 0 || driveLinks.length > 0;
                    const isDownloading = downloadingOrderId === ord.id;
                    const isSelected = selectedOrderIds.includes(ord.id);

                    return (
                      <tr
                        key={ord.id}
                        onClick={() => openOrderDetails(ord)}
                        className={`divide-x divide-[#E5E7EB] transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#FFF4F0]"
                            : "bg-[#FFFFFF] hover:bg-[#FFF4F0]/60"
                        }`}
                      >
                        <td
                          className="px-4 py-3.5 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectOrder(ord.id)}
                            aria-label={`Select order #${ord.orderNumber}`}
                            className="h-4 w-4 rounded border-[#E5E7EB] accent-[#FF5C35] cursor-pointer"
                          />
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <span className="font-mono text-xs font-semibold text-[#111827]">
                            #{ord.orderNumber}
                          </span>
                          {ord.referralCode && (
                            <p className="mt-0.5 text-[11px] font-medium text-[#4F46E5]">
                              Ref: {ord.referralCode}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <p className="font-medium text-[#111827]">
                            {ord.customerName}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            {ord.customerEmail}
                          </p>
                        </td>

                        <td className="max-w-[240px] px-4 py-3.5 align-middle">
                          <p className="line-clamp-2 font-medium text-[#111827]">
                            {ord.items.map((item) => item.name).join(", ")}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <p className="font-semibold text-[#111827] tabular-nums">
                            {formatINR(ord.total)}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            Qty: {totalQty}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-middle">
                          <OrderStatusBadge
                            status={ord.status}
                            stageIndex={ord.stageIndex}
                          />
                        </td>

                        <td
                          className="px-4 py-3.5 align-middle text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {hasSubmission ? (
                              <button
                                type="button"
                                onClick={(e) => handleDownloadAll(e, ord)}
                                disabled={Boolean(downloadingOrderId)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF5C35] px-3.5 py-2 font-sans text-xs font-semibold text-[#FFFFFF] transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                              >
                                <Download
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>
                                  {isDownloading
                                    ? `Preparing ZIP (${downloadProgress}%)`
                                    : uploadedCount > 0 &&
                                      driveLinks.length === 0
                                    ? `Download All (${uploadedCount})`
                                    : "Download All"}
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled
                                title="No customer uploaded images or Google Drive links for this order"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2 font-sans text-xs font-semibold text-[#6B7280] opacity-60 cursor-not-allowed"
                              >
                                <Download
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Download All</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openOrderDetails(ord)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 font-sans text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA] cursor-pointer"
                            >
                              <span>View Order</span>
                              <ArrowRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === "support" && <ManufacturerSupportTickets />}

      {activeTab === "profile" && (
        <section className="max-w-2xl">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
            <h1 className="mb-2 font-sans text-2xl font-semibold text-[#111827]">
              Manufacturer Profile
            </h1>
            <p className="text-sm leading-relaxed text-[#6B7280]">
              These details come from the account created and maintained by the
              Administrator. Contact Admin if your business information needs to
              be changed.
            </p>
            <dl className="mt-5 flex flex-col gap-3 text-sm">
              <div className="flex justify-between gap-4 border-b border-[#E5E7EB] pb-2.5">
                <dt className="text-[#6B7280]">Manufacturer ID</dt>
                <dd className="font-semibold text-[#111827]">
                  {manufacturerProfile?.id || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E5E7EB] pb-2.5">
                <dt className="text-[#6B7280]">Organization</dt>
                <dd className="font-semibold text-[#111827]">
                  {manufacturerProfile?.name || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E5E7EB] pb-2.5">
                <dt className="text-[#6B7280]">Authorized email</dt>
                <dd className="font-semibold text-[#111827]">
                  {manufacturerProfile?.email || "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#6B7280]">Phone number</dt>
                <dd className="font-semibold text-[#111827]">
                  {manufacturerProfile?.phone || "Not provided"}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      )}
    </ManufacturerShell>
  );
}
