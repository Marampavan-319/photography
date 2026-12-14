"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Boxes,
  Check,
  CheckCircle2,
  MoreVertical,
  Package,
  PauseCircle,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { getComboBySlug } from "@/data/combos";
import {
  PAUSED_PRODUCTS_KEY,
  readProductStock,
  type ProductStock,
  comboOptionStockKey,
} from "@/lib/portal-data";
import { ManufacturerShell } from "@/components/ManufacturerShell";
import { ManufacturerInventoryModal } from "@/components/ManufacturerInventoryModal";

export default function ManufacturerComboDetailPage() {
  const params = useParams<{ slug: string }>();
  const combo = getComboBySlug(params.slug);

  const [selectedOptionId, setSelectedOptionId] = useState(
    combo?.options[0]?.id ?? ""
  );
  const [upgradeSelected, setUpgradeSelected] = useState(false);
  const [pausedIds, setPausedIds] = useState<string[]>([]);
  const [stockMap, setStockMap] = useState<ProductStock>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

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

  const selectedOption = useMemo(() => {
    if (!combo) return undefined;
    return (
      combo.options.find((opt) => opt.id === selectedOptionId) ??
      combo.options[0]
    );
  }, [combo, selectedOptionId]);

  if (!combo || !selectedOption) {
    return (
      <ManufacturerShell activeTab="products">
        <div className="rounded-2xl border border-[#E6E2DC] bg-white p-10 text-center">
          <h1 className="font-sans text-2xl font-semibold text-[#34312E]">
            Combo Collection Not Found
          </h1>
          <Link
            href="/manufacturer/products"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#8B8178] px-5 py-2.5 text-sm font-semibold text-on-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Product Catalogue</span>
          </Link>
        </div>
      </ManufacturerShell>
    );
  }

  const comboKey = comboOptionStockKey(combo.slug, selectedOption.id);
  const units = stockMap[comboKey] ?? 0;
  const isPaused = pausedIds.includes(comboKey);

  const displayOptionTitle =
    selectedOption.comboTitle &&
    selectedOption.comboTitle !== selectedOption.tierLabel
      ? `${selectedOption.tierLabel} — ${selectedOption.comboTitle}`
      : selectedOption.tierLabel;

  const totalPrice =
    selectedOption.price +
    (upgradeSelected && selectedOption.upgradeOption
      ? selectedOption.upgradeOption.extraPrice
      : 0);

  function togglePause() {
    if (!combo) return;
    const nextPaused = isPaused
      ? pausedIds.filter((id) => id !== comboKey)
      : [...pausedIds, comboKey];
    setPausedIds(nextPaused);
    try {
      window.localStorage.setItem(
        PAUSED_PRODUCTS_KEY,
        JSON.stringify(nextPaused)
      );
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      setStatusNote(
        `${displayOptionTitle} is now ${
          isPaused ? "active and available" : "paused (unavailable)"
        }.`
      );
    } catch {
      setStatusNote("Unable to update combo availability.");
    }
  }

  return (
    <ManufacturerShell
      activeTab="products"
      onStatusMessage={(msg) => setStatusNote(msg)}
    >
      {modalOpen && (
        <ManufacturerInventoryModal
          productId={comboKey}
          productName={`${combo.name} — ${displayOptionTitle}`}
          currentStock={units}
          onClose={() => setModalOpen(false)}
          onSuccess={(nextStock, message) => {
            setStockMap(nextStock);
            setStatusNote(message);
          }}
        />
      )}

      {statusNote && (
        <div className="p-3.5 rounded-xl bg-[#EFEBE6] border border-[#E6E2DC] text-xs font-semibold text-[#34312E] flex items-center justify-between">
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
          className="flex items-center gap-2 text-sm text-[#77736D]"
        >
          <Link
            href="/manufacturer/products"
            className="font-semibold hover:text-[#34312E]"
          >
            Product Catalogue
          </Link>
          <span>/</span>
          <span className="font-semibold text-[#34312E]">{combo.name}</span>
        </nav>

        <Link
          href="/manufacturer/products"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E2DC] bg-white px-4 py-2 text-xs font-semibold text-[#34312E] hover:bg-[#EFEBE6]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Products</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* LEFT: Combo Image + Option Selector & Upgrades */}
        <div className="space-y-5 lg:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-[#E6E2DC] bg-[#FAF6EE] shadow-sm">
            <img
              src={selectedOption.img}
              alt={`${combo.name} — ${displayOptionTitle}`}
              className="h-[320px] w-full object-contain sm:h-[400px]"
            />
            <div className="flex items-center justify-between gap-2 border-t border-[#E6E2DC] bg-[#F7F6F3] px-5 py-3">
              <span className="font-sans text-xs font-semibold text-[#34312E]">
                {displayOptionTitle}
              </span>
              <span className="font-sans text-[11px] font-semibold text-[#77736D]">
                Catalogue Reference
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-sm">
            <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#34312E] mb-3">
              Combo Options
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {combo.options.map((opt) => {
                const active = opt.id === selectedOption.id;
                const subLabel =
                  opt.comboTitle && opt.comboTitle !== opt.tierLabel
                    ? opt.comboTitle
                    : `${opt.includedItems.length} item${
                        opt.includedItems.length > 1 ? "s" : ""
                      }`;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedOptionId(opt.id);
                      setUpgradeSelected(false);
                    }}
                    className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer flex items-start justify-between gap-2 ${
                      active
                        ? "border-[#8B8178] bg-[#8B8178] text-on-primary shadow-sm"
                        : "border-[#E6E2DC] bg-[#F7F6F3] text-[#34312E] hover:border-[#E6E2DC]"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className={`block font-sans text-xs font-bold uppercase tracking-wider ${active ? "text-[#756B63]" : "text-[#77736D]"}`}>{opt.tierLabel}</span>
                      <span className={`mt-1 block text-[11px] font-semibold ${(stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0) > 0 && !pausedIds.includes(comboOptionStockKey(combo.slug, opt.id)) ? "text-emerald-700" : "text-error"}`}>{pausedIds.includes(comboOptionStockKey(combo.slug, opt.id)) ? "Paused" : (stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0) > 0 ? `${stockMap[comboOptionStockKey(combo.slug, opt.id)]} bundles` : "Out of stock"}</span>
                      <span className="block font-sans text-lg font-semibold mt-0.5 truncate">
                        {subLabel}
                      </span>
                    </div>
                    {active && (
                      <CheckCircle2
                        className="h-5 w-5 text-[#756B63] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOption.upgradeOption && (
              <div className="mt-4 pt-4 border-t border-[#E6E2DC]">
                <button
                  type="button"
                  onClick={() => setUpgradeSelected((prev) => !prev)}
                  className={`w-full rounded-xl border p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    upgradeSelected
                      ? "border-[#E6E2DC] bg-[#756B63]/10 text-[#34312E]"
                      : "border-[#E6E2DC] bg-[#F7F6F3] hover:border-[#E6E2DC]"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`w-5 h-5 rounded border inline-flex items-center justify-center shrink-0 mt-0.5 ${
                        upgradeSelected
                          ? "bg-[#8B8178] border-[#8B8178] text-on-primary"
                          : "border-[#E6E2DC] bg-white"
                      }`}
                    >
                      {upgradeSelected && (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="font-sans text-xs font-semibold text-[#34312E]">
                      {selectedOption.upgradeOption.label}
                    </span>
                  </div>
                  <span className="font-sans text-xs font-bold text-[#77736D] shrink-0">
                    +{formatINR(selectedOption.upgradeOption.extraPrice)}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Included Items, Pricing & Manufacturer Inventory Controls */}
        <div className="space-y-5 lg:col-span-6">
          <div className="rounded-2xl border border-[#E6E2DC] bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFEBE6] border border-[#E6E2DC] font-sans text-xs font-semibold text-[#34312E]">
                <Sparkles className="w-3.5 h-3.5 text-[#756B63]" aria-hidden="true" />
                {combo.name}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  isPaused
                    ? "bg-error-container text-error"
                    : "bg-[#EFEBE6] text-[#77736D]"
                }`}
              >
                {isPaused ? "Paused · Inactive" : "Active Combo"}
              </span>
            </div>

            <div>
              <h1 className="font-sans text-3xl font-semibold text-[#34312E]">
                {displayOptionTitle}
              </h1>
              <p className="text-sm text-[#77736D] mt-1">
                {combo.tagline}
              </p>
            </div>

            <div className="rounded-xl bg-[#EFEBE6]/55 border border-[#E6E2DC] p-4">
              {selectedOption.priceOnRequest ? (
                <p className="font-sans text-2xl font-semibold text-[#77736D]">
                  Price on Request
                </p>
              ) : (
                <div>
                  {selectedOption.priceSubtitle && (
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#77736D]">
                      {selectedOption.priceSubtitle}
                    </p>
                  )}
                  <p className="font-sans text-3xl font-bold text-[#34312E] tabular-nums mt-0.5">
                    {formatINR(totalPrice)}
                  </p>
                  {selectedOption.extraNote && (
                    <p className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-sans text-[11px] font-semibold">
                      {selectedOption.extraNote}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[#34312E] flex items-center gap-1.5 mb-3">
                <Package className="w-4 h-4 text-[#77736D]" aria-hidden="true" />
                Included Products, Quantities &amp; Sizes
              </h2>
              <ul className="divide-y divide-outline-variant rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] overflow-hidden">
                {selectedOption.includedItems.map((item, idx) => (
                  <li
                    key={`${selectedOption.id}-item-${idx}`}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2 py-0.5 rounded-md bg-[#EFEBE6] font-sans text-xs font-bold text-[#34312E] shrink-0">
                        {item.qty}
                      </span>
                      <span className="font-medium text-[#34312E]">
                        {item.name}
                      </span>
                    </div>
                    {item.size && (
                      <span className="font-sans text-xs font-semibold text-[#77736D] shrink-0">
                        {item.size}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Inventory & Pause Controls */}
            <div className="relative rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#34312E]">
                  <Boxes className="h-4 w-4" aria-hidden="true" /> Current
                  Variant Inventory
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      units === 0
                        ? "bg-error-container text-error"
                        : units <= 5
                        ? "bg-[#EFEBE6]-container text-on-tertiary-container"
                        : "bg-[#EFEBE6] text-[#34312E]"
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
                    aria-label={`Open inventory adjustment for ${displayOptionTitle}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#77736D] hover:bg-[#EFEBE6] hover:text-[#34312E] cursor-pointer"
                  >
                    <MoreVertical className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-3 top-12 z-20 min-w-44 rounded-xl border border-[#E6E2DC] bg-white p-1.5 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setModalOpen(true);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-[#34312E] hover:bg-[#EFEBE6] cursor-pointer"
                  >
                    <Boxes className="h-4 w-4" aria-hidden="true" /> Adjust
                    Stock
                  </button>
                </div>
              )}

              <p className="mt-2 font-sans text-3xl font-semibold text-[#34312E] tabular-nums">
                {units}{" "}
                <span className="text-sm font-normal text-[#77736D]">
                  bundles available
                </span>
              </p>
            </div>

            <div className="border-t border-[#E6E2DC] pt-4">
              <button
                type="button"
                onClick={togglePause}
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  isPaused
                    ? "bg-[#8B8178] text-on-primary hover:bg-[#756B63]"
                    : "border border-error/40 text-error hover:bg-error-container/40"
                }`}
              >
                {isPaused ? (
                  <>
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Activate Variant</span>
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Pause Variant</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </ManufacturerShell>
  );
}
