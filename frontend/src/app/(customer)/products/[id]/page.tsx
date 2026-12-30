"use client";
import Image from "next/image";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";


import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  Play,
  ShoppingBag,
  Star,
} from "lucide-react";
import { PRODUCTS, getProductById, resolveProductPrice } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { customerPurchaseReadiness, customerPurchaseLabel } from "@/lib/customer-page-data";
import { ProductCard } from "@/components/customer/ProductCard";
import { VariantDropdown } from "@/components/shared/VariantDropdown";
import { productWishlistKey } from "@/lib/product-wishlist";
import { backendInventory, fetchBackendProductVariantMedia } from "@/lib/backend-v2";
import { productVariantMedia, selectedProductMediaIndex, stepProductMedia, type ProductVariantMediaRow } from "@/lib/product-variant-media";
import { CustomerPhotoUpload } from "@/components/customer/CustomerPhotoUpload";
import { GoogleDriveLinkInput } from "@/components/customer/GoogleDriveLinkInput";
import {
  requiresGoogleDriveLink,
  resolveProductRequiredPhotoCount,
  validateGoogleDriveLink,
} from "@/lib/driveLink";
import type { Product, UploadedCustomerPhoto, UploadedPhotoGroup } from "@/types/store";
import { isProductPaused, productVariantStockKey, type ProductStock } from "@/lib/portal-data";

const EMPTY_INVENTORY: ReturnType<typeof backendInventory> = [];
const serverInventory = () => EMPTY_INVENTORY;
function subscribeInventory(callback: () => void) {
  window.addEventListener("mp-portal-data-updated", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("mp-portal-data-updated", callback);
    window.removeEventListener("storage", callback);
  };
}

export default function ProductDetailsPage() {
  return (
    <Suspense
      fallback={
        <main aria-busy="true" aria-label="Loading product details" className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-6 sm:py-8">
          <div className="h-5 w-40 rounded bg-surface-container-high mb-6" />
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,0.82fr)_minmax(0,0.91fr)] gap-6 lg:gap-4 xl:gap-6 2xl:gap-8 items-start">
            <div className="h-72 sm:h-80 md:h-[420px] lg:h-auto lg:aspect-square rounded-xl bg-[#FAF6EE] border border-outline-variant" />
            <div className="space-y-3"><div className="h-7 w-3/4 rounded bg-surface-container-high"/><div className="h-20 rounded bg-surface-container-high"/></div>
            <div className="hidden lg:block aspect-square rounded-xl border border-outline-variant bg-surface-container-lowest" />
          </div>
        </main>
      }
    >
      <ProductDetailsResolver />
    </Suspense>
  );
}

function ProductDetailsResolver() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const initialSizeParam = searchParams.get("size") || "";
  const product = getProductById(id);
  // The snapshot is available synchronously on client navigation; inventory
  // readiness still gates purchases in ProductDetailsInner.
  const inventory = useSyncExternalStore(subscribeInventory, backendInventory, serverInventory);
  const paused = inventory.length > 0 && isProductPaused(id);
  const stockMap: ProductStock = useMemo(() => Object.fromEntries(inventory.map(row => [row.sku, row.stock])), [inventory]);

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
  const router = useRouter();
  const { addToCart, toggleWishlist, isWishlisted, reviews, hydrated, sessionReady, isLoggedIn, customerDataStatus, loadCustomerResource } = useStore();
  const purchaseReadiness = customerPurchaseReadiness(sessionReady,isLoggedIn,customerDataStatus);
  const purchaseRetry = purchaseReadiness === "inventory-error" || purchaseReadiness === "cart-error";
  const purchaseDisabled = purchaseReadiness !== "ready" && !purchaseRetry;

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

  const selectedSize =
    selectedOptions["Size"] || product.sizeOptions[0]?.label || "";
  const activeSizeOption =
    product.sizeOptions.find((opt) => opt.label === selectedSize) ??
    product.sizeOptions[0];
  const [mediaRecords, setMediaRecords] = useState<ProductVariantMediaRow[]>([]);
  useEffect(() => {
    let controller = new AbortController();
    const load = () => {
      controller.abort();
      controller = new AbortController();
      const signal = controller.signal;
      fetchBackendProductVariantMedia(product.id, signal)
        .then(records => { if (!signal.aborted) setMediaRecords(records); })
        .catch(() => { /* The selected variant's own image is the only fallback. */ });
    };
    load();
    window.addEventListener("mp-catalogue-updated", load);
    return () => { controller.abort(); window.removeEventListener("mp-catalogue-updated", load); };
  }, [product.id]);

  const selectedStockKey = productVariantStockKey(product.id, selectedOptions);
  const galleryMedia = useMemo(
    () => productVariantMedia(product, selectedStockKey, selectedSize, mediaRecords),
    [product, selectedStockKey, selectedSize, mediaRecords],
  );
  const [selectedMediaSrc, setSelectedMediaSrc] = useState<string | null>(null);
  const selectedImageIdx = selectedProductMediaIndex(galleryMedia, selectedMediaSrc);
  const selectedMedia = galleryMedia[selectedImageIdx];
  const setSelectedImageIdx = (index: number) => setSelectedMediaSrc(galleryMedia[index]?.src ?? null);
  const videoPoster = galleryMedia.find(item => item.kind === "image")?.src;
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const productLayoutRef = useRef<HTMLDivElement>(null);
  const mainMediaRef = useRef<HTMLDivElement>(null);
  const purchaseShellRef = useRef<HTMLDivElement>(null);
  const purchaseScrollRef = useRef<HTMLDivElement>(null);
  const submissionFieldRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const shell = purchaseShellRef.current;
    const content = purchaseScrollRef.current;
    if (!shell || !content) return;
    let scrollTimer: number | undefined;
    const revealScrollbar = () => {
      content.dataset.scrolling = "true";
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        delete content.dataset.scrolling;
      }, 750);
    };
    const onWheel = (event: WheelEvent) => {
      if (!window.matchMedia("(min-width: 1024px)").matches || event.ctrlKey || event.shiftKey || !event.deltaY || !event.cancelable) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? content.clientHeight : 1);
      const max = Math.max(0, content.scrollHeight - content.clientHeight);
      const atBoundary = delta > 0 ? content.scrollTop >= max - 1 : content.scrollTop <= 1;
      if (atBoundary) {
        // A pinned footer introduces a second layout box; explicitly hand off at
        // the boundary instead of letting browser scroll latching trap the wheel.
        event.preventDefault();
        window.scrollBy({ top: delta, behavior: "instant" });
      } else if (!(event.target instanceof Node) || !content.contains(event.target)) {
        // Wheel over the footer still scrolls the summary details first.
        event.preventDefault();
        content.scrollTop += delta;
      }
    };
    shell.addEventListener("wheel", onWheel, { passive: false });
    content.addEventListener("scroll", revealScrollbar, { passive: true });
    return () => {
      shell.removeEventListener("wheel", onWheel);
      content.removeEventListener("scroll", revealScrollbar);
      window.clearTimeout(scrollTimer);
      delete content.dataset.scrolling;
    };
  }, []);
  useLayoutEffect(() => {
    const layout = productLayoutRef.current;
    const media = mainMediaRef.current;
    if (!layout || !media) return;
    const syncPurchaseHeight = () => {
      layout.style.setProperty("--purchase-height", `${media.getBoundingClientRect().height}px`);
    };
    syncPurchaseHeight();
    const observer = new ResizeObserver(syncPurchaseHeight);
    observer.observe(media);
    return () => observer.disconnect();
  }, []);
  const [quantityInput, setQuantityInput] = useState("1");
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
    setSelectedMediaSrc(current => stepProductMedia(galleryMedia, current, -1));
  }
  function showNextImage() {
    setSelectedMediaSrc(current => stepProductMedia(galleryMedia, current, 1));
  }

  useEffect(() => {
    if (!isImageViewerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsImageViewerOpen(false);
      if (event.key === "ArrowLeft") setSelectedMediaSrc(current => stepProductMedia(galleryMedia, current, -1));
      if (event.key === "ArrowRight") setSelectedMediaSrc(current => stepProductMedia(galleryMedia, current, 1));
    };
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isImageViewerOpen, galleryMedia]);

  const [monogram, setMonogram] = useState("");
  const [uploadedPhotos, setUploadedPhotos] =
    useState<UploadedCustomerPhoto[]>([]);
  const [googleDriveLink, setGoogleDriveLink] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [submissionErrorAttempt, setSubmissionErrorAttempt] = useState(0);
  const [stockError, setStockError] = useState("");

  function showSubmissionError(message: string) {
    setPhotoError(message);
    setSubmissionErrorAttempt(attempt => attempt + 1);
  }

  // Wait until the inline alert is rendered, then reveal the required field
  // inside the desktop summary or the mobile customization sheet.
  useEffect(() => {
    if (!submissionErrorAttempt) return;
    const field = submissionFieldRef.current;
    const alert = field?.querySelector<HTMLElement>('[role="alert"]');
    if (!field || !alert) return;
    const scrollArea = window.matchMedia("(min-width: 1024px)").matches
      ? purchaseScrollRef.current : purchaseShellRef.current;
    const input = field.querySelector<HTMLInputElement>('input[type="url"], input[type="file"]');
    input?.focus({ preventScroll: true });
    if (!scrollArea) return;
    const bounds = scrollArea.getBoundingClientRect();
    const fieldBounds = field.getBoundingClientRect();
    const alertBounds = alert.getBoundingClientRect();
    // Keep the whole field visible when possible; on compact displays
    // prioritize the alert directly adjacent to the required control.
    const target = fieldBounds.height <= scrollArea.clientHeight ? fieldBounds : alertBounds;
    if (target.bottom > bounds.bottom - 4) {
      scrollArea.scrollBy({ top: target.bottom - bounds.bottom + 4, behavior: "instant" });
    } else if (target.top < bounds.top + 4) {
      scrollArea.scrollBy({ top: target.top - bounds.top - 4, behavior: "instant" });
    }
  }, [submissionErrorAttempt]);
  const [addedJustNow, setAddedJustNow] = useState(false);


  function changeOption(label: string, nextVal: string) {
    setSelectedOptions((prev) => ({ ...prev, [label]: nextVal }));
    if (label === "Size" || label === "Photo Capacity") {
      setSelectedMediaSrc(null);
      setIsImageViewerOpen(false);
    }
  }

  const usesDriveLink = requiresGoogleDriveLink(product,selectedOptions);
  const availableStock = stockMap[selectedStockKey] ?? 0;
  // Keep the editable text separate from the usable integer so clearing a
  // field never immediately puts "1" back while the customer is typing.
  const qty = Math.max(1, Math.trunc(Number(quantityInput) || 1));
  const clampQuantity = (value: number) =>
    Math.min(Math.max(1, availableStock), Math.max(1, Math.trunc(value) || 1));

  const requiredPhotoCount = resolveProductRequiredPhotoCount(
    product,
    selectedOptions
  );

  const priceInfo = resolveProductPrice(
    product,
    selectedSize,
    selectedOptions["Photo Capacity"]
  );

  const favouriteKey = productWishlistKey(product, selectedSize);
  const saved = hydrated ? isWishlisted(favouriteKey) : false;
  const productReviews = reviews.filter((r) => r.productId === product.id);
  const relatedProducts = PRODUCTS.filter(
    (p) => p.id !== product.id && p.category === product.category
  )
    .concat(
      PRODUCTS.filter(
        (p) => p.id !== product.id && p.category !== product.category
      )
    );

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

  function handleAddToCart(buyNow = false) {
    if (purchaseRetry) { void loadCustomerResource(purchaseReadiness === "inventory-error" ? "inventory" : "cart").catch(()=>{}); return; }
    if (purchaseReadiness !== "ready") return;
    setStockError("");
    if (qty > availableStock) {
      setStockError(`Only ${availableStock} unit(s) are currently available.`);
      return;
    }

    const resolved: Record<string, string> = {};
    product.optionGroups.forEach((g) => {
      resolved[g.label] = selectedOptions[g.label] || g.choices[0];
    });

    if (usesDriveLink) {
      const validation = validateGoogleDriveLink(googleDriveLink);
      if (!validation.ok) {
        showSubmissionError(validation.error);
        return;
      }
      const res = addToCart(product, qty, resolved, monogram, undefined, validation.url, undefined, buyNow);
      if (!res.ok) {
        showSubmissionError(res.error || "Please enter a valid Google Drive link.");
        return;
      }
    } else {
      if (uploadedPhotos.length < requiredPhotoCount) {
        showSubmissionError(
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
        photoGroups,
        buyNow
      );
      if (!res.ok) {
        showSubmissionError(
          res.error ||
            "Please upload your required photo(s) before adding this product to cart."
        );
        return;
      }
    }

    setPhotoError("");
    if(buyNow){setMobileDetailsOpen(false);router.push(isLoggedIn ? "/checkout?mode=buy-now" : "/customer/auth");return;}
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
        <span className="text-primary" aria-current="page">{product.name}</span>
      </nav>

      {/* Three-column product layout: gallery, product details, purchase. */}
      <div ref={productLayoutRef} data-product-layout className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,0.82fr)_minmax(0,0.91fr)] gap-6 lg:gap-4 xl:gap-6 2xl:gap-8 items-start">
        <div data-product-gallery className="min-w-0 flex flex-col gap-4 w-full">
          <section className="lg:hidden w-full max-w-[560px] px-0 pt-1 flex flex-col gap-2">
            <h1 className="font-headline text-lg sm:text-3xl font-semibold text-primary leading-tight">
              {activeSizeOption?.variantName || product.name}
            </h1>
          </section>

          <div className="w-full max-w-[560px] lg:max-w-none lg:grid lg:grid-cols-[54px_minmax(0,1fr)] xl:grid-cols-[66px_minmax(0,1fr)] lg:gap-3">
              <div data-gallery-thumbnails className="hidden lg:flex min-w-0 flex-col gap-2 overflow-y-auto max-h-[65vh] py-0.5" aria-label="Select product media">
                {galleryMedia.map((media, idx) => (
                  <button key={`${media.src}-thumb-${idx}`} type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    aria-label={`Select product ${media.kind} ${idx + 1}`}
                    aria-current={selectedImageIdx === idx ? "true" : undefined}
                    className={`relative aspect-square shrink-0 rounded-lg overflow-hidden border-2 bg-surface-container-lowest p-0.5 transition-colors ${selectedImageIdx === idx ? "border-primary ring-1 ring-primary/20" : "border-outline-variant hover:border-primary"}`}>
                    {media.kind === "video" ? (
                      <span className="relative flex w-full h-full items-center justify-center bg-primary/10 text-primary">
                        {videoPoster && <Image unoptimized width={80} height={80} loading="lazy" src={videoPoster} alt="" className="absolute inset-0 w-full h-full object-contain opacity-60" />}
                        <span className="z-10 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white"><Play className="h-4 w-4 fill-current" aria-hidden="true" /></span>
                      </span>
                    ) : (
                      <Image unoptimized width={80} height={80} loading="lazy" decoding="async" src={media.src} alt="" className="w-full h-full object-contain" />
                    )}
                  </button>
                ))}
              </div>
            <div ref={mainMediaRef} data-product-media-frame className="relative min-w-0 w-full rounded-xl overflow-hidden border border-outline-variant bg-[#FAF6EE] shadow-sm">
              <div className="w-full h-72 sm:h-80 md:h-[420px] lg:h-auto lg:aspect-square overflow-hidden">
                {selectedMedia.kind === "video" ? (
                  <video key={selectedMedia.src} data-variant-video src={selectedMedia.src} poster={videoPoster}
                    controls playsInline preload="metadata" aria-label={selectedMedia.alt}
                    className="w-full h-full object-contain" />
                ) : (
                  <button type="button" onClick={() => setIsImageViewerOpen(true)}
                    className="w-full h-full cursor-zoom-in flex items-center justify-center"
                    aria-label={`Open product image ${selectedImageIdx + 1} in full-screen viewer`}>
                    <Image unoptimized width={800} height={800} loading="eager"
                      src={selectedMedia.src} alt={selectedMedia.alt}
                      className="w-full h-full object-contain" />
                  </button>
                )}
              </div>

            {galleryMedia.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={showPreviousImage}
                  aria-label="Show previous product media"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-primary shadow-md inline-flex items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={showNextImage}
                  aria-label="Show next product media"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-primary shadow-md inline-flex items-center justify-center hover:bg-white transition-colors"
                >
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => toggleWishlist(favouriteKey)}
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

          {galleryMedia.length > 1 && (
            <div className="lg:hidden w-full max-w-[560px] flex flex-wrap items-center justify-center gap-2" aria-label="Product media slides">
              {galleryMedia.map((media, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={`Go to product ${media.kind} ${idx + 1}`}
                  aria-current={selectedImageIdx === idx ? "true" : undefined}
                  className={`rounded-full transition-all ${media.kind === "video" ? "h-6 w-6 inline-flex items-center justify-center" : "h-2.5 " + (selectedImageIdx === idx ? "w-7" : "w-2.5")} ${selectedImageIdx === idx ? "bg-primary text-white" : "bg-outline-variant text-primary hover:bg-tertiary"}`}>
                  {media.kind === "video" && <Play className="h-3 w-3 fill-current" aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}

          {isImageViewerOpen && (
            <div
              className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-3 sm:p-8"
              role="dialog"
              aria-modal="true"
              aria-label={`Full-screen media of ${product.name}`}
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
              {galleryMedia.length > 1 && (
                <button
                  type="button"
                  onClick={(event) => { event.stopPropagation(); showPreviousImage(); }}
                  aria-label="Previous full-screen product image"
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/15 text-white inline-flex items-center justify-center hover:bg-white/25"
                >
                  <ChevronLeft className="w-6 h-6" aria-hidden="true" />
                </button>
              )}
              {selectedMedia.kind === "video" ? (
                <video key={selectedMedia.src} src={selectedMedia.src} poster={videoPoster}
                  controls playsInline preload="metadata" aria-label={selectedMedia.alt}
                  onClick={(event) => event.stopPropagation()} className="max-w-full max-h-[88vh] object-contain" />
              ) : (
                <NativeMediaImage src={selectedMedia.src} alt={selectedMedia.alt}
                  onClick={(event) => event.stopPropagation()}
                  className="max-w-full max-h-[88vh] object-contain select-none" draggable={false} />
              )}
              {galleryMedia.length > 1 && (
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
                {selectedImageIdx + 1} / {galleryMedia.length}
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
            {product.optionGroups.filter(group => group.label === "Size").map(group => (
              <div key={group.label} className="flex min-w-0 flex-col gap-2">
                <span className="font-label text-xs font-semibold text-primary">Available variants</span>
                <div data-size-variants role="group" aria-label="Choose product variant"
                  className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,92px),1fr))] gap-2">
                  {group.choices.map(choice => {
                    const selected = selectedSize === choice;
                    const showVariantPrice = !product.optionGroups.some(option => option.label === "Photo Capacity");
                    return (
                      <button key={choice} type="button" data-size-variant={choice}
                        aria-pressed={selected} onClick={() => changeOption("Size", choice)}
                        className={`relative flex min-w-0 flex-col items-start justify-center gap-1 rounded-lg border px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected ? "border-primary bg-primary/5 ring-1 ring-primary/25" : "border-outline-variant bg-surface-container-lowest hover:border-primary/50 hover:bg-primary/5"}`}>
                        <span className="flex w-full items-start justify-between gap-1">
                          <span className="min-w-0 break-words text-xs font-semibold text-primary">{choice}</span>
                        </span>
                        {showVariantPrice && <span className="text-sm font-bold leading-tight text-on-surface tabular-nums break-words">{resolveProductPrice(product, choice).display}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {product.optionGroups.filter(group => group.label === "Photo Capacity").map(group => (
              <div key={group.label} className="flex min-w-0 flex-col gap-2">
                <span className="font-label text-xs font-semibold text-primary">Photo Capacity</span>
                <div data-capacity-variants role="group" aria-label="Choose photo capacity"
                  className="grid grid-cols-2 2xl:grid-cols-4 gap-2">
                  {group.choices.map(choice => {
                    const selected = selectedOptions[group.label] === choice;
                    const capacityPrice = resolveProductPrice(product, selectedSize, choice);
                    return (
                      <button key={choice} type="button" data-capacity-variant={choice}
                        aria-pressed={selected} onClick={() => changeOption(group.label, choice)}
                        className={`relative flex min-w-0 flex-col items-start justify-center gap-1 rounded-lg border px-2.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected ? "border-primary bg-primary/5 ring-1 ring-primary/25" : "border-outline-variant bg-surface-container-lowest hover:border-primary/50 hover:bg-primary/5"}`}>
                        <span className="flex w-full items-start justify-between gap-1">
                          <span className="min-w-0 break-words text-xs font-semibold text-primary">{choice}</span>
                        </span>
                        <span data-capacity-price className="text-sm font-bold leading-tight text-on-surface tabular-nums break-words">{capacityPrice.display}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {product.optionGroups.filter(group => group.label !== "Size" && group.label !== "Photo Capacity").map(group => (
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
          className={`${mobileDetailsOpen ? "fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4" : "hidden"} lg:!static lg:!inset-auto lg:!z-auto lg:!flex lg:!items-start lg:!justify-start lg:!bg-transparent lg:!p-0 lg:self-start w-full min-w-0`}
          onClick={() => setMobileDetailsOpen(false)}
        >
          <div
            ref={purchaseShellRef}
            data-purchase-shell
            role="dialog"
            aria-modal="true"
            aria-label={`Order details for ${product.name}`}
            onClick={(event) => event.stopPropagation()}
            className="group/purchase relative w-full max-w-xl max-h-[92dvh] overflow-y-auto overscroll-contain bg-surface-container-lowest rounded-t-2xl sm:rounded-2xl border border-outline-variant p-4 sm:p-6 lg:p-4 xl:p-5 2xl:p-6 flex flex-col gap-4 shadow-2xl lg:max-w-none lg:h-[var(--purchase-height,auto)] lg:max-h-[var(--purchase-height,none)] lg:min-h-0 lg:overflow-clip lg:!overscroll-y-auto lg:rounded-xl lg:shadow-sm"
          >
            <div ref={purchaseScrollRef} data-purchase-scroll className="contents lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-y-auto lg:[scrollbar-width:thin] lg:[scrollbar-color:transparent_transparent] lg:group-hover/purchase:[scrollbar-color:#bda67b_transparent] lg:data-[scrolling=true]:[scrollbar-color:#bda67b_transparent]">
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
            <div ref={submissionFieldRef} data-product-submission className="pt-1">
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

            </div>

          {/* Quantity & Add to Cart remain pinned beneath the desktop scroll area. */}
          <div data-purchase-footer className="flex flex-wrap items-center gap-2 pt-2 lg:gap-1.5 lg:pt-1.5 lg:shrink-0 lg:border-t lg:border-outline-variant">
            <div className="inline-flex items-center border border-outline-variant rounded-full bg-surface px-1.5 py-0.5 shrink-0">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantityInput(String(clampQuantity(qty - 1)))}
                disabled={qty <= 1}
                className="w-8 h-8 lg:w-6 lg:h-6 rounded-full text-primary hover:bg-primary-container inline-flex items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <input name="product-quantity"
                type="number"
                min={1}
                max={Math.max(1, availableStock)}
                step={1}
                inputMode="numeric"
                value={quantityInput}
                onChange={(e) => {
                  if (/^\d*$/.test(e.target.value)) setQuantityInput(e.target.value);
                }}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={() => setQuantityInput(String(clampQuantity(qty)))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                aria-label="Quantity"
                className="w-10 lg:w-8 text-center border-0 bg-transparent font-label text-[11px] sm:text-sm font-semibold tabular-nums focus:outline-none focus:ring-1 focus:ring-primary rounded [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantityInput(String(clampQuantity(qty + 1)))}
                disabled={qty >= availableStock}
                className="w-8 h-8 lg:w-6 lg:h-6 rounded-full text-primary hover:bg-primary-container inline-flex items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[10px] sm:text-xs text-on-surface-variant min-w-0">{customerDataStatus.inventory === "ready" ? availableStock + " unit(s) currently available" : customerDataStatus.inventory === "error" ? "Availability unavailable" : "Checking availability..."}</p>

            {stockError && qty > availableStock && (
              <p role="alert" className="basis-full text-xs font-semibold text-error">{stockError}</p>
            )}
            {priceInfo.priceOnRequest ? (
              <Link
                href={`/support?product=${encodeURIComponent(product.name)}`}
                className="flex-1 min-w-[130px] lg:basis-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 lg:py-2 lg:px-3 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap"
              >
                <span>Contact Studio for Price</span>
              </Link>
            ) : (
              <div data-purchase-actions className="grid w-full grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleAddToCart()}
                disabled={purchaseDisabled}
                aria-busy={purchaseDisabled}
                className="min-w-0 inline-flex items-center justify-center gap-1 py-2.5 px-2 lg:py-2 lg:px-1 rounded-full border border-tertiary text-primary font-label text-[12px] font-semibold hover:bg-primary-container transition-colors cursor-pointer whitespace-nowrap"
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
              <button type="button" onClick={() => handleAddToCart(true)}
                disabled={purchaseDisabled} aria-busy={purchaseDisabled}
                className="min-w-0 inline-flex items-center justify-center gap-1 py-2.5 px-2 lg:py-2 lg:px-1 rounded-full bg-gold-shimmer text-on-tertiary font-label text-[12px] font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap">
                Buy Now
              </button>
              </div>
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
          data-related-keepsakes
          className="flex gap-3 md:gap-4 overflow-x-auto overflow-y-hidden pb-3 snap-x snap-mandatory touch-pan-x overscroll-x-contain scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Browse related studio keepsakes horizontally"
          tabIndex={0}
        >
          {relatedProducts.map((rel) => (
            <div
              key={rel.id}
              className="min-w-0 flex-[0_0_calc((100%-0.75rem)/2)] md:flex-[0_0_calc((100%-2rem)/3)] lg:flex-[0_0_calc((100%-4rem)/5)] snap-start"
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
