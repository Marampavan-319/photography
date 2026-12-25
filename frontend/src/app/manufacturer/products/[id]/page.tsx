"use client";
import {useManufacturerResource} from "@/hooks/useManufacturerResource";
import {ManufacturerLoadingState} from "@/components/manufacturer/ManufacturerLoadingState";
import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import { backendStockUpdate } from "@/lib/backend-v2";
import { backendPausedIds } from "@/lib/portal-data";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Boxes,
  CheckCircle2,
  MoreVertical,
  PauseCircle,
  PlayCircle,
} from "lucide-react";
import { getProductById, resolveProductPrice } from "@/data/catalogue";
import {
  readProductStock,
  productVariantStockKey,
  type ProductStock,
} from "@/lib/portal-data";
import { ManufacturerShell } from "@/components/manufacturer/ManufacturerShell";
import { ManufacturerInventoryModal } from "@/components/manufacturer/ManufacturerInventoryModal";

export default function ManufacturerProductDetailPage() {
  const resource=useManufacturerResource("inventory");
  const params = useParams<{ id: string }>();
  const product = getProductById(params.id);

  const [selectedImage, setSelectedImage] = useState(0);
  const [pausedIds, setPausedIds] = useState<string[]>([]);
  const [stockMap, setStockMap] = useState<ProductStock>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const initialOptions = useMemo(() => {
    const map: Record<string, string> = {};
    if (!product) return map;
    product.optionGroups.forEach((grp) => {
      map[grp.label] = grp.choices[0];
    });
    return map;
  }, [product]);

  const [selectedOptions, setSelectedOptions] =
    useState<Record<string, string>>(initialOptions);

  function refreshState() {
    setStockMap(readProductStock());
    try {
      setPausedIds(backendPausedIds());
    } catch {
      setPausedIds([]);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(refreshState, 0);
    window.addEventListener("mp-portal-data-updated", refreshState);
    window.addEventListener("storage", refreshState);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mp-portal-data-updated", refreshState);
      window.removeEventListener("storage", refreshState);
    };
  }, []);

  if(resource.state!=="ready")return <ManufacturerShell activeTab="products"><ManufacturerLoadingState {...resource}/></ManufacturerShell>;
  if (!product) {
    return (
      <ManufacturerShell activeTab="products">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-10 text-center">
          <h1 className="font-sans text-2xl font-semibold text-[#111827]">
            Product Not Found
          </h1>
          <Link
            href="/manufacturer/products"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#FF5C35] px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:opacity-90"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Product Catalogue</span>
          </Link>
        </div>
      </ManufacturerShell>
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
  const selectedVariantKey = productVariantStockKey(product.id, selectedOptions);
  const selectedVariantLabel = Object.entries(selectedOptions).map(([label, value]) => `${label}: ${value}`).join(" · ");
  const units = stockMap[selectedVariantKey] ?? 0;
  const isPaused = pausedIds.includes(product.id) || pausedIds.includes(selectedVariantKey);

  async function togglePause(){if(!product)return;try{await backendStockUpdate(product.id,null,"",isPaused);setPausedIds(backendPausedIds());setStatusNote(product.name+(isPaused?" is active.":" is paused."));}catch(e){setStatusNote((e as Error).message);}}

  return (
    <ManufacturerShell
      activeTab="products"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      {modalOpen && (
        <ManufacturerInventoryModal
          productId={selectedVariantKey}
          productName={`${product.name} · ${selectedVariantLabel}`}
          currentStock={units}
          onClose={() => setModalOpen(false)}
          onSuccess={(nextStock, message) => {
            setStockMap(nextStock);
            setStatusNote(message);
          }}
        />
      )}

      {statusNote && (
        <div className="flex items-center justify-between rounded-xl border border-[#1E9E63]/30 bg-[#E6F7EE] p-3.5 text-xs font-semibold text-[#1E9E63]">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            {statusNote}
          </span>
          <button
            type="button"
            onClick={() => setStatusNote(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-sm text-[#6B7280]"
        >
          <Link
            href="/manufacturer/products"
            className="font-semibold hover:text-[#111827]"
          >
            Product Catalogue
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#111827]">{product.name}</span>
        </nav>

        <Link
          href="/manufacturer/products"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#111827] hover:bg-[#F8F9FA]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Products</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* LEFT: Large Product Image + Gallery + Size Options Below */}
        <section className="space-y-4 lg:col-span-6">
          <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F8F9FA]">
            <Image unoptimized width={768} height={420} loading="eager" fetchPriority="high"
              src={catalogueImageSrc(activeImage, product.id, undefined, selectedVariantKey)}
              alt={product.name}
              className="h-[320px] w-full object-contain sm:h-[420px]"
            />
          </div>

          {gallery.length > 1 && (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {gallery.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`overflow-hidden rounded-xl border-2 bg-[#F8F9FA] cursor-pointer ${
                    selectedImage === idx
                      ? "border-[#FF5C35] bg-[#FFF4F0]"
                      : "border-[#E5E7EB] hover:border-[#6B7280]/40"
                  }`}
                >
                  <Image unoptimized width={160} height={80}
                    src={catalogueImageSrc(imgUrl, product.id, undefined, selectedVariantKey)}
                    alt={`${product.name} view ${idx + 1}`}
                    className="h-20 w-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-3">
              {product.dimensionsLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              {product.sizeOptions.map((opt) => {
                const active = selectedSize === opt.label;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setSelectedOptions((prev) => ({
                        ...prev,
                        Size: opt.label,
                      }));
                      if (opt.img) {
                        const idx = gallery.indexOf(opt.img);
                        if (idx >= 0) setSelectedImage(idx);
                      }
                    }}
                    className={`rounded-lg border px-4 py-2 font-sans text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-[#FF5C35] bg-[#FF5C35] text-[#FFFFFF]"
                        : "border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* RIGHT: Product Details, Options, Price & Manufacturer Inventory Controls */}
        <section className="space-y-5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 sm:p-8 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-1 text-xs font-semibold text-[#111827]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#DB2777]" aria-hidden="true" />
              {product.category}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isPaused
                  ? "bg-red-50 text-red-600"
                  : "bg-[#E6F7EE] text-[#1E9E63]"
              }`}
            >
              {isPaused ? "Paused · Inactive" : product.availability}
            </span>
          </div>

          <div>
            <h1 className="font-sans text-3xl font-semibold text-[#111827]">
              {activeSizeOption?.variantName || product.name}
            </h1>
            <p className="mt-2 font-sans text-3xl font-bold text-[#111827] tabular-nums">
              {priceInfo.display}
            </p>
          </div>

          <p className="text-sm leading-relaxed text-[#6B7280]">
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
              <p className="mb-2 font-sans text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Catalogue Included Options
              </p>
              <ul className="space-y-1.5 text-sm text-[#111827]">
                {product.includedItems.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="font-bold text-[#FF5C35]">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {product.optionGroups.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {product.optionGroups.map((group) => (
                <label
                  key={group.label}
                  className="block rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5"
                >
                  <span className="mb-1.5 block text-xs font-semibold uppercase text-[#6B7280]">
                    {group.label}
                  </span>
                  <select
                    value={selectedOptions[group.label] || group.choices[0]}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setSelectedOptions((prev) => ({
                        ...prev,
                        [group.label]: nextVal,
                      }));
                      if (group.label === "Size") {
                        const nextOpt = product.sizeOptions.find(
                          (opt) => opt.label === nextVal
                        );
                        if (nextOpt?.img) {
                          const idx = gallery.indexOf(nextOpt.img);
                          if (idx >= 0) setSelectedImage(idx);
                        }
                      }
                    }}
                    className="w-full rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm font-semibold text-[#111827] outline-none focus:border-[#FF5C35] cursor-pointer"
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
          )}

          {/* Inventory & Product Pause Controls */}
          <div className="relative rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827]">
                <Boxes className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" /> Current
                Inventory
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    units === 0
                      ? "bg-red-50 text-red-600"
                      : units <= 5
                      ? "bg-[#FFF4F0] text-[#FF5C35]"
                      : "bg-[#E6F7EE] text-[#1E9E63]"
                  }`}
                >
                  {units === 0
                    ? "Out of stock"
                    : units <= 5
                    ? "Low stock"
                    : "In stock"}
                </span>
                <button
                  type="button"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Open inventory adjustment menu"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#FFFFFF] hover:text-[#111827] cursor-pointer"
                >
                  <MoreVertical className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-3 top-12 z-20 min-w-44 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setModalOpen(true);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#111827] hover:bg-[#FFF4F0] cursor-pointer"
                >
                  <Boxes className="h-4 w-4 text-[#FF5C35]" aria-hidden="true" /> Adjust Stock
                </button>
              </div>
            )}

            <p className="mt-2 font-sans text-3xl font-semibold text-[#111827] tabular-nums">
              {units}{" "}
              <span className="text-sm font-normal text-[#6B7280]">
                units available
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={togglePause}
              className={`inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                isPaused
                  ? "bg-[#FF5C35] text-[#FFFFFF] hover:opacity-90"
                  : "border border-[#E5E7EB] bg-[#FFFFFF] text-[#6B7280] hover:border-red-300 hover:text-red-600"
              }`}
            >
              {isPaused ? (
                <>
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Activate Product</span>
                </>
              ) : (
                <>
                  <PauseCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Pause Product</span>
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </ManufacturerShell>
  );
}
