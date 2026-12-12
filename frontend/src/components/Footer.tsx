"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Footer() {
  const pathname = usePathname();

  if (
    pathname.startsWith("/manufacturer") ||
    pathname.startsWith("/ambassador")
  ) {
    return null;
  }

  return (
    <footer className="bg-primary text-on-primary border-t-4 border-tertiary border-gold-frame py-12 mt-auto">
      <div className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
        <div className="md:col-span-1">
          <p className="font-headline text-2xl font-semibold text-on-primary">
            Mindful Photography
          </p>
          <p className="text-sm text-on-primary/80 mt-2 leading-relaxed">
            Heirloom photo frames, archival prints, and hand-bound albums crafted
            in Bengaluru.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <p className="font-label text-sm font-semibold text-tertiary">
            Partner Program
          </p>
          <p className="text-xs text-on-primary/80 leading-relaxed">
            Photographers and storytellers can partner with our Bengaluru studio
            to share heirloom keepsakes.
          </p>
          <Link
            href="/apply-ambassador"
            className="inline-flex items-center justify-center self-start px-5 py-2.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-xs font-semibold hover:opacity-95 transition-opacity shadow-sm"
          >
            Apply Ambassador
          </Link>
        </div>

        <div className="flex flex-col gap-2">
          <p className="font-label text-sm font-semibold text-tertiary mb-1">
            Customer Links
          </p>
          <Link
            href="/products"
            className="text-sm text-on-primary/85 hover:text-tertiary transition-colors"
          >
            Product Catalogue
          </Link>
          <Link
            href="/wishlist"
            className="text-sm text-on-primary/85 hover:text-tertiary transition-colors"
          >
            Wishlist / Favourites
          </Link>
          <Link
            href="/cart"
            className="text-sm text-on-primary/85 hover:text-tertiary transition-colors"
          >
            Shopping Cart
          </Link>
          <Link
            href="/profile?tab=orders"
            className="text-sm text-on-primary/85 hover:text-tertiary transition-colors"
          >
            Order Tracking
          </Link>
        </div>



        <div className="flex flex-col gap-2">
          <p className="font-label text-sm font-semibold text-tertiary mb-1">
            Studio Care
          </p>
          <span className="text-sm text-on-primary/85">
            care@mindfulphoto.in
          </span>
          <span className="text-sm text-on-primary/85">+91 80 4123 7890</span>
          <Link
            href="/support#reviews"
            className="text-sm text-on-primary/85 hover:text-tertiary transition-colors"
          >
            Customer Reviews
          </Link>
          <Link
            href="/support#support"
            className="text-sm text-tertiary underline hover:opacity-90"
          >
            Contact Support &amp; FAQ
          </Link>
        </div>



        <div className="flex flex-col gap-2">
          <p className="font-label text-sm font-semibold text-tertiary mb-1">
            Our Studio
          </p>
          <span className="text-sm text-on-primary/85">
            Thoughtfully crafted photo keepsakes, made to preserve your most
            meaningful moments.
          </span>
          <span className="text-sm text-on-primary/85">
            Customer services are available through the support section.
          </span>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 mt-8 pt-6 border-t border-on-primary/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-on-primary/70">
        <span>
          © 2026 Mindful Photography · Bengaluru Fine-Art Print Studio
        </span>
        <span>Archival Cotton Rag · Solid Indian Walnut · Raw Mulberry Silk</span>
      </div>
    </footer>
  );
}
