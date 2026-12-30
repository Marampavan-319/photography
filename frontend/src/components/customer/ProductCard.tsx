"use client";
import Image from "next/image";


import { catalogueThumbnailProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, ShoppingBag } from "lucide-react";
import type { Product } from "@/types/store";
import { productWishlistKey } from "@/lib/product-wishlist";
import { resolveProductPrice } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { customerPurchaseReadiness, customerPurchaseLabel } from "@/lib/customer-page-data";
import { PhotoUploadOrderModal } from "@/components/customer/PhotoUploadOrderModal";
import { readProductStock, productVariantStockKeys } from "@/lib/portal-data";

interface ProductCardProps {
  product: Product;
  initialSize?: string;
  cardTitle?: string;
  showQuickAdd?: boolean;
}

export function ProductCard({
  product,
  initialSize,
  cardTitle,
  showQuickAdd = true,
}: ProductCardProps) {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [outOfStock, setOutOfStock] = useState(false);
  const { toggleWishlist, isWishlisted, hydrated, sessionReady, isLoggedIn, customerDataStatus, loadCustomerResource } = useStore();
  const purchaseReadiness = customerPurchaseReadiness(sessionReady,isLoggedIn,customerDataStatus);
  const purchaseRetry = purchaseReadiness === "inventory-error" || purchaseReadiness === "cart-error";
  const purchaseDisabled = purchaseReadiness !== "ready" && !purchaseRetry;

  useEffect(() => {
    const refreshStock = () => {
      const stock = readProductStock();
      setOutOfStock(
        !productVariantStockKeys(product.id, product.optionGroups).some(
          (key) => (stock[key] ?? 0) > 0
        )
      );
    };
    refreshStock();
    window.addEventListener("mp-portal-data-updated", refreshStock);
    window.addEventListener("storage", refreshStock);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refreshStock);
      window.removeEventListener("storage", refreshStock);
    };
  }, [product.id, product.optionGroups]);

  const activeSizeLabel = initialSize ?? product.sizeOptions[0]?.label ?? "";
  const favouriteKey = productWishlistKey(product, activeSizeLabel);
  const saved = hydrated ? isWishlisted(favouriteKey) : false;
  const activeSizeOption = product.sizeOptions.find(
    (opt) => opt.label === activeSizeLabel
  );
  const cardImage = activeSizeOption?.img ?? product.img;
  const priceInfo = resolveProductPrice(product, activeSizeLabel);
  const productHref = initialSize
    ? `/products/${product.id}?size=${encodeURIComponent(initialSize)}`
    : `/products/${product.id}`;

  return (
    <>
      <article className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between h-full">
        <div>
          <div className="relative overflow-hidden bg-[#FAF6EE] border-b border-outline-variant">
            <Link
              href={productHref}
              className="block group aspect-[4/3] w-full"
              aria-label={`View ${cardTitle ?? product.name} details`}
            >
              <Image unoptimized width={800} height={800}
                {...catalogueThumbnailProps(catalogueImageSrc(cardImage, product.id, activeSizeOption?.label))}
                alt={cardTitle ?? product.name}
                className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-300"
              />
            </Link>
            <button
              type="button"
              onClick={() => toggleWishlist(favouriteKey)}
              aria-label={saved ? "Remove from favorites" : "Add to favorites"}
              aria-pressed={saved}
              className={`absolute top-2.5 right-2.5 z-10 w-9 h-9 rounded-full bg-white/95 shadow-md inline-flex items-center justify-center transition-colors hover:bg-white ${saved ? "text-rose-600" : "text-primary"}`}
            >
              <Heart
                className={`w-4 h-4 ${saved ? "fill-current" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>
          <Link href={productHref} className="block p-3 sm:p-3.5 group">
            <h3 className="font-headline text-sm sm:text-base lg:text-lg font-semibold text-primary group-hover:text-secondary transition-colors leading-tight">
              {cardTitle ?? product.name}
            </h3>
            <p className="font-title text-base sm:text-lg lg:text-xl font-semibold text-primary tabular-nums pt-1">
              {priceInfo.display}
            </p>
          </Link>
        </div>

        <footer className="px-3 pb-3 pt-1 flex flex-col gap-1.5">
          <Link
            href={productHref}
            className="w-full inline-flex items-center justify-center py-1.5 px-2 sm:py-2 sm:px-3 rounded-full border border-outline-variant bg-surface text-primary font-label text-xs font-semibold hover:bg-primary-container transition-colors"
          >
            View Product
          </Link>
          {!showQuickAdd ? null : priceInfo.priceOnRequest ? (
            <Link
              href={`/support?product=${encodeURIComponent(product.name)}`}
              className="w-full inline-flex items-center justify-center py-2 px-3 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary transition-colors"
            >
              Contact for Price
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => { if (purchaseRetry) { void loadCustomerResource(purchaseReadiness === "inventory-error" ? "inventory" : "cart").catch(()=>{}); return; }
    if (purchaseReadiness !== "ready") return; setUploadModalOpen(true); }}
              disabled={purchaseDisabled || (!purchaseRetry && outOfStock)}
              aria-busy={purchaseDisabled}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2 sm:py-2 sm:px-3 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{purchaseReadiness !== "ready" ? customerPurchaseLabel(purchaseReadiness) : outOfStock ? "Out of Stock" : "Add to Cart"}</span>
            </button>
          )}
        </footer>
      </article>

      <PhotoUploadOrderModal
        product={uploadModalOpen && !outOfStock ? product : null}
        initialSize={activeSizeLabel}
        onClose={() => setUploadModalOpen(false)}
      />
    </>
  );
}
