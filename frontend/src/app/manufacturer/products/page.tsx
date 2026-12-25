"use client";
import {useManufacturerResource} from "@/hooks/useManufacturerResource";
import {ManufacturerLoadingState} from "@/components/manufacturer/ManufacturerLoadingState";
import { catalogueThumbnailProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import { backendStockUpdate } from "@/lib/backend-v2";
import { backendPausedIds } from "@/lib/portal-data";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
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
  readProductStock,
  productVariantStockKeys,
  type ProductStock,
  type StockMovement,
} from "@/lib/portal-data";
import { ManufacturerShell } from "@/components/manufacturer/ManufacturerShell";

function comboStockKeys(combo: (typeof COMBO_COLLECTIONS)[number]) {
  return combo.options.flatMap(option => [comboOptionStockKey(combo.slug, option.id), ...(option.upgradeOption ? [comboOptionStockKey(combo.slug, option.id, true)] : [])]);
}

function stockHistoryLabel(sku: string): string {
  for(const product of PRODUCTS){
    if(sku===product.id)return product.name;
    const prefix="product-"+product.id+"-";
    if(sku.startsWith(prefix)){const options=[...new URLSearchParams(sku.slice(prefix.length))].map(([label,value])=>label+": "+value);return [product.name,...options].join(" · ");}
  }
  for(const combo of COMBO_COLLECTIONS){for(const option of combo.options){
    const base=comboOptionStockKey(combo.slug,option.id);
    if(sku===base||sku===comboOptionStockKey(combo.slug,option.id,true))return [combo.name,option.comboTitle||option.tierLabel,...(sku!==base?["Upgraded"]:[])].join(" · ");
  }}
  return sku;
}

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
  const resource=useManufacturerResource("inventory");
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
      setPausedIds(backendPausedIds());
    } catch {
      setPausedIds([]);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(refreshInventory, 0);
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
        return combo ? comboStockKeys(combo).reduce((sum, key) => sum + (stockMap[key] ?? 0), 0) : 0;
      };
      return [...list].sort((a, b) => totalFor(a) - totalFor(b));
    }
    return list;
  }, [allItems, categoryFilter, query, sortBy, stockMap]);

  async function togglePause(itemId:string,itemName:string){const isPaused=pausedIds.includes(itemId);try{await backendStockUpdate(itemId,null,"",isPaused);setPausedIds(backendPausedIds());setStatusNote(itemName+(isPaused?" is active.":" is paused."));}catch(e){setStatusNote((e as Error).message);}}

  const standaloneVariantKeys = PRODUCTS.flatMap((item) => productVariantStockKeys(item.id, item.optionGroups));
  const allVariantKeys = [...new Set([...standaloneVariantKeys, ...COMBO_COLLECTIONS.flatMap(comboStockKeys)])];
  const totalUnitsAvailable = allVariantKeys.reduce((sum, key) => sum + (stockMap[key] ?? 0), 0);
  const lowOrOutCount = allVariantKeys.filter(key => (stockMap[key] ?? 0) <= 5).length;

  if(resource.state!=="ready")return <ManufacturerShell activeTab="products"><ManufacturerLoadingState {...resource}/></ManufacturerShell>;
  return (
    <ManufacturerShell
      activeTab="products"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      {statusNote && (
        <div className="flex items-center justify-between rounded-xl border border-[#1E9E63]/30 bg-[#E6F7EE] p-3.5 text-xs font-semibold text-[#1E9E63]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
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
          <h1 className="font-sans text-3xl font-semibold text-[#111827]">
            Product Catalogue
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Manage studio catalogue products, combo packages, stock levels, and
            active/paused availability using shared Customer Catalogue data.
          </p>
        </div>

        {/* Catalogue vs Stock History View Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
          <button
            type="button"
            onClick={() => setViewMode("catalogue")}
            aria-pressed={viewMode === "catalogue"}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              viewMode === "catalogue"
                ? "bg-[#FF5C35] text-[#FFFFFF]"
                : "border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"
            }`}
          >
            Products
          </button>
          <button
            type="button"
            onClick={() => setViewMode("history")}
            aria-pressed={viewMode === "history"}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
              viewMode === "history"
                ? "bg-[#FF5C35] text-[#FFFFFF]"
                : "border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"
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
                      ? "bg-[#FF5C35] text-[#FFFFFF]"
                      : "border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"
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
                        ? "bg-[#FF5C35] text-[#FFFFFF]"
                        : "border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"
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
                      ? "bg-[#FF5C35] text-[#FFFFFF]"
                      : "border border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"
                  }`}
                >
                  Combo Collection
                </button>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-3 sm:flex-row">
                <label className="relative min-w-0 flex-1">
                  <Search
                    className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search products or combo collections by name or category..."
                    aria-label="Search manufacturer product catalogue"
                    className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2.5 pl-10 pr-4 text-sm text-[#111827] placeholder:text-[#6B7280] outline-none focus:border-[#FF5C35] focus:bg-[#FFFFFF]"
                  />
                </label>

                <label className="relative flex items-center">
                  <ArrowUpDown
                    className="pointer-events-none absolute left-3 h-4 w-4 text-[#111827]"
                    aria-hidden="true"
                  />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort manufacturer product catalogue"
                    className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2.5 pl-9 pr-4 text-sm font-semibold text-[#111827] sm:w-auto cursor-pointer outline-none focus:border-[#FF5C35]"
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
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                    Products Tracked
                  </p>
                  <p className="mt-1 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                    {allItems.length}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                    Total Units Available
                  </p>
                  <p className="mt-1 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                    {totalUnitsAvailable}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                    Low / Out of Stock
                  </p>
                  <p className="mt-1 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                    {lowOrOutCount}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    5 units or fewer
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-[#6B7280]" aria-live="polite">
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
                    className="text-sm font-semibold text-[#FF5C35] underline underline-offset-4 hover:opacity-80 cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>

            {/* Product & Combo Cards Grid */}
            {filteredItems.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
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
                      className={`flex h-full flex-col overflow-hidden rounded-xl border bg-[#FFFFFF] transition-colors ${
                        isPaused
                          ? "border-red-200 opacity-90"
                          : "border-[#E5E7EB] hover:border-[#FF5C35]/40"
                      }`}
                    >
                      <Link
                        href={item.href}
                        className="block border-b border-[#E5E7EB] bg-[#F8F9FA]"
                      >
                        <Image unoptimized width={384} height={160}
                          {...catalogueThumbnailProps(catalogueImageSrc(item.img))}
                          alt={item.name}
                          className="h-28 sm:h-32 xl:h-36 w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
                        />
                      </Link>

                      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-2.5 py-0.5 text-xs font-semibold text-[#111827]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#DB2777]" aria-hidden="true" />
                            {item.category}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isPaused
                                ? "bg-red-50 text-red-600"
                                : item.kind === "product" && units > 0
                                ? "bg-[#E6F7EE] text-[#1E9E63]"
                                : "border border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]"
                            }`}
                          >
                            {isPaused ? "Paused · Inactive" : item.kind === "product" ? (units > 0 ? "In Stock" : "Out of Stock") : item.availability}
                          </span>
                        </div>

                        <Link
                          href={item.href}
                          className="mt-2 font-sans text-sm sm:text-base xl:text-lg font-semibold text-[#111827] hover:text-[#FF5C35]"
                        >
                          {item.name}
                        </Link>
                        <p className="mt-1 flex-1 text-xs sm:text-sm leading-relaxed text-[#6B7280]">
                          {item.description}
                        </p>

                        {item.kind === "product" ? (
                          <div
                            className="relative mt-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827]"><Boxes className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" /> Available Stock</span>
                              <div className="flex items-center gap-2">
                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${units === 0 ? "bg-red-50 text-red-600" : units <= 5 ? "bg-[#FFF4F0] text-[#FF5C35]" : "bg-[#E6F7EE] text-[#1E9E63]"}`}>{units === 0 ? "Out of stock" : units <= 5 ? "Low stock" : "In stock"}</span>
                                <button type="button" onClick={() => setOpenMenuId((cur) => cur === item.id ? null : item.id)} aria-label={`Stock options for ${item.name}`} aria-haspopup="menu" aria-expanded={openMenuId === item.id} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#FFFFFF] hover:text-[#111827] cursor-pointer"><MoreVertical className="h-5 w-5" aria-hidden="true" /></button>
                              </div>
                            </div>
                            {openMenuId === item.id && <div role="menu" className="absolute right-3 top-12 z-20 min-w-44 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-1.5 shadow-lg"><button type="button" role="menuitem" onClick={() => { window.location.href = item.href; setOpenMenuId(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#111827] hover:bg-[#FFF4F0] cursor-pointer"><Boxes className="h-4 w-4 text-[#FF5C35]" aria-hidden="true" /> Manage Variant Stock</button></div>}
                            <p className="mt-2 font-sans text-3xl font-semibold text-[#111827] tabular-nums">{units} <span className="text-sm font-normal text-[#6B7280]">units</span></p>
                          </div>
                        ) : (
                          <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
                            <p className="text-sm font-semibold text-[#111827]">{item.optionTags.length} individual variants</p>
                            <p className="mt-1 text-xs text-[#6B7280]">Open Details to manage stock separately for each variant.</p>
                          </div>
                        )}

                        {/* Price + Pause/Activate + Manufacturer Details Link */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4">
                          <span className="font-sans text-xl font-semibold text-[#111827] tabular-nums">
                            {item.priceDisplay}
                          </span>
                          <div className="flex items-center gap-2">
                            <Link
                              href={item.href}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-2.5 py-1.5 text-[10px] sm:text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA]"
                            >
                              <span>Details</span>
                              <ArrowRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </Link>
                            {item.kind === "product" && <button type="button" onClick={() => togglePause(item.id, item.name)} aria-label={isPaused ? `Activate ${item.name}` : `Pause ${item.name}`} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${isPaused ? "bg-[#FF5C35] text-[#FFFFFF] hover:opacity-90" : "border border-[#E5E7EB] bg-[#FFFFFF] text-[#6B7280] hover:border-red-300 hover:text-red-600"}`}>{isPaused ? <><PlayCircle className="h-3.5 w-3.5" aria-hidden="true" /><span>Activate Product</span></> : <><PauseCircle className="h-3.5 w-3.5" aria-hidden="true" /><span>Pause Product</span></>}</button>}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FFFFFF] px-6 py-16 text-center">
                <h2 className="font-sans text-2xl font-semibold text-[#111827]">
                  No matching products
                </h2>
                <p className="mt-2 text-sm text-[#6B7280]">
                  Try another search term or select a different category.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCategoryFilter("All");
                    setSortBy("featured");
                  }}
                  className="mt-5 rounded-lg bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:opacity-90 cursor-pointer"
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
                <p className="text-xs font-semibold uppercase tracking-wide text-[#4F46E5]">
                  Inventory Records
                </p>
                <h2 className="mt-1 font-sans text-2xl font-semibold text-[#111827]">
                  Stock History
                </h2>
                <p className="mt-1 text-sm text-[#6B7280]">
                  Review every stock addition and reduction made from the
                  Manufacturer portal, including the reason and resulting
                  balance.
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3">
                <p className="text-xs font-semibold text-[#6B7280]">
                  Recorded Changes
                </p>
                <p className="mt-1 font-sans text-2xl font-semibold text-[#111827] tabular-nums">
                  {movements.length}
                </p>
              </div>
            </div>

            {movements.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FFFFFF] px-6 py-14 text-center">
                <History
                  className="mx-auto h-9 w-9 text-[#6B7280]"
                  aria-hidden="true"
                />
                <h3 className="mt-3 font-sans text-xl font-semibold text-[#111827]">
                  No stock history yet
                </h3>
                <p className="mt-1 text-sm text-[#6B7280]">
                  Stock changes will appear here after you add or reduce a
                  product&apos;s quantity.
                </p>
                <button
                  type="button"
                  onClick={() => setViewMode("catalogue")}
                  className="mt-4 rounded-lg bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:opacity-90 cursor-pointer"
                >
                  Go to Products
                </button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]">
                <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(100px,0.7fr)_minmax(110px,0.8fr)_minmax(130px,1fr)] gap-4 border-b border-[#E5E7EB] bg-[#F8F9FA] px-5 py-3 text-xs font-semibold uppercase tracking-wide text-[#6B7280] md:grid">
                  <span>Product / Reason</span>
                  <span>Change</span>
                  <span>Stock Balance</span>
                  <span>Date &amp; Time</span>
                </div>
                <div className="divide-y divide-[#E5E7EB]">
                  {movements.map((movement) => {
                    return (
                      <article
                        key={movement.id}
                        className="grid grid-cols-1 gap-2 px-5 py-4 hover:bg-[#FFF4F0]/60 md:grid-cols-[minmax(0,1.5fr)_minmax(100px,0.7fr)_minmax(110px,0.8fr)_minmax(130px,1fr)] md:items-center md:gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#111827]">
                            {stockHistoryLabel(movement.productId)}
                          </p>
                          <p className="mt-1 text-xs text-[#6B7280]">
                            {movement.reason || "No reason provided"}
                          </p>
                        </div>
                        <div>
                          <span className="text-xs text-[#6B7280] md:hidden">
                            Quantity change:{" "}
                          </span>
                          <span
                            className={`text-sm font-semibold tabular-nums ${
                              movement.change > 0
                                ? "text-[#1E9E63]"
                                : "text-red-600"
                            }`}
                          >
                            {movement.change > 0 ? "+" : ""}
                            {movement.change} units
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-[#6B7280] md:hidden">
                            Previous → New:{" "}
                          </span>
                          <span className="text-sm font-medium tabular-nums text-[#111827]">
                            {movement.previousQuantity} → {movement.newQuantity}
                          </span>
                        </div>
                        <p className="text-xs text-[#6B7280]">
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
