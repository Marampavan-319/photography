"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  PAUSED_PRODUCTS_KEY,
  readProductStock,
  type ProductStock,
} from "@/lib/portal-data";
import { ManufacturerShell } from "@/components/ManufacturerShell";
import { ManufacturerInventoryModal } from "@/components/ManufacturerInventoryModal";

export default function ManufacturerProductDetailPage() {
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
      const stored = window.localStorage.getItem(PAUSED_PRODUCTS_KEY);
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      setPausedIds(
        Array.isArray(parsed)
          ? parsed.filter((id): id is string => typeof id === "string")
          : []
      );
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

  if (!product) {
    return (
      <ManufacturerShell activeTab="products">
        <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-10 text-center">
          <h1 className="font-headline text-2xl font-semibold text-primary">
            Product Not Found
          </h1>
          <Link
            href="/manufacturer/products"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary"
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
  const priceInfo = resolveProductPrice(
    product,
    selectedSize,
    selectedOptions["Photo Capacity"]
  );
  const units = stockMap[product.id] ?? 0;
  const isPaused = pausedIds.includes(product.id);

  function togglePause() {
    if (!product) return;
    const nextPaused = isPaused
      ? pausedIds.filter((id) => id !== product.id)
      : [...pausedIds, product.id];
    setPausedIds(nextPaused);
    try {
      window.localStorage.setItem(
        PAUSED_PRODUCTS_KEY,
        JSON.stringify(nextPaused)
      );
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      setStatusNote(
        `${product.name} is now ${
          isPaused ? "active and available" : "paused (unavailable)"
        }.`
      );
    } catch {
      setStatusNote("Unable to update product availability.");
    }
  }

  return (
    <ManufacturerShell
      activeTab="products"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      {modalOpen && (
        <ManufacturerInventoryModal
          productId={product.id}
          productName={product.name}
          currentStock={units}
          onClose={() => setModalOpen(false)}
          onSuccess={(nextStock, message) => {
            setStockMap(nextStock);
            setStatusNote(message);
          }}
        />
      )}

      {statusNote && (
        <div className="p-3.5 rounded-xl bg-primary-container border border-tertiary text-xs font-semibold text-primary flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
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
          className="flex items-center gap-2 text-sm text-on-surface-variant"
        >
          <Link
            href="/manufacturer/products"
            className="font-semibold hover:text-primary"
          >
            Product Catalogue
          </Link>
          <span>/</span>
          <span className="font-semibold text-primary">{product.name}</span>
        </nav>

        <Link
          href="/manufacturer/products"
          className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs font-semibold text-primary hover:bg-primary-container"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Products</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* LEFT: Large Product Image + Gallery + Size Options Below */}
        <section className="space-y-4 lg:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-outline-variant bg-[#FAF6EE] shadow-sm">
            <img
              src={activeImage}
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
                  className={`overflow-hidden rounded-xl border-2 bg-[#FAF6EE] cursor-pointer ${
                    selectedImage === idx
                      ? "border-primary ring-2 ring-tertiary/60"
                      : "border-outline-variant hover:border-tertiary"
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt={`${product.name} view ${idx + 1}`}
                    className="h-20 w-full object-contain"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
            <p className="font-label text-xs font-semibold uppercase tracking-wider text-secondary mb-3">
              {product.dimensionsLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              {product.sizeOptions.map((opt) => {
                const active = selectedSize === opt.label;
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
                    className={`px-4 py-2 rounded-lg font-label text-sm font-semibold border transition-colors cursor-pointer ${
                      active
                        ? "bg-primary text-on-primary border-primary shadow-sm"
                        : "bg-surface text-primary border-outline-variant hover:border-tertiary"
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
        <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:p-8 lg:col-span-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-primary-container px-3 py-1 text-xs font-semibold text-primary">
              {product.category}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isPaused
                  ? "bg-error-container text-error"
                  : "bg-surface-container text-on-surface-variant"
              }`}
            >
              {isPaused ? "Paused · Inactive" : product.availability}
            </span>
          </div>

          <div>
            <h1 className="font-headline text-3xl font-semibold text-primary">
              {product.name}
            </h1>
            <p className="mt-2 font-headline text-3xl font-bold text-primary tabular-nums">
              {priceInfo.display}
            </p>
          </div>

          <p className="text-sm leading-relaxed text-on-surface-variant">
            {product.description}
          </p>

          {product.includedItems && product.includedItems.length > 0 && (
            <div className="rounded-xl border border-outline-variant bg-surface p-4">
              <p className="font-label text-xs font-semibold uppercase tracking-wider text-secondary mb-2">
                Catalogue Included Options
              </p>
              <ul className="space-y-1.5 text-sm text-primary">
                {product.includedItems.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="text-tertiary font-bold">•</span>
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
                  className="block rounded-xl border border-outline-variant bg-surface p-3.5"
                >
                  <span className="block text-xs font-semibold uppercase text-on-surface-variant mb-1.5">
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
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm font-semibold text-primary cursor-pointer"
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
          <div className="relative rounded-xl border border-outline-variant bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
                <Boxes className="h-4 w-4" aria-hidden="true" /> Current
                Inventory
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    units === 0
                      ? "bg-error-container text-error"
                      : units <= 5
                      ? "bg-tertiary-container text-on-tertiary-container"
                      : "bg-primary-container text-primary"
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
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-primary cursor-pointer"
                >
                  <MoreVertical className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-3 top-12 z-20 min-w-44 rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setModalOpen(true);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-primary hover:bg-primary-container cursor-pointer"
                >
                  <Boxes className="h-4 w-4" aria-hidden="true" /> Adjust Stock
                </button>
              </div>
            )}

            <p className="mt-2 font-headline text-3xl font-semibold text-primary tabular-nums">
              {units}{" "}
              <span className="text-sm font-normal text-on-surface-variant">
                units available
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4">
            <button
              type="button"
              onClick={togglePause}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                isPaused
                  ? "bg-primary text-on-primary hover:bg-secondary"
                  : "border border-error/40 text-error hover:bg-error-container/40"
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
