"use client";
import Image from "next/image";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";


import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Link2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";

export default function ShoppingCartPage() {
  const router = useRouter();
  const {
    hydrated,sessionReady,isLoggedIn,customerDataStatus,loadCustomerResource,
    cart,
    cartCount,
    cartSubtotal,
    cartGst,
    gstRate,
    cartTotal,
    updateCartQty,
    removeFromCart,
  } = useStore();

  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  useEffect(() => {
    if (!mobileSummaryOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileSummaryOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileSummaryOpen]);
  const pendingItem = cart.find((c) => c.cartItemId === pendingRemoveId);

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-6 border-b border-outline-variant mb-8">
        <div>
          <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
            Review Your Bag
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
            Shopping Cart
          </h1>
        </div>
        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 font-label text-sm font-semibold text-primary hover:text-secondary"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Continue Shopping</span>
        </Link>
      </div>

      {!hydrated || !sessionReady || (isLoggedIn && customerDataStatus.cart!=="ready") ? (
        <div className="py-12 text-center text-sm text-on-surface-variant">
          {isLoggedIn && customerDataStatus.cart==="error" ? <>Could not load your shopping bag. <button type="button" className="underline" onClick={()=>void loadCustomerResource("cart").catch(()=>{})}>Retry</button></> : "Loading your shopping bag..."}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Cart Items List */}
          <section
            aria-label="Cart items"
            className="lg:col-span-8 flex flex-col gap-4"
          >
            {cart.length === 0 ? (
              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-12 text-center flex flex-col items-center gap-3 shadow-sm">
                <ShoppingBag
                  className="w-10 h-10 text-primary"
                  aria-hidden="true"
                />
                <h2 className="font-headline text-2xl font-semibold text-primary">
                  Your shopping cart is empty
                </h2>
                <p className="text-sm text-on-surface-variant max-w-md">
                  Explore our handcrafted albums, solid walnut frames, and
                  archival cotton prints.
                </p>
                <Link
                  href="/products"
                  className="mt-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
                >
                  Browse Products
                </Link>
              </div>
            ) : (
              cart.map((item) => (
                <article
                  key={item.cartItemId}
                  role="link"
                  tabIndex={0}
                  onClick={() => router.push(item.isCombo && item.comboSlug ? `/combos/${item.comboSlug}` : `/products/${item.productId}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      router.push(item.isCombo && item.comboSlug ? `/combos/${item.comboSlug}` : `/products/${item.productId}`);
                    }
                  }}
                  className="bg-surface-container-lowest rounded-xl border border-outline-variant p-3 sm:p-6 shadow-sm flex flex-row gap-3 sm:gap-4 items-start sm:items-center cursor-pointer"
                >
                  <Link
                    href={
                      item.isCombo && item.comboSlug
                        ? `/combos/${item.comboSlug}`
                        : `/products/${item.productId}`
                    }
                    onClick={(event) => event.stopPropagation()}
                    className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 overflow-hidden rounded-lg border border-outline-variant"
                  >
                    <Image unoptimized width={800} height={800} loading="eager"
                      src={catalogueImageSrc(item.img, item.productId)}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </Link>

                  <div className="flex-1 min-w-0 w-full">
                    <span className="cart-mobile-category inline-block px-2.5 py-0.5 max-md:px-2 rounded-full bg-primary-container text-on-primary-container font-label text-xs max-md:text-[9px] font-semibold mb-1.5">
                      {item.category}
                    </span>
                    <Link
                      href={
                        item.isCombo && item.comboSlug
                          ? `/combos/${item.comboSlug}`
                          : `/products/${item.productId}`
                      }
                      onClick={(event) => event.stopPropagation()}
                    >
                      <h2 className="cart-mobile-title font-headline text-xl max-md:text-sm font-semibold text-primary hover:text-secondary">
                        {item.name}
                      </h2>
                    </Link>
                    <p className="cart-mobile-meta text-xs max-md:text-[11px] text-on-surface-variant mt-0.5">
                      {item.meta}
                    </p>
                    {item.priceNote && (
                      <p className="cart-mobile-price-note text-[11px] max-md:text-[10px] font-medium text-secondary mt-0.5">
                        {item.priceNote}
                      </p>
                    )}

                    {item.uploadedPhotos && item.uploadedPhotos.length > 0 ? (
                      <div className="mt-2.5 space-y-2">
                        {item.uploadedPhotos.map((grp) => (
                          <div
                            key={grp.groupId}
                            className="p-2.5 rounded-lg bg-primary-container/50 border border-outline-variant"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="font-label text-[11px] font-semibold text-primary">
                                {grp.groupLabel}
                              </span>
                              <span className="font-label text-[11px] font-semibold text-emerald-700">
                                {grp.googleDriveLink
                                  ? "Google Drive Link"
                                  : grp.minRequiredCount &&
                                    grp.minRequiredCount < grp.requiredCount
                                  ? `${grp.photos.length} Photo${grp.photos.length === 1 ? "" : "s"} (${grp.requiredCount} Cap.)`
                                  : `${grp.photos.length}/${grp.requiredCount} Photos`}
                              </span>
                            </div>
                            {grp.googleDriveLink ? (
                              <a
                                href={grp.googleDriveLink}
                                onClick={(event) => event.stopPropagation()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-secondary hover:underline max-w-full truncate"
                              >
                                <Link2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{grp.googleDriveLink}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              </a>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {grp.photos.slice(0, 6).map((photo, idx) => (
                                  <NativeMediaImage
                                    key={`${grp.groupId}-${idx}`}
                                    src={photo.dataUrl}
                                    alt={`${grp.groupLabel} #${idx + 1}`}
                                    className="w-8 h-8 rounded object-cover border border-tertiary"
                                  />
                                ))}
                                {grp.photos.length > 6 && (
                                  <span className="w-8 h-8 rounded bg-surface-container border border-outline-variant inline-flex items-center justify-center font-label text-[10px] font-semibold text-primary">
                                    +{grp.photos.length - 6}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : item.googleDriveLink ? (
                      <div className="mt-2.5 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-primary-container/50 border border-outline-variant max-w-full">
                        <Link2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <span className="block font-label text-[11px] font-semibold text-primary">
                            Google Drive Link
                          </span>
                          <a
                            href={item.googleDriveLink}
                            onClick={(event) => event.stopPropagation()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-secondary hover:underline truncate max-w-60"
                          >
                            <span className="truncate">{item.googleDriveLink}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    ) : (
                      item.uploadedPhoto && (
                        <div className="mt-2.5 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-primary-container/50 border border-outline-variant">
                          <NativeMediaImage
                            src={item.uploadedPhoto.dataUrl}
                            alt={`Customer upload: ${item.uploadedPhoto.fileName}`}
                            className="w-9 h-9 rounded object-cover border border-tertiary shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="block font-label text-[11px] font-semibold text-primary">
                              Your Uploaded Photo
                            </span>
                            <span className="block text-[11px] text-on-surface-variant truncate max-w-52">
                              {item.uploadedPhoto.fileName}
                            </span>
                          </div>
                        </div>
                      )
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 max-md:gap-2 mt-4 max-md:mt-2">
                      <div className="inline-flex items-center rounded-full border border-outline-variant bg-surface">
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); updateCartQty(item.cartItemId, -1); }}
                          aria-label="Decrease quantity"
                          disabled={item.qty <= 1}
                          className="w-9 h-9 inline-flex items-center justify-center text-primary hover:bg-primary-container rounded-l-full disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="px-3 font-label text-sm font-semibold text-primary tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); updateCartQty(item.cartItemId, 1); }}
                          aria-label="Increase quantity"
                          className="w-9 h-9 inline-flex items-center justify-center text-primary hover:bg-primary-container rounded-r-full cursor-pointer"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="cart-mobile-price font-title text-lg max-md:text-xs font-semibold text-primary tabular-nums">
                            {formatINR(item.price * item.qty)}
                          </p>
                          {item.qty > 1 && (
                            <p className="text-[11px] text-on-surface-variant tabular-nums">
                              {formatINR(item.price)} each
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); setPendingRemoveId(item.cartItemId); }}
                          aria-label={`Remove ${item.name}`}
                          className="inline-flex items-center gap-1 text-xs font-label font-semibold text-secondary hover:text-error cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>


          {cart.length > 0 && (
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => setMobileSummaryOpen(true)}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity"
              >
                Proceed to Order
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {mobileSummaryOpen && (
            <div
              className="lg:hidden fixed inset-0 z-[100] flex items-end justify-center bg-black/50"
              onClick={() => setMobileSummaryOpen(false)}
              role="presentation"
            >
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="mobile-order-summary-title"
                onClick={(event) => event.stopPropagation()}
                className="w-full max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-surface-container-lowest border border-outline-variant p-5 pb-8 shadow-2xl"
              >
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-outline-variant">
                  <h2 id="mobile-order-summary-title" className="font-headline text-xl font-semibold text-primary">
                    Order Summary
                  </h2>
                  <button
                    type="button"
                    onClick={() => setMobileSummaryOpen(false)}
                    aria-label="Close order summary"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-full hover:bg-surface-container text-primary"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
                <dl className="flex flex-col gap-3 py-4 border-b border-outline-variant text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-on-surface-variant">Subtotal ({cartCount} {cartCount === 1 ? "item" : "items"})</dt>
                    <dd className="font-title font-semibold text-on-surface tabular-nums">{formatINR(cartSubtotal)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-on-surface-variant">Archival Packaging &amp; Shipping</dt>
                    <dd className="font-label text-xs font-semibold text-primary">Complimentary</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-on-surface-variant">Estimated GST {Number.isFinite(gstRate)?`(${Math.round(gstRate*100)}%)`:""}</dt>
                    <dd className="font-title font-semibold text-on-surface tabular-nums">{formatINR(cartGst)}</dd>
                  </div>
                </dl>
                <div className="flex items-center justify-between gap-4 py-4">
                  <span className="font-headline text-lg font-semibold text-primary">Total Payable</span>
                  <span className="font-headline text-2xl font-semibold text-primary tabular-nums">{formatINR(cartTotal)}</span>
                </div>
                <div className="mb-4 p-3.5 rounded-lg bg-primary-container/60 border border-outline-variant flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Every custom album and framed print undergoes a 3-point archival inspection at our Bengaluru studio before dispatch.
                  </p>
                </div>
                <Link
                  href="/checkout"
                  onClick={() => setMobileSummaryOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </section>
            </div>
          )}

          {/* Order Summary Panel */}
          <aside className="hidden lg:block lg:col-span-4 bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm sticky top-24">
            <h2 className="font-headline text-2xl font-semibold text-primary pb-3 border-b border-outline-variant">
              Order Summary
            </h2>
            <dl className="flex flex-col gap-3 py-4 border-b border-outline-variant text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-on-surface-variant">
                  Subtotal ({cartCount} {cartCount === 1 ? "item" : "items"})
                </dt>
                <dd className="font-title font-semibold text-on-surface tabular-nums">
                  {formatINR(cartSubtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-on-surface-variant">
                  Archival Packaging &amp; Shipping
                </dt>
                <dd className="font-label text-xs font-semibold text-primary">
                  Complimentary
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-on-surface-variant">
                  Estimated GST {Number.isFinite(gstRate)?`(${Math.round(gstRate*100)}%)`:""}
                </dt>
                <dd className="font-title font-semibold text-on-surface tabular-nums">
                  {formatINR(cartGst)}
                </dd>
              </div>
            </dl>
            <div className="flex items-center justify-between py-4">
              <span className="font-headline text-xl font-semibold text-primary">
                Total Payable
              </span>
              <span className="font-headline text-2xl font-semibold text-primary tabular-nums">
                {formatINR(cartTotal)}
              </span>
            </div>

            {cart.length > 0 ? (
              <Link
                href="/checkout"
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                disabled
                className="w-full py-3.5 px-6 rounded-full bg-surface-container-high text-on-surface-variant font-label text-sm font-semibold opacity-60 cursor-not-allowed"
              >
                Proceed to Checkout
              </button>
            )}

            <div className="mt-4 p-3.5 rounded-lg bg-primary-container/60 border border-outline-variant flex items-start gap-2.5">
              <ShieldCheck
                className="w-5 h-5 text-primary shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Every custom album and framed print undergoes a 3-point archival
                inspection at our Bengaluru studio before dispatch.
              </p>
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingRemoveId)}
        title="Remove Item from Cart?"
        message={
          pendingItem
            ? `Remove "${pendingItem.name}" from your shopping cart?`
            : "Remove this item from your shopping cart?"
        }
        confirmLabel="Remove Item"
        onConfirm={() => {
          if (pendingRemoveId) removeFromCart(pendingRemoveId);
          setPendingRemoveId(null);
        }}
        onCancel={() => setPendingRemoveId(null)}
      />
    </main>
  );
}
