"use client";
import Image from "next/image";


import { catalogueThumbnailProps, catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { storefrontCombos } from "@/lib/catalogue-pricing";
import { useStore } from "@/context/StoreContext";

export function ComboCollectionSection() {
  const {customerDataStatus,loadCustomerResource}=useStore();
  const [,setRevision]=useState(0);
  useEffect(()=>{const update=()=>setRevision(v=>v+1);window.addEventListener("mp-portal-data-updated",update);return()=>window.removeEventListener("mp-portal-data-updated",update);},[]);
  const ready=customerDataStatus.inventory==="ready";
  const combos=ready?storefrontCombos():[];
  return (
    <section
      id="combo-collection"
      className="bg-surface-container-low border-b border-outline-variant py-14 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <h2 className="font-headline text-3xl md:text-4xl font-semibold text-primary">
              COMBO COLLECTION
            </h2>
          </div>
          <span className="font-label text-xs font-semibold text-secondary px-3 py-1 rounded-full bg-primary-container self-start sm:self-auto">
            {combos.length} Combo Collections
          </span>
        </div>

        {!ready&&<p role={customerDataStatus.inventory==="error"?"alert":"status"} className="text-sm text-on-surface-variant mb-3">{customerDataStatus.inventory==="error"?<>Unable to load collections. <button type="button" className="underline" onClick={()=>void loadCustomerResource("inventory").catch(()=>{})}>Retry</button></>:"Loading collections..."}</p>}
        {ready&&!combos.length&&<p className="text-sm text-on-surface-variant">No collections are currently available.</p>}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4">
          {combos.map((combo) => (
            <article
              key={combo.slug}
              className="group relative bg-surface-container-lowest rounded-2xl border border-outline-variant overflow-hidden flex flex-col shadow-sm hover:shadow-md hover:border-tertiary transition-all"
            >
              <div className="relative block aspect-[4/3] w-full overflow-hidden bg-[#FAF6EE] border-b border-outline-variant">
                <Link
                  href={`/combos/${combo.slug}`}
                  className="block h-full w-full"
                >
                  <Image unoptimized width={800} height={800}
                    {...catalogueThumbnailProps(catalogueImageSrc(combo.coverImg, "collection:" + combo.slug))}
                    alt={combo.name}
                    className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                  />
                </Link>
              </div>

              <div className="p-2 sm:p-3.5 flex-1 flex flex-col justify-between gap-2 sm:gap-3">
                <div>
                  <h3 className="font-headline text-sm sm:text-base lg:text-lg font-semibold text-primary leading-tight">
                    {combo.name}
                  </h3>
                  <p className="hidden sm:block min-w-0 line-clamp-2 whitespace-pre-line text-[0.875rem]! leading-tight! text-on-surface-variant mt-1" title={combo.tagline}>
                    {combo.tagline}
                  </p>
                </div>

                <Link
                  href={`/combos/${combo.slug}`}
                  className="mt-auto w-full inline-flex items-center justify-center gap-2 px-2 sm:px-3 py-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary transition-colors shadow-sm whitespace-nowrap"
                >
                  <span>View Product</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
