import React from "react";
import Link from "next/link";
import { CATEGORIES, PRODUCTS } from "@/data/catalogue";

export function IndividualProductsSection() {
  return (
    <section
      id="individual-products"
      className="bg-surface border-b border-outline-variant py-12 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="mb-6">
          <h2 className="font-headline text-3xl md:text-4xl font-semibold text-primary">
            Individual Products
          </h2>
        </div>

        {/* Single Horizontal Row Across All Viewports (Horizontally Scrollable on Narrow Screens) */}
        <div className="grid grid-flow-col auto-cols-[minmax(190px,1fr)] lg:grid-cols-6 gap-4 overflow-x-auto pb-2">
          {CATEGORIES.map((cat) => {
            const product = PRODUCTS.find((p) => p.category === cat.name);
            const href = product
              ? `/products/${product.id}`
              : `/products?category=${encodeURIComponent(cat.name)}`;

            return (
              <Link
                key={cat.name}
                href={href}
                className="group bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden flex flex-col shadow-sm hover:shadow-md hover:border-tertiary transition-all h-full"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#FAF6EE] border-b border-outline-variant shrink-0">
                  <img
                    src={cat.img}
                    alt={cat.name}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3.5 flex-1 flex flex-col">
                  <h3 className="font-headline text-base md:text-lg font-semibold text-primary group-hover:text-secondary transition-colors">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
                    {cat.subtitle}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
