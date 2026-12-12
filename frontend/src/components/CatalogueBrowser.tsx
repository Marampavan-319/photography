"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Search, SlidersHorizontal, X } from "lucide-react";
import { CATEGORIES, PRODUCTS } from "@/data/catalogue";
import { ProductCard } from "@/components/ProductCard";
import { PAUSED_PRODUCTS_KEY, readProductStock } from "@/lib/portal-data";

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
  const [internalCat, setInternalCat] = useState(initialCategory);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [sortBy, setSortBy] = useState<
    "featured" | "price-asc" | "price-desc"
  >("featured");
  const [pausedProductIds, setPausedProductIds] = useState<string[]>([]);
  const [productStock, setProductStock] = useState<Record<string, number>>({});

  // Keep the customer catalogue synchronized with Manufacturer availability changes.
  useEffect(() => {
    const refreshPausedProducts = () => {
      try {
        const stored = window.localStorage.getItem(PAUSED_PRODUCTS_KEY);
        const parsed: unknown = stored ? JSON.parse(stored) : [];
        setPausedProductIds(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []);
        setProductStock(readProductStock());
      } catch {
        setPausedProductIds([]);
        setProductStock(readProductStock());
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

  const selectedCategory =
    activeCategory !== undefined ? activeCategory : internalCat;

  function handleCategoryUpdate(cat: string) {
    if (onCategoryChange) {
      onCategoryChange(cat);
    } else {
      setInternalCat(cat);
    }
  }

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = PRODUCTS.filter((p) => {
      if (pausedProductIds.includes(p.id) || (productStock[p.id] ?? 0) <= 0) return false;
      const matchCat =
        selectedCategory === "All" || p.category === selectedCategory;
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sizeOptions.some((s) => s.label.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });

    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [selectedCategory, searchQuery, sortBy, pausedProductIds, productStock]);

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
          {filteredProducts.length}{" "}
          {filteredProducts.length === 1 ? "Product" : "Products"}
        </span>
      </div>

      {/* Category Pills Row */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button
          type="button"
          onClick={() => handleCategoryUpdate("All")}
          className={`px-4 py-1.5 rounded-full font-label text-xs font-semibold transition-colors cursor-pointer ${
            selectedCategory === "All"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant text-primary hover:bg-primary-container"
          }`}
        >
          All Categories
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat.name}
            type="button"
            onClick={() => handleCategoryUpdate(cat.name)}
            className={`px-4 py-1.5 rounded-full font-label text-xs font-semibold transition-colors cursor-pointer ${
              selectedCategory === cat.name
                ? "bg-primary text-on-primary"
                : "bg-surface-container-lowest border border-outline-variant text-primary hover:bg-primary-container"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Search, Category Filter & Price Sorting Bar */}
      <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-4 mb-6 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between shadow-sm">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            id="catSearch"
            type="search"
            aria-label="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter products by name, material, or category..."
            className="w-full rounded-full border border-outline-variant bg-surface pl-10 pr-9 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear filter"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex items-center">
            <SlidersHorizontal
              className="w-4 h-4 text-primary absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryUpdate(e.target.value)}
              aria-label="Filter by category"
              className="w-full sm:w-auto rounded-full border border-outline-variant bg-surface pl-9 pr-8 py-2 text-sm font-semibold text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="All">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat.name} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex items-center">
            <ArrowUpDown
              className="w-4 h-4 text-primary absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "featured" | "price-asc" | "price-desc"
                )
              }
              aria-label="Sort products by price"
              className="w-full sm:w-auto rounded-full border border-outline-variant bg-surface pl-9 pr-8 py-2 text-sm font-semibold text-primary focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Product Grid or Empty State */}
      {filteredProducts.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-12 text-center flex flex-col items-center gap-3 shadow-sm">
          <Search className="w-8 h-8 text-secondary" aria-hidden="true" />
          <h3 className="font-headline text-2xl font-semibold text-primary">
            No matching studio keepsakes found
          </h3>
          <p className="text-sm text-on-surface-variant max-w-md">
            Try clearing your filter keyword or resetting category filters
            to browse all Mindful Photography products.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              handleCategoryUpdate("All");
              setSortBy("featured");
            }}
            className="mt-2 px-6 py-2.5 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}
