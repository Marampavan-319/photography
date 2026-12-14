"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpDown,
  Boxes,
  CheckCircle2,
  History,
  MoreVertical,
  PauseCircle,
  PlayCircle,
  Search,
} from "lucide-react";
import { CATEGORIES, PRODUCTS, formatINR } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import {
  listStockMovements,
  comboOptionStockKey,
  PAUSED_PRODUCTS_KEY,
  readProductStock,
  setCatalogStockForTesting,
  productVariantStockKeys,
  type ProductStock,
  type StockMovement,
} from "@/lib/portal-data";
import { ManufacturerShell } from "@/components/ManufacturerShell";

type CatalogueUnifiedItem =
  | {
      kind: "product";
      id: string;
      name: string;
      category: string;
      description: string;
      img: string;
      price: number;
      priceDisplay: string;
      availability: string;
      href: string;
      searchText: string;
    }
  | {
      kind: "combo";
      id: string;
      slug: string;
      name: string;
      category: "Combo Collection";
      description: string;
      img: string;
      price: number;
      priceDisplay: string;
      availability: string;
      href: string;
      optionTags: string[];
      searchText: string;
    };

export default function ManufacturerProductsPage() {
  const [viewMode, setViewMode] = useState<"catalogue" | "history">(
    "catalogue"
  );
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("featured");
  const [pausedIds, setPausedIds] = useState<string[]>([]);
  const [stockMap, setStockMap] = useState<ProductStock>({});
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  function refreshInventory() {
    setStockMap(readProductStock());
    setMovements(listStockMovements());
    try {
      const stored = window.localStorage.getItem(PAUSED_PRODUCTS_KEY);
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      setPausedIds(
        Array.isArray(parsed)
          ? parsed.filter((id): id is string => typeof id === "string")
          : []
      );
    } catch {
      setPausedIds([]);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const initializedKey = "mp_catalogue_test_stock_initialized_v1";
      if (window.localStorage.getItem(initializedKey) !== "1") {
        if (initializeTestingStock()) {
          window.localStorage.setItem(initializedKey, "1");
        } else {
          refreshInventory();
        }
      } else {
        refreshInventory();
      }
    }, 0);
    const onRefresh = () => refreshInventory();
    window.addEventListener("mp-portal-data-updated", onRefresh);
    window.addEventListener("storage", onRefresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", onRefresh);
      window.removeEventListener("storage", onRefresh);
    };
  }, []);

  useEffect(() => {
    if (!openMenuId) return;
    function handleOutside() {
      setOpenMenuId(null);
    }
    window.addEventListener("click", handleOutside);
    return () => window.removeEventListener("click", handleOutside);
  }, [openMenuId]);

  const allItems: CatalogueUnifiedItem[] = useMemo(() => {
    const individual: CatalogueUnifiedItem[] = PRODUCTS.map((p) => ({
      kind: "product",
      id: p.id,
      name: p.name,
      category: p.category,
      description: p.description,
      img: p.img,
      price: p.price,
      priceDisplay: p.priceOnRequest
        ? p.priceLabel || "Contact for Price"
        : formatINR(p.price),
      availability: p.availability,
      href: `/manufacturer/products/${p.id}`,
      searchText: `${p.name} ${p.category} ${p.description} ${p.sizeOptions
        .map((s) => s.label)
        .join(" ")}`.toLowerCase(),
    }));

    const combos: CatalogueUnifiedItem[] = COMBO_COLLECTIONS.map((combo) => {
      const pricedOpts = combo.options.filter((o) => !o.priceOnRequest);
      const minPrice = pricedOpts.length
        ? Math.min(...pricedOpts.map((o) => o.price))
        : 0;
      const optionTags = combo.options.map((o) =>
        o.comboTitle && o.comboTitle !== o.tierLabel
          ? `${o.tierLabel} · ${o.comboTitle}`
          : o.tierLabel
      );

      return {
        kind: "combo",
        id: `combo-${combo.slug}`,
        slug: combo.slug,
        name: combo.name,
        category: "Combo Collection",
        description: combo.tagline,
        img: combo.coverImg,
        price: minPrice,
        priceDisplay:
          minPrice > 0 ? `From ${formatINR(minPrice)}` : "Price on Request",
        availability: "Combo Package",
        href: `/manufacturer/products/combos/${combo.slug}`,
        optionTags,
        searchText: `${combo.name} combo collection ${combo.tagline} ${optionTags.join(
          " "
        )} ${combo.options
          .flatMap((o) => o.includedItems.map((i) => i.name))
          .join(" ")}`.toLowerCase(),
      };
    });

    return [...individual, ...combos];
  }, []);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allItems.filter((item) => {
      const matchCat =
        categoryFilter === "All" || item.category === categoryFilter;
      const matchSearch = !q || item.searchText.includes(q);
      return matchCat && matchSearch;
    });

    if (sortBy === "price-low") {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-high") {
      return [...list].sort((a, b) => b.price - a.price);
    }
    if (sortBy === "stock-low") {
      const totalFor = (item: CatalogueUnifiedItem) => {
        if (item.kind === "product") {
          const product = PRODUCTS.find((entry) => entry.id === item.id);
          return product ? productVariantStockKeys(product.id, product.optionGroups).reduce((sum, key) => sum + (stockMap[key] ?? 0), 0) : 0;
        }
        const combo = COMBO_COLLECTIONS.find((entry) => entry.slug === item.slug);
        return combo ? combo.options.reduce((sum, option) => sum + (stockMap[comboOptionStockKey(combo.slug, option.id)] ?? 0), 0) : 0;
      };
      return [...list].sort((a, b) => totalFor(a) - totalFor(b));
    }
    return list;
  }, [allItems, categoryFilter, query, sortBy, stockMap]);

  function togglePause(itemId: string, itemName: string) {
    const isPaused = pausedIds.includes(itemId);
    const updated = isPaused
      ? pausedIds.filter((id) => id !== itemId)
      : [...pausedIds, itemId];
    setPausedIds(updated);
    try {
      window.localStorage.setItem(PAUSED_PRODUCTS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      setStatusNote(
        `${itemName} is now ${
          isPaused ? "active and available" : "paused (unavailable)"
        }. Stock level preserved (${stockMap[itemId] ?? 0} units).`
      );
    } catch {
      setStatusNote(
        "Unable to save product availability status in this browser."
      );
    }
  }

  const standaloneVariantKeys = PRODUCTS.flatMap((item) => productVariantStockKeys(item.id, item.optionGroups));
  const totalUnitsAvailable =
    standaloneVariantKeys.reduce((sum, key) => sum + (stockMap[key] ?? 0), 0) +
    COMBO_COLLECTIONS.reduce((sum, combo) => sum + combo.options.reduce((optionSum, option) => optionSum + (stockMap[comboOptionStockKey(combo.slug, option.id)] ?? 0), 0), 0);
  const lowOrOutCount =
    standaloneVariantKeys.filter((key) => (stockMap[key] ?? 0) <= 5).length +
    COMBO_COLLECTIONS.reduce((sum, combo) => sum + combo.options.filter((option) => (stockMap[comboOptionStockKey(combo.slug, option.id)] ?? 0) <= 5).length, 0);

  function initializeTestingStock(): boolean {
    const standaloneStockKeys = PRODUCTS.flatMap((item) => [
      item.id,
      ...productVariantStockKeys(item.id, item.optionGroups),
    ]);
    const comboStockKeys = COMBO_COLLECTIONS.flatMap((combo) =>
      combo.options.map((option) => comboOptionStockKey(combo.slug, option.id))
    );
    const result = setCatalogStockForTesting(
      standaloneStockKeys,
      comboStockKeys,
      10
    );
    if (!result.ok) {
      setStatusNote(result.error);
      return false;
    }
    setStockMap(result.stock);
    setMovements(listStockMovements());
    setStatusNote(
      `Testing stock set to 10 for every standalone product, each selectable product variant, and all ${COMBO_COLLECTIONS.reduce((sum, combo) => sum + combo.options.length, 0)} combo options. ${result.movements.length} stock records updated.`
    );
    return true;
  }

  return (
    <ManufacturerShell
      activeTab="products"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      {statusNote && (
        <div className="p-3.5 rounded-xl bg-[#EFEBE6] border border-[#E6E2DC] text-xs font-semibold text-[#34312E] flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            {statusNote}
          </span>
          <button
            type="button"
            onClick={() => setStatusNote(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="flex flex-col gap-6">
        <div>
          <h1 className="font-sans text-3xl font-semibold text-[#34312E]">
            Product Catalogue
          </h1>
          <p className="mt-1 text-sm text-[#77736D]">
            Manage studio catalogue products, combo packages, stock levels, and
            active/paused availability using shared Customer Catalogue data.
          </p>
          <button
            type="button"
            onClick={initializeTestingStock}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#8B8178] px-4 py-2.5 text-sm font-semibold text-on-primary transition hover:bg-[#756B63]"
          >
            <Boxes className="h-4 w-4" aria-hidden="true" />
            Set all stock to 10
          </button>
        </div>

        {/* Catalogue vs Stock History View Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-[#E6E2DC] pb-3">
          <button
            type="button"
            onClick={() => setViewMode("catalogue")}
            aria-pressed={viewMode === "catalogue"}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              viewMode === "catalogue"
                ? "bg-[#8B8178] text-on-primary"
                : "border border-[#E6E2DC] bg-white text-[#34312E] hover:bg-[#EFEBE6]"
            }`}
          >
            Products
          </button>
          <button
            type="button"
            onClick={() => setViewMode("history")}
            aria-pressed={viewMode === "history"}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              viewMode === "history"
                ? "bg-[#8B8178] text-on-primary"
                : "border border-[#E6E2DC] bg-white text-[#34312E] hover:bg-[#EFEBE6]"
            }`}
          >
            <History className="h-4 w-4" aria-hidden="true" /> Stock History
          </button>
        </div>

        {viewMode === "catalogue" ? (
          <>
            {/* Category Filters, Search & Sort */}
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("All")}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                    categoryFilter === "All"
                      ? "bg-[#8B8178] text-on-primary"
                      : "border border-[#E6E2DC] bg-white text-[#34312E] hover:bg-[#EFEBE6]"
                  }`}
                >
                  All Products
                </button>
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setCategoryFilter(cat.name)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                      categoryFilter === cat.name
                        ? "bg-[#8B8178] text-on-primary"
                        : "border border-[#E6E2DC] bg-white text-[#34312E] hover:bg-[#EFEBE6]"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setCategoryFilter("Combo Collection")}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                    categoryFilter === "Combo Collection"
                      ? "bg-[#8B8178] text-on-primary"
                      : "border border-[#E6E2DC] bg-white text-[#34312E] hover:bg-[#EFEBE6]"
                  }`}
                >
                  Combo Collection
                </button>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-[#E6E2DC] bg-white p-3 sm:flex-row">
                <label className="relative min-w-0 flex-1">
                  <Search
                    className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77736D]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search products or combo collections by name or category..."
                    aria-label="Search manufacturer product catalogue"
                    className="w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#8B8178]"
                  />
                </label>

                <label className="relative flex items-center">
                  <ArrowUpDown
                    className="pointer-events-none absolute left-3 h-4 w-4 text-[#34312E]"
                    aria-hidden="true"
                  />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort manufacturer product catalogue"
                    className="w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] py-2.5 pl-9 pr-4 text-sm font-semibold text-[#34312E] sm:w-auto cursor-pointer"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price-low">Price: Low to High</option>
                    <option value="price-high">Price: High to Low</option>
                    <option value="stock-low">Stock: Low to High</option>
                  </select>
                </label>
              </div>

              {/* Product Statistics */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E6E2DC] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#77736D]">
                    Products Tracked
                  </p>
                  <p className="mt-1 font-sans text-2xl font-semibold text-[#34312E] tabular-nums">
                    {allItems.length}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6E2DC] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#77736D]">
                    Total Units Available
                  </p>
                  <p className="mt-1 font-sans text-2xl font-semibold text-[#34312E] tabular-nums">
                    {totalUnitsAvailable}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6E2DC] bg-white p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#77736D]">
                    Low / Out of Stock
                  </p>
                  <p className="mt-1 font-sans text-2xl font-semibold text-[#34312E] tabular-nums">
                    {lowOrOutCount}
                  </p>
                  <p className="text-xs text-[#77736D]">
                    5 units or fewer
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-[#77736D]" aria-live="polite">
                  {filteredItems.length}{" "}
                  {filteredItems.length === 1 ? "product" : "products"} found
                </p>
                {(query ||
                  categoryFilter !== "All" ||
                  sortBy !== "featured") && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setCategoryFilter("All");
                      setSortBy("featured");
                    }}
                    className="text-sm font-semibold text-[#34312E] underline underline-offset-4 hover:text-[#77736D] cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {/* Product & Combo Cards Grid */}
            {filteredItems.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {filteredItems.map((item) => {
                  const sourceProduct = item.kind === "product" ? PRODUCTS.find((product) => product.id === item.id) : undefined;
                  const itemStockKeys = item.kind === "product" && sourceProduct
                    ? productVariantStockKeys(sourceProduct.id, sourceProduct.optionGroups)
                    : item.kind === "combo"
                      ? COMBO_COLLECTIONS.find((combo) => combo.slug === item.slug)?.options.map((option) => comboOptionStockKey(item.slug, option.id)) ?? []
                      : [];
                  const units = itemStockKeys.reduce((sum, key) => sum + (stockMap[key] ?? 0), 0);
                  const isPaused = pausedIds.includes(item.id);

                  return (
                    <article
                      key={item.id}
                      className={`flex h-full flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-shadow hover:shadow-md ${
                        isPaused
                          ? "border-error/40 opacity-90"
                          : "border-[#E6E2DC]"
                      }`}
                    >
                      <Link
                        href={item.href}
                        className="block overflow-hidden bg-[#FAF6EE] border-b border-[#E6E2DC]"
                      >
                        <img
                          src={item.img}
                          alt={item.name}
                          className="h-52 w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
                        />
                      </Link>

                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-[#EFEBE6] px-3 py-1 text-xs font-semibold text-[#34312E]">
                            {item.category}
                          </span>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              isPaused
                                ? "bg-error-container text-error"
                                : "bg-[#EFEBE6] text-[#77736D]"
                            }`}
                          >
                            {isPaused ? "Paused · Inactive" : item.kind === "product" ? (units > 0 ? "In Stock" : "Out of Stock") : item.availability}
                          </span>
                        </div>

                        <Link
                          href={item.href}
                          className="mt-3 font-sans text-lg font-semibold text-[#34312E] hover:text-[#77736D]"
                        >
                          {item.name}
                        </Link>
                        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-[#77736D]">
                          {item.description}
                        </p>

                        {item.kind === "product" ? (
                          <div
                            className="relative mt-4 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] p-4"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#34312E]"><Boxes className="h-4 w-4" aria-hidden="true" /> Available Stock</span>
                              <div className="flex items-center gap-2">
                                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${units === 0 ? "bg-error-container text-error" : units <= 5 ? "bg-[#EFEBE6]-container text-on-tertiary-container" : "bg-[#EFEBE6] text-[#34312E]"}`}>{units === 0 ? "Out of stock" : units <= 5 ? "Low stock" : "In stock"}</span>
                                <button type="button" onClick={() => setOpenMenuId((cur) => cur === item.id ? null : item.id)} aria-label={`Stock options for ${item.name}`} aria-haspopup="menu" aria-expanded={openMenuId === item.id} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#77736D] hover:bg-[#EFEBE6] hover:text-[#34312E] cursor-pointer"><MoreVertical className="h-5 w-5" aria-hidden="true" /></button>
                              </div>
                            </div>
                            {openMenuId === item.id && <div role="menu" className="absolute right-3 top-12 z-20 min-w-44 rounded-xl border border-[#E6E2DC] bg-white p-1.5 shadow-lg"><button type="button" role="menuitem" onClick={() => { window.location.href = item.href; setOpenMenuId(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#34312E] hover:bg-[#EFEBE6] cursor-pointer"><Boxes className="h-4 w-4" aria-hidden="true" /> Manage Variant Stock</button></div>}
                            <p className="mt-2 font-sans text-3xl font-semibold text-[#34312E] tabular-nums">{units} <span className="text-sm font-normal text-[#77736D]">units</span></p>
                          </div>
                        ) : (
                          <div className="mt-4 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] p-4">
                            <p className="text-sm font-semibold text-[#34312E]">{item.optionTags.length} individual variants</p>
                            <p className="mt-1 text-xs text-[#77736D]">Open Details to manage stock separately for each variant.</p>
                          </div>
                        )}

                        {/* Price + Pause/Activate + Manufacturer Details Link */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E2DC] pt-4">
                          <span className="font-sans text-xl font-semibold text-[#34312E] tabular-nums">
                            {item.priceDisplay}
                          </span>
                          <div className="flex items-center gap-2">
                            <Link
                              href={item.href}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2DC] px-3.5 py-2 text-xs font-semibold text-[#34312E] hover:bg-[#EFEBE6]"
                            >
                              <span>Details</span>
                              <ArrowRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </Link>
                            {item.kind === "product" && <button type="button" onClick={() => togglePause(item.id, item.name)} aria-label={isPaused ? `Activate ${item.name}` : `Pause ${item.name}`} className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${isPaused ? "bg-[#8B8178] text-on-primary hover:bg-[#756B63]" : "border border-error/40 text-error hover:bg-error-container/40"}`}>{isPaused ? <><PlayCircle className="h-3.5 w-3.5" aria-hidden="true" /><span>Activate Product</span></> : <><PauseCircle className="h-3.5 w-3.5" aria-hidden="true" /><span>Pause Product</span></>}</button>}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#E6E2DC] bg-white px-6 py-16 text-center">
                <h2 className="font-sans text-2xl font-semibold text-[#34312E]">
                  No matching products
                </h2>
                <p className="mt-2 text-sm text-[#77736D]">
                  Try another search term or select a different category.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCategoryFilter("All");
                    setSortBy("featured");
                  }}
                  className="mt-5 rounded-lg bg-[#8B8178] px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-[#756B63] cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#77736D]">
                  Inventory Records
                </p>
                <h2 className="mt-1 font-sans text-2xl font-semibold text-[#34312E]">
                  Stock History
                </h2>
                <p className="mt-1 text-sm text-[#77736D]">
                  Review every stock addition and reduction made from the
                  Manufacturer portal, including the reason and resulting
                  balance.
                </p>
              </div>
              <div className="rounded-xl border border-[#E6E2DC] bg-white px-4 py-3">
                <p className="text-xs font-semibold text-[#77736D]">
                  Recorded Changes
                </p>
                <p className="mt-1 font-sans text-2xl font-semibold text-[#34312E] tabular-nums">
                  {movements.length}
                </p>
              </div>
            </div>

            {movements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E6E2DC] bg-white px-6 py-14 text-center">
                <History
                  className="mx-auto h-9 w-9 text-[#34312E]"
                  aria-hidden="true"
                />
                <h3 className="mt-3 font-sans text-xl font-semibold text-[#34312E]">
                  No stock history yet
                </h3>
                <p className="mt-1 text-sm text-[#77736D]">
                  Stock changes will appear here after you add or reduce a
                  product&apos;s quantity.
                </p>
                <button
                  type="button"
                  onClick={() => setViewMode("catalogue")}
                  className="mt-4 rounded-lg bg-[#8B8178] px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-[#756B63] cursor-pointer"
                >
                  Go to Products
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#E6E2DC] bg-white shadow-sm">
                <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(100px,0.7fr)_minmax(110px,0.8fr)_minmax(130px,1fr)] gap-4 border-b border-[#E6E2DC] bg-[#F7F6F3] px-5 py-3 text-xs font-semibold uppercase tracking-wide text-[#77736D] md:grid">
                  <span>Product / Reason</span>
                  <span>Change</span>
                  <span>Stock Balance</span>
                  <span>Date &amp; Time</span>
                </div>
                <div className="divide-y divide-outline-variant">
                  {movements.map((movement) => {
                    const matched = allItems.find(
                      (item) => item.id === movement.productId
                    );
                    return (
                      <article
                        key={movement.id}
                        className="grid grid-cols-1 gap-2 px-5 py-4 md:grid-cols-[minmax(0,1.5fr)_minmax(100px,0.7fr)_minmax(110px,0.8fr)_minmax(130px,1fr)] md:items-center md:gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#34312E]">
                            {matched?.name || movement.productId}
                          </p>
                          <p className="mt-1 text-xs text-[#77736D]">
                            {movement.reason || "No reason provided"}
                          </p>
                        </div>
                        <div>
                          <span className="text-xs text-[#77736D] md:hidden">
                            Quantity change:{" "}
                          </span>
                          <span
                            className={`text-sm font-semibold tabular-nums ${
                              movement.change > 0
                                ? "text-[#34312E]"
                                : "text-error"
                            }`}
                          >
                            {movement.change > 0 ? "+" : ""}
                            {movement.change} units
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-[#77736D] md:hidden">
                            Previous → New:{" "}
                          </span>
                          <span className="text-sm font-medium tabular-nums text-[#34312E]">
                            {movement.previousQuantity} → {movement.newQuantity}
                          </span>
                        </div>
                        <p className="text-xs text-[#77736D]">
                          {new Date(movement.createdAt).toLocaleString("en-IN")}
                        </p>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </ManufacturerShell>
  );
}
