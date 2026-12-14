"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Heart, Layers } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { COMBO_COLLECTIONS } from "@/data/combos";
import { comboOptionStockKey, PAUSED_PRODUCTS_KEY, readProductStock, type ProductStock } from "@/lib/portal-data";

export function ComboCollectionSection() {
  const { toggleWishlist, isWishlisted, hydrated } = useStore();
  const [stock, setStock] = useState<ProductStock>({});
  const [pausedIds, setPausedIds] = useState<string[]>([]);
  useEffect(() => {
    const refresh = () => {
      setStock(readProductStock());
      try { const parsed: unknown = JSON.parse(window.localStorage.getItem(PAUSED_PRODUCTS_KEY) || "[]"); setPausedIds(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []); } catch { setPausedIds([]); }
    };
    refresh();
    window.addEventListener("mp-portal-data-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener("mp-portal-data-updated", refresh); window.removeEventListener("storage", refresh); };
  }, []);
  return (
    <section
      id="combo-collection"
      className="bg-surface-container-low border-b border-outline-variant py-14 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 font-label text-xs font-semibold uppercase tracking-widest text-secondary">
              <Layers className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
              Exclusive Studio Packages
            </span>
            <h2 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
              COMBO COLLECTION
            </h2>
            <p className="text-sm md:text-base text-on-surface-variant mt-1 max-w-2xl">
              Explore all 10 curated photo studio combo collections from our catalogue. Select a collection to compare options, inspect included keepsakes, upload your photos, and view pricing.
            </p>
          </div>
          <span className="font-label text-xs font-semibold text-secondary px-3 py-1 rounded-full bg-primary-container self-start sm:self-auto">
            {COMBO_COLLECTIONS.length} Combo Collections
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          {COMBO_COLLECTIONS.map((combo) => (
            <article
              key={combo.slug}
              className="group relative bg-surface-container-lowest rounded-2xl border border-outline-variant overflow-hidden flex flex-col shadow-sm hover:shadow-md hover:border-tertiary transition-all"
            >
              <div className="relative h-28 sm:h-32 lg:h-36 w-full overflow-hidden bg-surface-container border-b border-outline-variant">
                <Link
                  href={`/combos/${combo.slug}`}
                  className="block h-full w-full"
                >
                  <img
                    src={combo.coverImg}
                    alt={combo.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </Link>
                <button
                  type="button"
                  onClick={() => toggleWishlist(`combo:${combo.slug}`)}
                  aria-label={hydrated && isWishlisted(`combo:${combo.slug}`) ? `Remove ${combo.name} from favourites` : `Add ${combo.name} to favourites`}
                  aria-pressed={hydrated && isWishlisted(`combo:${combo.slug}`)}
                  className={`absolute right-2.5 top-2.5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-md transition-colors hover:bg-white ${hydrated && isWishlisted(`combo:${combo.slug}`) ? "text-rose-600" : "text-primary"}`}
                >
                  <Heart className={`h-4 w-4 ${hydrated && isWishlisted(`combo:${combo.slug}`) ? "fill-current" : ""}`} aria-hidden="true" />
                </button>
              </div>

              <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="font-headline text-sm sm:text-base lg:text-lg font-semibold text-primary leading-tight">
                    {combo.name}
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
                    {combo.tagline}
                  </p>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {combo.options.map((opt) => (
                      <span
                        key={opt.id}
                        className="inline-flex items-center px-2 py-1 rounded-full bg-primary-container/70 border border-outline-variant font-label text-[11px] font-semibold text-primary"
                      >
                        {opt.comboTitle && opt.comboTitle !== opt.tierLabel
                          ? `${opt.tierLabel} · ${opt.comboTitle}`
                          : opt.tierLabel}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-xs font-semibold text-on-surface-variant">{combo.options.filter((opt) => { const key = comboOptionStockKey(combo.slug, opt.id); return (stock[key] ?? 0) > 0 && !pausedIds.includes(key); }).length} of {combo.options.length} variants available</p>
                </div>

                <Link
                  href={`/combos/${combo.slug}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary transition-colors shadow-sm"
                >
                  <span>View Product</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
