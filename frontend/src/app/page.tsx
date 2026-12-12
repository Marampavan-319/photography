"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Award, BookOpen, Frame } from "lucide-react";
import { IndividualProductsSection } from "@/components/IndividualProductsSection";
import { ComboCollectionSection } from "@/components/ComboCollectionSection";
import { useStore } from "@/context/StoreContext";

export default function StorefrontHomePage() {
  const { hydrated, isLoggedIn } = useStore();
  const showPreLoginSections = !(hydrated && isLoggedIn);

  return (
    <main className="flex-1">
      {/* 1. Header & Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary via-secondary to-primary text-on-primary border-b-4 border-tertiary border-gold-frame">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute bottom-0 left-0 w-full h-44 md:h-56 opacity-90"
        >
          <defs>
            <linearGradient id="silkCust" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#70234F" stopOpacity="0.75" />
              <stop offset="50%" stopColor="#D78AA9" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#541638" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <path
            fill="url(#silkCust)"
            d="M0,192 C280,290 540,90 880,180 C1140,248 1320,120 1440,80 L1440,320 L0,320 Z"
          />
          <path
            fill="none"
            stroke="#D9A45B"
            strokeWidth="2"
            strokeOpacity="0.8"
            d="M0,205 C300,295 560,100 900,188 C1150,252 1330,130 1440,92"
          />
        </svg>

        <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-5 flex flex-col gap-5">
            <span className="self-start px-3.5 py-1 rounded-full bg-primary/80 border border-tertiary font-label text-xs font-semibold text-on-primary">
              Bengaluru Fine-Art Print Studio
            </span>
            <h1 className="font-headline text-4xl md:text-5xl font-semibold text-on-primary leading-tight tracking-tight text-balance">
              Heirloom Frames &amp; Archival Albums for Your Story.
            </h1>
            <p className="text-base text-on-primary/90 leading-relaxed max-w-prose">
              From raw mulberry silk wedding albums to 310gsm cotton rag prints
              and solid walnut frames—Mindful Photography crafts keepsakes meant
              to be held for generations.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#individual-products"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-md hover:opacity-95 transition-opacity"
              >
                <span>Individual Products</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <a
                href="#combo-collection"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-secondary text-on-secondary border border-tertiary font-label text-sm font-semibold hover:opacity-95 transition-opacity"
              >
                <span>Combo Collection</span>
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl overflow-hidden border-4 border-tertiary border-gold-frame shadow-xl bg-primary">
              <img
                src="/images/portal_customer.jpg"
                alt="Customer browsing Mindful Photography keepsake albums, walnut frames, and photo calendars"
                className="w-full h-72 sm:h-80 md:h-[420px] object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Individual Products (6 Catalogue Categories) */}
      <IndividualProductsSection />

      {/* 3. Combo Collection (All Catalogue Combos, No Prices on Home Page) */}
      <ComboCollectionSection />

      {showPreLoginSections && (
        <>
          {/* Brand Introduction Strip */}
          <section className="bg-surface border-b border-outline-variant py-10">
            <div className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-5 flex items-start gap-4 shadow-sm">
                <span className="w-10 h-10 rounded-full bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-headline text-lg font-semibold text-primary">
                    Hand-Bound Mulberry Silk &amp; Linen
                  </h2>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Seamless 180-degree layflat spreads crafted with acid-free
                    archival core sheets.
                  </p>
                </div>
              </div>

              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-5 flex items-start gap-4 shadow-sm">
                <span className="w-10 h-10 rounded-full bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
                  <Frame className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-headline text-lg font-semibold text-primary">
                    Solid Walnut &amp; Brushed Brass
                  </h2>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Hand-finished Indian walnut joinery paired with anti-glare
                    museum glass.
                  </p>
                </div>
              </div>

              <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-5 flex items-start gap-4 shadow-sm">
                <span className="w-10 h-10 rounded-full bg-primary-container text-primary inline-flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-headline text-lg font-semibold text-primary">
                    3-Point Studio Quality Check
                  </h2>
                  <p className="text-sm text-on-surface-variant mt-1">
                    Every print and keepsake is inspected in Bengaluru before
                    insured dispatch.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Customer Testimonials */}
          <section className="bg-surface border-b border-outline-variant py-12">
            <div className="max-w-7xl mx-auto px-4 md:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
                <div>
                  <h2 className="font-headline text-3xl md:text-4xl font-semibold text-secondary">
                    Customer Testimonials
                  </h2>
                  <p className="text-sm md:text-base text-on-surface-variant mt-1">
                    Reflections from couples and families across India.
                  </p>
                </div>
                <Link
                  href="/support#reviews"
                  className="font-label text-sm font-semibold text-primary hover:text-secondary underline"
                >
                  Read &amp; Submit Reviews →
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <blockquote className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 flex flex-col justify-between gap-4 shadow-sm">
                  <p className="text-sm md:text-base text-on-surface leading-relaxed">
                    “Our wedding album arrived wrapped in linen with the most
                    delicate gold embossing. Every page feels like a gallery piece.”
                  </p>
                  <footer className="font-label text-xs font-semibold text-primary">
                    Meera &amp; Karthik Nair · Bengaluru
                  </footer>
                </blockquote>
                <blockquote className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 flex flex-col justify-between gap-4 shadow-sm">
                  <p className="text-sm md:text-base text-on-surface leading-relaxed">
                    “Being able to track my layflat photo album from quality
                    inspection right through to dispatch gave me complete peace of
                    mind.”
                  </p>
                  <footer className="font-label text-xs font-semibold text-primary">
                    Rohan Deshmukh · Pune
                  </footer>
                </blockquote>
                <blockquote className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 flex flex-col justify-between gap-4 shadow-sm">
                  <p className="text-sm md:text-base text-on-surface leading-relaxed">
                    “The walnut frames and cotton matte prints transformed our
                    living room wall. The warmth and color accuracy are unmatched.”
                  </p>
                  <footer className="font-label text-xs font-semibold text-primary">
                    Priya Kulkarni · Mumbai
                  </footer>
                </blockquote>
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
