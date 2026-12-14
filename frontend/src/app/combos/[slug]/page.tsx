"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Package,
  PhoneCall,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { getComboBySlug } from "@/data/combos";
import { formatINR } from "@/data/catalogue";
import { MultiPhotoUploadField } from "@/components/MultiPhotoUploadField";
import { useStore } from "@/context/StoreContext";
import type { UploadedCustomerPhoto, UploadedPhotoGroup } from "@/types/store";
import { comboOptionStockKey, isProductPaused, readProductStock } from "@/lib/portal-data";

export default function ComboDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const combo = getComboBySlug(params.slug);
  const { addComboToCart } = useStore();

  const [selectedOptionId, setSelectedOptionId] = useState<string>(
    combo?.options[0]?.id ?? ""
  );
  const [upgradeSelected, setUpgradeSelected] = useState(false);
  const [qty, setQty] = useState(1);
  const [photoMap, setPhotoMap] = useState<
    Record<string, UploadedCustomerPhoto[]>
  >({});
  const [formError, setFormError] = useState("");
  const [justAdded, setJustAdded] = useState(false);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});
  const [, setPausedVersion] = useState(0);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const refresh = () => { setStockMap(readProductStock()); setPausedVersion((v) => v + 1); };
    refresh();
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener("mp-portal-data-updated", refresh); window.removeEventListener("storage", refresh); };
  }, []);

  const selectedOption = useMemo(() => {
    if (!combo) return undefined;
    return (
      combo.options.find((opt) => opt.id === selectedOptionId) ??
      combo.options[0]
    );
  }, [combo, selectedOptionId]);

  // Each combo option owns its own gallery. Until more images are supplied,
  // the existing option image is used as the single-image fallback.
  const galleryImages = selectedOption?.gallery?.length
    ? selectedOption.gallery
    : selectedOption?.img
      ? [selectedOption.img]
      : [];

  const changeGalleryImage = (direction: number) => {
    if (galleryImages.length < 2) return;
    setCurrentImageIndex((current) =>
      (current + direction + galleryImages.length) % galleryImages.length
    );
  };

  useEffect(() => {
    setCurrentImageIndex(0);
    setIsImageViewerOpen(false);
  }, [selectedOption?.id]);

  useEffect(() => {
    if (galleryImages.length < 2 || isImageViewerOpen) return;
    if (window.matchMedia("(max-width: 767px)").matches) return;

    const interval = window.setInterval(() => {
      setCurrentImageIndex((current) => (current + 1) % galleryImages.length);
    }, 6000);

    return () => window.clearInterval(interval);
  }, [galleryImages.length, isImageViewerOpen, selectedOption?.id]);

  useEffect(() => {
    if (!isImageViewerOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsImageViewerOpen(false);
      if (event.key === "ArrowLeft") {
        setCurrentImageIndex((current) =>
          (current - 1 + galleryImages.length) % galleryImages.length
        );
      }
      if (event.key === "ArrowRight") {
        setCurrentImageIndex((current) => (current + 1) % galleryImages.length);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isImageViewerOpen, galleryImages.length]);

  useEffect(() => {
    if (!isImageViewerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isImageViewerOpen]);

  if (!combo || !selectedOption) {
    return (
      <main className="flex-1 bg-surface py-16">
        <div className="max-w-3xl mx-auto px-4 md:px-8 text-center">
          <h1 className="font-headline text-3xl font-semibold text-primary">
            Combo Collection Not Found
          </h1>
          <p className="text-sm text-on-surface-variant mt-2">
            The requested combo collection does not exist in our current studio catalogue.
          </p>
          <Link
            href="/products"
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Products &amp; Combos</span>
          </Link>
        </div>
      </main>
    );
  }

  const handleSelectOption = (nextOptionId: string) => {
    setSelectedOptionId(nextOptionId);
    setQty(1);
    setUpgradeSelected(false);
    setPhotoMap({});
    setFormError("");
    setJustAdded(false);
  };

  const handleRequirementChange = (
    reqId: string,
    photos: UploadedCustomerPhoto[]
  ) => {
    setFormError("");
    setJustAdded(false);
    setPhotoMap((prev) => ({
      ...prev,
      [reqId]: photos,
    }));
  };

  const totalMinRequiredPhotos = selectedOption.photoRequirements.reduce(
    (sum, r) => sum + (r.minRequiredCount ?? r.requiredCount),
    0
  );
  const totalUploadedPhotos = selectedOption.photoRequirements.reduce(
    (sum, r) => sum + (photoMap[r.id]?.length ?? 0),
    0
  );
  const completedProductsCount = selectedOption.photoRequirements.filter((r) => {
    const count = photoMap[r.id]?.length ?? 0;
    const minReq = r.minRequiredCount ?? r.requiredCount;
    return count >= minReq && count <= r.requiredCount;
  }).length;
  const allPhotosComplete =
    completedProductsCount === selectedOption.photoRequirements.length;

  const selectedStockKey = comboOptionStockKey(combo.slug, selectedOption.id);
  const selectedStock = stockMap[selectedStockKey] ?? 0;
  const selectedPaused = isProductPaused(selectedStockKey);
  const selectedAvailable = selectedStock > 0 && !selectedPaused;

  const unitPrice =
    selectedOption.price +
    (upgradeSelected && selectedOption.upgradeOption
      ? selectedOption.upgradeOption.extraPrice
      : 0);

  const handleAddToCart = () => {
    if (!selectedAvailable) { setFormError(selectedPaused ? "This combo variant is temporarily unavailable." : "This combo variant is currently out of stock."); return; }
    if (qty > selectedStock) { setFormError(`Only ${selectedStock} bundle(s) are available for this variant.`); return; }
    if (selectedOption.priceOnRequest) {
      router.push("/support");
      return;
    }

    const uploadedGroups: UploadedPhotoGroup[] =
      selectedOption.photoRequirements.map((req) => ({
        groupId: req.id,
        groupLabel: req.label,
        requiredCount: req.requiredCount,
        minRequiredCount: req.minRequiredCount,
        photos: photoMap[req.id] ?? [],
      }));

    for (const grp of uploadedGroups) {
      const minReq = grp.minRequiredCount ?? grp.requiredCount;
      if (grp.photos.length < minReq || grp.photos.length > grp.requiredCount) {
        setFormError(
          `Please upload at least ${minReq} required photo${
            minReq > 1 ? "s" : ""
          } for "${grp.groupLabel}" before adding this combo to your cart.`
        );
        return;
      }
    }

    const res = addComboToCart({
      combo,
      option: selectedOption,
      upgradeSelected,
      uploadedPhotos: uploadedGroups,
      qty,
    });

    if (res.ok) {
      setFormError("");
      setJustAdded(true);
    } else if (res.error) {
      setFormError(res.error);
    }
  };

  const displayOptionTitle =
    selectedOption.comboTitle &&
    selectedOption.comboTitle !== selectedOption.tierLabel
      ? `${selectedOption.tierLabel} — ${selectedOption.comboTitle}`
      : selectedOption.tierLabel;

  return (
    <main className="flex-1 bg-surface">
      <div className="bg-surface-container-low border-b border-outline-variant py-3">
        <div className="max-w-7xl mx-auto px-4 md:px-8 flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 font-label text-xs text-on-surface-variant"
          >
            <Link href="/" className="hover:text-primary font-semibold">
              Home
            </Link>
            <span>/</span>
            <Link
              href="/#combo-collection"
              className="hover:text-primary font-semibold"
            >
              Combo Collection
            </Link>
            <span>/</span>
            <span className="text-primary font-semibold">{combo.name}</span>
          </nav>

          <Link
            href="/products#combo-collection"
            className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-primary hover:text-secondary"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All Combo Collections</span>
          </Link>
        </div>
      </div>

      <section className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 xl:gap-10 items-start">
          {/* LEFT SIDE: Catalogue Image + Below-Image Combo Selection & Upgrades */}
          <div className="lg:col-span-7 flex flex-col gap-4 w-full">
            <section className="w-full max-w-[560px] px-0 pt-1 flex flex-col gap-3">
              <h1 className="font-headline text-2xl sm:text-3xl font-semibold text-primary leading-tight">
                {combo.name}
              </h1>
              <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
                {combo.tagline}
              </p>
            </section>

            <div className="w-full max-w-[560px] rounded-xl overflow-hidden border border-outline-variant bg-surface-container-lowest shadow-sm">
              <div className="relative w-full h-72 sm:h-80 md:h-[420px] bg-surface-container overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsImageViewerOpen(true)}
                  aria-label="Open combo image in full screen"
                  className="group relative block w-full h-full cursor-zoom-in"
                >
                  <img
                    src={galleryImages[currentImageIndex] ?? selectedOption.img}
                    alt={`${combo.name} — ${displayOptionTitle}, image ${currentImageIndex + 1}`}
                    className="w-full h-full object-contain bg-[#FAF6EE]"
                  />
                  <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                    Click to enlarge
                  </span>
                </button>
                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => changeGalleryImage(-1)}
                      aria-label="Previous combo image"
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-10 grid h-10 w-10 place-items-center rounded-full bg-black/55 text-white shadow-lg transition hover:bg-black/75"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => changeGalleryImage(1)}
                      aria-label="Next combo image"
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-10 grid h-10 w-10 place-items-center rounded-full bg-black/55 text-white shadow-lg transition hover:bg-black/75"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11px] font-semibold text-white">
                      {currentImageIndex + 1} / {galleryImages.length}
                    </span>
                  </>
                )}
              </div>
              <div className="px-5 py-3 bg-surface-container-low border-t border-outline-variant flex items-center justify-between gap-2">
                <span className="font-label text-xs font-semibold text-primary">
                  {displayOptionTitle}
                </span>
                <span className="font-label text-[11px] font-semibold text-secondary">
                  Catalogue Reference Edition
                </span>
              </div>
            </div>

            {/* Combo Option Selection Buttons Below Image */}
            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
              <p className="font-label text-xs font-semibold uppercase tracking-wider text-primary mb-3">
                Select Combo Option
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {combo.options.map((opt) => {
                  const isActive = opt.id === selectedOption.id;
                  const optLabel =
                    opt.comboTitle && opt.comboTitle !== opt.tierLabel
                      ? `${opt.tierLabel}`
                      : opt.tierLabel;
                  const subLabel =
                    opt.comboTitle && opt.comboTitle !== opt.tierLabel
                      ? opt.comboTitle
                      : `${opt.includedItems.length} item${
                          opt.includedItems.length > 1 ? "s" : ""
                        } included`;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(opt.id)}
                      className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        isActive
                          ? "border-primary bg-primary text-on-primary shadow-sm ring-2 ring-primary/20"
                          : "border-outline-variant bg-surface text-primary hover:border-tertiary hover:bg-primary-container/40"
                      }`}
                    >
                      <div className="min-w-0">
                        <span
                          className={`block font-label text-xs font-bold uppercase tracking-wider ${
                            isActive ? "text-tertiary" : "text-secondary"
                          }`}
                        >
                          {optLabel}
                        </span>
                        <span className="block font-headline text-lg font-semibold leading-snug mt-0.5 truncate">{subLabel}</span>
                        <span className={`mt-1 block text-[11px] font-semibold ${(stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0) > 0 && !isProductPaused(comboOptionStockKey(combo.slug, opt.id)) ? "text-emerald-700" : "text-error"}`}>{isProductPaused(comboOptionStockKey(combo.slug, opt.id)) ? "Paused" : (stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0) > 0 ? `${stockMap[comboOptionStockKey(combo.slug, opt.id)]} bundles available` : "Out of stock"}</span>
                      </div>
                      {isActive && (
                        <CheckCircle2
                          className="w-5 h-5 text-tertiary shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOption.upgradeOption && (
                <div className="mt-4 pt-4 border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() => setUpgradeSelected((prev) => !prev)}
                    className={`w-full rounded-xl border p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      upgradeSelected
                        ? "border-secondary bg-secondary/10 text-primary"
                        : "border-outline-variant bg-surface hover:border-tertiary"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`w-5 h-5 rounded border inline-flex items-center justify-center shrink-0 mt-0.5 ${
                          upgradeSelected
                            ? "bg-primary border-primary text-on-primary"
                            : "border-outline bg-white"
                        }`}
                      >
                        {upgradeSelected && (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <span className="block font-label text-xs font-semibold text-primary">
                          {selectedOption.upgradeOption.label}
                        </span>
                        <span className="block text-[11px] text-on-surface-variant mt-0.5">
                          Optional catalogue album upgrade
                        </span>
                      </div>
                    </div>
                    <span className="font-label text-xs font-bold text-secondary shrink-0">
                      +{formatINR(selectedOption.upgradeOption.extraPrice)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT SIDE: Combo Details, Quantities, Pricing, Photo Uploads & Order */}
          <div className="lg:col-span-5 lg:-translate-x-4 space-y-6">
            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm">
              <h2 className="font-headline text-2xl md:text-3xl font-semibold text-primary">
                {displayOptionTitle}
              </h2>

              <div className={`mt-3 rounded-lg px-3 py-2 text-xs font-semibold ${selectedAvailable ? "bg-primary-container text-primary" : "bg-error-container text-error"}`}>{selectedPaused ? "This variant is paused" : selectedStock > 0 ? `${selectedStock} bundles available` : "This variant is out of stock"}</div>

              {/* Pricing Box */}
              <div className="mt-5 rounded-xl bg-primary-container/55 border border-outline-variant p-4">
                {selectedOption.priceOnRequest ? (
                  <div>
                    <p className="font-headline text-2xl font-semibold text-secondary">
                      Price on Request
                    </p>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Includes custom Journey Book consultation. Contact our Bengaluru studio for bespoke pricing.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      {selectedOption.priceSubtitle && (
                        <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                          {selectedOption.priceSubtitle}
                        </p>
                      )}
                      <p className="font-headline text-3xl font-bold text-primary tabular-nums mt-0.5">
                        {formatINR(unitPrice)}
                      </p>
                      {selectedOption.extraNote && (
                        <p className="mt-1 inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-label text-[11px] font-semibold">
                          {selectedOption.extraNote}
                        </p>
                      )}
                    </div>
                    {upgradeSelected && selectedOption.upgradeOption && (
                      <span className="font-label text-xs font-semibold text-secondary">
                        Includes +{formatINR(selectedOption.upgradeOption.extraPrice)} Album Upgrade
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Included Products Table */}
              <div className="mt-6">
                <h2 className="font-label text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5 mb-3">
                  <Package className="w-4 h-4 text-secondary" aria-hidden="true" />
                  Included Products, Quantities &amp; Sizes
                </h2>
                <ul className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface overflow-hidden">
                  {selectedOption.includedItems.map((item, idx) => (
                    <li
                      key={`${selectedOption.id}-item-${idx}`}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-primary-container font-label text-xs font-bold text-primary shrink-0">
                          {item.qty}
                        </span>
                        <span className="font-medium text-primary">
                          {item.name}
                        </span>
                      </div>
                      {item.size && (
                        <span className="font-label text-xs font-semibold text-secondary shrink-0">
                          {item.size}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Separate Portrait / Frame vs Polaroid Photo Uploads */}
            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-headline text-2xl font-semibold text-primary flex items-center gap-2">
                    <Camera className="w-5 h-5 text-secondary" aria-hidden="true" />
                    Upload Your Photos
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Each product in your combo has its own dedicated photo upload slot.
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full font-label text-xs font-semibold ${
                    allPhotosComplete
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      : "bg-primary-container text-primary border border-outline-variant"
                  }`}
                >
                  {completedProductsCount} / {selectedOption.photoRequirements.length} Products Ready ({totalUploadedPhotos} Photos)
                </span>
              </div>

              <div className="space-y-3.5">
                {selectedOption.photoRequirements.map((req) => (
                  <MultiPhotoUploadField
                    key={`${selectedOption.id}-${req.id}`}
                    requirement={req}
                    photos={photoMap[req.id] ?? []}
                    onChange={(next) => handleRequirementChange(req.id, next)}
                    disabled={selectedOption.priceOnRequest}
                  />
                ))}
              </div>

              {selectedOption.albumNote && (
                <p className="text-xs text-on-surface-variant rounded-xl bg-surface-container-low border border-outline-variant px-3.5 py-2.5">
                  {selectedOption.albumNote}
                </p>
              )}

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-error bg-error/10 px-4 py-3 text-xs font-medium text-error"
                >
                  {formError}
                </div>
              )}

              {justAdded && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-emerald-900">
                    Combo and all required photos added to your cart.
                  </span>
                  <Link
                    href="/cart"
                    className="font-label text-xs font-bold text-primary underline hover:text-secondary"
                  >
                    Go to Cart →
                  </Link>
                </div>
              )}

              {/* Quantity & Submit Controls */}
              {selectedOption.priceOnRequest ? (
                <Link
                  href="/support"
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-secondary text-on-secondary font-label text-sm font-semibold hover:opacity-95 transition-opacity shadow-sm"
                >
                  <PhoneCall className="w-4 h-4" aria-hidden="true" />
                  <span>Contact Studio for Price</span>
                </Link>
              ) : (
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="inline-flex items-center justify-between rounded-full border border-outline-variant bg-surface px-2 py-1 self-start">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      disabled={qty <= 1}
                      aria-label="Decrease combo quantity"
                      className="w-9 h-9 rounded-full text-primary font-bold hover:bg-primary-container disabled:opacity-40 cursor-pointer"
                    >
                      −
                    </button>
                    <span className="px-4 font-label text-sm font-semibold text-primary tabular-nums">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(selectedStock, q + 1))}
                      disabled={!selectedAvailable || qty >= selectedStock}
                      aria-label="Increase combo quantity"
                      className="w-9 h-9 rounded-full text-primary font-bold hover:bg-primary-container cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={!selectedAvailable || selectedOption.priceOnRequest}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full font-label text-sm font-semibold transition-all cursor-pointer shadow-sm ${
                      allPhotosComplete
                        ? "bg-primary text-on-primary hover:bg-secondary"
                        : "bg-primary/65 text-on-primary hover:bg-primary/80"
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {!selectedAvailable ? (selectedPaused ? "Variant Paused" : "Out of Stock") : allPhotosComplete
                        ? `Add Combo to Cart · ${formatINR(unitPrice * qty)}`
                        : `Complete ${
                            selectedOption.photoRequirements.length -
                            completedProductsCount
                          } Remaining Product Upload${
                            selectedOption.photoRequirements.length -
                              completedProductsCount ===
                            1
                              ? ""
                              : "s"
                          } (Min ${totalMinRequiredPhotos} Photos)`}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {isImageViewerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${combo.name} image viewer`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-3 sm:p-6"
          onClick={() => setIsImageViewerOpen(false)}
        >
          <button
            type="button"
            onClick={() => setIsImageViewerOpen(false)}
            aria-label="Close full-screen image viewer"
            className="absolute right-4 top-4 z-20 grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>

          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  changeGalleryImage(-1);
                }}
                aria-label="Previous image"
                className="absolute left-3 sm:left-6 top-1/2 z-20 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  changeGalleryImage(1);
                }}
                aria-label="Next image"
                className="absolute right-3 sm:right-6 top-1/2 z-20 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <ChevronRight className="h-6 w-6" aria-hidden="true" />
              </button>
            </>
          )}

          <div
            className="flex h-full w-full max-w-6xl flex-col items-center justify-center gap-3"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className="flex min-h-0 flex-1 w-full items-center justify-center"
              onTouchStart={(event) => {
                touchStartX.current = event.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(event) => {
                if (touchStartX.current === null) return;
                const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
                const distance = endX - touchStartX.current;
                if (Math.abs(distance) > 50) {
                  changeGalleryImage(distance < 0 ? 1 : -1);
                }
                touchStartX.current = null;
              }}
            >
              <img
                src={galleryImages[currentImageIndex] ?? selectedOption.img}
                alt={`${combo.name} — ${displayOptionTitle}, image ${currentImageIndex + 1}`}
                className="max-h-full max-w-full select-none object-contain"
                draggable={false}
              />
            </div>
            <div className="pb-2 text-center text-xs font-medium text-white/80">
              {displayOptionTitle}
              {galleryImages.length > 1 && (
                <span className="ml-2 text-white/60">
                  {currentImageIndex + 1} / {galleryImages.length}
                </span>
              )}
              <span className="ml-3 hidden sm:inline text-white/50">
                Use ← → to navigate · Esc to close
              </span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}