"use client";
import Image from "next/image";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";


import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { Suspense, use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Star,
} from "lucide-react";
import { PRODUCTS, getProductById, resolveProductPrice } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { customerPurchaseReadiness, customerPurchaseLabel } from "@/lib/customer-page-data";
import { ProductCard } from "@/components/customer/ProductCard";
import { VariantDropdown } from "@/components/shared/VariantDropdown";
import { CustomerPhotoUpload } from "@/components/customer/CustomerPhotoUpload";
import { GoogleDriveLinkInput } from "@/components/customer/GoogleDriveLinkInput";
import {
  requiresGoogleDriveLink,
  resolveProductRequiredPhotoCount,
  validateGoogleDriveLink,
} from "@/lib/driveLink";
import type { Product, UploadedCustomerPhoto, UploadedPhotoGroup } from "@/types/store";
import { isProductPaused, readProductStock, productVariantStockKey, type ProductStock } from "@/lib/portal-data";

export default function ProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex-1 grid place-items-center py-16 text-sm text-on-surface-variant">
          Checking product availability...
        </main>
      }
    >
      <ProductDetailsResolver params={params} />
    </Suspense>
  );
}

function ProductDetailsResolver({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const searchParams = useSearchParams();
  const initialSizeParam = searchParams.get("size") || "";
  const product = getProductById(id);
  const [paused, setPaused] = useState(false);
  const [stockMap, setStockMap] = useState<ProductStock>({});
  const [availabilityReady, setAvailabilityReady] = useState(false);

  useEffect(() => {
    const refreshAvailability = () => {
      setPaused(isProductPaused(id));
      setStockMap(readProductStock());
    };
    const timer = window.setTimeout(() => {
      refreshAvailability();
      setAvailabilityReady(true);
    }, 0);
    window.addEventListener("mp-portal-data-updated", refreshAvailability);
    window.addEventListener("storage", refreshAvailability);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refreshAvailability);
      window.removeEventListener("storage", refreshAvailability);
    };
  }, [id]);

  if (!product) {
    return (
      <main className="flex-1 max-w-4xl mx-auto px-4 py-16 text-center">
        <h1 className="font-headline text-3xl font-semibold text-primary">
          Product Not Found
        </h1>
        <p className="text-sm text-on-surface-variant mt-2">
          We could not find that item in the Mindful Photography studio
          catalogue.
        </p>
        <Link
          href="/products"
          className="inline-flex items-center gap-2 mt-6 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Return to Catalogue</span>
        </Link>
      </main>
    );
  }

  if (!availabilityReady) return <main className="flex-1 grid place-items-center py-16 text-sm text-on-surface-variant">Checking product availability...</main>;

  if (paused) {
    return (
      <main className="flex-1 max-w-4xl mx-auto px-4 py-16 text-center">
        <h1 className="font-headline text-3xl font-semibold text-primary">Currently Unavailable</h1>
        <p className="mt-3 text-sm text-on-surface-variant">This product is temporarily unavailable and cannot be ordered right now.</p>
        <Link href="/products" className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-primary">Return to Catalogue</Link>
      </main>
    );
  }

  return (
    <ProductDetailsInner
      key={`${product.id}-${initialSizeParam}`}
      product={product}
      stockMap={stockMap}
      initialSize={initialSizeParam}
    />
  );
}

function ProductDetailsInner({
  product,
  stockMap,
  initialSize,
}: {
  product: Product;
  stockMap: ProductStock;
  initialSize: string;
}) {
  const { addToCart, toggleWishlist, isWishlisted, reviews, hydrated, sessionReady, isLoggedIn, customerDataStatus, loadCustomerResource } = useStore();
  const purchaseReadiness = customerPurchaseReadiness(sessionReady,isLoggedIn,customerDataStatus);
  const purchaseRetry = purchaseReadiness === "inventory-error" || purchaseReadiness === "cart-error";
  const purchaseDisabled = purchaseReadiness !== "ready" && !purchaseRetry;

  const galleryImages = product.gallery.length > 0 ? product.gallery : [product.img];
  const initialMatchedOpt = product.sizeOptions.find(
    (opt) => opt.label === initialSize
  );
  const initialImgIdx = initialMatchedOpt?.img
    ? Math.max(0, galleryImages.indexOf(initialMatchedOpt.img))
    : 0;

  const [selectedImageIdx, setSelectedImageIdx] = useState(initialImgIdx);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const [qty, setQty] = useState(1);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [mobileDescriptionExpanded, setMobileDescriptionExpanded] = useState(false);

  // Dismiss the mobile order sheet with Escape, without affecting desktop layout.
  useEffect(() => {
    if (!mobileDetailsOpen) return;

    const handleOrderSheetKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileDetailsOpen(false);
    };

    window.addEventListener("keydown", handleOrderSheetKeyDown);
    return () => window.removeEventListener("keydown", handleOrderSheetKeyDown);
  }, [mobileDetailsOpen]);

  function showPreviousImage() {
    setSelectedImageIdx((current) =>
      (current - 1 + galleryImages.length) % galleryImages.length
    );
  }
  function showNextImage() {
    setSelectedImageIdx((current) => (current + 1) % galleryImages.length);
  }

  useEffect(() => {
    if (!isImageViewerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsImageViewerOpen(false);
      if (event.key === "ArrowLeft") setSelectedImageIdx(current => (current - 1 + galleryImages.length) % galleryImages.length);
      if (event.key === "ArrowRight") setSelectedImageIdx(current => (current + 1) % galleryImages.length);
    };
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isImageViewerOpen, galleryImages.length]);

  const [monogram, setMonogram] = useState("");
  const [uploadedPhotos, setUploadedPhotos] =
    useState<UploadedCustomerPhoto[]>([]);
  const [googleDriveLink, setGoogleDriveLink] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [addedJustNow, setAddedJustNow] = useState(false);


  const initialOptions = useMemo(() => {
    const map: Record<string, string> = {};
    product.optionGroups.forEach((grp) => {
      if (grp.label === "Size" && initialSize && grp.choices.includes(initialSize)) {
        map[grp.label] = initialSize;
      } else {
        map[grp.label] = grp.choices[0];
      }
    });
    return map;
  }, [product, initialSize]);

  const [selectedOptions, setSelectedOptions] =
    useState<Record<string, string>>(initialOptions);

  function changeOption(label: string, nextVal: string) {
    setSelectedOptions((prev) => ({ ...prev, [label]: nextVal }));
    if (label === "Size") {
      const nextOpt = product.sizeOptions.find((opt) => opt.label === nextVal);
      if (nextOpt?.img) {
        const nextSrc = catalogueImageSrc(nextOpt.img, product.id);
        const idx = galleryImages.findIndex(image => catalogueImageSrc(image, product.id) === nextSrc);
        if (idx >= 0) setSelectedImageIdx(idx);
      }
    }
  }

  const usesDriveLink = requiresGoogleDriveLink(product,selectedOptions);
  const selectedStockKey = productVariantStockKey(product.id, selectedOptions);
  const availableStock = stockMap[selectedStockKey] ?? 0;

  const selectedSize =
    selectedOptions["Size"] || product.sizeOptions[0]?.label || "";
  const activeSizeOption =
    product.sizeOptions.find((opt) => opt.label === selectedSize) ??
    product.sizeOptions[0];
  const requiredPhotoCount = resolveProductRequiredPhotoCount(
    product,
    selectedOptions
  );

  const priceInfo = resolveProductPrice(
    product,
    selectedSize,
    selectedOptions["Photo Capacity"]
  );

  const saved = hydrated ? isWishlisted(product.id) : false;
  const productReviews = reviews.filter((r) => r.productId === product.id);
  const relatedProducts = PRODUCTS.filter(
    (p) => p.id !== product.id && p.category === product.category
  )
    .concat(
      PRODUCTS.filter(
        (p) => p.id !== product.id && p.category !== product.category
      )
    )
    .slice(0, 3);

  const relatedCarouselRef = useRef<HTMLDivElement>(null);
  const [relatedScrollThumb, setRelatedScrollThumb] = useState({
    width: 100,
    left: 0,
    visible: false,
  });

  useEffect(() => {
    const element = relatedCarouselRef.current;
    if (!element) return;

    const updateThumb = () => {
      const maxScroll = element.scrollWidth - element.clientWidth;
      if (maxScroll <= 1) {
        setRelatedScrollThumb({ width: 100, left: 0, visible: false });
        return;
      }
      const width = Math.min(100, (element.clientWidth / element.scrollWidth) * 100);
      const left = (element.scrollLeft / maxScroll) * (100 - width);
      setRelatedScrollThumb({ width, left, visible: true });
    };

    updateThumb();
    element.addEventListener("scroll", updateThumb, { passive: true });
    const resizeObserver = new ResizeObserver(updateThumb);
    resizeObserver.observe(element);
    // Card widths change at responsive breakpoints; observe them as well.
    Array.from(element.children).forEach((child) => resizeObserver.observe(child));
    window.addEventListener("resize", updateThumb);

    return () => {
      element.removeEventListener("scroll", updateThumb);
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateThumb);
    };
  }, [relatedProducts.length]);

  function handleAddToCart() {
    if (purchaseRetry) { void loadCustomerResource(purchaseReadiness === "inventory-error" ? "inventory" : "cart").catch(()=>{}); return; }
    if (purchaseReadiness !== "ready") return;
    if (qty > availableStock) {
      setPhotoError(`Only ${availableStock} unit(s) are currently available.`);
      return;
    }

    const resolved: Record<string, string> = {};
    product.optionGroups.forEach((g) => {
      resolved[g.label] = selectedOptions[g.label] || g.choices[0];
    });

    if (usesDriveLink) {
      const validation = validateGoogleDriveLink(googleDriveLink);
      if (!validation.ok) {
        setPhotoError(validation.error);
        return;
      }
      const res = addToCart(product, qty, resolved, monogram, undefined, validation.url);
      if (!res.ok) {
        setPhotoError(res.error || "Please enter a valid Google Drive link.");
        return;
      }
    } else {
      if (uploadedPhotos.length < requiredPhotoCount) {
        setPhotoError(
          requiredPhotoCount > 1
            ? `Please upload all ${requiredPhotoCount} required photos (${uploadedPhotos.length}/${requiredPhotoCount} uploaded).`
            : "Please upload your photo before adding this product to cart."
        );
        return;
      }
      const photosSlice = uploadedPhotos.slice(0, requiredPhotoCount);
      const photoGroups: UploadedPhotoGroup[] | undefined =
        requiredPhotoCount > 1
          ? [
              {
                groupId: `${product.id}-${selectedSize || "default"}`,
                groupLabel: selectedSize
                  ? `${product.name} (${selectedSize})`
                  : product.name,
                requiredCount: requiredPhotoCount,
                photos: photosSlice,
                submissionType: "upload",
              },
            ]
          : undefined;
      const res = addToCart(
        product,
        qty,
        resolved,
        monogram,
        photosSlice[0],
        undefined,
        photoGroups
      );
      if (!res.ok) {
        setPhotoError(
          res.error ||
            "Please upload your required photo(s) before adding this product to cart."
        );
        return;
      }
    }

    setPhotoError("");
    setAddedJustNow(true);
    window.setTimeout(() => setAddedJustNow(false), 1800);

    // Close the customization sheet only on mobile and only after a successful cart add.
    if (window.matchMedia("(max-width: 767px)").matches) {
      setMobileDetailsOpen(false);
    }
  }

  return (
    <main className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-6 sm:py-8">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 font-label text-xs font-semibold text-on-surface-variant mb-6"
      >
        <Link href="/" className="hover:text-primary">
          Home
        </Link>
        <span>/</span>
        <Link
          href={`/products?category=${encodeURIComponent(product.category)}`}
          className="hover:text-primary"
        >
          {product.category}
        </Link>
        <span>/</span>
        <span className="text-primary">{product.name}</span>
      </nav>

      {/* Three-column product layout: gallery, product details, purchase. */}
      <div data-product-layout className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,0.82fr)_minmax(0,0.91fr)] gap-6 lg:gap-4 xl:gap-6 2xl:gap-8 items-start">
        <div data-product-gallery className="min-w-0 flex flex-col gap-4 w-full">
          <section className="lg:hidden w-full max-w-[560px] px-0 pt-1 flex flex-col gap-2">
            <h1 className="font-headline text-lg sm:text-3xl font-semibold text-primary leading-tight">
              {activeSizeOption?.variantName || product.name}
            </h1>
          </section>

          <div className={`w-full max-w-[560px] lg:max-w-none ${galleryImages.length > 1 ? "lg:grid lg:grid-cols-[54px_minmax(0,1fr)] xl:grid-cols-[66px_minmax(0,1fr)] lg:gap-3" : ""}`}>
            {galleryImages.length > 1 && (
              <div data-gallery-thumbnails className="hidden lg:flex min-w-0 flex-col gap-2 overflow-y-auto max-h-[65vh] py-0.5" aria-label="Select product image">
                {galleryImages.map((imgUrl, idx) => (
                  <button key={`${imgUrl}-thumb-${idx}`} type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    aria-label={`Select product image ${idx + 1}`}
                    aria-current={selectedImageIdx === idx ? "true" : undefined}
                    className={`aspect-square shrink-0 rounded-lg overflow-hidden border-2 bg-surface-container-lowest p-0.5 transition-colors ${selectedImageIdx === idx ? "border-primary ring-1 ring-primary/20" : "border-outline-variant hover:border-primary"}`}>
                    <Image unoptimized width={80} height={80} loading="lazy" decoding="async"
                      src={catalogueImageSrc(imgUrl, product.id, undefined, selectedStockKey)} alt="" className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
            )}
            <div className="relative min-w-0 w-full rounded-xl overflow-hidden border border-outline-variant bg-[#FAF6EE] shadow-sm">
              <div className="w-full h-72 sm:h-80 md:h-[420px] lg:h-auto lg:aspect-square overflow-hidden">
                <button type="button" onClick={() => setIsImageViewerOpen(true)}
                  className="w-full h-full cursor-zoom-in flex items-center justify-center"
                  aria-label={`Open product image ${selectedImageIdx + 1} in full-screen viewer`}>
                  <Image unoptimized width={800} height={800} loading="eager"
                    src={catalogueImageSrc(galleryImages[selectedImageIdx] || galleryImages[0], product.id, undefined, selectedStockKey)}
                    alt={`${product.name} image ${selectedImageIdx + 1}`}
                    className="w-full h-full object-contain" />
                </button>
              </div>

            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={showPreviousImage}
                  aria-label="Show previous product image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-primary shadow-md inline-flex items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={showNextImage}
                  aria-label="Show next product image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-primary shadow-md inline-flex items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label={saved ? "Remove from favorites" : "Add to favorites"}
              aria-pressed={saved}
              className={`absolute top-3 right-3 z-10 w-11 h-11 rounded-full bg-white/95 shadow-md inline-flex items-center justify-center transition-colors hover:bg-white ${saved ? "text-rose-600" : "text-primary"}`}
            >
              <Heart className={`w-5 h-5 ${saved ? "fill-current" : ""}`} aria-hidden="true" />
            </button>
            </div>
          </div>

          <div className="lg:hidden w-full max-w-[560px] flex items-start gap-1 min-w-0">
            <p
              className={`min-w-0 flex-1 text-[11px] sm:text-xs text-on-surface-variant leading-relaxed ${mobileDescriptionExpanded ? "whitespace-normal break-words" : "truncate"}`}
            >
              {activeSizeOption?.description || product.description}
            </p>
            <button
              type="button"
              onClick={() => setMobileDescriptionExpanded((expanded) => !expanded)}
              aria-expanded={mobileDescriptionExpanded}
              className="shrink-0 text-[11px] sm:text-xs font-semibold text-primary hover:underline whitespace-nowrap"
            >
              {mobileDescriptionExpanded ? "...less" : "...more"}
            </button>
          </div>

          <div className="mt-2 lg:hidden w-full max-w-[560px] flex items-center justify-between gap-3">
              <p className="font-headline text-xl sm:text-4xl md:text-5xl font-bold text-black tabular-nums leading-none">
                {priceInfo.display}
              </p>
              <a href="#product-reviews" className="inline-flex items-center gap-1.5 text-[11px] sm:text-sm font-semibold text-secondary hover:underline">
                <Star className="w-4 h-4 fill-tertiary text-tertiary" aria-hidden="true" />
                <span className="tabular-nums">{productReviews.length ? (productReviews.reduce((sum, review) => sum + review.rating,0)/productReviews.length).toFixed(1) : "No ratings yet"}</span>
                <span className="text-on-surface-variant font-normal">({productReviews.length} reviews)</span>
              </a>
          </div>

          <div className="lg:hidden w-full max-w-[560px] flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              {product.optionGroups
                .filter((group) => group.label === "Size" || group.label === "Photo Capacity")
                .map((group) => (
                  <label key={group.label} className="flex min-w-0 flex-col gap-1">
                    <span className="font-label text-[10px] sm:text-[11px] font-semibold text-primary">
                      {group.label}
                    </span>
<VariantDropdown
                      label={group.label}
                      value={selectedOptions[group.label] || group.choices[0]}
                      choices={group.choices}
                      onChange={(nextVal) => changeOption(group.label, nextVal)}
                      buttonClassName="w-full min-w-0 px-2.5 py-2 text-[11px] sm:text-xs"
                    />
                  </label>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setMobileDetailsOpen(true)}
              aria-expanded={mobileDetailsOpen}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gold-shimmer px-5 py-3 text-xs sm:text-sm font-semibold text-on-tertiary shadow-sm"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Continue to Order
            </button>
          </div>

          {galleryImages.length > 1 && (
            <div className="lg:hidden w-full max-w-[560px] flex items-center justify-center gap-2" aria-label="Product image slides">
              {galleryImages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`Go to product image ${idx + 1}`}
                  aria-current={selectedImageIdx === idx ? "true" : undefined}
                  className={`h-2.5 rounded-full transition-all ${
                    selectedImageIdx === idx
                      ? "w-7 bg-primary"
                      : "w-2.5 bg-outline-variant hover:bg-tertiary"
                  }`}
                />
              ))}
            </div>
          )}

          {isImageViewerOpen && (
            <div
              className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-3 sm:p-8"
              role="dialog"
              aria-modal="true"
              aria-label={`Full-screen images of ${product.name}`}
              onClick={() => setIsImageViewerOpen(false)}
              onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
              onTouchEnd={(event) => {
                if (touchStartX.current === null) return;
                const delta = event.changedTouches[0].clientX - touchStartX.current;
                if (Math.abs(delta) > 45) {
                  if (delta < 0) showNextImage();
                  else showPreviousImage();
                }
                touchStartX.current = null;
              }}
            >
              <button
                type="button"
                onClick={() => setIsImageViewerOpen(false)}
                aria-label="Close full-screen image viewer"
                className="absolute top-4 right-4 z-10 w-11 h-11 rounded-full bg-white/15 text-white text-2xl hover:bg-white/25"
              >
                ×
              </button>
              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); showPreviousImage(); }}
                  aria-label="Previous full-screen product image"
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/15 text-white inline-flex items-center justify-center hover:bg-white/25"
                >
                  <ChevronLeft className="w-6 h-6" aria-hidden="true" />
                </button>
              )}
              <NativeMediaImage
                src={catalogueImageSrc(galleryImages[selectedImageIdx], product.id, undefined, selectedStockKey)}
                alt={`${product.name} image ${selectedImageIdx + 1}`}
                onClick={(event) => event.stopPropagation()}
                className="max-w-full max-h-[88vh] object-contain select-none"
                draggable={false}
              />
              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); showNextImage(); }}
                  aria-label="Next full-screen product image"
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/15 text-white inline-flex items-center justify-center hover:bg-white/25"
                >
                  <ChevronRight className="w-6 h-6" aria-hidden="true" />
                </button>
              )}
              <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-xs text-white tabular-nums">
                {selectedImageIdx + 1} / {galleryImages.length}
              </span>
            </div>
          )}



        </div>

        {/* Desktop product information and selectable variants */}
        <section data-product-details className="hidden lg:flex min-w-0 flex-col gap-4 pt-1">
          <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-secondary">{product.category}</p>
          <h1 className="font-headline text-2xl xl:text-3xl 2xl:text-4xl font-semibold leading-tight text-primary">
            {activeSizeOption?.variantName || product.name}
          </h1>
          <a href="#product-reviews" className="inline-flex w-fit flex-wrap items-center gap-1.5 text-xs font-semibold text-secondary hover:underline">
            <Star className="w-4 h-4 fill-tertiary text-tertiary" aria-hidden="true" />
            <span className="tabular-nums">{productReviews.length ? (productReviews.reduce((sum, review) => sum + review.rating, 0) / productReviews.length).toFixed(1) : "No ratings yet"}</span>
            <span className="text-on-surface-variant font-normal">({productReviews.length} reviews)</span>
          </a>
          <p className="text-sm xl:text-base text-on-surface-variant leading-relaxed break-words">
            {activeSizeOption?.description || product.description}
          </p>
          {product.catalogueNote && <p className="text-xs text-on-surface-variant leading-relaxed">{product.catalogueNote}</p>}
          <div className="border-t border-outline-variant pt-4 flex flex-col gap-3">
            <h2 className="font-headline text-base font-semibold text-primary">Product options</h2>
            {product.optionGroups.map(group => (
              <label key={group.label} className="flex min-w-0 flex-col gap-1.5">
                <span className="font-label text-xs font-semibold text-primary">{group.label}</span>
                <VariantDropdown label={group.label} value={selectedOptions[group.label] || group.choices[0]} choices={group.choices}
                  onChange={nextVal => changeOption(group.label, nextVal)} buttonClassName="w-full min-w-0 px-3 py-2.5 text-sm" />
              </label>
            ))}
          </div>
        </section>

        {/* Right purchase panel and mobile customization sheet */}
        <div data-product-purchase
          className={`${mobileDetailsOpen ? "fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4" : "hidden"} lg:!static lg:!z-auto lg:!flex lg:!items-start lg:!justify-start lg:!bg-transparent lg:!p-0 w-full min-w-0`}
          onClick={() => setMobileDetailsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Order details for ${product.name}`}
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-xl max-h-[92dvh] overflow-y-auto overscroll-contain bg-surface-container-lowest rounded-t-2xl sm:rounded-2xl border border-outline-variant p-4 sm:p-6 lg:p-4 xl:p-5 2xl:p-6 flex flex-col gap-4 shadow-2xl lg:max-w-none lg:max-h-none lg:overflow-visible lg:rounded-xl lg:shadow-sm"
          >
            <div className="flex items-center justify-between gap-3 lg:hidden">
              <div>
                <h2 className="font-headline text-lg font-semibold text-primary">Customize your order</h2>
                <p className="text-xs text-on-surface-variant mt-0.5">{product.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDetailsOpen(false)}
                aria-label="Close order details"
                className="h-9 w-9 shrink-0 rounded-full border border-outline-variant text-primary text-xl inline-flex items-center justify-center hover:bg-primary-container"
              >
                ×
              </button>
            </div>
            <div className="hidden lg:flex flex-col gap-2">
              <h2 className="font-headline text-base font-semibold text-primary">Order summary</h2>
              <p data-purchase-price className="font-headline text-3xl xl:text-4xl font-bold text-black tabular-nums leading-none">{priceInfo.display}</p>
              <p className="text-xs text-on-surface-variant">{selectedSize}{selectedOptions["Photo Capacity"] ? ` · ${selectedOptions["Photo Capacity"]}` : ""}</p>
            </div>
          {/* Customization Options: desktop variants are in the middle column */}
          <div className="flex flex-col gap-3 pt-2 border-t border-outline-variant">
            {product.optionGroups.map((group) => (
              <label
                key={group.label}
                className={group.label === "Size" || group.label === "Photo Capacity" ? "hidden" : "flex lg:hidden flex-col gap-1.5"}
              >
                <span className="font-label text-[10px] sm:text-xs font-semibold text-primary">
                  {group.label}
                </span>
<VariantDropdown
                  label={group.label}
                  value={selectedOptions[group.label] || group.choices[0]}
                  choices={group.choices}
                  onChange={(nextVal) => changeOption(group.label, nextVal)}
                  buttonClassName="w-full px-3.5 py-2.5 text-[11px] sm:text-sm"
                />
              </label>
            ))}

            {product.allowMonogram && (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[10px] sm:text-xs font-semibold text-primary">
                  {product.monogramLabel || "Custom Engraving / Monogram"}
                </span>
                <input name="product-monogram"
                  type="text"
                  value={monogram}
                  onChange={(e) => setMonogram(e.target.value)}
                  placeholder={product.monogramPlaceholder || "Optional text"}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-[11px] sm:text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"                />
              </label>
            )}

            {/* Mandatory Customer Photo Upload or Google Drive Link */}
            <div className="pt-1">
              {usesDriveLink ? (
                <GoogleDriveLinkInput
                  value={googleDriveLink}
                  onChange={setGoogleDriveLink}
                  validationError={photoError}
                  onClearError={() => setPhotoError("")}
                  inputId={`product-drive-${product.id}`}
                />
              ) : (
                <CustomerPhotoUpload
                  photos={uploadedPhotos}
                  requiredCount={requiredPhotoCount}
                  onChange={(nextPhotos) => {
                    setUploadedPhotos(nextPhotos);
                    if (nextPhotos.length >= requiredPhotoCount) setPhotoError("");
                  }}
                  validationError={photoError}
                  onClearError={() => setPhotoError("")}
                  inputId={`product-photo-${product.id}`}
                />
              )}
            </div>
          </div>

          {/* Quantity & Add to Cart */}
          <div className="flex flex-wrap items-center gap-3 pt-2 lg:gap-2">
            <div className="inline-flex items-center border border-outline-variant rounded-full bg-surface px-2 py-1 shrink-0">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-full text-primary hover:bg-primary-container inline-flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <input name="product-quantity"
                type="number"
                min={1}
                max={availableStock}
                value={qty}
                onChange={(e) => setQty(Math.min(availableStock, Math.max(1, Number(e.target.value) || 1)))}
                aria-label="Quantity"
                className="w-12 text-center border-0 bg-transparent font-label text-[11px] sm:text-sm font-semibold tabular-nums focus:outline-none"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQty((q) => Math.min(availableStock, q + 1))}
                disabled={qty >= availableStock}
                className="w-8 h-8 rounded-full text-primary hover:bg-primary-container inline-flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[10px] sm:text-xs text-on-surface-variant min-w-0">{customerDataStatus.inventory === "ready" ? availableStock + " unit(s) currently available" : customerDataStatus.inventory === "error" ? "Availability unavailable" : "Checking availability..."}</p>

            {priceInfo.priceOnRequest ? (
              <Link
                href={`/support?product=${encodeURIComponent(product.name)}`}
                className="flex-1 min-w-[160px] lg:basis-full inline-flex items-center justify-center gap-2 py-3 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap"
              >
                <span>Contact Studio for Price</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={purchaseDisabled}
                aria-busy={purchaseDisabled}
                className="flex-1 min-w-[160px] lg:basis-full inline-flex items-center justify-center gap-2 py-3 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                {purchaseReadiness !== "ready" ? <span>{customerPurchaseLabel(purchaseReadiness)}</span> : addedJustNow ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Added to Cart</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>
            )}
          </div>
          </div>
        </div>
      </div>

      {/* Product Reviews Section */}
      <section
        id="product-reviews"
        className="mt-14 pt-10 border-t border-outline-variant"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <h2 className="font-headline text-2xl md:text-3xl font-semibold text-secondary">
              Customer Reviews
            </h2>
            <p className="text-sm text-on-surface-variant mt-1">
              Verified studio feedback for {product.name}.
            </p>
          </div>
          <Link
            href="/support#reviews"
            className="px-5 py-2 rounded-full border border-tertiary text-primary font-label text-xs font-semibold hover:bg-primary-container self-start sm:self-auto"
          >
            Write a Review
          </Link>
        </div>

        {productReviews.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 text-sm text-on-surface-variant">
            No customer reviews published yet for this specific edition.{" "}
            <Link
              href="/support#reviews"
              className="text-primary underline font-semibold"
            >
              Be the first to share your experience
            </Link>
            .
          </div>
        ) : (
          <div className="space-y-4">
            {(() => {
              const rev = productReviews[0];
              return (
                <article
                  key={rev.id}
                  className="max-w-3xl bg-surface-container-lowest rounded-xl border border-outline-variant p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-label text-sm font-semibold text-primary">
                      {rev.author} {rev.city ? `· ${rev.city}` : ""}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
                      {rev.rating.toFixed(1)} ★
                    </span>
                  </div>
                  <p className="text-sm text-on-surface leading-relaxed">
                    “{rev.comment}”
                  </p>
                  <p className="text-xs text-on-surface-variant mt-2">
                    {rev.date} · {rev.verified ? "Verified Studio Order" : "Customer Review"}
                  </p>
                </article>
              );
            })()}
            {productReviews.length > 1 && (
              <Link
                href={`/products/${product.id}/reviews`}
                className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
              >
                See more reviews ({productReviews.length - 1} more)
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Related Products */}
      <section className="mt-14 pt-10 border-t border-outline-variant">
        <h2 className="font-headline text-2xl md:text-3xl font-semibold text-secondary mb-6">
          Related Studio Keepsakes
        </h2>
        <div
          ref={relatedCarouselRef}
          className="flex gap-3 md:gap-4 overflow-x-auto overflow-y-hidden pb-3 snap-x snap-mandatory touch-pan-x overscroll-x-contain scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Browse related studio keepsakes horizontally"
          tabIndex={0}
        >
          {relatedProducts.map((rel) => (
            <div
              key={rel.id}
              className="min-w-0 flex-[0_0_calc((100%-0.75rem)/2)] md:flex-[0_0_calc((100%-2rem)/3)] lg:flex-[0_0_calc((100%-3rem)/4)] snap-start"
            >
              <ProductCard product={rel} />
            </div>
          ))}
        </div>
        {relatedScrollThumb.visible && (
          <div
            className="relative mx-auto mt-2 h-1 w-24 sm:w-32 overflow-hidden rounded-full bg-[#E9E1D2]"
            role="progressbar"
            aria-label="Related keepsakes scroll position"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(
              (relatedScrollThumb.left / (100 - relatedScrollThumb.width)) * 100
            ) || 0}
          >
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[#6B234D] transition-[width,left] duration-100"
              style={{
                width: `${relatedScrollThumb.width}%`,
                left: `${relatedScrollThumb.left}%`,
              }}
            />
          </div>
        )}
      </section>
    </main>
  );
}
