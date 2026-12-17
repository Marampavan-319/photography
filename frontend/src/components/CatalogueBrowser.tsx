"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { PRODUCTS } from "@/data/catalogue";
import { ProductCard } from "@/components/ProductCard";
import { PAUSED_PRODUCTS_KEY } from "@/lib/portal-data";

interface CatalogueBrowserProps {
  initialCategory?: string;
  initialQuery?: string;
  activeCategory?: string;
  onCategoryChange?: (cat: string) => void;
  title?: string;
  subtitle?: string;
}

export function CatalogueBrowser({
  initialCategory = "All",
  initialQuery = "",
  activeCategory,
  onCategoryChange,
  title = "Individual Product Catalogue",
  subtitle = "Explore curated photography products by category, size, and price.",
}: CatalogueBrowserProps) {
  const [pausedProductIds, setPausedProductIds] = useState<string[]>([]);

  // Keep the customer catalogue synchronized with Manufacturer availability changes.
  useEffect(() => {
    const refreshPausedProducts = () => {
      try {
        const stored = window.localStorage.getItem(PAUSED_PRODUCTS_KEY);
        const parsed: unknown = stored ? JSON.parse(stored) : [];
        setPausedProductIds(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
      } catch {
        setPausedProductIds([]);
      }
    };
    refreshPausedProducts();
    window.addEventListener("mp-portal-data-updated", refreshPausedProducts);
    window.addEventListener("storage", refreshPausedProducts);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refreshPausedProducts);
      window.removeEventListener("storage", refreshPausedProducts);
    };
  }, []);

  const selectedCategory = activeCategory ?? initialCategory;
  const normalizedQuery = initialQuery.trim().toLowerCase();

  const filteredProducts = useMemo(() => {
    return PRODUCTS.filter((product) => {
      const matchesCategory =
        selectedCategory === "All" || product.category === selectedCategory;
      const searchableText = [
        product.name,
        product.category,
        product.description,
        ...product.sizeOptions.map((option) => option.label),
        ...product.optionGroups.flatMap((group) => [group.label, ...group.choices]),
      ]
        .join(" ")
        .toLowerCase();
      const matchesQuery =
        !normalizedQuery || searchableText.includes(normalizedQuery);

      return (
        matchesCategory &&
        matchesQuery &&
        !pausedProductIds.includes(product.id)
      );
    });
  }, [selectedCategory, normalizedQuery, pausedProductIds]);

  // Show every selectable product edition as its own catalogue card.
  const catalogueCards = useMemo(
    () =>
      filteredProducts.flatMap((product) =>
        product.sizeOptions.map((option) => ({
          product,
          option,
          title:
            product.sizeOptions.length > 1
              ? `${product.name} - ${option.label}`
              : product.name,
        }))
      ),
    [filteredProducts]
  );

  return (
    <section
      id="catalogue"
      className="max-w-7xl mx-auto px-4 md:px-8 py-12 scroll-mt-20"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="font-headline text-3xl md:text-4xl font-semibold text-secondary">
            {title}
          </h2>
          <p className="text-sm md:text-base text-on-surface-variant mt-1">
            {subtitle}
          </p>
        </div>
        <span className="font-label text-xs font-semibold text-secondary tabular-nums px-3 py-1 rounded-full bg-primary-container self-start md:self-auto">
          {catalogueCards.length}{" "}
          {catalogueCards.length === 1 ? "Product" : "Products"}
        </span>
      </div>

      {/* Product carousel on mobile; retain the existing grid on larger screens. */}
      {filteredProducts.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-12 text-center flex flex-col items-center gap-3 shadow-sm">
          <Search className="w-8 h-8 text-secondary" aria-hidden="true" />
          <h3 className="font-headline text-2xl font-semibold text-primary">
            No matching studio keepsakes found
          </h3>
          <p className="text-sm text-on-surface-variant max-w-md">
            Products that are currently available will appear here.
          </p>
        </div>
      ) : (
        <>
          <div
            className="flex md:hidden gap-3 overflow-x-auto overflow-y-hidden pb-3 snap-x snap-mandatory touch-pan-x overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Browse products horizontally"
            tabIndex={0}
          >
            {catalogueCards.map(({ product, option, title }) => (
              <div
                key={`${product.id}-${option.label}`}
                className="min-w-0 flex-[0_0_calc((100%-0.75rem)/2)] snap-start"
              >
                <ProductCard
                  product={product}
                  initialSize={option.label}
                  cardTitle={title}
                  showQuickAdd={false}
                />
              </div>
            ))}
          </div>

          {catalogueCards.length > 2 && (
            <div className="md:hidden mt-1 flex justify-center">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#E8D8A8] bg-[#FFFDF7] px-3 py-1.5 font-label text-[11px] font-semibold tracking-wide text-primary shadow-sm">
                Swipe to explore
                <ArrowRight className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
              </span>
            </div>
          )}

          <div className="hidden md:grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 items-stretch">
            {catalogueCards.map(({ product, option, title }) => (
              <ProductCard
                key={`${product.id}-${option.label}`}
                product={product}
                initialSize={option.label}
                cardTitle={title}
                showQuickAdd={false}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
