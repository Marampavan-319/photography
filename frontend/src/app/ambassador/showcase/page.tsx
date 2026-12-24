"use client";

import { catalogueThumbnailProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import { restoreBackend } from "@/lib/backend-v2";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpDown, Layers, Package, Search, Share2 } from "lucide-react";
import {
  CATEGORIES,
  PRODUCTS,
  formatINR,
  resolveProductPrice,
} from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import {
  type AmbassadorSession,
  getAmbassadorSession,
} from "@/lib/ambassador-demo";
import { comboOptionStockKey, PAUSED_PRODUCTS_KEY, readProductStock, productVariantStockKeys } from "@/lib/portal-data";
import { AmbassadorShell } from "@/components/ambassador/AmbassadorShell";

export default function AmbassadorShowcasePage() {
  const router = useRouter();
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [ready, setReady] = useState(false);
  const [sessionError, setSessionError] = useState(false);
  const [retrySession, setRetrySession] = useState(0);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("featured");
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>(
    {}
  );
  const [pausedProductIds, setPausedProductIds] = useState<string[]>([]);
  const [productStock, setProductStock] = useState<Record<string, number>>({});
  const [shareNotice, setShareNotice] = useState("");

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
    let active = true;
    setSessionError(false);
    const timer = window.setTimeout(async () => {
      try {
        if (!getAmbassadorSession()) await restoreBackend();
      } catch {
        if (!active) return;
        setSessionError(true);
        return;
      }
      if (!active) return;
      const currentSession = getAmbassadorSession();
      if (!currentSession) {
        router.replace("/ambassador/auth");
        return;
      }
      setSession(currentSession);
      setReady(true);
      window.dispatchEvent(new Event("mp-ambassador-session-ready"));
    }, 0);
    return () => { active=false; window.clearTimeout(timer); };
  }, [router,retrySession]);

  async function handleShare(itemName: string, destinationPath: string) {
    if (!session) return;
    const referralUrl = new URL(destinationPath, window.location.origin);
    referralUrl.searchParams.set("ref", session.referralCode);
    const shareData = {
      title: `${itemName} | Mindful Photography`,
      text: `Explore ${itemName} from Mindful Photography. Browse the studio catalogue using my referral link:`,
      url: referralUrl.toString(),
    };

    try {
      if (typeof navigator.share === "function") {
        await navigator.share(shareData);
        setShareNotice("Share link ready.");
      } else {
        await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
        setShareNotice("Referral link copied.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
        setShareNotice("Referral link copied.");
      } catch {
        setShareNotice("Unable to share right now. Please try again.");
      }
    }
    window.setTimeout(() => setShareNotice(""), 2500);
  }

  const products = useMemo(() => {
    if (category === "Combos") return [];
    const term = query.trim().toLowerCase();
    const filtered = PRODUCTS.filter((product) => {
      if (pausedProductIds.includes(product.id)) return false;
      const variantKeys = productVariantStockKeys(product.id, product.optionGroups);
      const hasVisibleVariant = variantKeys.some((key) =>
        !pausedProductIds.includes(key) &&
        (!Object.prototype.hasOwnProperty.call(productStock, key) || productStock[key] > 0)
      );
      return hasVisibleVariant &&
        (category === "All" || product.category === category) &&
        (!term ||
          product.name.toLowerCase().includes(term) ||
          product.description.toLowerCase().includes(term) ||
          product.category.toLowerCase().includes(term) ||
          product.sizeOptions.some((s) => s.label.toLowerCase().includes(term)));
    });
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
      const hasAvailableOption = combo.options.some((option) => {
        const stockKey = comboOptionStockKey(combo.slug, option.id);
        return !pausedProductIds.includes(stockKey) &&
          (!Object.prototype.hasOwnProperty.call(productStock, stockKey) || productStock[stockKey] > 0);
      });
      if (!hasAvailableOption) return false;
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

  useEffect(() => {
    const ended=()=>{setSession(null);setReady(false);router.replace("/ambassador/auth");};
    window.addEventListener("mp-session-ended",ended);
    window.addEventListener("mp-account-access-revoked",ended);
    return()=>{window.removeEventListener("mp-session-ended",ended);window.removeEventListener("mp-account-access-revoked",ended);};
  },[router]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-[#6B7280]">
        {sessionError ? <div role="alert" className="text-center"><p>Unable to verify your session. Check your connection and retry.</p><button className="mt-3 underline" onClick={()=>setRetrySession(n=>n+1)}>Retry</button><button className="ml-4 underline" onClick={()=>router.replace("/ambassador/auth")}>Sign in</button></div> : "Opening Our Product..."}
      </main>
    );
  }

  const totalResults = products.length + combos.length;

  return (
    <AmbassadorShell
      session={session}
      activeNav="showcase"
      title="Our Product"
      subtitle="Present official Mindful Photography studio keepsakes, sizes, combos, and catalogue pricing to clients from within your Ambassador workspace."
    >
      <div className="space-y-8">
        {/* Highlight Banner */}
        <section className="admin-card p-5 sm:p-6">
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#DB2777]">
            <Package className="h-4 w-4" aria-hidden="true" /> Our Product
          </span>
          <h2 className="mt-2 text-xl font-semibold text-[#111827] sm:text-2xl">
            All {CATEGORIES.length} Individual Categories &amp; {COMBO_COLLECTIONS.length} Combo Collections
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#6B7280] sm:text-base">
            This is the same live product catalogue customers browse, including the same product images, options, combo packages, availability, and INR pricing. Share items with clients through your Ambassador referral link.
          </p>
        </section>

        {shareNotice && (
          <p role="status" className="rounded-lg border border-[#E6F7EE] bg-[#E6F7EE] px-4 py-2 text-sm font-semibold text-[#1E9E63]">{shareNotice}</p>
        )}

        {/* Filter & Search Bar */}
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategory("All")}
              className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                category === "All"
                  ? "bg-[#FF5C35] text-white"
                  : "border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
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
                    ? "bg-[#FF5C35] text-white"
                    : "border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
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
                  ? "bg-[#FF5C35] text-white"
                  : "border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
              }`}
            >
              Combo Collections ({COMBO_COLLECTIONS.length})
            </button>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3 sm:flex-row">
            <label className="relative min-w-0 flex-1">
              <Search
                className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search individual products, sizes, or combo collections..."
                aria-label="Search Our Product"
                className="w-full rounded-full border border-[#E5E7EB] bg-[#F8F9FA] py-2.5 pl-10 pr-4 text-sm text-[#111827] outline-none focus:border-[#FF5C35]"
              />
            </label>
            <label className="relative flex items-center">
              <ArrowUpDown
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#111827]"
                aria-hidden="true"
              />
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Sort products"
                className="w-full rounded-full border border-[#E5E7EB] bg-[#F8F9FA] py-2.5 pl-9 pr-4 text-sm font-semibold text-[#111827] sm:w-auto cursor-pointer outline-none focus:border-[#FF5C35]"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
              </select>
            </label>
          </div>

          <p className="text-sm font-medium text-[#6B7280]">
            Showing {products.length} individual product
            {products.length === 1 ? "" : "s"} and {combos.length} combo
            collection{combos.length === 1 ? "" : "s"}
          </p>
        </section>

        {/* Empty State */}
        {totalResults === 0 && (
          <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white px-6 py-16 text-center">
            <h2 className="font-sans text-2xl font-semibold text-[#111827]">
              No matching items in Our Product
            </h2>
            <p className="mt-2 text-sm text-[#6B7280]">
              Try another search term or reset your category filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("All");
                setSortBy("featured");
              }}
              className="mt-5 rounded-full bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e84e29] cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        )}

        {/* Individual Products Grid */}
        {products.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-sans text-2xl font-semibold text-[#111827]">
                Individual Products
              </h2>
              <span className="rounded-full bg-[#FDF2F8] px-3 py-1 font-label text-xs font-semibold text-[#DB2777]">
                {products.length} Products
              </span>
            </div>

            <div className="flex items-stretch gap-3 overflow-x-auto overflow-y-hidden snap-x snap-mandatory overscroll-x-contain pb-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-2 xl:grid-cols-4 lg:gap-4 lg:overflow-x-visible lg:overflow-y-visible lg:overscroll-x-auto lg:snap-none lg:pb-0">
              {products.map((product) => {
                const variantStockKeys = productVariantStockKeys(product.id, product.optionGroups);
                const hasAvailableVariant = variantStockKeys.some((key) =>
                  !pausedProductIds.includes(key) && (productStock[key] ?? 0) > 0
                );
                const hasUnconfiguredVariant = variantStockKeys.some((key) =>
                  !pausedProductIds.includes(key) && !Object.prototype.hasOwnProperty.call(productStock, key)
                );
                const productStockLabel = pausedProductIds.includes(product.id)
                  ? "Paused"
                  : hasAvailableVariant
                    ? "In Stock"
                    : hasUnconfiguredVariant
                      ? "Stock not configured"
                      : "Out of stock";
                const activeSize =
                  selectedSizes[product.id] ||
                  product.sizeOptions[0]?.label ||
                  "";
                const activeSizeOption = product.sizeOptions.find(
                  (opt) => opt.label === activeSize
                );
                const priceInfo = resolveProductPrice(product, activeSize);

                return (
                  <article
                    key={product.id}
                    className="flex h-[340px] sm:h-[360px] lg:h-full min-w-0 flex-[0_0_calc(50%_-_6px)] snap-start flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white transition-colors hover:border-[#FF5C35]/50 lg:flex-none lg:snap-none"
                  >
                    <Link
                      href={`/ambassador/showcase/${product.id}?size=${encodeURIComponent(
                        activeSize
                      )}`}
                      className="block overflow-hidden bg-[#F8F9FA] border-b border-[#E5E7EB]"
                    >
                      <img
                        {...catalogueThumbnailProps(catalogueImageSrc(activeSizeOption?.img ?? product.img, product.id, activeSizeOption?.label))}
                        alt={activeSizeOption?.variantName ?? product.name}
                        className="h-28 sm:h-32 xl:h-36 w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col p-3 sm:p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#FDF2F8] px-3 py-1 text-xs font-semibold text-[#DB2777]">
                          {product.category}
                        </span>
                        <span className={`text-xs font-semibold ${hasAvailableVariant ? "text-[#1E9E63]" : "text-[#6B7280]"}`}>
                          {productStockLabel}
                        </span>
                      </div>

                      <Link
                        href={`/ambassador/showcase/${product.id}?size=${encodeURIComponent(
                          activeSize
                        )}`}
                        className="mt-2 line-clamp-2 min-h-10 font-sans text-sm sm:text-base xl:text-lg font-semibold text-[#111827] hover:text-[#FF5C35]"
                      >
                        {activeSizeOption?.variantName || product.name}
                      </Link>
                      <p className="mt-1 hidden text-xs leading-relaxed text-[#6B7280] lg:block">
                        {activeSizeOption?.description || product.description}
                      </p>

                      <div className="mt-4 hidden lg:block">
                        <span className="block font-label text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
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
                                    ? "bg-[#FF5C35] text-white border-[#FF5C35]"
                                    : "bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#FF5C35]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 sm:pt-4">
                        <span className="font-sans text-xl font-semibold text-[#111827] tabular-nums">
                          {priceInfo.display}
                        </span>
                        <Link
                          href={`/ambassador/showcase/${product.id}?size=${encodeURIComponent(
                            activeSize
                          )}`}
                          className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-2.5 py-1.5 text-[10px] sm:text-xs font-semibold text-white hover:bg-[#e84e29]"
                        >
                          <span>View Details</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleShare(product.name, `/products/${product.id}`)}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:bg-[#FFF4F0] hover:border-[#FF5C35] lg:hidden"
                          aria-label="Share Product"
                        >
                          <Share2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <Link
                        href={`/ambassador/showcase/${product.id}?size=${encodeURIComponent(
                          activeSize
                        )}`}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FF5C35] px-3 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] lg:hidden"
                      >
                        <span>View Details</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleShare(product.name, `/products/${product.id}`)}
                        className="mt-3 hidden w-full items-center justify-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#FFF4F0] hover:border-[#FF5C35] lg:inline-flex"
                        aria-label={`Share ${product.name} using your referral link`}
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Share Product
                      </button>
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
                <h2 className="font-sans text-2xl font-semibold text-[#111827] flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[#4F46E5]" aria-hidden="true" />
                  Combo Collections
                </h2>
                <p className="text-sm text-[#6B7280] mt-0.5">
                  Present curated studio combos, option tiers, included items, and exact catalogue pricing.
                </p>
              </div>
              <span className="rounded-full bg-[#EEF2FF] px-3 py-1 font-label text-xs font-semibold text-[#4F46E5]">
                {combos.length} Combos
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-2 xl:grid-cols-4 lg:gap-4">
              {combos.map((combo) => {
                const comboOptionStatuses = combo.options.map((option) => {
                  const stockKey = comboOptionStockKey(combo.slug, option.id);
                  const paused = pausedProductIds.includes(stockKey);
                  const configured = Object.prototype.hasOwnProperty.call(productStock, stockKey);
                  const quantity = productStock[stockKey] ?? 0;
                  return { option, stockKey, paused, configured, quantity };
                });
                const availableVariantCount = comboOptionStatuses.filter((item) => !item.paused && item.quantity > 0).length;
                const pendingStockCount = comboOptionStatuses.filter((item) => !item.paused && !item.configured).length;
                const pricedOpts = combo.options.filter(
                  (o) => !o.priceOnRequest
                );
                const lowestPrice = pricedOpts.length
                  ? Math.min(...pricedOpts.map((o) => o.price))
                  : null;

                return (
                  <article
                    key={combo.slug}
                    className="flex min-w-0 h-full flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white transition-colors hover:border-[#FF5C35]/50"
                  >
                    <Link
                      href={`/ambassador/showcase/combos/${combo.slug}`}
                      className="block overflow-hidden bg-[#F8F9FA] border-b border-[#E5E7EB]"
                    >
                      <img
                        {...catalogueThumbnailProps(catalogueImageSrc(combo.coverImg, "collection:" + combo.slug))}
                        alt={combo.name}
                        className="h-28 sm:h-32 xl:h-36 w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col p-3 sm:p-3.5 lg:p-5">
                      <span className="hidden self-start rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-semibold text-[#4F46E5] lg:inline-flex">
                        Combo Collection · {combo.options.length} Option
                        {combo.options.length > 1 ? "s" : ""}
                      </span>

                      <Link
                        href={`/ambassador/showcase/combos/${combo.slug}`}
                        className="mt-2 font-sans text-sm sm:text-base xl:text-lg font-semibold text-[#111827] hover:text-[#FF5C35]"
                      >
                        {combo.name}
                      </Link>
                      <p className="mt-1.5 hidden text-sm leading-relaxed text-[#6B7280] lg:block">
                        {combo.tagline}
                      </p>

                      <div className="mt-3 hidden flex-wrap gap-1.5 lg:flex">
                        {comboOptionStatuses.map(({ option, paused, configured, quantity }) => {
                          const statusLabel = paused
                            ? "Paused"
                            : !configured
                              ? "Stock not configured"
                              : quantity > 0
                                ? `${quantity} available`
                                : "Out of stock";
                          const statusClass = paused || (configured && quantity === 0)
                            ? "bg-[#FFF4F0] border-[#FF5C35]/30 text-[#FF5C35]"
                            : configured && quantity > 0
                              ? "bg-[#E6F7EE] border-[#E6F7EE] text-[#1E9E63]"
                              : "bg-[#F8F9FA] border-[#E5E7EB] text-[#6B7280]";
                          return (
                            <span
                              key={option.id}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-label text-[11px] font-semibold ${statusClass}`}
                              title={statusLabel}
                            >
                              {option.comboTitle && option.comboTitle !== option.tierLabel
                                ? `${option.tierLabel} · ${option.comboTitle}`
                                : option.tierLabel}
                              <span className="font-normal opacity-80">· {statusLabel}</span>
                            </span>
                          );
                        })}
                      </div>
                      <p className="mt-1.5 text-[10px] sm:text-xs font-semibold text-[#6B7280]">
                        {availableVariantCount} in stock · {pendingStockCount} awaiting stock setup
                      </p>

                      <div className="mt-auto pt-3 flex items-center justify-between gap-2 border-t border-[#E5E7EB]">
                        <span className="font-sans text-lg font-semibold text-[#111827] tabular-nums">
                          {lowestPrice !== null
                            ? `From ${formatINR(lowestPrice)}`
                            : "Price on Request"}
                        </span>
                        <Link
                          href={`/ambassador/showcase/combos/${combo.slug}`}
                          className="hidden items-center gap-1.5 rounded-full bg-[#FF5C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] lg:inline-flex"
                        >
                          <span>View Combo Details</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleShare(combo.name, `/combos/${combo.slug}`)}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:bg-[#FFF4F0] hover:border-[#FF5C35] lg:hidden"
                          aria-label="Share Combo"
                        >
                          <Share2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <Link
                        href={`/ambassador/showcase/combos/${combo.slug}`}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#FF5C35] px-3 py-2 text-xs font-semibold text-white hover:bg-[#e84e29] lg:hidden"
                      >
                        <span>View Combo Details</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleShare(combo.name, `/combos/${combo.slug}`)}
                        className="mt-3 hidden w-full items-center justify-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#FFF4F0] hover:border-[#FF5C35] lg:inline-flex"
                        aria-label={`Share ${combo.name} using your referral link`}
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Share Combo
                      </button>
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
