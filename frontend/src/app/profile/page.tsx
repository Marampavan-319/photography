"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Award,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  ExternalLink,
  Headphones,
  LogOut,
  MapPin,
  Package,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { ORDER_STAGES, formatINR } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  fetchCustomerPhotoSignedUrls,
  type SignedPhotoUrlEntry,
} from "@/lib/photoUpload";
import type { SavedAddress } from "@/types/store";

type ProfileTab = "orders" | "details" | "addresses" | "ambassador";

function ProfileContent() {
  const searchParams = useSearchParams();
  const rawTab = (searchParams.get("tab") as ProfileTab) || "orders";
  const initialTab: ProfileTab = [
    "orders",
    "details",
    "addresses",
    "ambassador",
  ].includes(rawTab)
    ? rawTab
    : "orders";
  const { hydrated, profile } = useStore();

  return (
    <ProfileInner
      key={`${initialTab}-${hydrated ? profile.id : "ssr"}`}
      initialTab={initialTab}
    />
  );
}

function ProfileInner({ initialTab }: { initialTab: ProfileTab }) {
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);

  const {
    hydrated,
    isLoggedIn,
    profile,
    orders,
    ordersStatus,
    ordersError,
    refreshOrders,
    addresses,
    customerNotifications,
    updateProfile,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    getCustomerApplicationStatus,
    markNotificationsReadForEmail,
    logout,
  } = useStore();

  // Personal Details state
  const [profName, setProfName] = useState(profile.name);
  const [profEmail, setProfEmail] = useState(profile.email);
  const [profPhone, setProfPhone] = useState(profile.phone);
  const [profCity, setProfCity] = useState(profile.city);
  const [profSaved, setProfSaved] = useState(false);
  const [profSaving, setProfSaving] = useState(false);
  const [profError, setProfError] = useState("");

  // Expanded order details
  const [expandedOrderId, setExpandedOrderId] = useState<string>(
    orders[0]?.id || ""
  );

  // Address Form state (Add or Edit)
  const [addrFormOpen, setAddrFormOpen] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
  const [addrLabel, setAddrLabel] = useState("");
  const [addrRecipient, setAddrRecipient] = useState(profile.name);
  const [addrStreet, setAddrStreet] = useState("");
  const [addrCity, setAddrCity] = useState("Bengaluru");
  const [addrState, setAddrState] = useState("Karnataka");
  const [addrPin, setAddrPin] = useState("");
  const [addrPhone, setAddrPhone] = useState(profile.phone);
  const [addrDefault, setAddrDefault] = useState(false);
  const [addrError, setAddrError] = useState("");

  const [pendingDeleteAddrId, setPendingDeleteAddrId] = useState<string | null>(
    null
  );
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [signedPhotoMap, setSignedPhotoMap] = useState<
    Record<string, SignedPhotoUrlEntry>
  >({});
  const [brokenSignedPaths, setBrokenSignedPaths] = useState<
    Record<string, boolean>
  >({});
  const [retriedSignedPaths, setRetriedSignedPaths] = useState<
    Record<string, boolean>
  >({});

  const orderPhotoPaths = useMemo(() => {
    const paths = new Set<string>();
    for (const order of orders) {
      for (const item of order.items) {
        const p = item.photoPath || item.uploadedPhoto?.storagePath;
        if (p) paths.add(p);
      }
    }
    return [...paths];
  }, [orders]);

  useEffect(() => {
    if (!isLoggedIn || orderPhotoPaths.length === 0) return;
    let cancelled = false;
    void fetchCustomerPhotoSignedUrls(orderPhotoPaths).then((entries) => {
      if (!cancelled) {
        setSignedPhotoMap(entries);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, orderPhotoPaths]);

  const appSummary = hydrated
    ? getCustomerApplicationStatus(profile.email)
    : { status: "Not Applied" as const, latest: undefined, history: [] };
  const myNotifications = hydrated
    ? customerNotifications.filter(
        (n) => n.recipientEmail.toLowerCase() === profile.email.toLowerCase()
      )
    : [];
  const unreadNotifications = myNotifications.filter((n) => !n.read);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (profSaving) return;
    setProfError("");
    setProfSaved(false);
    const trimmedName = profName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 150) {
      setProfError("Full name must be between 2 and 150 characters.");
      return;
    }
    const trimmedPhone = profPhone.trim();
    if (
      trimmedPhone.length > 0 &&
      (trimmedPhone.length < 7 ||
        trimmedPhone.length > 35 ||
        !/^[+\d\s().-]+$/.test(trimmedPhone))
    ) {
      setProfError(
        "Phone number must be 7–35 characters and contain only digits, spaces, +, -, (, ), or ."
      );
      return;
    }
    const trimmedCity = profCity.trim();
    if (trimmedCity.length > 100) {
      setProfError("City must not exceed 100 characters.");
      return;
    }

    setProfSaving(true);
    try {
      const res = await updateProfile({
        name: trimmedName,
        phone: trimmedPhone,
        city: trimmedCity,
      });
      if (!res.ok) {
        setProfError(res.error || "Unable to save profile update.");
        return;
      }
      setProfSaved(true);
    } finally {
      setProfSaving(false);
    }
  }

  function openNewAddressForm() {
    setEditingAddrId(null);
    setAddrLabel("");
    setAddrRecipient(profile.name);
    setAddrStreet("");
    setAddrCity("Bengaluru");
    setAddrState("Karnataka");
    setAddrPin("");
    setAddrPhone(profile.phone);
    setAddrDefault(addresses.length === 0);
    setAddrError("");
    setAddrFormOpen(true);
  }

  function openEditAddressForm(addr: SavedAddress) {
    setEditingAddrId(addr.id);
    setAddrLabel(addr.label);
    setAddrRecipient(addr.recipientName);
    setAddrStreet(addr.street);
    setAddrCity(addr.city);
    setAddrState(addr.state);
    setAddrPin(addr.pincode);
    setAddrPhone(addr.phone);
    setAddrDefault(addr.isDefault);
    setAddrError("");
    setAddrFormOpen(true);
  }

  function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    setAddrError("");
    if (
      !addrLabel.trim() ||
      !addrStreet.trim() ||
      !addrCity.trim() ||
      !addrPin.trim()
    ) {
      setAddrError("Please complete all required address fields.");
      return;
    }

    const payload = {
      label: addrLabel.trim(),
      recipientName: addrRecipient.trim() || profile.name,
      street: addrStreet.trim(),
      city: addrCity.trim(),
      state: addrState.trim() || "Karnataka",
      pincode: addrPin.trim(),
      phone: addrPhone.trim() || profile.phone,
      isDefault: addrDefault,
    };

    if (editingAddrId) {
      updateAddress(editingAddrId, payload);
    } else {
      addAddress(payload);
    }
    setAddrFormOpen(false);
    setEditingAddrId(null);
  }

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-12">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
            Customer Account
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
            {hydrated && isLoggedIn ? `Welcome back, ${profile.name}` : "Welcome, Guest"}
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            {hydrated && isLoggedIn
              ? `Signed in as ${profile.email}`
              : "Guest mode · Sign in to access your personal details, saved addresses and order history."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/support"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container"
          >
            <Headphones className="w-4 h-4" aria-hidden="true" />
            <span>Reviews &amp; Support</span>
          </Link>
          {hydrated && isLoggedIn ? (
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-outline-variant text-error font-label text-xs font-semibold hover:bg-error-container/40 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          ) : (
            <Link
              href="/customer/auth"
              className="px-5 py-2.5 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary"
            >
              Sign In / Switch User
            </Link>
          )}
        </div>
      </div>

      {/* Unread Notification Banner */}
      {hydrated && isLoggedIn && unreadNotifications.length > 0 && (
        <div className="mb-6 rounded-2xl border border-secondary/30 bg-primary-container/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-label text-xs font-bold text-primary uppercase tracking-wider">
                {unreadNotifications[0].title}
              </p>
              <p className="text-sm text-on-surface mt-0.5">
                {unreadNotifications[0].message}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("ambassador")}
              className="px-4 py-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer"
            >
              View Status
            </button>
            <button
              type="button"
              onClick={() => markNotificationsReadForEmail(profile.email)}
              className="px-3 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Horizontal Sub-Navigation Tabs (NO Vertical Sidebar) */}
      <div
        role="tablist"
        aria-label="Profile sections"
        className="flex flex-wrap gap-2 border-b border-outline-variant pb-4 mb-8"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "orders"}
          onClick={() => setActiveTab("orders")}
          className={`px-5 py-2.5 rounded-full font-label text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "orders"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant text-primary hover:bg-primary-container"
          }`}
        >
          Order History &amp; Tracking ({hydrated ? orders.length : 0})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "details"}
          onClick={() => setActiveTab("details")}
          className={`px-5 py-2.5 rounded-full font-label text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "details"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant text-primary hover:bg-primary-container"
          }`}
        >
          Personal Details
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "addresses"}
          onClick={() => setActiveTab("addresses")}
          className={`px-5 py-2.5 rounded-full font-label text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "addresses"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant text-primary hover:bg-primary-container"
          }`}
        >
          Saved Addresses ({hydrated ? addresses.length : 0})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "ambassador"}
          onClick={() => setActiveTab("ambassador")}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-label text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === "ambassador"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant text-primary hover:bg-primary-container"
          }`}
        >
          <span>Ambassador Application</span>
          {hydrated && appSummary.status !== "Not Applied" && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === "ambassador"
                  ? "bg-white/20 text-white"
                  : appSummary.status === "Approved"
                  ? "bg-emerald-100 text-emerald-800"
                  : appSummary.status === "Pending"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-error-container text-error"
              }`}
            >
              {appSummary.status}
            </span>
          )}
        </button>
      </div>

      {/* Panel 1: Order History & 8-Stage Horizontal Tracking */}
      {activeTab === "orders" && (
        <section id="orders" className="flex flex-col gap-6">
          {isLoggedIn && ordersStatus === "error" && orders.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-error"
            >
              <span>{ordersError || "Unable to refresh your order history."}</span>
              <button
                type="button"
                onClick={() => void refreshOrders()}
                className="px-3 py-1.5 rounded-full border border-error/40 font-label font-semibold hover:bg-error hover:text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}
          {!hydrated || (isLoggedIn && ordersStatus === "loading" && orders.length === 0) ? (
            <p className="text-sm text-on-surface-variant">
              Loading your orders...
            </p>
          ) : isLoggedIn && ordersStatus === "error" && orders.length === 0 ? (
            <div
              role="alert"
              className="bg-surface-container-lowest rounded-xl border border-error/30 p-10 text-center flex flex-col items-center gap-3"
            >
              <XCircle className="w-10 h-10 text-error" aria-hidden="true" />
              <h2 className="font-headline text-2xl font-semibold text-primary">
                Unable to Load Orders
              </h2>
              <p className="text-sm text-on-surface-variant max-w-md">
                {ordersError || "Unable to load your order history right now."}
              </p>
              <button
                type="button"
                onClick={() => void refreshOrders()}
                className="mt-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-10 text-center flex flex-col items-center gap-3">
              <Package className="w-10 h-10 text-primary" aria-hidden="true" />
              <h2 className="font-headline text-2xl font-semibold text-primary">
                No Orders Yet
              </h2>
              <p className="text-sm text-on-surface-variant max-w-md">
                Once you place an order, you can track all 8 studio milestones
                here.
              </p>
              <Link
                href="/products"
                className="mt-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold"
              >
                Explore Studio Catalogue
              </Link>
            </div>
          ) : (
            orders.map((order) => {
              const isExpanded = expandedOrderId === order.id;
              return (
                <article
                  key={order.id}
                  className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-outline-variant">
                    <div>
                      <span className="font-mono text-xs font-medium text-primary bg-primary-container px-3 py-1 rounded-full">
                        ORDER #{order.orderNumber}
                      </span>
                      <p className="text-xs text-on-surface-variant mt-2">
                        Placed on {order.date} · Purchase Amount:{" "}
                        <strong className="text-primary tabular-nums">
                          {formatINR(order.total)}
                        </strong>{" "}
                        · Total Items:{" "}
                        {order.items.reduce((s, i) => s + i.qty, 0)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3.5 py-1.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-xs font-semibold">
                        Status: {order.status}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOrderId(isExpanded ? "" : order.id)
                        }
                        className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                      >
                        <span>
                          {isExpanded ? "Hide Details" : "Order Details & Track"}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 8-Stage Horizontal Order Tracking Progress */}
                  <div className="py-5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                      <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
                        9-Stage Studio Production &amp; Delivery Tracking
                      </p>
                      <span className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        Status updates are managed by the Manufacturer
                      </span>
                    </div>

                    <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2">
                      {ORDER_STAGES.map((stageName, idx) => {
                        const completed = idx < order.stageIndex;
                        const active = idx === order.stageIndex;
                        return (
                          <li
                            key={stageName}
                            className={`p-2.5 rounded-lg border text-left transition-colors ${
                              active
                                ? "bg-primary text-on-primary border-primary shadow-sm"
                                : completed
                                ? "bg-primary-container/70 border-primary/40 text-primary"
                                : "bg-surface border-outline-variant text-on-surface-variant"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="font-mono text-[11px] font-semibold">
                                {idx + 1}.
                              </span>
                              {completed && (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-primary shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <p className="font-label text-[11px] font-semibold leading-snug">
                              {stageName}
                            </p>
                            <p
                              className={`text-[10px] mt-0.5 ${
                                active
                                  ? "text-on-primary/85"
                                  : "text-on-surface-variant"
                              }`}
                            >
                              {active
                                ? "In Progress"
                                : completed
                                ? "Completed"
                                : "Pending"}
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  {/* Ordered Products Summary */}
                  <div className="flex flex-col gap-3 pt-4 border-t border-outline-variant">
                    {order.items.map((item, idx) => (
                      <div
                        key={`${order.id}-${item.productId}-${idx}`}
                        className="flex flex-wrap items-center gap-4"
                      >
                        <img
                          src={item.img}
                          alt={item.name}
                          className="w-16 h-16 rounded-md object-cover border border-outline-variant shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <h3 className="font-headline text-base font-semibold text-primary">
                            {item.name}
                          </h3>
                          <p className="text-xs text-on-surface-variant">
                            Qty: {item.qty} · {item.meta}
                          </p>
                          {item.uploadedPhotos && item.uploadedPhotos.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {item.uploadedPhotos.map((grp) => (
                                <span
                                  key={grp.groupId}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary-container/50 border border-outline-variant text-[11px] font-label font-semibold text-primary"
                                >
                                  {grp.googleDriveLink ? (
                                    <a
                                      href={grp.googleDriveLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 hover:underline"
                                    >
                                      <span>{grp.groupLabel}: Drive Link</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    </a>
                                  ) : (
                                    <span>
                                      {grp.groupLabel}: {grp.photos.length}/{grp.requiredCount} Photos
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          ) : item.googleDriveLink ? (
                            <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary-container/50 border border-outline-variant max-w-full">
                              <a
                                href={item.googleDriveLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-primary hover:underline truncate max-w-64"
                              >
                                <span className="truncate">Drive Link: {item.googleDriveLink}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            </div>
                          ) : item.uploadedPhoto?.dataUrl ? (
                            <div className="mt-1.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-primary-container/50 border border-outline-variant">
                              <img
                                src={item.uploadedPhoto.dataUrl}
                                alt={`Customer photo: ${item.uploadedPhoto.fileName}`}
                                className="w-6 h-6 rounded object-cover border border-tertiary shrink-0"
                              />
                              <span className="text-[11px] font-label font-semibold text-primary">
                                Photo: {item.uploadedPhoto.fileName}
                              </span>
                            </div>
                          ) : (item.photoPath || item.uploadedPhoto?.storagePath) ? (
                            (() => {
                              const storagePath =
                                item.photoPath || item.uploadedPhoto?.storagePath || "";
                              const entry = signedPhotoMap[storagePath];
                              const isBroken = Boolean(brokenSignedPaths[storagePath]);
                              if (!entry) {
                                return (
                                  <div className="mt-1.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-primary-container/50 border border-outline-variant">
                                    <span className="text-[11px] font-label text-on-surface-variant">
                                      Loading photo...
                                    </span>
                                  </div>
                                );
                              }
                              if (entry.signedUrl && !isBroken) {
                                return (
                                  <div className="mt-1.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-primary-container/50 border border-outline-variant">
                                    <img
                                      src={entry.signedUrl}
                                      alt={`Customer order photo for ${item.name}`}
                                      onError={() => {
                                        if (!retriedSignedPaths[storagePath]) {
                                          setRetriedSignedPaths((prev) => ({
                                            ...prev,
                                            [storagePath]: true,
                                          }));
                                          void fetchCustomerPhotoSignedUrls([storagePath], {
                                            forceRefresh: true,
                                          }).then((refreshed) => {
                                            const nextEntry = refreshed[storagePath];
                                            if (nextEntry?.signedUrl) {
                                              setSignedPhotoMap((prev) => ({
                                                ...prev,
                                                [storagePath]: nextEntry,
                                              }));
                                            } else {
                                              setBrokenSignedPaths((prev) => ({
                                                ...prev,
                                                [storagePath]: true,
                                              }));
                                            }
                                          });
                                          return;
                                        }
                                        setBrokenSignedPaths((prev) => ({
                                          ...prev,
                                          [storagePath]: true,
                                        }));
                                      }}
                                      className="w-6 h-6 rounded object-cover border border-tertiary shrink-0"
                                    />
                                    <span className="text-[11px] font-label font-semibold text-primary">
                                      Uploaded Photo
                                    </span>
                                  </div>
                                );
                              }
                              return (
                                <div className="mt-1.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-surface-container-low border border-outline-variant">
                                  <span className="text-[11px] font-label text-on-surface-variant">
                                    Photo unavailable
                                  </span>
                                </div>
                              );
                            })()
                          ) : null}
                        </div>
                        <p className="font-title text-sm font-semibold text-primary tabular-nums">
                          {formatINR(item.price * item.qty)}
                        </p>
                        <Link
                          href={`/products/${item.productId}`}
                          className="px-4 py-2 rounded-full border border-outline-variant font-label text-xs font-semibold text-primary hover:bg-primary-container"
                        >
                          View Item
                        </Link>
                      </div>
                    ))}
                  </div>

                  {/* Expanded Order Details */}
                  {isExpanded && (
                    <div className="mt-5 pt-4 border-t border-outline-variant grid grid-cols-1 md:grid-cols-3 gap-4 text-xs bg-surface rounded-xl p-4">
                      <div>
                        <p className="font-label font-semibold text-primary mb-1">
                          Delivery Destination
                        </p>
                        <p className="text-on-surface-variant leading-relaxed">
                          {order.deliveryAddress}
                        </p>
                        {order.deliveryNotes && (
                          <p className="text-on-surface-variant mt-1">
                            Instructions: {order.deliveryNotes}
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="font-label font-semibold text-primary mb-1">
                          Payment &amp; Dispatch
                        </p>
                        <p className="text-on-surface-variant">
                          Method: {order.paymentMethod}
                        </p>
                        <p className="text-on-surface-variant mt-1">
                          Est. Dispatch: {order.estimatedDispatch}
                        </p>
                      </div>
                      <div>
                        <p className="font-label font-semibold text-primary mb-1">
                          Price Breakdown
                        </p>
                        <p className="text-on-surface-variant tabular-nums">
                          Subtotal: {formatINR(order.subtotal)} · GST:{" "}
                          {formatINR(order.gst)}
                        </p>
                        <p className="font-semibold text-primary mt-1 tabular-nums">
                          Total Paid: {formatINR(order.total)}
                        </p>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* Panel 2: Personal Details & Edit Profile */}
      {activeTab === "details" && (
        <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 md:p-8 shadow-sm max-w-3xl">
          <h2 className="font-headline text-2xl font-semibold text-primary mb-1">
            Personal Details
          </h2>
          <p className="text-sm text-on-surface-variant mb-6">
            Update your studio contact details saved in this browser.
          </p>

          {profError && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold"
            >
              {profError}
            </div>
          )}

          <form
            onSubmit={handleSaveProfile}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <label
                htmlFor="profName"
                className="block font-label text-xs font-semibold text-primary mb-1"
              >
                Full Name
              </label>
              <input
                id="profName"
                type="text"
                value={profName}
                onChange={(e) => {
                  setProfName(e.target.value);
                  setProfSaved(false);
                }}
                className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profEmail"
                className="block font-label text-xs font-semibold text-primary mb-1"
              >
                Email Address
              </label>
              <input
                id="profEmail"
                type="email"
                value={profEmail}
                onChange={(e) => {
                  setProfEmail(e.target.value);
                  setProfSaved(false);
                }}
                className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profPhone"
                className="block font-label text-xs font-semibold text-primary mb-1"
              >
                Phone Number
              </label>
              <input
                id="profPhone"
                type="tel"
                value={profPhone}
                onChange={(e) => {
                  setProfPhone(e.target.value);
                  setProfSaved(false);
                }}
                className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profCity"
                className="block font-label text-xs font-semibold text-primary mb-1"
              >
                Preferred City
              </label>
              <input
                id="profCity"
                type="text"
                value={profCity}
                onChange={(e) => {
                  setProfCity(e.target.value);
                  setProfSaved(false);
                }}
                className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>

            <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-2">
              <button
                type="submit"
                disabled={profSaving}
                className="px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer disabled:opacity-60"
              >
                {profSaving ? "Saving..." : "Save Changes"}
              </button>
              {profSaved && (
                <span className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-primary">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Profile saved to your account.</span>
                </span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Panel 3: Saved Addresses (Add, Edit, Delete, Set Default) */}
      {activeTab === "addresses" && (
        <section className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-2xl font-semibold text-primary">
                Saved Delivery Addresses
              </h2>
              <p className="text-sm text-on-surface-variant">
                Manage addresses for insured studio courier delivery.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewAddressForm}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-xs font-semibold shadow-sm hover:opacity-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Address</span>
            </button>
          </div>

          {addrFormOpen && (
            <form
              onSubmit={handleSaveAddress}
              className="bg-surface-container-lowest rounded-xl border-2 border-tertiary p-6 shadow-md grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <h3 className="sm:col-span-2 font-headline text-xl font-semibold text-primary">
                {editingAddrId ? "Edit Delivery Address" : "Add New Address"}
              </h3>
              {addrError && (
                <div
                  role="alert"
                  className="sm:col-span-2 p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold"
                >
                  {addrError}
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Address Label
                </span>
                <input
                  type="text"
                  required
                  placeholder="e.g., Home · Indiranagar"
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Recipient Name
                </span>
                <input
                  type="text"
                  required
                  value={addrRecipient}
                  onChange={(e) => setAddrRecipient(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Street Address
                </span>
                <input
                  type="text"
                  required
                  placeholder="House/Flat No., Street, Locality"
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  City
                </span>
                <input
                  type="text"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-xs font-semibold text-primary">
                    State
                  </span>
                  <input
                    type="text"
                    required
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-xs font-semibold text-primary">
                    PIN Code
                  </span>
                  <input
                    type="text"
                    required
                    value={addrPin}
                    onChange={(e) => setAddrPin(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Contact Phone
                </span>
                <input
                  type="tel"
                  required
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="flex items-center gap-2 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addrDefault}
                  onChange={(e) => setAddrDefault(e.target.checked)}
                  className="accent-primary"
                />
                <span className="font-label text-xs font-semibold text-primary">
                  Set as default delivery address
                </span>
              </label>

              <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAddrFormOpen(false)}
                  className="px-5 py-2 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer"
                >
                  {editingAddrId ? "Update Address" : "Save Address"}
                </button>
              </div>
            </form>
          )}

          {addresses.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-8 text-center">
              <MapPin
                className="w-8 h-8 text-secondary mx-auto mb-2"
                aria-hidden="true"
              />
              <p className="text-sm text-on-surface-variant">
                No saved addresses yet. Add your delivery address to speed up
                checkout.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {addresses.map((addr) => (
                <article
                  key={addr.id}
                  className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="font-headline text-xl font-semibold text-primary">
                        {addr.label}
                      </h3>
                      {addr.isDefault && (
                        <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-on-surface">
                      {addr.recipientName}
                    </p>
                    <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
                      {addr.street}, {addr.city} {addr.pincode}, {addr.state}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-2">
                      Phone: {addr.phone}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-outline-variant">
                    <button
                      type="button"
                      onClick={() => openEditAddressForm(addr)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefaultAddress(addr.id)}
                        className="px-3.5 py-1.5 rounded-full border border-tertiary text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDeleteAddrId(addr.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-outline-variant text-error font-label text-xs font-semibold hover:bg-error-container/40 ml-auto cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: AMBASSADOR APPLICATION & NOTIFICATIONS */}
      {activeTab === "ambassador" && (
        <section className="space-y-6">
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-6 md:p-8 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-outline-variant">
              <div>
                <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
                  Customer → Manufacturer Review
                </p>
                <h2 className="font-headline text-2xl font-semibold text-primary mt-1">
                  Ambassador Application Status
                </h2>
                <p className="text-sm text-on-surface-variant mt-1">
                  Track your Mindful Photography Ambassador application reviewed directly by our Manufacturer Studio Team.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-label text-xs font-bold self-start ${
                  appSummary.status === "Approved"
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    : appSummary.status === "Pending"
                    ? "bg-amber-100 text-amber-800 border border-amber-200"
                    : appSummary.status === "Rejected"
                    ? "bg-error-container text-error border border-error/20"
                    : "bg-surface-container text-on-surface-variant border border-outline-variant"
                }`}
              >
                {appSummary.status === "Approved" && (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                )}
                {appSummary.status === "Pending" && (
                  <Clock className="w-4 h-4" aria-hidden="true" />
                )}
                {appSummary.status === "Rejected" && (
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                )}
                {appSummary.status === "Not Applied" && (
                  <Award className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Status: {appSummary.status}</span>
              </span>
            </div>

            {appSummary.status === "Not Applied" && (
              <div className="pt-6 space-y-4">
                <p className="text-sm text-on-surface leading-relaxed max-w-2xl">
                  You have not submitted an Ambassador application yet. Share how you celebrate Mindful Photography on campus or online, and submit your application directly to our Manufacturer Team.
                </p>
                <Link
                  href="/apply-ambassador"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors"
                >
                  <Award className="w-4 h-4" aria-hidden="true" />
                  <span>Apply to Become an Ambassador</span>
                </Link>
              </div>
            )}

            {appSummary.latest && (
              <div className="pt-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-surface-container rounded-xl p-5 border border-outline-variant">
                  <div>
                    <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                      Application ID
                    </p>
                    <p className="font-mono text-sm font-bold text-primary mt-1">
                      {appSummary.latest.id}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                      Submitted On
                    </p>
                    <p className="text-sm font-semibold text-on-surface mt-1">
                      {appSummary.latest.submittedAt}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                      Social Media Links
                    </p>
                    <p className="text-sm text-primary font-medium mt-1 truncate">
                      {appSummary.latest.socialLinks}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-outline-variant p-5 bg-surface-container-lowest space-y-2">
                  <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
                    Submitted Motivation
                  </p>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {appSummary.latest.reason}
                  </p>
                  {appSummary.latest.experience && (
                    <p className="text-xs text-on-surface-variant pt-1">
                      <span className="font-semibold text-primary">Experience:</span>{" "}
                      {appSummary.latest.experience}
                    </p>
                  )}
                </div>

                {appSummary.latest.reviewNotes && (
                  <div className="rounded-xl border border-tertiary/40 bg-primary-container/50 p-4">
                    <p className="font-label text-xs font-bold text-primary uppercase tracking-wider">
                      Manufacturer Team Review Note
                    </p>
                    <p className="text-sm text-on-surface mt-1">
                      {appSummary.latest.reviewNotes}
                    </p>
                    {appSummary.latest.reviewedAt && (
                      <p className="text-[11px] text-on-surface-variant mt-1">
                        Reviewed on {appSummary.latest.reviewedAt}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  {appSummary.status === "Approved" && (
                    <Link
                      href="/ambassador"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors"
                    >
                      <span>Open Ambassador Portal</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  )}
                  {appSummary.status === "Rejected" && (
                    <Link
                      href="/apply-ambassador"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors"
                    >
                      <span>Submit a New Application</span>
                    </Link>
                  )}
                  {appSummary.status === "Pending" && (
                    <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-label text-xs font-semibold">
                      <Clock className="w-4 h-4" aria-hidden="true" />
                      <span>Awaiting Manufacturer Team verification — Ambassador Portal access unlocks upon approval.</span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-primary" aria-hidden="true" />
                <h3 className="font-headline text-xl font-semibold text-primary">
                  Application Notifications ({myNotifications.length})
                </h3>
              </div>
              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => markNotificationsReadForEmail(profile.email)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark All Read</span>
                </button>
              )}
            </div>

            {myNotifications.length === 0 ? (
              <p className="text-sm text-on-surface-variant">
                No notifications yet. Updates from the Manufacturer Team about your Ambassador application will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {myNotifications.map((note) => (
                  <div
                    key={note.id}
                    className={`rounded-xl border p-4 ${
                      note.read
                        ? "border-outline-variant bg-surface-container/50"
                        : "border-secondary/40 bg-primary-container/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-label text-xs font-bold text-primary uppercase tracking-wider">
                        {note.title}
                      </p>
                      <span className="text-[11px] text-on-surface-variant">
                        {note.createdAt}
                      </span>
                    </div>
                    <p className="text-sm text-on-surface mt-1">{note.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {appSummary.history.length > 1 && (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-6 shadow-sm">
              <h3 className="font-headline text-lg font-semibold text-primary mb-3">
                Previous Application History
              </h3>
              <div className="space-y-2">
                {appSummary.history.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-primary">{item.id}</span>
                      <span className="text-on-surface-variant ml-2">
                        Submitted {item.submittedAt}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${
                        item.status === "Approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : item.status === "Pending"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-error-container text-error"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteAddrId)}
        title="Delete Saved Address?"
        message="This delivery address will be removed from your saved addresses list."
        confirmLabel="Delete Address"
        onConfirm={() => {
          if (pendingDeleteAddrId) deleteAddress(pendingDeleteAddrId);
          setPendingDeleteAddrId(null);
        }}
        onCancel={() => setPendingDeleteAddrId(null)}
      />

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign Out of Your Account?"
        message="You will be signed out of your customer account."
        confirmLabel="Logout"
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          logout();
        }}
        onCancel={() => setConfirmLogoutOpen(false)}
      />
    </main>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 text-sm text-on-surface-variant">
          Loading customer profile...
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
