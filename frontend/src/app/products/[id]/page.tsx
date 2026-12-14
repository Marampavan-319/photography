"use client";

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
  ShieldCheck,
  ShoppingBag,
  Star,
} from "lucide-react";
import { PRODUCTS, getProductById, resolveProductPrice } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { ProductCard } from "@/components/ProductCard";
import { CustomerPhotoUpload } from "@/components/CustomerPhotoUpload";
import type { Product, UploadedCustomerPhoto } from "@/types/store";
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
  const collectionLabel = searchParams.get("collection") || "";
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
      key={product.id}
      product={product}
      stockMap={stockMap}
      activeCollectionLabel={collectionLabel}
      initialSize={initialSizeParam}
    />
  );
}

function ProductDetailsInner({
  product,
  stockMap,
  activeCollectionLabel,
  initialSize,
}: {
  product: Product;
  stockMap: ProductStock;
  activeCollectionLabel: string;
  initialSize: string;
}) {
  const { addToCart, toggleWishlist, isWishlisted, reviews, hydrated } =
    useStore();

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const [qty, setQty] = useState(1);

  const galleryImages = product.gallery.length > 0 ? product.gallery : [product.img];

  useEffect(() => {
    // Pause the automatic slideshow whenever the customer opens the image viewer.
    if (
      isImageViewerOpen ||
      galleryImages.length <= 1 ||
      window.matchMedia("(max-width: 767px)").matches
    ) return;
    const slideTimer = window.setInterval(() => {
      setSelectedImageIdx((current) => (current + 1) % galleryImages.length);
    }, 6000);
    return () => window.clearInterval(slideTimer);
  }, [galleryImages.length, isImageViewerOpen]);

  useEffect(() => {
    if (!isImageViewerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsImageViewerOpen(false);
      if (event.key === "ArrowLeft") showPreviousImage();
      if (event.key === "ArrowRight") showNextImage();
    };
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isImageViewerOpen, galleryImages.length]);

  function showPreviousImage() {
    setSelectedImageIdx((current) =>
      (current - 1 + galleryImages.length) % galleryImages.length
    );
  }

  function showNextImage() {
    setSelectedImageIdx((current) => (current + 1) % galleryImages.length);
  }
  const [monogram, setMonogram] = useState("");
  const [uploadedPhoto, setUploadedPhoto] =
    useState<UploadedCustomerPhoto | null>(null);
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

  const selectedStockKey = productVariantStockKey(product.id, selectedOptions);
  const availableStock = stockMap[selectedStockKey] ?? 0;

  const selectedSize =
    selectedOptions["Size"] || product.sizeOptions[0]?.label || "";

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

  function handleAddToCart() {
    if (qty > availableStock) {
      setPhotoError(`Only ${availableStock} unit(s) are currently available.`);
      return;
    }
    if (!uploadedPhoto) {
      setPhotoError(
        "Please upload your photo before adding this product to cart."
      );
      return;
    }
    const resolved: Record<string, string> = {};
    product.optionGroups.forEach((g) => {
      resolved[g.label] = selectedOptions[g.label] || g.choices[0];
    });
    const res = addToCart(product, qty, resolved, monogram, uploadedPhoto);
    if (!res.ok) {
      setPhotoError(
        res.error ||
          "Please upload your photo before adding this product to cart."
      );
      return;
    }
    setPhotoError("");
    setAddedJustNow(true);
    window.setTimeout(() => setAddedJustNow(false), 1800);
  }

  return (
    <main className="flex-1 max-w-7xl mx-auto w-full px-4 md:px-8 py-10">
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

      {/* Main Product Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Product Image Slider & Size Selection */}
        <div className="lg:col-span-7 flex flex-col gap-4 w-full">
          <div className="relative w-full max-w-[560px] mx-auto rounded-xl overflow-hidden border border-outline-variant bg-[#FAF6EE] shadow-sm">
            <div className="w-full h-72 sm:h-80 md:h-[420px] overflow-hidden">
              <div
                className="flex h-full transition-transform duration-500 ease-in-out"
                style={{ transform: `translateX(-${selectedImageIdx * 100}%)` }}
              >
                {galleryImages.map((imgUrl, idx) => (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className="w-full h-full shrink-0 flex items-center justify-center"
                    aria-hidden={selectedImageIdx !== idx}
                  >
                    <button
                      type="button"
                      onClick={() => setIsImageViewerOpen(true)}
                      className="w-full h-full cursor-zoom-in"
                      aria-label={`Open product image ${idx + 1} in full-screen viewer`}
                    >
                      <img
                        src={imgUrl}
                        alt={`${product.name} image ${idx + 1}`}
                        className="w-full h-full object-contain"
                      />
                    </button>
                  </div>
                ))}
              </div>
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
          </div>

          {galleryImages.length > 1 && (
            <div className="w-full max-w-[560px] mx-auto flex items-center justify-center gap-2" aria-label="Product image slides">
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
              <img
                src={galleryImages[selectedImageIdx]}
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

          {/* Available Size Selection Below Product Image */}
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="font-label text-xs font-semibold uppercase tracking-wider text-secondary">
                {product.dimensionsLabel || "Available Sizes"}
              </span>
              {activeCollectionLabel && (
                <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
                  {activeCollectionLabel}
                </span>
              )}
            </div>
            <div
              className="flex flex-wrap gap-2.5"
              role="group"
              aria-label={`Select size for ${product.name}`}
            >
              {product.sizeOptions.map((opt) => {
                const isSelected = selectedSize === opt.label;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() =>
                      setSelectedOptions((prev) => ({
                        ...prev,
                        Size: opt.label,
                      }))
                    }
                    aria-pressed={isSelected}
                    className={`px-4 py-2 rounded-lg font-label text-sm font-semibold border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-primary text-on-primary border-primary ring-2 ring-tertiary/60 shadow-sm"
                        : "bg-surface text-primary border-outline-variant hover:border-tertiary hover:bg-primary-container"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Details, Customization & Mandatory Customer Photo Upload Card */}
        <div className="lg:col-span-5 bg-surface-container-lowest rounded-xl border border-outline-variant p-6 md:p-8 flex flex-col gap-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-xs font-semibold">
              {product.category}
            </span>
            <span className="px-3 py-1 rounded-full bg-primary/10 text-primary font-label text-xs font-semibold">
              {product.availability}
            </span>
          </div>

          <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary leading-tight">
            {product.name}
          </h1>

          <div className="flex items-center justify-between">
            <p className="font-headline text-3xl font-semibold text-primary tabular-nums">
              {priceInfo.display}
            </p>
            <a
              href="#product-reviews"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-secondary hover:underline"
            >
              <Star
                className="w-4 h-4 fill-tertiary text-tertiary"
                aria-hidden="true"
              />
              <span className="tabular-nums">{product.rating.toFixed(1)}</span>
              <span className="text-on-surface-variant font-normal">
                ({product.reviewCount + productReviews.length} reviews)
              </span>
            </a>
          </div>

          <p className="text-base text-on-surface-variant leading-relaxed">
            {product.description}
          </p>

          {product.includedItems && product.includedItems.length > 0 && (
            <div className="rounded-xl border border-outline-variant bg-surface p-3.5">
              <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-secondary mb-2">
                Catalogue Details &amp; Included Options
              </p>
              <ul className="space-y-1 text-xs text-primary">
                {product.includedItems.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="text-tertiary font-bold">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Customization Options */}
          <div className="flex flex-col gap-3 pt-2 border-t border-outline-variant">
            {product.optionGroups.map((group) => (
              <label key={group.label} className="flex flex-col gap-1.5">
                <span className="font-label text-xs font-semibold text-primary">
                  {group.label}
                </span>
                <select
                  value={selectedOptions[group.label] || group.choices[0]}
                  onChange={(e) =>
                    setSelectedOptions((prev) => ({
                      ...prev,
                      [group.label]: e.target.value,
                    }))
                  }
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {group.choices.map((choice) => (
                    <option key={choice} value={choice}>
                      {choice}
                    </option>
                  ))}
                </select>
              </label>
            ))}

            {product.allowMonogram && (
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-xs font-semibold text-primary">
                  {product.monogramLabel || "Custom Engraving / Monogram"}
                </span>
                <input
                  type="text"
                  value={monogram}
                  onChange={(e) => setMonogram(e.target.value)}
                  placeholder={product.monogramPlaceholder || "Optional text"}
                  className="rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </label>
            )}

            {/* Mandatory Customer Photo Upload */}
            <div className="pt-1">
              <CustomerPhotoUpload
                photo={uploadedPhoto}
                onChange={(nextPhoto) => {
                  setUploadedPhoto(nextPhoto);
                  if (nextPhoto) setPhotoError("");
                }}
                validationError={photoError}
                onClearError={() => setPhotoError("")}
                inputId={`product-photo-${product.id}`}
              />
            </div>
          </div>

          {/* Quantity & Add to Cart */}
          <div className="flex items-center gap-3 pt-2">
            <div className="inline-flex items-center border border-outline-variant rounded-full bg-surface px-2 py-1">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-8 h-8 rounded-full text-primary hover:bg-primary-container inline-flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <input
                type="number"
                min={1}
                max={availableStock}
                value={qty}
                onChange={(e) => setQty(Math.min(availableStock, Math.max(1, Number(e.target.value) || 1)))}
                aria-label="Quantity"
                className="w-12 text-center border-0 bg-transparent font-label text-sm font-semibold tabular-nums focus:outline-none"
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
            <p className="text-xs text-on-surface-variant">{availableStock} unit(s) currently available</p>

            {priceInfo.priceOnRequest ? (
              <Link
                href={`/support?product=${encodeURIComponent(product.name)}`}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity"
              >
                <span>Contact Studio for Price</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleAddToCart}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
              >
                {addedJustNow ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Added to Cart</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                    <span>Add to Cart</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              className={`flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full border font-label text-sm font-semibold transition-colors cursor-pointer ${
                saved
                  ? "border-primary bg-primary-container text-primary"
                  : "border-outline-variant text-primary hover:bg-primary-container"
              }`}
            >
              <Heart
                className={`w-4 h-4 ${saved ? "fill-primary text-primary" : ""}`}
                aria-hidden="true"
              />
              <span>{saved ? "Saved in Wishlist" : "Add to Wishlist"}</span>
            </button>
            <Link
              href="/cart"
              className="px-5 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors"
            >
              View Cart
            </Link>
          </div>

          <div className="mt-2 p-3.5 rounded-lg bg-primary-container/60 border border-outline-variant flex items-start gap-2.5">
            <ShieldCheck
              className="w-5 h-5 text-primary shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Handcrafted in Bengaluru with a 3-point archival inspection.
              Complimentary insured delivery across India.
            </p>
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {relatedProducts.map((rel) => (
            <ProductCard key={rel.id} product={rel} />
          ))}
        </div>
      </section>
    </main>
  );
}
