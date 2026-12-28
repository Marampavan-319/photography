"use client";
import { resolveComboSubmissionRequirements } from "@/lib/catalogue-pricing";
import Image from "next/image";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";


import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  PhoneCall,
  ShoppingBag,
  X,
} from "lucide-react";
import { getComboBySlug } from "@/data/combos";
import { formatINR } from "@/data/catalogue";
import { MultiPhotoUploadField } from "@/components/customer/MultiPhotoUploadField";
import { GoogleDriveLinkInput } from "@/components/customer/GoogleDriveLinkInput";
import {
  comboRequirementUsesDriveLink,
  validateGoogleDriveLink,
} from "@/lib/driveLink";
import { useStore } from "@/context/StoreContext";
import { customerPurchaseReadiness, customerPurchaseLabel } from "@/lib/customer-page-data";
import type { UploadedCustomerPhoto, UploadedPhotoGroup } from "@/types/store";
import { comboOptionStockKey, isProductPaused, readProductStock } from "@/lib/portal-data";

export default function ComboDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  return <ComboDetailInner key={slug} slug={slug} />;
}

function ComboDetailInner({ slug }: { slug: string }) {
  const router = useRouter();
  const combo = getComboBySlug(slug);
  const { addComboToCart, toggleWishlist, isWishlisted, hydrated, sessionReady, isLoggedIn, customerDataStatus, loadCustomerResource } = useStore();
  const purchaseReadiness = customerPurchaseReadiness(sessionReady,isLoggedIn,customerDataStatus);
  const purchaseRetry = purchaseReadiness === "inventory-error" || purchaseReadiness === "cart-error";
  const purchaseDisabled = purchaseReadiness !== "ready" && !purchaseRetry;

  const [selectedOptionId, setSelectedOptionId] = useState<string>(
    combo?.options[0]?.id ?? ""
  );
  const [upgradeSelected, setUpgradeSelected] = useState(false);
  const [qty, setQty] = useState(1);
  const [photoMap, setPhotoMap] = useState<
    Record<string, UploadedCustomerPhoto[]>
  >({});
  const [driveLinkMap, setDriveLinkMap] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [justAdded, setJustAdded] = useState(false);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});
  const [, setPausedVersion] = useState(0);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [isProductDetailsOpen, setIsProductDetailsOpen] = useState(false);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [isOrderFlowOpen, setIsOrderFlowOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      setIsDesktop(media.matches);
      if (media.matches) setIsOrderFlowOpen(false);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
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

  useEffect(() => {
    if (!isOrderFlowOpen || isDesktop) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOrderFlowOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOrderFlowOpen, isDesktop]);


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
    if (nextOptionId !== selectedOptionId) { setCurrentImageIndex(0); setIsImageViewerOpen(false); }
    setQty(1);
    setUpgradeSelected(false);
    setPhotoMap({});
    setDriveLinkMap({});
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

  const handleDriveLinkChange = (reqId: string, nextUrl: string) => {
    setFormError("");
    setJustAdded(false);
    setDriveLinkMap((prev) => ({
      ...prev,
      [reqId]: nextUrl,
    }));
  };

  const submissionRequirements=resolveComboSubmissionRequirements(combo,selectedOption,Boolean(upgradeSelected&&selectedOption.upgradeOption));
  const uploadRequirements = submissionRequirements.filter(
    (r) => !comboRequirementUsesDriveLink(r)
  );
  const totalMinRequiredPhotos = uploadRequirements.reduce(
    (sum, r) => sum + (r.minRequiredCount ?? r.requiredCount),
    0
  );
  const totalUploadedPhotos = uploadRequirements.reduce(
    (sum, r) => sum + (photoMap[r.id]?.length ?? 0),
    0
  );
  const completedProductsCount = submissionRequirements.filter((r) => {
    if (comboRequirementUsesDriveLink(r)) {
      return validateGoogleDriveLink(driveLinkMap[r.id] || "").ok;
    }
    const count = photoMap[r.id]?.length ?? 0;
    const minReq = r.minRequiredCount ?? r.requiredCount;
    return count >= minReq && count <= r.requiredCount;
  }).length;
  const allPhotosComplete =
    submissionRequirements.length>0&&completedProductsCount === submissionRequirements.length;

  const selectedStockKey = comboOptionStockKey(combo.slug, selectedOption.id, Boolean(upgradeSelected && selectedOption.upgradeOption));
  const selectedStock = stockMap[selectedStockKey] ?? 0;
  const selectedPaused = isProductPaused(selectedStockKey);
  const selectedAvailable = customerDataStatus.inventory === "ready" && selectedStock > 0 && !selectedPaused && submissionRequirements.length>0;

  const unitPrice =
    selectedOption.price +
    (upgradeSelected && selectedOption.upgradeOption
      ? selectedOption.upgradeOption.extraPrice
      : 0);

  const handleAddToCart = () => {
    if (purchaseRetry) { void loadCustomerResource(purchaseReadiness === "inventory-error" ? "inventory" : "cart").catch(()=>{}); return; }
    if (purchaseReadiness !== "ready") return;
    if (!selectedAvailable) { setFormError(selectedPaused ? "This combo variant is temporarily unavailable." : "This combo variant is currently out of stock."); return; }
    if (qty > selectedStock) { setFormError(`Only ${selectedStock} bundle(s) are available for this variant.`); return; }
    if (selectedOption.priceOnRequest) {
      router.push("/support");
      return;
    }

    const uploadedGroups: UploadedPhotoGroup[] = [];
    for (const req of submissionRequirements) {
      if (comboRequirementUsesDriveLink(req)) {
        const validation = validateGoogleDriveLink(driveLinkMap[req.id] || "");
        if (!validation.ok) {
          setFormError(`${req.label}: ${validation.error}`);
          return;
        }
        uploadedGroups.push({
          groupId: req.id,
          groupLabel: req.label,
          requiredCount: 0,
          photos: [],
          submissionType: "drive",
          googleDriveLink: validation.url,
        });
      } else {
        const photos = photoMap[req.id] ?? [];
        const minReq = req.minRequiredCount ?? req.requiredCount;
        if (photos.length < minReq || photos.length > req.requiredCount) {
          setFormError(
            `Please upload at least ${minReq} required photo${
              minReq > 1 ? "s" : ""
            } for "${req.label}" before adding this combo to your cart.`
          );
          return;
        }
        uploadedGroups.push({
          groupId: req.id,
          groupLabel: req.label,
          requiredCount: req.requiredCount,
          minRequiredCount: req.minRequiredCount,
          photos,
          submissionType: "upload",
        });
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
            </section>

              {/* Product Details button opens the complete included-products list */}
              <div className="mt-4 w-full max-w-[560px]">
                <button
                  type="button"
                  onClick={() => setIsProductDetailsOpen(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-primary bg-white px-5 py-3 font-label text-sm font-semibold text-primary shadow-sm transition-colors hover:bg-primary hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  aria-haspopup="dialog"
                  aria-expanded={isProductDetailsOpen}
                >
                  Product Details
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

            <div className="w-full max-w-[560px] rounded-xl overflow-hidden border border-outline-variant bg-surface-container-lowest shadow-sm">
              <div className="relative w-full h-72 sm:h-80 md:h-[420px] bg-surface-container overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleWishlist(`combo:${combo.slug}`)}
                  aria-label={hydrated && isWishlisted(`combo:${combo.slug}`) ? "Remove combo from favourites" : "Add combo to favourites"}
                  aria-pressed={hydrated && isWishlisted(`combo:${combo.slug}`)}
                  className={`absolute top-3 right-3 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/95 shadow-md transition-colors hover:bg-white ${hydrated && isWishlisted(`combo:${combo.slug}`) ? "text-rose-600" : "text-primary"}`}
                >
                  <Heart className={`h-5 w-5 ${hydrated && isWishlisted(`combo:${combo.slug}`) ? "fill-current" : ""}`} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsImageViewerOpen(true)}
                  aria-label="Open combo image in full screen"
                  className="group relative block w-full h-full cursor-zoom-in"
                >
                  <Image unoptimized width={800} height={800} loading="eager"
                    src={catalogueImageSrc(galleryImages[currentImageIndex] ?? selectedOption.img, selectedOption.id, undefined, selectedStockKey)}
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
              </div>
            </div>

            {/* Combo description sits directly below the image card. */}
            <div className="w-full max-w-[560px] px-1">
              <div className={`flex items-baseline gap-1 md:hidden ${isDescriptionExpanded ? "flex-wrap" : ""}`}>
                <p
                  className={`min-w-0 text-sm text-on-surface-variant leading-relaxed ${
                    isDescriptionExpanded ? "whitespace-normal" : "flex-1 truncate whitespace-nowrap"
                  }`}
                >
                  {combo.tagline}
                </p>
                <button
                  type="button"
                  onClick={() => setIsDescriptionExpanded((expanded) => !expanded)}
                  aria-expanded={isDescriptionExpanded}
                  className="shrink-0 text-xs font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded-sm"
                >
                  {isDescriptionExpanded ? "...less" : "...more"}
                </button>
              </div>
              <p className="hidden md:block text-sm sm:text-base text-on-surface-variant leading-relaxed">
                {combo.tagline}
              </p>
            </div>

            {/* Combo Option Selector Below the Images */}
            <div className="mt-6 w-full max-w-[560px]">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                {combo.options.map((opt) => {
                  const isActive = opt.id === selectedOption.id;
                  const optionName =
                    opt.comboTitle && opt.comboTitle !== opt.tierLabel
                      ? opt.comboTitle
                      : opt.tierLabel;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(opt.id)}
                      aria-pressed={isActive}
                      className={`inline-flex items-center justify-center rounded-full border bg-white px-4 py-2 text-left font-label text-sm font-semibold shadow-sm transition-colors cursor-pointer ${
                        isActive
                          ? "border-primary text-primary"
                          : "border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary"
                      }`}
                    >
                      {optionName}
                    </button>
                  );
                })}
              </div>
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

              {/* Large price display below the combo image and option controls */}
              <div className="mt-5 w-full max-w-[560px] rounded-xl border border-outline-variant bg-white px-5 py-5">
                {selectedOption.priceOnRequest ? (
                  <div>
                    <p className="text-sm font-semibold text-black">
                      {selectedOption.priceSubtitle ?? "Price on Request"}
                    </p>
                    <p className="mt-1 font-headline text-3xl sm:text-4xl font-bold text-black">
                      Contact for Price
                    </p>
                  </div>
                ) : (
                  <>
                    <p className="text-sm sm:text-base font-semibold text-black">
                      {selectedOption.priceSubtitle ?? "Combo Price"}
                    </p>
                    <p className="mt-1 font-headline text-4xl sm:text-5xl font-extrabold tracking-tight text-black tabular-nums">
                      {formatINR(unitPrice)}
                    </p>
                    {selectedOption.extraNote && (
                      <p className="mt-2 text-sm sm:text-base font-semibold text-black">
                        {selectedOption.extraNote}
                      </p>
                    )}
                    {upgradeSelected && selectedOption.upgradeOption && (
                      <p className="mt-2 text-sm font-semibold text-black">
                        Includes +{formatINR(selectedOption.upgradeOption.extraPrice)} Album Upgrade
                      </p>
                    )}
                  </>
                )}
              </div>

              {!isOrderFlowOpen && !selectedOption.priceOnRequest && (
                <div className="mt-5 w-full max-w-[560px] lg:hidden">
                  <button type="button" onClick={() => setIsOrderFlowOpen(true)} className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 font-label text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    Continue to Order
                  </button>
                </div>
              )}
              {!isOrderFlowOpen && selectedOption.priceOnRequest && (
                <div className="mt-5 w-full max-w-[560px] lg:hidden">
                  <Link href="/support" className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-secondary px-6 py-3.5 font-label text-sm font-semibold text-on-secondary shadow-sm hover:opacity-95">
                    <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    Contact Studio for Price
                  </Link>
                </div>
              )}

              {isProductDetailsOpen && (
                <div
                  className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setIsProductDetailsOpen(false);
                  }}
                  role="presentation"
                >
                  <section
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="combo-product-details-title"
                    className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-secondary">Included in this combo</p>
                        <h2 id="combo-product-details-title" className="mt-1 font-headline text-xl font-bold text-primary">
                          Product Details
                        </h2>
                        <p className="mt-1 text-sm text-on-surface-variant">{displayOptionTitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsProductDetailsOpen(false)}
                        className="rounded-full p-2 text-on-surface-variant hover:bg-surface-container-low hover:text-primary"
                        aria-label="Close product details"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                    <ul className="mt-5 divide-y divide-outline-variant">
                      {selectedOption.includedItems.map((item, idx) => (
                        <li key={`${selectedOption.id}-included-${idx}`} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
                          <span className="shrink-0 rounded-md bg-surface-container-low px-3 py-1.5 text-sm font-bold text-primary">
                            {item.qty}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-black">{item.name}</span>
                            {item.size && (
                              <span className="mt-0.5 block text-sm text-on-surface-variant">{item.size}</span>
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => setIsProductDetailsOpen(false)}
                      className="mt-6 w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                    >
                      Close
                    </button>
                  </section>
                </div>
              )}
            </div>

          {/* One shared order form: modal below lg, always visible beside the gallery at lg+. */}
          {(isDesktop || isOrderFlowOpen) && (
            <div
              className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 lg:static lg:z-auto lg:col-span-5 lg:block lg:min-w-0 lg:bg-transparent lg:p-0"
              onClick={() => { if (!isDesktop) setIsOrderFlowOpen(false); }}
              role="presentation"
            >
            <div
              role={isDesktop ? "region" : "dialog"}
              aria-modal={isDesktop ? undefined : true}
              aria-labelledby="combo-upload-title"
              onClick={(event) => event.stopPropagation()}
              className="relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-6 md:p-8 shadow-2xl lg:max-w-none lg:max-h-none lg:overflow-visible lg:overscroll-auto lg:rounded-2xl lg:p-6 lg:shadow-sm lg:scroll-mt-44"
            >
              <div className="mb-4 flex items-start justify-between gap-3 border-b border-outline-variant pb-4">
                <div>
                  <h2 id="combo-upload-title" className="font-headline text-xl sm:text-2xl font-semibold text-primary">Upload Your Photos</h2>
                  <p className="mt-0.5 text-xs text-on-surface-variant">{combo.name} · {displayOptionTitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOrderFlowOpen(false)}
                  aria-label="Close photo upload"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-outline-variant text-primary transition hover:bg-primary-container lg:hidden"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-headline text-lg font-semibold text-primary flex items-center gap-2">
                    <Camera className="w-5 h-5 text-secondary" aria-hidden="true" />
                    Your photo submissions
                  </h3>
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
                  {completedProductsCount} / {submissionRequirements.length} Products Ready ({totalUploadedPhotos} Photos)
                </span>
              </div>

              <div className="space-y-3.5">
                {submissionRequirements.map((req) => {
                  const usesDrive = comboRequirementUsesDriveLink(req);
                  if (usesDrive) {
                    const driveValue = driveLinkMap[req.id] || "";
                    const isDriveReady =
                      validateGoogleDriveLink(driveValue).ok;
                    return (
                      <div
                        key={`${selectedOption.id}-${req.id}`}
                        className={`rounded-xl border p-4 transition-colors space-y-3 ${
                          isDriveReady
                            ? "border-emerald-300 bg-emerald-50/40"
                            : "border-outline-variant bg-surface"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-label text-xs font-semibold uppercase tracking-wider text-primary">
                              {req.label} <span className="text-error">*</span>
                            </p>
                            <p className="text-xs text-on-surface-variant mt-0.5">
                              {req.hint}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-[11px] font-semibold shrink-0 ${
                              isDriveReady
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : "bg-primary-container text-primary border border-outline-variant"
                            }`}
                          >
                            {isDriveReady
                              ? "Drive Link Ready"
                              : "Google Drive Required"}
                          </span>
                        </div>

                        <GoogleDriveLinkInput
                          value={driveValue}
                          onChange={(nextUrl) =>
                            handleDriveLinkChange(req.id, nextUrl)
                          }
                          inputId={`combo-${selectedOption.id}-${req.id}-drive`}
                        />
                      </div>
                    );
                  }

                  return (
                    <MultiPhotoUploadField
                      key={`${selectedOption.id}-${req.id}`}
                      requirement={req}
                      photos={photoMap[req.id] ?? []}
                      onChange={(next) => handleRequirementChange(req.id, next)}
                      disabled={selectedOption.priceOnRequest}
                    />
                  );
                })}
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
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 lg:flex-col lg:items-stretch">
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
                    disabled={purchaseDisabled || (!purchaseRetry && !selectedAvailable) || selectedOption.priceOnRequest}
                    aria-busy={purchaseDisabled}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full font-label text-sm font-semibold transition-all cursor-pointer shadow-sm ${
                      allPhotosComplete
                        ? "bg-primary text-on-primary hover:bg-secondary"
                        : "bg-primary/65 text-on-primary hover:bg-primary/80"
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {purchaseReadiness !== "ready" ? customerPurchaseLabel(purchaseReadiness) : !selectedAvailable ? (selectedPaused ? "Variant Paused" : "Out of Stock") : allPhotosComplete
                        ? `Add Combo to Cart · ${formatINR(unitPrice * qty)}`
                        : `Complete ${
                            submissionRequirements.length -
                            completedProductsCount
                          } Remaining Product Submission${
                            submissionRequirements.length -
                              completedProductsCount ===
                            1
                              ? ""
                              : "s"
                          }${
                            totalMinRequiredPhotos > 0
                              ? ` (Min ${totalMinRequiredPhotos} Upload${
                                  totalMinRequiredPhotos === 1 ? "" : "s"
                                })`
                              : ""
                          }`}
                    </span>
                  </button>
                </div>
              )}
            </div>

            </div>
          )}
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
              <NativeMediaImage
                src={catalogueImageSrc(galleryImages[currentImageIndex] ?? selectedOption.img, selectedOption.id, undefined, selectedStockKey)}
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