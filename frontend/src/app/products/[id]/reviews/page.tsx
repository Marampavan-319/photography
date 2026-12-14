"use client";

import React, { Suspense, use } from "react";
import Link from "next/link";
import { ArrowLeft, Star } from "lucide-react";
import { getProductById } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";

export default function ProductReviewsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex-1 grid place-items-center py-16 text-sm text-on-surface-variant">
          Loading customer reviews...
        </main>
      }
    >
      <ProductReviewsContent params={params} />
    </Suspense>
  );
}

function ProductReviewsContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const product = getProductById(id);
  const { reviews, hydrated } = useStore();

  if (!hydrated) {
    return (
      <main className="flex-1 grid place-items-center py-16 text-sm text-on-surface-variant">
        Loading customer reviews...
      </main>
    );
  }

  if (!product) {
    return (
      <main className="flex-1 max-w-4xl mx-auto px-4 py-16 text-center">
        <h1 className="font-headline text-3xl font-semibold text-primary">
          Product Not Found
        </h1>
        <Link href="/products" className="inline-flex items-center gap-2 mt-6 text-sm font-semibold text-primary hover:underline">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Return to Catalogue
        </Link>
      </main>
    );
  }

  const productReviews = reviews.filter((review) => review.productId === product.id);

  return (
    <main className="flex-1 max-w-5xl mx-auto w-full px-4 md:px-8 py-10">
      <Link
        href={`/products/${product.id}#product-reviews`}
        className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline mb-8"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to {product.name}
      </Link>

      <header className="mb-8">
        <p className="font-label text-xs font-semibold uppercase tracking-wider text-secondary">
          Customer Feedback
        </p>
        <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
          Reviews for {product.name}
        </h1>
        <p className="text-sm text-on-surface-variant mt-2">
          {productReviews.length} {productReviews.length === 1 ? "review" : "reviews"} from our customers.
        </p>
      </header>

      {productReviews.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 text-sm text-on-surface-variant">
          No customer reviews published yet for this product.
        </div>
      ) : (
        <div className="space-y-4">
          {productReviews.map((review) => (
            <article
              key={review.id}
              className="bg-surface-container-lowest rounded-xl border border-outline-variant p-5 md:p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <p className="font-label text-sm font-semibold text-primary">
                    {review.author}
                  </p>
                  {review.city && (
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      {review.city}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
                  <Star className="w-3.5 h-3.5 fill-tertiary text-tertiary" aria-hidden="true" />
                  {review.rating.toFixed(1)}
                </span>
              </div>
              <p className="text-sm text-on-surface leading-relaxed">
                “{review.comment}”
              </p>
              <p className="text-xs text-on-surface-variant mt-3">
                {review.date} · {review.verified ? "Verified Studio Order" : "Customer Review"}
              </p>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
