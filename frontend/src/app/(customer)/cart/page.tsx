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
import { formatINR, PRODUCTS } from "@/data/catalogue";
import { isProductPaused } from "@/lib/portal-data";
import { useStore } from "@/context/StoreContext";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { CartPhotoViewer } from "@/components/customer/CartPhotoViewer";
import { getCartPhotos, type CartPhotoTarget } from "@/lib/cart-photo-selection";

export default function ShoppingCartPage() {
  const router=useRouter();
  const {
    hydrated,sessionReady,isLoggedIn,customerDataStatus,loadCustomerResource,
    cart,
    cartCount,
    cartSubtotal,
    cartTotal,
    updateCartQty,
    replaceCartPhoto,
    removeFromCart,
    stageGuestCheckout,
  } = useStore();

  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [photoTarget,setPhotoTarget]=useState<CartPhotoTarget|null>(null);
  const photoItem=photoTarget ? cart.find(item=>item.cartItemId===photoTarget.cartItemId) : undefined;

  useEffect(() => {
    if (!mobileSummaryOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileSummaryOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileSummaryOpen]);
  function proceedToCheckout(){
    if(!cart.length||!sessionReady)return;
    if(!isLoggedIn&&!stageGuestCheckout())return;
    setMobileSummaryOpen(false);
    router.push(isLoggedIn?"/checkout":"/customer/auth");
  }
  const pendingItem = cart.find((c) => c.cartItemId === pendingRemoveId);
  const recommendations = PRODUCTS.filter(product => !cart.some(item => !item.isCombo && item.productId === product.id) && !isProductPaused(product.id) && Number.isFinite(product.price)).slice(0, 3);
  const ready = hydrated && sessionReady && (!isLoggedIn || customerDataStatus.cart === "ready");

  return (
    <main data-cart-page className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-5 sm:py-7">
      {!ready ? (
        <section className="rounded-lg bg-surface-container-lowest border border-outline-variant px-5 py-8">
          <h1 className="font-headline text-3xl font-semibold text-primary mb-5">Shopping Cart</h1>
          <div className="py-8 text-center text-sm text-on-surface-variant">
            {isLoggedIn && customerDataStatus.cart === "error" ? <>Could not load your shopping bag. <button type="button" className="underline" onClick={()=>void loadCustomerResource("cart").catch(()=>{})}>Retry</button></> : "Loading your shopping bag..."}
          </div>
        </section>
      ) : (
        <div data-cart-layout className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(260px,24%)] xl:grid-cols-[minmax(0,1fr)_minmax(300px,22%)] gap-4 xl:gap-5 items-start">
          <section data-cart-list aria-label="Cart items" className="min-w-0 bg-surface-container-lowest rounded-lg border border-outline-variant px-3 sm:px-5 lg:px-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pt-5 pb-3">
              <h1 className="font-headline font-semibold text-primary">Shopping Cart</h1>
              <Link href="/products" className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"><ArrowLeft className="w-3.5 h-3.5" aria-hidden="true"/>Continue Shopping</Link>
            </div>
            {cart.length === 0 ? (
              <div className="border-t border-outline-variant py-12 text-center flex flex-col items-center gap-3">
                <ShoppingBag className="w-10 h-10 text-primary" aria-hidden="true" />
                <h2 className="font-headline font-semibold text-primary">Your shopping cart is empty</h2>
                <p className="text-sm text-on-surface-variant max-w-md">Explore our studio albums, frames, calendars and keepsakes.</p>
                <Link href="/products" className="mt-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary">Browse Products</Link>
              </div>
            ) : (
              <>
                <div className="hidden sm:flex justify-end text-xs font-medium text-on-surface-variant pb-2 border-b border-outline-variant">Price</div>
                {cart.map((item) => {
                  const href = item.isCombo && item.comboSlug ? `/combos/${item.comboSlug}` : `/products/${item.productId}${item.options.Size ? `?size=${encodeURIComponent(item.options.Size)}` : ""}`;
                  return (
                    <article key={item.cartItemId} data-cart-row className="grid grid-cols-[88px_minmax(0,1fr)] sm:grid-cols-[132px_minmax(0,1fr)_auto] lg:grid-cols-[clamp(114px,12vw,196px)_minmax(0,1fr)_minmax(80px,auto)] gap-x-3 sm:gap-x-4 lg:gap-x-5 gap-y-2 py-4 sm:py-5 lg:py-6 border-b border-outline-variant items-start min-w-0">
                      <Link href={href} className="block row-span-2 sm:row-span-1 w-full aspect-square overflow-hidden rounded-md bg-[#FAF6EE]">
                        <Image unoptimized width={800} height={800} src={catalogueImageSrc(item.img, item.productId)} alt={item.name} className="w-full h-full object-contain" />
                      </Link>
                      <div data-cart-details className="min-w-0 flex flex-col gap-1">
                        <Link href={href} className="w-fit hover:underline text-primary">
                          <h2 className="cart-mobile-title font-headline font-semibold leading-snug text-primary">{item.name}</h2>
                        </Link>
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-1">
                          <span className="cart-mobile-category text-xs text-secondary font-semibold">{item.category}</span>
                          <span className="text-xs text-on-surface-variant">{item.isCombo ? "Custom collection" : "Custom keepsake"}</span>
                        </div>
                        {Object.entries(item.options).length > 0 && <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-on-surface-variant">
                          {Object.entries(item.options).map(([label,value]) => <div key={label} className="flex flex-wrap gap-1"><dt className="font-semibold text-primary">{label}:</dt><dd className="break-words">{value}</dd></div>)}
                        </dl>}
                        {item.meta && (item.isCombo || Object.keys(item.options).length === 0) && <p className="cart-mobile-meta text-xs text-on-surface-variant">{item.meta}</p>}
                        {item.monogram && <p className="text-xs text-on-surface-variant"><strong>Personalization:</strong> {item.monogram}</p>}
                        {item.priceNote && <p className="cart-mobile-price-note text-xs font-medium text-secondary">{item.priceNote}</p>}
                    {item.uploadedPhotos && item.uploadedPhotos.length > 0 ? (
                      <div className="mt-2 space-y-1.5">
                        {item.uploadedPhotos.map((grp) => (
                          <div
                            key={grp.groupId}
                            className="p-2 rounded-md bg-surface border border-outline-variant/60"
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
                                  <button key={`${grp.groupId}-${idx}`} type="button" aria-label={`View uploaded ${grp.groupLabel} photo ${idx+1}`} onClick={()=>setPhotoTarget({cartItemId:item.cartItemId,groupId:grp.groupId,index:idx})} className="w-9 h-9 rounded overflow-hidden border border-tertiary hover:ring-2 hover:ring-primary/40 cursor-zoom-in">
                                    <NativeMediaImage src={photo.dataUrl} privateMedia={photo.backendPath?{bucket:"photo-order-images",path:photo.backendPath}:undefined} alt={`${grp.groupLabel} #${idx+1}`} className="w-full h-full object-cover" />
                                  </button>
                                ))}
                                {grp.photos.length > 6 && (
                                  <button type="button" aria-label={`View all ${grp.groupLabel} photos`} onClick={()=>setPhotoTarget({cartItemId:item.cartItemId,groupId:grp.groupId,index:6})} className="w-9 h-9 rounded bg-surface-container border border-outline-variant inline-flex items-center justify-center font-label text-[10px] font-semibold text-primary hover:bg-primary-container">+{grp.photos.length-6}</button>
                                )}
                                {grp.photos.length>0 && <button type="button" onClick={()=>setPhotoTarget({cartItemId:item.cartItemId,groupId:grp.groupId,index:0})} className="self-center text-[11px] font-semibold text-secondary underline">View / replace photos</button>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : item.googleDriveLink ? (
                      <div className="mt-2.5 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-surface border border-outline-variant/60 max-w-full">
                        <Link2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <span className="block font-label text-[11px] font-semibold text-primary">
                            Google Drive Link
                          </span>
                          <a
                            href={item.googleDriveLink}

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
                        <div className="mt-2.5 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-surface border border-outline-variant/60">
                          <button type="button" aria-label="View uploaded photo" onClick={()=>setPhotoTarget({cartItemId:item.cartItemId,index:0})} className="w-10 h-10 shrink-0 rounded overflow-hidden border border-tertiary cursor-zoom-in hover:ring-2 hover:ring-primary/40"><NativeMediaImage src={item.uploadedPhoto.dataUrl} privateMedia={item.uploadedPhoto.backendPath?{bucket:"photo-order-images",path:item.uploadedPhoto.backendPath}:undefined} alt={`Customer upload: ${item.uploadedPhoto.fileName}`} className="w-full h-full object-cover"/></button>
                          <div className="min-w-0">
                            <span className="block font-label text-[11px] font-semibold text-primary">
                              Your Uploaded Photo
                            </span>
                            <span className="block text-[11px] text-on-surface-variant truncate max-w-52">
                              {item.uploadedPhoto.fileName}
                            </span>
                            <button type="button" onClick={()=>setPhotoTarget({cartItemId:item.cartItemId,index:0})} className="text-[11px] font-semibold text-secondary underline">View / replace photo</button>
                          </div>
                        </div>
                      )
                    )}

                        <div data-cart-actions className="flex flex-wrap items-center gap-2 sm:gap-3 mt-2">
                          <div className="inline-flex items-center rounded-full border border-tertiary bg-surface-container-lowest">
                            <button type="button" onClick={() => item.qty === 1 ? setPendingRemoveId(item.cartItemId) : updateCartQty(item.cartItemId, -1)} aria-label={item.qty === 1 ? "Remove last unit" : "Decrease quantity"} className="w-8 h-8 inline-flex items-center justify-center text-primary hover:bg-primary-container rounded-l-full cursor-pointer">
                              {item.qty === 1 ? <Trash2 className="w-3.5 h-3.5" aria-hidden="true"/> : <Minus className="w-3.5 h-3.5" aria-hidden="true"/>}
                            </button>
                            <span className="min-w-8 text-center font-label text-sm font-semibold tabular-nums text-primary">{item.qty}</span>
                            <button type="button" onClick={() => updateCartQty(item.cartItemId, 1)} aria-label="Increase quantity" className="w-8 h-8 inline-flex items-center justify-center text-primary hover:bg-primary-container rounded-r-full cursor-pointer"><Plus className="w-3.5 h-3.5" aria-hidden="true"/></button>
                          </div>
                          <span className="h-4 border-l border-outline-variant" aria-hidden="true"/>
                          <button type="button" onClick={() => setPendingRemoveId(item.cartItemId)} aria-label={`Remove ${item.name}`} className="text-xs font-semibold text-secondary hover:text-error hover:underline cursor-pointer">Delete</button>
                        </div>
                      </div>
                      <div data-cart-price className="col-start-2 sm:col-start-3 sm:row-start-1 sm:text-right min-w-0">
                        <p className="cart-mobile-price font-title font-semibold text-primary tabular-nums">{formatINR(item.price * item.qty)}</p>
                        {item.qty > 1 && <span className="text-[11px] text-on-surface-variant tabular-nums">{formatINR(item.price)} each</span>}
                      </div>
                    </article>
                  );
                })}
                <div className="flex justify-end items-center gap-2 flex-wrap py-4 text-primary text-sm">Subtotal ({cartCount} {cartCount === 1 ? "item" : "items"}): <strong className="font-title tabular-nums">{formatINR(cartSubtotal)}</strong></div>
              </>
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
                <button
                  type="button"
                  onClick={proceedToCheckout}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 transition-opacity"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </section>
            </div>
          )}

          <aside className="hidden lg:flex flex-col gap-4 min-w-0" aria-label="Cart summary and recommendations">
            <section data-cart-summary className="rounded-lg border border-outline-variant bg-surface-container-lowest shadow-sm p-4 xl:p-5">
              <h2 className="font-headline font-semibold text-primary mb-3">Order Summary</h2>
              <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold mb-3"><ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true"/>Complimentary packaging &amp; shipping</div>
              <dl className="space-y-2 text-xs border-t border-outline-variant py-3">
                <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">Subtotal ({cartCount} {cartCount === 1 ? "item" : "items"})</dt><dd className="font-semibold text-primary tabular-nums text-right">{formatINR(cartSubtotal)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-on-surface-variant">Packaging &amp; shipping</dt><dd className="font-semibold text-primary">Complimentary</dd></div>
              </dl>
              <div className="flex items-center justify-between gap-2 border-t border-outline-variant py-3"><span className="font-semibold text-sm text-primary">Total Payable</span><strong data-cart-total className="font-title text-primary tabular-nums">{formatINR(cartTotal)}</strong></div>
              {cart.length > 0 ? <button type="button" onClick={proceedToCheckout} className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-gold-shimmer text-on-tertiary text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity">Proceed to Checkout<ArrowRight className="w-4 h-4" aria-hidden="true"/></button> : <button type="button" disabled className="w-full py-2.5 rounded-full bg-surface-container-high text-xs font-semibold text-on-surface-variant opacity-60 cursor-not-allowed">Proceed to Checkout</button>}
              <p className="mt-3 text-xs text-on-surface-variant leading-snug">Each custom album and framed print undergoes a 3-point archival inspection before dispatch.</p>
            </section>
            {recommendations.length > 0 && <section data-cart-recommendations className="rounded-lg border border-outline-variant bg-surface-container-lowest shadow-sm p-4 xl:p-5">
              <h2 className="font-headline font-semibold text-primary mb-3">You may also like</h2>
              <div className="divide-y divide-outline-variant">{recommendations.map(product => <Link key={product.id} href={`/products/${product.id}`} className="flex gap-3 py-3 first:pt-0 last:pb-0 group">
                <Image src={catalogueImageSrc(product.img,product.id)} alt={product.name} unoptimized width={96} height={96} loading="lazy" className="w-16 h-16 rounded-md object-contain bg-[#FAF6EE] shrink-0"/>
                <div className="min-w-0 flex flex-col gap-1"><span className="text-xs font-semibold text-primary group-hover:underline leading-tight">{product.name}</span><span className="font-title text-sm font-semibold text-primary tabular-nums">{formatINR(product.price)}</span><span className="text-[11px] text-secondary font-semibold">View product</span></div>
              </Link>)}</div>
            </section>}
          </aside>
        </div>
      )}

      {photoTarget && photoItem && getCartPhotos(photoItem,photoTarget.groupId).length>0 && <CartPhotoViewer key={`${photoTarget.cartItemId}:${photoTarget.groupId??"single"}`} item={photoItem} target={photoTarget} isLoggedIn={isLoggedIn} onReplace={replaceCartPhoto} onClose={()=>setPhotoTarget(null)}/>}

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
