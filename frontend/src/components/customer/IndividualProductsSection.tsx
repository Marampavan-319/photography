"use client";
import Image from "next/image";


import { catalogueThumbnailProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CATEGORIES } from "@/data/catalogue";
import { storefrontProducts } from "@/lib/catalogue-pricing";
import { useStore } from "@/context/StoreContext";

export function IndividualProductsSection() {
  const {customerDataStatus,loadCustomerResource}=useStore();
  const catalogueReady=customerDataStatus.inventory==="ready";
  const products=catalogueReady?CATEGORIES.flatMap(cat=>storefrontProducts().filter(product=>product.category===cat.name)):[];
  const carouselRef = useRef<HTMLDivElement>(null);
  const [, setCatalogueVersion] = useState(0);
  useEffect(()=>{
    const refresh=()=>setCatalogueVersion(version=>version+1);
    window.addEventListener("mp-portal-data-updated",refresh);
    return()=>window.removeEventListener("mp-portal-data-updated",refresh);
  },[]);
  const [scrollThumb, setScrollThumb] = useState({
    width: 100,
    left: 0,
    visible: false,
  });

  const updateScrollThumb = useCallback(() => {
    const element = carouselRef.current;
    if (!element) return;

    const maxScroll = element.scrollWidth - element.clientWidth;
    if (maxScroll <= 1) {
      setScrollThumb({ width: 100, left: 0, visible: false });
      return;
    }

    const width = Math.min(100, (element.clientWidth / element.scrollWidth) * 100);
    const left = (element.scrollLeft / maxScroll) * (100 - width);
    setScrollThumb({ width, left, visible: true });
  }, []);

  useEffect(() => {
    const element = carouselRef.current;
    if (!element) return;

    updateScrollThumb();
    element.addEventListener("scroll", updateScrollThumb, { passive: true });
    const resizeObserver = new ResizeObserver(updateScrollThumb);
    resizeObserver.observe(element);
    // Observe cards too: their widths change at Tailwind breakpoints even when
    // the carousel viewport itself keeps the same dimensions.
    Array.from(element.children).forEach((child) => resizeObserver.observe(child));
    window.addEventListener("resize", updateScrollThumb);

    return () => {
      element.removeEventListener("scroll", updateScrollThumb);
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateScrollThumb);
    };
  }, [updateScrollThumb,products.length]);

  return (
    <section
      id="individual-products"
      className="bg-surface border-b border-outline-variant py-12 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="mb-6">
          <h2 className="font-headline text-3xl md:text-4xl font-semibold text-primary">
            Our Products
          </h2>
        </div>

        {!catalogueReady&&<p role={customerDataStatus.inventory==="error"?"alert":"status"} className="text-sm text-on-surface-variant mb-3">{customerDataStatus.inventory==="error"?<>Unable to load products. <button type="button" className="underline" onClick={()=>void loadCustomerResource("inventory").catch(()=>{})}>Retry</button></>:"Loading products..."}</p>}
        {catalogueReady&&!products.length&&<p className="text-sm text-on-surface-variant mb-3">No products are currently available.</p>}
        <div
          ref={carouselRef}
          className="flex gap-3 md:grid md:grid-cols-3 lg:grid-cols-5 lg:gap-3 md:gap-4 overflow-x-auto md:overflow-x-visible overflow-y-hidden md:overflow-y-visible pb-3 md:pb-0 snap-x snap-mandatory md:snap-none touch-pan-x md:touch-auto overscroll-x-contain md:overscroll-x-auto scroll-smooth md:scroll-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Browse individual products horizontally"
          tabIndex={0}
        >
          {products.map((product) => {
            const href = `/products/${encodeURIComponent(product.id)}`;

            return (
              <Link
                key={product.id}
                href={href}
                className="group min-w-0 flex-[0_0_calc((100%-0.75rem)/2)] md:w-auto md:flex-none snap-start md:snap-none bg-surface-container-lowest rounded-xl border border-outline-variant overflow-hidden flex flex-col shadow-sm hover:shadow-md hover:border-tertiary transition-all lg:rounded-lg"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#FAF6EE] border-b border-outline-variant shrink-0 lg:aspect-[5/4]">
                  <Image unoptimized width={800} height={800}
                    {...catalogueThumbnailProps(catalogueImageSrc(product.img,product.id))}
                    alt={product.name}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-3 md:p-4 flex-1 flex flex-col lg:p-2">
                  <h3 className="font-headline text-sm sm:text-base md:text-lg font-semibold text-primary group-hover:text-secondary transition-colors lg:text-sm lg:leading-tight">
                    {product.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-on-surface-variant mt-1 line-clamp-2 whitespace-pre-line lg:text-[11px] lg:leading-snug">
                    {product.description}
                  </p>
                  <span className="mt-3 inline-flex items-center text-xs sm:text-sm font-semibold text-secondary lg:mt-2 lg:text-[11px] lg:whitespace-nowrap">
                    View product <span className="ml-1" aria-hidden="true">→</span>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {scrollThumb.visible && (
          <div
            className="relative mx-auto mt-2 h-1 w-24 sm:w-32 overflow-hidden rounded-full bg-[#E9E1D2] md:hidden"
            role="progressbar"
            aria-label="Individual products scroll position"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={
              Math.round(
                (scrollThumb.left / (100 - scrollThumb.width)) * 100
              ) || 0
            }
          >
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[#6B234D] transition-[width,left] duration-100"
              style={{
                width: `${scrollThumb.width}%`,
                left: `${scrollThumb.left}%`,
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
