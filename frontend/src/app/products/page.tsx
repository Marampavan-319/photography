import React from "react";
import { IndividualProductsSection } from "@/components/IndividualProductsSection";
import { ComboCollectionSection } from "@/components/ComboCollectionSection";

function ProductsContent() {
  return (
    <main className="flex-1 bg-surface">
      <section className="bg-primary text-on-primary border-b-4 border-tertiary border-gold-frame py-10">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <p className="font-label text-xs font-semibold text-tertiary uppercase tracking-wider">
            Mindful Photography Studio Collection
          </p>
          <h1 className="font-headline text-3xl md:text-4xl font-semibold text-on-primary mt-1">
            Photography Collections &amp; Combos
          </h1>
          <p className="text-sm md:text-base text-on-primary/85 mt-2 max-w-2xl">
            Explore our photography categories and curated combo packages.
          </p>
        </div>
      </section>

      <IndividualProductsSection />
      <ComboCollectionSection />
    </main>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 text-sm text-on-surface-variant">
          Loading studio catalogue...
        </div>
      }
    >
      <ProductsContent />
    </Suspense>
  );
}
