"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpDown, Layers, Package, Search } from "lucide-react";
import {
  CATEGORIES,
  PRODUCTS,
  formatINR,
  resolveProductPrice,
} from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import {
  AMBASSADOR_SESSION_KEY,
  type AmbassadorSession,
  getAmbassadorSession,
} from "@/lib/ambassador-demo";
import { comboOptionStockKey, PAUSED_PRODUCTS_KEY, readProductStock } from "@/lib/portal-data";
import { AmbassadorShell } from "@/components/AmbassadorShell";

export default function AmbassadorShowcasePage() {
  const router = useRouter();
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [ready, setReady] = useState(false);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("featured");
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>(
    {}
  );
  const [pausedProductIds, setPausedProductIds] = useState<string[]>([]);
  const [productStock, setProductStock] = useState<Record<string, number>>({});

  useEffect(() => {
    const refreshPausedProducts = () => {
      try {
        const stored = window.localStorage.getItem(PAUSED_PRODUCTS_KEY);
        const parsed: unknown = stored ? JSON.parse(stored) : [];
        setPausedProductIds(
          Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === "string")
            : []
        );
        setProductStock(readProductStock());
      } catch {
        setPausedProductIds([]);
        setProductStock(readProductStock());
      }
    };
    const timer = window.setTimeout(refreshPausedProducts, 0);
    window.addEventListener("mp-portal-data-updated", refreshPausedProducts);
    window.addEventListener("storage", refreshPausedProducts);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(
        "mp-portal-data-updated",
        refreshPausedProducts
      );
      window.removeEventListener("storage", refreshPausedProducts);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const currentSession = getAmbassadorSession();
      if (!currentSession) {
        window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
        router.replace("/ambassador/auth");
        return;
      }
      setSession(currentSession);
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  const products = useMemo(() => {
    if (category === "Combos") return [];
    const term = query.trim().toLowerCase();
    const filtered = PRODUCTS.filter(
      (product) =>
        !pausedProductIds.includes(product.id) &&
        (productStock[product.id] ?? 0) > 0 &&
        (category === "All" || product.category === category) &&
        (!term ||
          product.name.toLowerCase().includes(term) ||
          product.description.toLowerCase().includes(term) ||
          product.category.toLowerCase().includes(term) ||
          product.sizeOptions.some((s) => s.label.toLowerCase().includes(term)))
    );
    if (sortBy === "price-low") {
      return [...filtered].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-high") {
      return [...filtered].sort((a, b) => b.price - a.price);
    }
    return filtered;
  }, [category, query, sortBy, pausedProductIds, productStock]);

  const combos = useMemo(() => {
    if (category !== "All" && category !== "Combos") return [];
    const term = query.trim().toLowerCase();
    return COMBO_COLLECTIONS.filter((combo) => {
      if (!term) return true;
      return (
        combo.name.toLowerCase().includes(term) ||
        combo.tagline.toLowerCase().includes(term) ||
        combo.options.some(
          (opt) =>
            opt.tierLabel.toLowerCase().includes(term) ||
            opt.comboTitle.toLowerCase().includes(term) ||
            opt.includedItems.some((item) =>
              item.name.toLowerCase().includes(term)
            )
        )
      );
    });
  }, [category, query, productStock, pausedProductIds]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-on-surface-variant">
        Opening product showcase...
      </main>
    );
  }

  const totalResults = products.length + combos.length;

  return (
    <AmbassadorShell
      session={session}
      activeNav="showcase"
      title="Product Showcase"
      subtitle="Present official Mindful Photography studio keepsakes, sizes, combos, and catalogue pricing to clients from within your Ambassador workspace."
    >
      <div className="space-y-8">
        {/* Highlight Banner */}
        <section className="rounded-2xl bg-gradient-to-br from-primary via-secondary to-primary p-6 text-on-primary shadow-sm sm:p-8">
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-tertiary">
            <Package className="h-4 w-4" aria-hidden="true" /> Live Studio
            Catalogue Reference
          </span>
          <h2 className="mt-2 font-headline text-2xl font-semibold sm:text-3xl">
            All 6 Individual Categories &amp; 10 Combo Collections
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-on-primary/85 sm:text-base">
            Every item, size, photo capacity, combo package, and INR price shown
            here mirrors the active studio pricing catalogue.
          </p>
        </section>

        {/* Filter & Search Bar */}
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategory("All")}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                category === "All"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "border border-outline-variant bg-surface-container-lowest text-primary hover:bg-primary-container"
              }`}
            >
              All Products &amp; Combos
            </button>
            {CATEGORIES.map((item) => (
              <button
                key={item.name}
                type="button"
                onClick={() => setCategory(item.name)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                  category === item.name
                    ? "bg-primary text-on-primary shadow-sm"
                    : "border border-outline-variant bg-surface-container-lowest text-primary hover:bg-primary-container"
                }`}
              >
                {item.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCategory("Combos")}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                category === "Combos"
                  ? "bg-primary text-on-primary shadow-sm"
                  : "border border-outline-variant bg-surface-container-lowest text-primary hover:bg-primary-container"
              }`}
            >
              Combo Collections ({COMBO_COLLECTIONS.length})
            </button>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-3 shadow-sm sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <Search
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search individual products, sizes, or combo collections..."
                aria-label="Search showcase products"
                className="w-full rounded-full border border-outline-variant bg-surface py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary"
              />
            </label>
            <label className="relative flex items-center">
              <ArrowUpDown
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-primary"
                aria-hidden="true"
              />
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Sort products"
                className="w-full rounded-full border border-outline-variant bg-surface py-2.5 pl-9 pr-4 text-sm font-semibold text-primary sm:w-auto cursor-pointer"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
              </select>
            </label>
          </div>

          <p className="text-sm font-medium text-on-surface-variant">
            Showing {products.length} individual product
            {products.length === 1 ? "" : "s"} and {combos.length} combo
            collection{combos.length === 1 ? "" : "s"}
          </p>
        </section>

        {/* Empty State */}
        {totalResults === 0 && (
          <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest px-6 py-16 text-center">
            <h2 className="font-headline text-2xl font-semibold text-primary">
              No matching catalogue items
            </h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              Try another search term or reset your category filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("All");
                setSortBy("featured");
              }}
              className="mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        )}

        {/* Individual Products Grid */}
        {products.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-2xl font-semibold text-primary">
                Individual Products
              </h2>
              <span className="rounded-full bg-primary-container px-3 py-1 font-label text-xs font-semibold text-secondary">
                {products.length} Categories
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => {
                const activeSize =
                  selectedSizes[product.id] ||
                  product.sizeOptions[0]?.label ||
                  "";
                const priceInfo = resolveProductPrice(product, activeSize);

                return (
                  <article
                    key={product.id}
                    className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm transition-shadow hover:shadow-md"
                  >
                    <Link
                      href={`/ambassador/showcase/${product.id}?size=${encodeURIComponent(
                        activeSize
                      )}`}
                      className="block overflow-hidden bg-[#FAF6EE] border-b border-outline-variant"
                    >
                      <img
                        src={product.img}
                        alt={product.name}
                        className="h-56 w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary">
                          {product.category}
                        </span>
                        <span className="text-xs font-semibold text-on-surface-variant">
                          {product.availability}
                        </span>
                      </div>

                      <Link
                        href={`/ambassador/showcase/${product.id}?size=${encodeURIComponent(
                          activeSize
                        )}`}
                        className="mt-3 font-headline text-xl font-semibold text-primary hover:text-secondary"
                      >
                        {product.name}
                      </Link>
                      <p className="mt-1.5 text-sm leading-relaxed text-on-surface-variant">
                        {product.description}
                      </p>

                      <div className="mt-4">
                        <span className="block font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5">
                          {product.dimensionsLabel}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {product.sizeOptions.map((opt) => {
                            const isActive = activeSize === opt.label;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() =>
                                  setSelectedSizes((prev) => ({
                                    ...prev,
                                    [product.id]: opt.label,
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-md font-label text-xs font-semibold border transition-colors cursor-pointer ${
                                  isActive
                                    ? "bg-primary text-on-primary border-primary"
                                    : "bg-surface text-primary border-outline-variant hover:border-tertiary"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-3 border-t border-outline-variant pt-4">
                        <span className="font-headline text-xl font-semibold text-primary tabular-nums">
                          {priceInfo.display}
                        </span>
                        <Link
                          href={`/ambassador/showcase/${product.id}?size=${encodeURIComponent(
                            activeSize
                          )}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-secondary"
                        >
                          <span>View Details</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Combo Collections Grid */}
        {combos.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-2xl font-semibold text-primary flex items-center gap-2">
                  <Layers className="h-5 w-5 text-secondary" aria-hidden="true" />
                  Combo Collections
                </h2>
                <p className="text-sm text-on-surface-variant mt-0.5">
                  Present curated studio combos, option tiers, included items, and exact catalogue pricing.
                </p>
              </div>
              <span className="rounded-full bg-primary-container px-3 py-1 font-label text-xs font-semibold text-secondary">
                {combos.length} Combos
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {combos.map((combo) => {
                const pricedOpts = combo.options.filter(
                  (o) => !o.priceOnRequest
                );
                const lowestPrice = pricedOpts.length
                  ? Math.min(...pricedOpts.map((o) => o.price))
                  : null;

                return (
                  <article
                    key={combo.slug}
                    className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm transition-shadow hover:shadow-md"
                  >
                    <Link
                      href={`/ambassador/showcase/combos/${combo.slug}`}
                      className="block overflow-hidden bg-[#FAF6EE] border-b border-outline-variant"
                    >
                      <img
                        src={combo.coverImg}
                        alt={combo.name}
                        className="h-56 w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col p-5">
                      <span className="self-start rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-secondary">
                        Combo Collection · {combo.options.length} Option
                        {combo.options.length > 1 ? "s" : ""}
                      </span>

                      <Link
                        href={`/ambassador/showcase/combos/${combo.slug}`}
                        className="mt-3 font-headline text-xl font-semibold text-primary hover:text-secondary"
                      >
                        {combo.name}
                      </Link>
                      <p className="mt-1.5 text-sm leading-relaxed text-on-surface-variant">
                        {combo.tagline}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {combo.options.map((opt) => {
                          const stockKey = comboOptionStockKey(combo.slug, opt.id);
                          const available = (productStock[stockKey] ?? 0) > 0 && !pausedProductIds.includes(stockKey);
                          return (
                          <span
                            key={opt.id}
                            className={`inline-flex items-center px-2.5 py-1 rounded-full border font-label text-[11px] font-semibold ${available ? "bg-surface border-outline-variant text-primary" : "bg-error-container/40 border-error/30 text-error"}`}
                          >
                            {opt.comboTitle && opt.comboTitle !== opt.tierLabel
                              ? `${opt.tierLabel} · ${opt.comboTitle}`
                              : opt.tierLabel}
                          </span>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-xs font-semibold text-on-surface-variant">{combo.options.filter((opt) => { const key = comboOptionStockKey(combo.slug, opt.id); return (productStock[key] ?? 0) > 0 && !pausedProductIds.includes(key); }).length} of {combo.options.length} variants currently available</p>

                      <div className="mt-auto pt-5 flex items-center justify-between gap-3 border-t border-outline-variant">
                        <span className="font-headline text-lg font-semibold text-primary tabular-nums">
                          {lowestPrice !== null
                            ? `From ${formatINR(lowestPrice)}`
                            : "Price on Request"}
                        </span>
                        <Link
                          href={`/ambassador/showcase/combos/${combo.slug}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-on-primary hover:bg-secondary"
                        >
                          <span>View Combo Details</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </AmbassadorShell>
  );
}
