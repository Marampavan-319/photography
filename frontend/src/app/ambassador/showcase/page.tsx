"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpDown,
  Package,
  RefreshCw,
  Search,
  Share2,
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import {
  type AmbassadorSession,
  getAmbassadorSession,
} from "@/lib/ambassador-demo";
import {
  clearStoredAmbassadorAuthSession,
  isMatchingAmbassadorSession,
  readStoredAmbassadorAuthSession,
} from "@/lib/ambassadorApi";
import {
  fetchPublicV2InventoryFromApi,
  fetchPublishedCatalogueFromApi,
  type ServerCatalogueRecord,
  type ServerPublicV2InventoryRecord,
} from "@/lib/customerPortalApi";
import { AmbassadorShell } from "@/components/AmbassadorShell";

interface ShowcaseProductView {
  id: string;
  name: string;
  category: string;
  description: string;
  img: string;
  price: number;
  stock: number;
  paused: boolean;
}

function mapServerCatalogueItem(
  item: ServerCatalogueRecord
): ShowcaseProductView {
  const details =
    item.details && typeof item.details === "object" ? item.details : {};
  const name =
    typeof details.name === "string" && details.name.trim()
      ? details.name.trim()
      : item.id;
  const category =
    typeof details.category === "string" && details.category.trim()
      ? details.category.trim()
      : "Catalogue";
  const description =
    typeof details.description === "string" ? details.description.trim() : "";
  const img =
    typeof details.img === "string" && details.img.trim()
      ? details.img.trim()
      : "/images/catalogue/catalogue_showcase.jpg";

  return {
    id: item.id,
    name,
    category,
    description,
    img,
    price: Number(item.price) || 0,
    stock: Number(item.stock) || 0,
    paused: Boolean(item.paused),
  };
}

export default function AmbassadorShowcasePage() {
  const router = useRouter();
  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [ready, setReady] = useState(false);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("featured");
  const [shareNotice, setShareNotice] = useState("");

  const [serverProducts, setServerProducts] = useState<ShowcaseProductView[]>(
    []
  );
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);

  const loadCatalogue = useCallback(async () => {
    setCatalogueLoading(true);
    setCatalogueError(null);
    try {
      const [items, invItems] = await Promise.all([
        fetchPublishedCatalogueFromApi(50),
        fetchPublicV2InventoryFromApi().catch((): ServerPublicV2InventoryRecord[] => []),
      ]);
      const invByProduct = new Map<string, { stock: number; activeCount: number }>();
      for (const row of invItems) {
        const current = invByProduct.get(row.productId) ?? { stock: 0, activeCount: 0 };
        invByProduct.set(row.productId, {
          stock: current.stock + (row.active ? row.stock : 0),
          activeCount: current.activeCount + (row.active ? 1 : 0),
        });
      }
      setServerProducts(
        items.map((item) => {
          const base = mapServerCatalogueItem(item);
          const inv = invByProduct.get(item.id);
          if (!inv) return base;
          return {
            ...base,
            stock: inv.stock,
            paused: inv.activeCount === 0,
          };
        })
      );
    } catch (err) {
      setServerProducts([]);
      setCatalogueError(
        err instanceof Error && err.message.trim()
          ? err.message
          : "Unable to load catalogue from the server."
      );
    } finally {
      setCatalogueLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const storedAuth = readStoredAmbassadorAuthSession();
      const currentSession = getAmbassadorSession();
      if (!isMatchingAmbassadorSession(storedAuth, currentSession)) {
        clearStoredAmbassadorAuthSession();
        setSession(null);
        setReady(false);
        router.replace("/ambassador/auth");
        return;
      }
      setSession(currentSession);
      setReady(true);
      void loadCatalogue();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCatalogue, router]);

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

  const availableCategories = useMemo(() => {
    const seen = new Set<string>();
    for (const p of serverProducts) {
      if (p.category) seen.add(p.category);
    }
    return Array.from(seen);
  }, [serverProducts]);

  const products = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = serverProducts.filter((product) => {
      const matchesCategory =
        category === "All" || product.category === category;
      const matchesTerm =
        !term ||
        product.name.toLowerCase().includes(term) ||
        product.description.toLowerCase().includes(term) ||
        product.category.toLowerCase().includes(term);
      return matchesCategory && matchesTerm;
    });
    if (sortBy === "price-low") {
      return [...filtered].sort((a, b) => a.price - b.price);
    }
    if (sortBy === "price-high") {
      return [...filtered].sort((a, b) => b.price - a.price);
    }
    return filtered;
  }, [category, query, serverProducts, sortBy]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-[#6B7280]">
        Opening Our Product...
      </main>
    );
  }

  return (
    <AmbassadorShell
      session={session}
      activeNav="showcase"
      title="Our Product"
      subtitle="Present published Mindful Photography catalogue items and pricing to clients from within your Ambassador workspace."
    >
      <div className="space-y-8">
        <section className="admin-card p-5 sm:p-6">
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#DB2777]">
            <Package className="h-4 w-4" aria-hidden="true" /> Our Product
          </span>
          <h2 className="mt-2 text-xl font-semibold text-[#111827] sm:text-2xl">
            Published Studio Catalogue
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#6B7280] sm:text-base">
            Browse live published products, stock availability, and INR pricing
            from the server catalogue. Share items with clients through your
            Ambassador referral link.
          </p>
        </section>

        {shareNotice && (
          <p
            role="status"
            className="rounded-lg border border-[#E6F7EE] bg-[#E6F7EE] px-4 py-2 text-sm font-semibold text-[#1E9E63]"
          >
            {shareNotice}
          </p>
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
              All Products
            </button>
            {availableCategories.map((catName) => (
              <button
                key={catName}
                type="button"
                onClick={() => setCategory(catName)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                  category === catName
                    ? "bg-[#FF5C35] text-white"
                    : "border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
                }`}
              >
                {catName}
              </button>
            ))}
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
                placeholder="Search published products..."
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

          {!catalogueLoading && !catalogueError && (
            <p className="text-sm font-medium text-[#6B7280]">
              Showing {products.length} published product
              {products.length === 1 ? "" : "s"}
            </p>
          )}
        </section>

        {catalogueLoading ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white px-6 py-16 text-center text-sm text-[#6B7280]">
            Loading published catalogue...
          </div>
        ) : catalogueError ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#FF5C35]/30 bg-[#FFF4F0] px-6 py-12 text-center space-y-4"
          >
            <h2 className="font-sans text-xl font-semibold text-[#111827]">
              Unable to Load Catalogue
            </h2>
            <p className="text-sm text-[#FF5C35] font-semibold">
              {catalogueError}
            </p>
            <button
              type="button"
              onClick={() => void loadCatalogue()}
              className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#e84e29] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white px-6 py-16 text-center">
            <h2 className="font-sans text-2xl font-semibold text-[#111827]">
              No matching items in Our Product
            </h2>
            <p className="mt-2 text-sm text-[#6B7280]">
              {serverProducts.length === 0
                ? "No published products are currently available in the catalogue."
                : "Try another search term or reset your category filter."}
            </p>
            {serverProducts.length > 0 && (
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
            )}
          </div>
        ) : (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-sans text-2xl font-semibold text-[#111827]">
                Published Products
              </h2>
              <span className="rounded-full bg-[#FDF2F8] px-3 py-1 font-label text-xs font-semibold text-[#DB2777]">
                {products.length} Products
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {products.map((product) => {
                const productStockLabel = product.paused
                  ? "Paused"
                  : product.stock > 0
                    ? `In Stock (${product.stock})`
                    : "Out of stock";
                const isAvailable = !product.paused && product.stock > 0;

                return (
                  <article
                    key={product.id}
                    className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white transition-colors hover:border-[#FF5C35]/50"
                  >
                    <Link
                      href={`/ambassador/showcase/${encodeURIComponent(product.id)}`}
                      className="block overflow-hidden bg-[#F8F9FA] border-b border-[#E5E7EB]"
                    >
                      <img
                        src={product.img}
                        alt={product.name}
                        className="h-36 w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
                      />
                    </Link>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#FDF2F8] px-3 py-1 text-xs font-semibold text-[#DB2777]">
                          {product.category}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isAvailable ? "text-[#1E9E63]" : "text-[#6B7280]"
                          }`}
                        >
                          {productStockLabel}
                        </span>
                      </div>

                      <Link
                        href={`/ambassador/showcase/${encodeURIComponent(product.id)}`}
                        className="mt-2 line-clamp-2 min-h-10 font-sans text-base font-semibold text-[#111827] hover:text-[#FF5C35]"
                      >
                        {product.name}
                      </Link>
                      {product.description && (
                        <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                          {product.description}
                        </p>
                      )}

                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-4">
                        <span className="font-sans text-xl font-semibold text-[#111827] tabular-nums">
                          {formatINR(product.price)}
                        </span>
                        <Link
                          href={`/ambassador/showcase/${encodeURIComponent(product.id)}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5C35] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#e84e29]"
                        >
                          <span>View Details</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleShare(
                            product.name,
                            `/products/${encodeURIComponent(product.id)}`
                          )
                        }
                        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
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
      </div>
    </AmbassadorShell>
  );
}
