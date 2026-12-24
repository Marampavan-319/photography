"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { PRODUCTS } from "@/data/catalogue";
import { ProductCard } from "@/components/ProductCard";
import { useStore } from "@/context/StoreContext";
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
  const { getServerProductAvailability } = useStore();
  const [pausedProductIds, setPausedProductIds] = useState<string[]>([]);
  const carouselRef = useRef<HTMLDivElement>(null);
  const [scrollThumb, setScrollThumb] = useState({ width: 100, left: 0, visible: false });

  const updateScrollThumb = useCallback(() => {
    const element = carouselRef.current;
    if (!element) return;

    const maxScroll = element.scrollWidth - element.clientWidth;
    if (maxScroll <= 1) {
      setScrollThumb({ width: 100, left: 0, visible: false });
      return;
    }

    const width = Math.min(100, (element.clientWidth / element.scrollWidth) * 100);
    const left = (element.scrollLeft / maxScroll) * (100 - width);
    setScrollThumb({ width, left, visible: true });
  }, []);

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
        !pausedProductIds.includes(product.id) &&
        !getServerProductAvailability(product.id).paused
      );
    });
  }, [selectedCategory, normalizedQuery, pausedProductIds, getServerProductAvailability]);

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

  useEffect(() => {
    const element = carouselRef.current;
    if (!element) return;

    updateScrollThumb();
    element.addEventListener("scroll", updateScrollThumb, { passive: true });
    const resizeObserver = new ResizeObserver(updateScrollThumb);
    resizeObserver.observe(element);
    window.addEventListener("resize", updateScrollThumb);

    return () => {
      element.removeEventListener("scroll", updateScrollThumb);
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateScrollThumb);
    };
  }, [catalogueCards.length, updateScrollThumb]);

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
            ref={carouselRef}
            className="flex gap-3 overflow-x-auto overflow-y-hidden pb-3 snap-x snap-mandatory touch-pan-x overscroll-x-contain scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-label="Browse products horizontally"
            tabIndex={0}
          >
            {catalogueCards.map(({ product, option, title }) => (
              <div
                key={`${product.id}-${option.label}`}
                className="min-w-0 flex-[0_0_calc((100%-0.75rem)/2)] sm:flex-[0_0_calc((100%-1.5rem)/3)] lg:flex-[0_0_calc((100%-2.25rem)/4)] snap-start"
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

          {scrollThumb.visible && (
            <div
              className="relative mx-auto mt-2 h-1 w-24 sm:w-32 overflow-hidden rounded-full bg-[#E9E1D2]"
              role="progressbar"
              aria-label="Product carousel scroll position"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((scrollThumb.left / (100 - scrollThumb.width)) * 100) || 0}
            >
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[#6B234D] transition-[width,left] duration-100"
                style={{
                  width: `${scrollThumb.width}%`,
                  left: `${scrollThumb.left}%`,
                }}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
