"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import type { Product } from "@/types/store";
import { resolveProductPrice } from "@/data/catalogue";
import { PhotoUploadOrderModal } from "@/components/PhotoUploadOrderModal";
import { readProductStock, productVariantStockKeys } from "@/lib/portal-data";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const [selectedSize, setSelectedSize] = useState<string>(
    product.sizeOptions[0]?.label ?? ""
  );
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [outOfStock, setOutOfStock] = useState(false);

  useEffect(() => {
    const refreshStock = () => { const stock = readProductStock(); setOutOfStock(!productVariantStockKeys(product.id, product.optionGroups).some((key) => (stock[key] ?? 0) > 0)); };
    refreshStock();
    window.addEventListener("mp-portal-data-updated", refreshStock);
    window.addEventListener("storage", refreshStock);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refreshStock);
      window.removeEventListener("storage", refreshStock);
    };
  }, [product.id]);

  const priceInfo = resolveProductPrice(product, selectedSize);

  return (
    <>
      <article className="bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between h-full">
        <div>
          <Link
            href={`/products/${product.id}`}
            className="block overflow-hidden bg-surface"
          >
            <img
              src={product.img}
              alt={product.name}
              className="w-full h-28 sm:h-32 lg:h-36 object-cover hover:scale-[1.02] transition-transform duration-300"
            />
          </Link>

          <div className="p-3 sm:p-3.5 flex flex-col gap-2">
            <Link href={`/products/${product.id}`}>
              <h3 className="font-headline text-sm sm:text-base lg:text-lg font-semibold text-primary hover:text-secondary transition-colors leading-tight">
                {product.name}
              </h3>
            </Link>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[10px] sm:text-xs font-medium text-on-surface-variant">
                Available Size
              </span>
              <div className="flex flex-wrap gap-1" role="group" aria-label={`Available sizes for ${product.name}`}>
                {product.sizeOptions.map((opt) => {
                  const isActive = selectedSize === opt.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setSelectedSize(opt.label)}
                      aria-pressed={isActive}
                      className={`px-2 py-1 rounded-md font-label text-[10px] sm:text-[11px] font-semibold border transition-colors cursor-pointer ${
                        isActive
                          ? "bg-primary text-on-primary border-primary"
                          : "bg-surface text-primary border-outline-variant hover:border-tertiary hover:bg-primary-container"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="font-title text-base sm:text-lg lg:text-xl font-semibold text-primary tabular-nums pt-1">
              {priceInfo.display}
            </p>
          </div>
        </div>

        <footer className="px-3 pb-3 pt-1 flex flex-col gap-1.5">
          <Link
            href={`/products/${product.id}?size=${encodeURIComponent(selectedSize)}`}
            className="w-full inline-flex items-center justify-center py-1.5 px-2 sm:py-2 sm:px-3 rounded-full border border-outline-variant bg-surface text-primary font-label text-xs font-semibold hover:bg-primary-container transition-colors"
          >
            View Product
          </Link>
          {priceInfo.priceOnRequest ? (
            <Link
              href={`/support?product=${encodeURIComponent(product.name)}`}
              className="w-full inline-flex items-center justify-center py-2 px-3 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary transition-colors"
            >
              Contact for Price
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              disabled={outOfStock}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2 sm:py-2 sm:px-3 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{outOfStock ? "Out of Stock" : "Add to Cart"}</span>
            </button>
          )}
        </footer>
      </article>

      <PhotoUploadOrderModal
        product={uploadModalOpen && !outOfStock ? product : null}
        initialSize={selectedSize}
        onClose={() => setUploadModalOpen(false)}
      />
    </>
  );
}
