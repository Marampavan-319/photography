"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CATEGORIES } from "@/data/catalogue";
import { IndividualProductsSection } from "@/components/IndividualProductsSection";
import { ComboCollectionSection } from "@/components/ComboCollectionSection";
import { CatalogueBrowser } from "@/components/CatalogueBrowser";

function ProductsContent() {
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get("category") || "";
  const selectedCategory = CATEGORIES.find((category) => category.name === requestedCategory)?.name || "";
  const searchQuery = (searchParams.get("q") || "").trim();
  const hasFilter = Boolean(selectedCategory || searchQuery);

  const headerTitle = selectedCategory
    ? searchQuery
      ? `${selectedCategory} — "${searchQuery}"`
      : selectedCategory
    : searchQuery
    ? `Search Results for "${searchQuery}"`
    : "Photography Collections & Combos";

  const headerSubtitle = selectedCategory
    ? searchQuery
      ? `Browse available products in the ${selectedCategory} category matching "${searchQuery}".`
      : `Browse available products in the ${selectedCategory} category.`
    : searchQuery
    ? `Explore available photography keepsakes matching "${searchQuery}".`
    : "Explore our photography categories and curated combo packages.";

  const browserTitle = selectedCategory
    ? `${selectedCategory} Products`
    : "Matching Studio Keepsakes";
  const browserSubtitle = selectedCategory
    ? searchQuery
      ? `Explore ${selectedCategory.toLowerCase()} products matching "${searchQuery}".`
      : `Explore all available ${selectedCategory.toLowerCase()} products and their options.`
    : `Explore all available studio keepsakes matching "${searchQuery}".`;

  return (
    <main className="flex-1 bg-surface">
      <section className="bg-primary text-on-primary border-b-4 border-tertiary border-gold-frame py-10">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <p className="font-label text-xs font-semibold text-tertiary uppercase tracking-wider">
            Mindful Photography Studio Collection
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-semibold text-on-primary mt-1">
            {headerTitle}
          </h1>
          <p className="text-sm md:text-base text-on-primary/85 mt-2 max-w-2xl">
            {headerSubtitle}
          </p>
        </div>
      </section>

      {hasFilter ? (
        <>
          <div className="max-w-7xl mx-auto px-4 md:px-8 pt-8">
            <Link href="/products" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
              ← Back to all categories
            </Link>
          </div>
          <CatalogueBrowser
            initialCategory={selectedCategory || "All"}
            initialQuery={searchQuery}
            title={browserTitle}
            subtitle={browserSubtitle}
          />
        </>
      ) : (
        <>
          <IndividualProductsSection />
          <ComboCollectionSection />
        </>
      )}
    </main>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<main className="flex-1 py-16 text-center text-sm text-on-surface-variant">Loading catalogue...</main>}>
      <ProductsContent />
    </Suspense>
  );
}
