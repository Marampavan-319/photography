"use client";
import Image from "next/image";


import { catalogueHeroProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect } from "react";
import { useStore } from "@/context/StoreContext";
import { ArrowRight } from "lucide-react";
import { IndividualProductsSection } from "@/components/customer/IndividualProductsSection";
import { ComboCollectionSection } from "@/components/customer/ComboCollectionSection";
import { CompanyAchievementsSection } from "@/components/customer/CompanyAchievementsSection";

export default function StorefrontHomePage() {
  const { sessionReady,isLoggedIn } = useStore();
  useEffect(()=>{ if(!sessionReady||!isLoggedIn||!performance.getEntriesByName("mp-customer-auth-complete","mark").length||!performance.getEntriesByName("mp-customer-sign-in-click","mark").length)return;
    let second=0; const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>{performance.mark("mp-customer-home-ready"); performance.measure("mp-customer-login-to-home","mp-customer-sign-in-click","mp-customer-home-ready"); performance.clearMarks("mp-customer-auth-complete"); performance.clearMarks("mp-customer-sign-in-click");});}); return()=>{cancelAnimationFrame(first);if(second)cancelAnimationFrame(second);};
  },[sessionReady,isLoggedIn]);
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

        <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-5 flex flex-col gap-6">
            <h1 className="max-w-[15ch] font-headline text-3xl sm:text-4xl md:text-[2.65rem] font-semibold text-on-primary leading-[1.12] tracking-tight text-balance">
              Every picture has a story . Lets make it last forever.
            </h1>
            <div className="flex w-full flex-row flex-nowrap items-center gap-3">
              <a
                href="#individual-products"
                className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-gold-shimmer px-2 py-3.5 text-[13px] font-label font-semibold text-on-tertiary shadow-md transition-opacity hover:opacity-95 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <span className="whitespace-nowrap">Individual Products</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <a
                href="#combo-collection"
                className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-tertiary bg-secondary px-2 py-3.5 text-[13px] font-label font-semibold text-on-secondary transition-opacity hover:opacity-95 sm:gap-2 sm:px-5 sm:text-sm"
              >
                <span className="whitespace-nowrap">Combo Collection</span>
              </a>
            </div>
          </div>

          <div className="hidden sm:block lg:col-span-7">
            <div className="rounded-2xl overflow-hidden border-4 border-tertiary border-gold-frame shadow-xl bg-primary">
              <Image unoptimized width={1400} height={600} loading="eager"
                {...catalogueHeroProps(catalogueImageSrc("/images/portal_customer.jpg", "site:banners"))}
                alt="Customer browsing Mindful Photography keepsake albums, walnut frames, and photo calendars"
                className="w-full h-72 sm:h-80 md:h-[420px] lg:h-[315px] object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Compact Company Highlights */}
      <CompanyAchievementsSection />

      {/* 3. Individual Products (6 Catalogue Categories) */}
      <IndividualProductsSection />

      {/* 4. Combo Collection (All Catalogue Combos, No Prices on Home Page) */}
      <ComboCollectionSection />

    </main>
  );
}
