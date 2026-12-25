"use client";

import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import { refreshBackendInventory } from "@/lib/backend-v2";
import {useAmbassadorSession} from "@/hooks/useAmbassadorSession";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { getProductById, resolveProductPrice } from "@/data/catalogue";
import { isProductPaused, readProductStock, productVariantStockKey, type ProductStock } from "@/lib/portal-data";
import { AmbassadorShell } from "@/components/ambassador/AmbassadorShell";

export default function AmbassadorShowcaseProductPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen grid place-items-center text-[#6B7280]">
          Opening product details...
        </main>
      }
    >
      <AmbassadorShowcaseProductInner />
    </Suspense>
  );
}

function AmbassadorShowcaseProductInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const initialSizeParam = searchParams.get("size") || "";

  const {session,isError:sessionError,retry}=useAmbassadorSession();
  const ready=Boolean(session);
  const [selectedImage, setSelectedImage] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stockMap, setStockMap] = useState<ProductStock>({});
  const [availabilityState,setAvailabilityState]=useState<"loading"|"ready"|"error">("loading");

  const product = getProductById(params.id);

  const initialOptions = useMemo(() => {
    const map: Record<string, string> = {};
    if (!product) return map;
    product.optionGroups.forEach((grp) => {
      if (
        grp.label === "Size" &&
        initialSizeParam &&
        grp.choices.includes(initialSizeParam)
      ) {
        map[grp.label] = initialSizeParam;
      } else {
        map[grp.label] = grp.choices[0];
      }
    });
    return map;
  }, [product, initialSizeParam]);

  const [selectedOptions, setSelectedOptions] =
    useState<Record<string, string>>(initialOptions);

  useEffect(() => {
    if (!product) return;
    const targetImg = product.sizeOptions.find(
      (opt) => opt.label === (selectedOptions["Size"] || product.sizeOptions[0]?.label)
    )?.img;
    if (targetImg && product.gallery.includes(targetImg)) {
      const idx = product.gallery.indexOf(targetImg);
      const timer = window.setTimeout(() => setSelectedImage(idx), 0);
      return () => window.clearTimeout(timer);
    }
  }, [product, selectedOptions]);

  useEffect(() => {
    const refreshAvailability = () => {
      setPaused(isProductPaused(params.id));
      setStockMap(readProductStock());
    };
    if(!session)return;let active=true;
    const refresh=()=>{void refreshBackendInventory().then(()=>{if(active){refreshAvailability();setAvailabilityState("ready");}}).catch(()=>{if(active)setAvailabilityState("error");});};
    const timer=window.setTimeout(refresh,0);
    window.addEventListener("mp-portal-data-updated", refreshAvailability);
    window.addEventListener("storage", refreshAvailability);
    return () => {
      active=false;window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refreshAvailability);
      window.removeEventListener("storage", refreshAvailability);
    };
  }, [params.id,session]);



  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-[#6B7280]">
        {sessionError?<button type="button" onClick={retry}>Unable to verify session ? Retry</button>:"Opening product details..."}
      </main>
    );
  }

  if (!product) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Product Not Found"
        subtitle="Return to Our Product."
      >
        <div className="rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <Link
            href="/ambassador/showcase"
            className="inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to
            Our Product
          </Link>
        </div>
      </AmbassadorShell>
    );
  }

  if (paused) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Product Temporarily Unavailable"
        subtitle="This product is hidden from live ordering until Manufacturer availability resumes."
      >
        <div className="rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center">
          <p className="text-sm text-[#6B7280]">
            This product has been paused by the Manufacturer.
          </p>
          <Link
            href="/ambassador/showcase"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to
            Our Product
          </Link>
        </div>
      </AmbassadorShell>
    );
  }

  const gallery = product.gallery.length ? product.gallery : [product.img];
  const activeImage = gallery[selectedImage] || product.img;
  const selectedSize =
    selectedOptions["Size"] || product.sizeOptions[0]?.label || "";
  const activeSizeOption =
    product.sizeOptions.find((opt) => opt.label === selectedSize) ??
    product.sizeOptions[0];
  const priceInfo = resolveProductPrice(
    product,
    selectedSize,
    selectedOptions["Photo Capacity"]
  );
  const selectedStockKey = productVariantStockKey(product.id, selectedOptions);
  const selectedStockConfigured = Object.prototype.hasOwnProperty.call(stockMap, selectedStockKey);
  const selectedVariantPaused = isProductPaused(selectedStockKey);
  const selectedStock = stockMap[selectedStockKey] ?? 0;

  return (
    <AmbassadorShell
      session={session}
      activeNav="showcase"
      title={product.name}
      subtitle={`${product.category} · Catalogue Details & Pricing Reference`}
    >
      <div className="space-y-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-sm text-[#6B7280]"
        >
          <Link
            href="/ambassador/showcase"
            className="font-semibold hover:text-[#FF5C35]"
          >
            Our Product
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#111827]">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* LEFT: Large Product Image + Gallery + Size Buttons */}
          <section className="space-y-4 lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F8F9FA]">
              <Image unoptimized width={768} height={420} loading="eager" fetchPriority="high"
                src={catalogueImageSrc(activeImage, product.id, undefined, selectedStockKey)}
                alt={product.name}
                className="h-[320px] w-full object-contain sm:h-[420px]"
              />
            </div>

            {gallery.length > 1 && (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {gallery.map((image, index) => (
                  <button
                    key={image + index}
                    type="button"
                    onClick={() => setSelectedImage(index)}
                    aria-label={`Show product image ${index + 1}`}
                    aria-pressed={selectedImage === index}
                    className={`overflow-hidden rounded-xl border-2 bg-[#F8F9FA] cursor-pointer ${
                      selectedImage === index
                        ? "border-[#FF5C35] ring-2 ring-[#FFF4F0]"
                        : "border-[#E5E7EB] hover:border-[#FF5C35]/50"
                    }`}
                  >
                    <Image unoptimized width={160} height={80}
                      src={catalogueImageSrc(image, product.id, undefined, selectedStockKey)}
                      alt={`${product.name} view ${index + 1}`}
                      className="h-20 w-full object-contain"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
              <p className="font-label text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-3">
                {product.dimensionsLabel || "Available Size"}
              </p>
              <div className="flex flex-wrap gap-2">
                {product.sizeOptions.map((opt) => {
                  const isActive = selectedSize === opt.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() =>
                        setSelectedOptions((prev) => ({
                          ...prev,
                          Size: opt.label,
                        }))
                      }
                      aria-pressed={isActive}
                      className={`px-4 py-2 rounded-lg font-label text-sm font-semibold border transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#FF5C35] text-white border-[#FF5C35]"
                          : "bg-[#F8F9FA] text-[#111827] border-[#E5E7EB] hover:border-[#FF5C35] hover:bg-[#FFF4F0]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* RIGHT: Catalogue Details, Options & Pricing */}
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 lg:col-span-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#FDF2F8] px-3 py-1 text-xs font-semibold text-[#DB2777]">
                {product.category}
              </span>
              <span className="text-sm font-semibold text-[#6B7280]">
                {product.availability}
              </span>
            </div>

            <div>
              <h2 className="font-headline text-3xl font-semibold leading-tight text-[#111827]">
                {activeSizeOption?.variantName || product.name}
              </h2>
              <p className="mt-3 font-headline text-3xl font-bold text-[#111827] tabular-nums">
                {priceInfo.display}
              </p>
              <p className={`mt-2 text-sm font-semibold ${selectedVariantPaused || (selectedStockConfigured && selectedStock === 0) ? "text-[#FF5C35]" : "text-[#1E9E63]"}`}>
                {availabilityState!=="ready"?(availabilityState==="error"?"Availability unavailable; refresh to retry.":"Checking availability?"):selectedVariantPaused
                  ? "This variant is paused by the Manufacturer."
                  : !selectedStockConfigured
                    ? "Stock has not been configured by the Manufacturer yet."
                    : selectedStock > 0
                      ? `${selectedStock} units available for this variant`
                      : "This variant is currently out of stock"}
              </p>
            </div>

            <p className="text-base leading-relaxed text-[#6B7280]">
              {activeSizeOption?.description || product.description}
            </p>

            {activeSizeOption?.specs && activeSizeOption.specs.length > 0 && (
              <ul className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4 text-sm text-[#111827] sm:grid-cols-2">
                {activeSizeOption.specs.map((spec) => (
                  <li key={spec} className="flex items-center gap-2 font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF5C35] shrink-0" aria-hidden="true" />
                    <span>{spec}</span>
                  </li>
                ))}
              </ul>
            )}

            {product.includedItems && product.includedItems.length > 0 && (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
                <p className="font-label text-xs font-semibold uppercase tracking-wider text-[#4F46E5] mb-2">
                  Included Catalogue Options
                </p>
                <ul className="space-y-1.5 text-sm text-[#111827]">
                  {product.includedItems.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <span className="text-[#FF5C35] font-bold">•</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-3 border-t border-[#E5E7EB] pt-5">
              <h3 className="font-headline text-xl font-semibold text-[#111827]">
                Selectable Product Options
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {product.optionGroups.map((group) => (
                  <label key={group.label} className="block rounded-xl bg-[#F8F9FA] p-3.5 border border-[#E5E7EB]">
                    <span className="block text-xs font-semibold uppercase text-[#6B7280] mb-1.5">
                      {group.label}
                    </span>
                    <select
                      value={selectedOptions[group.label] || group.choices[0]}
                      onChange={(e) =>
                        setSelectedOptions((prev) => ({
                          ...prev,
                          [group.label]: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm font-semibold text-[#111827] outline-none focus:border-[#FF5C35] cursor-pointer"
                    >
                      {group.choices.map((choice) => (
                        <option key={choice} value={choice}>
                          {choice}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              {product.allowMonogram && (
                <div className="rounded-xl bg-[#F8F9FA] p-4 border border-[#E5E7EB]">
                  <p className="text-sm font-semibold text-[#111827]">
                    {product.monogramLabel || "Personalisation available"}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Custom embossing / album title details can be entered by
                    customers during checkout.
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#4F46E5]/20 bg-[#EEF2FF]/60 p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#4F46E5]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-[#111827]">
                    Ambassador Presentation View
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                    Use this catalogue view to walk clients through sizes,
                    capacities, and exact pricing before sharing your referral
                    link.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <div className="flex flex-wrap justify-between gap-3 border-t border-[#E5E7EB] pt-6">
          <Link
            href="/ambassador/showcase"
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-5 py-3 text-sm font-semibold text-[#111827] hover:bg-[#FFF4F0] hover:border-[#FF5C35]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Our Product
          </Link>
          <Link
            href="/ambassador/dashboard"
            className="rounded-full bg-[#FF5C35] px-5 py-3 text-sm font-semibold text-white hover:bg-[#e84e29]"
          >
            Back to Ambassador Dashboard
          </Link>
        </div>
      </div>
    </AmbassadorShell>
  );
}
