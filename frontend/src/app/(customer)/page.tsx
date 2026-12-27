"use client";




import React, { useEffect } from "react";
import { useStore } from "@/context/StoreContext";

import { IndividualProductsSection } from "@/components/customer/IndividualProductsSection";
import { ComboCollectionSection } from "@/components/customer/ComboCollectionSection";
import { StitchHero, StitchHighlights } from "@/components/customer/StitchHomeHero";

export default function StorefrontHomePage() {
  const { sessionReady,isLoggedIn } = useStore();
  useEffect(()=>{ if(!sessionReady||!isLoggedIn||!performance.getEntriesByName("mp-customer-auth-complete","mark").length||!performance.getEntriesByName("mp-customer-sign-in-click","mark").length)return;
    let second=0; const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>{performance.mark("mp-customer-home-ready"); performance.measure("mp-customer-login-to-home","mp-customer-sign-in-click","mp-customer-home-ready"); performance.clearMarks("mp-customer-auth-complete"); performance.clearMarks("mp-customer-sign-in-click");});}); return()=>{cancelAnimationFrame(first);if(second)cancelAnimationFrame(second);};
  },[sessionReady,isLoggedIn]);
  return (
    <main className="flex-1">
      {/* 1. Header & Hero Section */}
      <StitchHero />

      {/* 2. Compact Company Highlights */}
      <StitchHighlights />

      {/* 3. Individual Products (6 Catalogue Categories) */}
      <IndividualProductsSection />

      {/* 4. Combo Collection (All Catalogue Combos, No Prices on Home Page) */}
      <ComboCollectionSection />

    </main>
  );
}
