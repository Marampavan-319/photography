"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CATEGORIES } from "@/data/catalogue";
import { IndividualProductsSection } from "@/components/customer/IndividualProductsSection";
import { ComboCollectionSection } from "@/components/customer/ComboCollectionSection";
import { CatalogueBrowser } from "@/components/customer/CatalogueBrowser";

function ProductsContent() {
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get("category") || "";
  const requestedQuery = (searchParams.get("q") || "").trim();
  const selectedCategory = CATEGORIES.find((category) => category.name === requestedCategory)?.name || "";

  return (
    <main className="flex-1 bg-surface">
      <section className="bg-primary text-on-primary border-b-4 border-tertiary border-gold-frame py-10">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <p className="font-label text-xs font-semibold text-tertiary uppercase tracking-wider">
            Mindful Photography Studio Collection
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-semibold text-on-primary mt-1">
            {requestedQuery
              ? `Search results for “${requestedQuery}”`
              : selectedCategory || "Photography Collections & Combos"}
          </h1>
          <p className="text-sm md:text-base text-on-primary/85 mt-2 max-w-2xl">
            {requestedQuery
              ? "Browse products matching your search."
              : selectedCategory
              ? `Browse available products in the ${selectedCategory} category.`
              : "Explore our photography categories and curated combo packages."}
          </p>
        </div>
      </section>

      {selectedCategory || requestedQuery ? (
        <>
          <div className="max-w-7xl mx-auto px-4 md:px-8 pt-8">
            <Link href="/products" className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
              ← Back to all categories
            </Link>
          </div>
          <CatalogueBrowser
            initialCategory={selectedCategory || "All"}
            initialQuery={requestedQuery}
            title={requestedQuery ? `Search results for “${requestedQuery}”` : `${selectedCategory} Products`}
            subtitle={requestedQuery ? "Matching available products from the studio catalogue." : `Explore all available ${selectedCategory.toLowerCase()} products and their options.`}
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
