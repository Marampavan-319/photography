"use client";
import Image from "next/image";


import { CATALOGUE_IMAGE_PLACEHOLDER, catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { PRODUCTS, formatINR, resolveProductPrice } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import { useStore } from "@/context/StoreContext";
import { PhotoUploadOrderModal } from "@/components/customer/PhotoUploadOrderModal";
import { resolveProductWishlistEntry, type ProductWishlistEntry } from "@/lib/product-wishlist";
import { fetchBackendProductVariantMedia } from "@/lib/backend-v2";
import { productVariantMedia, type ProductVariantMediaRow } from "@/lib/product-variant-media";
import { productVariantStockKey } from "@/lib/portal-data";

export default function WishlistPage() {
  const router = useRouter();
  const { hydrated, wishlistIds, removeFromWishlist } = useStore();
  const [modalEntry, setModalEntry] = useState<ProductWishlistEntry | null>(null);
  const [mediaByProduct, setMediaByProduct] = useState<Record<string, ProductVariantMediaRow[]>>({});
  const savedProducts = wishlistIds.flatMap(key => {
    const entry = resolveProductWishlistEntry(key, PRODUCTS);
    return entry ? [entry] : [];
  });
  const savedProductIds = useMemo(() => [...new Set(wishlistIds.flatMap(key => {
    const entry = resolveProductWishlistEntry(key, PRODUCTS);
    return entry ? [entry.product.id] : [];
  }))], [wishlistIds]);
  useEffect(() => {
    const controller = new AbortController();
    for (const id of savedProductIds) {
      fetchBackendProductVariantMedia(id, controller.signal)
        .then(rows => { if (!controller.signal.aborted) setMediaByProduct(prev => ({...prev, [id]: rows})); })
        .catch(() => {});
    }
    return () => controller.abort();
  }, [savedProductIds]);
  function savedImage(entry: ProductWishlistEntry) {
    const options = Object.fromEntries(entry.product.optionGroups.map(group => [group.label, group.label === "Size" ? entry.size : group.choices[0]]));
    return productVariantMedia(entry.product, productVariantStockKey(entry.product.id, options), entry.size, mediaByProduct[entry.product.id] ?? []).find(media => media.kind === "image")?.src ?? CATALOGUE_IMAGE_PLACEHOLDER;
  }
  const savedCombos = COMBO_COLLECTIONS.filter((combo) => wishlistIds.includes(`combo:${combo.slug}`));
  const savedCount = savedProducts.length + savedCombos.length;

  const openSavedItem = (href: string) => router.push(href);

  return (
    <main className="flex-1 max-w-7xl mx-auto w-full px-4 md:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-8 pb-4 border-b border-outline-variant">
        <div>
          <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider max-md:hidden">
            Saved Keepsakes
          </p>
          <h1 className="wishlist-mobile-page-title font-headline text-3xl md:text-4xl max-md:text-2xl font-semibold text-primary mt-1">
            Wishlist &amp; Favourites
          </h1>
          <p className="text-sm md:text-base text-on-surface-variant mt-1 max-md:hidden">
            Saved keepsakes ready to move into your shopping cart.
          </p>
        </div>
        <span className="font-label text-xs max-md:text-[10px] font-semibold text-primary px-3.5 py-1.5 max-md:px-3 max-md:py-1 rounded-full bg-primary-container self-start sm:self-auto tabular-nums">
          {hydrated ? savedCount : 0} Saved
        </span>
      </div>

      {!hydrated ? (
        <div className="py-12 text-center text-sm text-on-surface-variant">
          Loading saved keepsakes...
        </div>
      ) : savedCount === 0 ? (
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-12 text-center flex flex-col items-center gap-3 shadow-sm">
          <Heart className="w-10 h-10 text-secondary" aria-hidden="true" />
          <h2 className="font-headline text-2xl font-semibold text-primary">
            Your wishlist is currently empty
          </h2>
          <p className="text-sm text-on-surface-variant max-w-md">
            Save your favourite wedding albums, solid walnut frames, or archival
            prints to compare finishes and move them to your bag later.
          </p>
          <Link
            href="/products"
            className="mt-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
          >
            Explore Studio Catalogue
          </Link>
        </div>
      ) : (
        <>
          {/* Compact mobile wishlist rows. Desktop cards below remain unchanged. */}
          <div className="wishlist-mobile-items flex flex-col gap-3 md:hidden">
            {savedCombos.map((combo) => {
              const pricedOptions = combo.options.filter((option) => !option.priceOnRequest);
              const lowestPrice = pricedOptions.length ? Math.min(...pricedOptions.map((option) => option.price)) : null;
              const href = `/combos/${combo.slug}`;
              return (
                <article
                  key={`mobile-${combo.slug}`}
                  role="link"
                  tabIndex={0}
                  onClick={() => openSavedItem(href)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openSavedItem(href);
                    }
                  }}
                  className="flex min-w-0 items-center gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 shadow-sm cursor-pointer"
                >
                  <Link href={href} tabIndex={-1} aria-label={`View ${combo.name}`} className="shrink-0">
                    <Image unoptimized width={96} height={96} loading="eager" src={catalogueImageSrc(combo.coverImg, "collection:" + combo.slug)} alt={combo.name} className="h-24 w-24 aspect-square rounded-lg object-cover bg-[#FAF6EE]" />
                  </Link>
                  <div className="min-w-0 flex-1 self-stretch flex flex-col items-start justify-center">
                    <span className="wishlist-mobile-category font-label text-[10px] max-md:text-[9px] font-semibold uppercase tracking-wide text-secondary">Combo Collection</span>
                    <Link href={href} className="mt-0.5 max-w-full">
                      <h2 className="wishlist-mobile-title font-headline text-base max-md:text-sm font-semibold leading-tight text-primary line-clamp-1">{combo.name}</h2>
                    </Link>
                    <p className="wishlist-mobile-description mt-1 text-xs max-md:text-[11px] leading-snug text-on-surface-variant line-clamp-2">{combo.tagline}</p>
                    <p className="wishlist-mobile-price mt-1.5 font-title text-sm max-md:text-xs font-semibold text-primary tabular-nums">
                      {lowestPrice === null ? "Price on Request" : `From ${formatINR(lowestPrice)}`}
                    </p>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        removeFromWishlist(`combo:${combo.slug}`);
                      }}
                      aria-label={`Remove ${combo.name}`}
                      className="mt-1 text-xs font-semibold text-on-surface-variant underline underline-offset-2 hover:text-error"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}

            {savedProducts.map((entry) => (
              <article
                key={`mobile-${entry.key}`}
                data-wishlist-key={entry.key}
                role="link"
                tabIndex={0}
                onClick={() => openSavedItem(entry.href)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openSavedItem(entry.href);
                  }
                }}
                className="flex min-w-0 items-center gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 shadow-sm cursor-pointer"
              >
                <Link href={entry.href} tabIndex={-1} aria-label={`View ${entry.title}`} className="shrink-0">
                  <Image unoptimized width={96} height={96} loading="eager" src={savedImage(entry)} alt={entry.title} className="h-24 w-24 aspect-square rounded-lg object-cover bg-[#FAF6EE]" />
                </Link>
                <div className="min-w-0 flex-1 self-stretch flex flex-col items-start justify-center">
                  {entry.product.category && <span className="wishlist-mobile-category font-label text-[10px] max-md:text-[9px] font-semibold uppercase tracking-wide text-secondary">{entry.product.category}{entry.product.sizeOptions.length > 1 && " · " + entry.size}</span>}
                  <Link href={entry.href} className="mt-0.5 max-w-full">
                    <h2 className="wishlist-mobile-title font-headline text-base max-md:text-sm font-semibold leading-tight text-primary line-clamp-1">{entry.title}</h2>
                  </Link>
                  <p className="wishlist-mobile-description mt-1 text-xs max-md:text-[11px] leading-snug text-on-surface-variant line-clamp-2">{entry.product.description}</p>
                  <p className="wishlist-mobile-price mt-1.5 font-title text-sm max-md:text-xs font-semibold text-primary tabular-nums">{resolveProductPrice(entry.product, entry.size).display}</p>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      removeFromWishlist(entry.key);
                    }}
                    aria-label={`Remove ${entry.title}`}
                    className="mt-1 text-xs font-semibold text-on-surface-variant underline underline-offset-2 hover:text-error"
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* Compact desktop/laptop wishlist; mobile rows stay unchanged. */}
          <div data-wishlist-grid className="hidden md:grid md:grid-cols-2 lg:grid-cols-5 gap-6 lg:gap-3 xl:gap-4">
            {savedCombos.map((combo) => {
              const pricedOptions = combo.options.filter((option) => !option.priceOnRequest);
              const lowestPrice = pricedOptions.length ? Math.min(...pricedOptions.map((option) => option.price)) : null;
              return (
                <article key={combo.slug} className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm flex flex-col justify-between">
                  <div>
                    <Link href={`/combos/${combo.slug}`} className="block overflow-hidden">
                      <Image unoptimized width={800} height={800} loading="eager" src={catalogueImageSrc(combo.coverImg, "collection:" + combo.slug)} alt={combo.name} className="w-full h-52 lg:h-auto lg:aspect-[4/3] object-contain bg-[#FAF6EE] hover:scale-[1.02] transition-transform duration-300" />
                    </Link>
                    <div className="p-6 lg:p-3">
                      <span className="font-label text-xs font-semibold text-secondary">Combo Collection</span>
                      <Link href={`/combos/${combo.slug}`}>
                        <h2 className="font-headline text-xl font-semibold text-primary mt-1 hover:text-secondary">{combo.name}</h2>
                      </Link>
                      <p className="text-sm text-on-surface-variant mt-1 lg:line-clamp-2">{combo.tagline}</p>
                      <p className="font-title text-lg font-semibold text-primary tabular-nums mt-3 lg:mt-2">{lowestPrice === null ? "Price on Request" : `From ${formatINR(lowestPrice)}`}</p>
                    </div>
                  </div>
                  <footer className="px-6 pb-6 pt-3 lg:px-2.5 lg:pb-3 lg:pt-2 border-t border-outline-variant flex gap-2 lg:gap-1.5 lg:flex-col xl:flex-row">
                    <Link href={`/combos/${combo.slug}`} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 lg:py-2 lg:px-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary">View Combo</Link>
                    <button type="button" onClick={() => removeFromWishlist(`combo:${combo.slug}`)} aria-label={`Remove ${combo.name}`} className="inline-flex items-center justify-center gap-1 px-4 py-2.5 lg:px-2 lg:py-2 rounded-full border border-outline-variant text-on-surface-variant font-label text-xs font-semibold hover:text-error hover:border-error cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /><span>Remove</span>
                    </button>
                  </footer>
                </article>
              );
            })}
            {savedProducts.map((entry) => (
              <article key={entry.key} data-wishlist-key={entry.key} className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm flex flex-col justify-between">
                <div>
                  <Link href={entry.href} className="block overflow-hidden">
                    <Image unoptimized width={800} height={800} loading="eager" src={savedImage(entry)} alt={entry.title} className="w-full h-52 lg:h-auto lg:aspect-[4/3] object-contain bg-[#FAF6EE] hover:scale-[1.02] transition-transform duration-300" />
                  </Link>
                  <div className="p-6 lg:p-3">
                    <span className="font-label text-xs font-semibold text-secondary">{entry.product.category}{entry.product.sizeOptions.length > 1 && " · " + entry.size}</span>
                    <Link href={entry.href}>
                      <h2 className="font-headline text-xl font-semibold text-primary mt-1 hover:text-secondary">{entry.title}</h2>
                    </Link>
                    <p className="text-sm text-on-surface-variant mt-1 lg:line-clamp-2">{entry.product.description}</p>
                    <p className="font-title text-lg font-semibold text-primary tabular-nums mt-3 lg:mt-2">{resolveProductPrice(entry.product, entry.size).display}</p>
                  </div>
                </div>
                <footer className="px-6 pb-6 pt-3 lg:px-2.5 lg:pb-3 lg:pt-2 border-t border-outline-variant flex gap-2 lg:gap-1.5 lg:flex-col xl:flex-row">
                  <button type="button" onClick={() => setModalEntry(entry)} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 lg:py-2 lg:px-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer whitespace-nowrap">
                    <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Move to Cart</span>
                  </button>
                  <button type="button" onClick={() => removeFromWishlist(entry.key)} aria-label={`Remove ${entry.title}`} className="inline-flex items-center justify-center gap-1 px-4 py-2.5 lg:px-2 lg:py-2 rounded-full border border-outline-variant text-on-surface-variant font-label text-xs font-semibold hover:text-error hover:border-error cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </>
      )}

      <PhotoUploadOrderModal
        product={modalEntry?.product ?? null}
        initialSize={modalEntry?.size}
        wishlistKey={modalEntry?.key}
        mode="moveFromWishlist"
        onClose={() => setModalEntry(null)}
      />
    </main>
  );
}
