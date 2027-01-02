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
  readProductStock,
  type ProductStock,
  comboOptionStockKey,
} from "@/lib/portal-data";
import { ManufacturerShell } from "@/components/manufacturer/ManufacturerShell";
import { ManufacturerInventoryModal } from "@/components/manufacturer/ManufacturerInventoryModal";

export default function ManufacturerComboDetailPage() {
  const resource=useManufacturerResource("inventory");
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

  const selectedOption = useMemo(() => {
    if (!combo) return undefined;
    return (
      combo.options.find((opt) => opt.id === selectedOptionId) ??
      combo.options[0]
    );
  }, [combo, selectedOptionId]);

  if(resource.state!=="ready")return <ManufacturerShell activeTab="products"><ManufacturerLoadingState {...resource}/></ManufacturerShell>;
  if (!combo || !selectedOption) {
    return (
      <ManufacturerShell activeTab="products">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-10 text-center">
          <h1 className="font-sans text-2xl font-semibold text-[#111827]">
            Combo Collection Not Found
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

  const comboKey = comboOptionStockKey(combo.slug, selectedOption.id, Boolean(upgradeSelected && selectedOption.upgradeOption));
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

  async function togglePause(){if(!combo)return;try{await backendStockUpdate(comboKey,null,"",isPaused);setPausedIds(backendPausedIds());setStatusNote(displayOptionTitle+(isPaused?" is active.":" is paused."));}catch(e){setStatusNote((e as Error).message);}}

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
          <span className="font-semibold text-[#111827]">{combo.name}</span>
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
        {/* LEFT: Combo Image + Option Selector & Upgrades */}
        <div className="space-y-5 lg:col-span-6">
          <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F8F9FA]">
            <Image unoptimized width={768} height={400} loading="eager" fetchPriority="high"
              src={catalogueImageSrc(selectedOption.img, selectedOption.id, undefined, comboKey)}
              alt={`${combo.name} — ${displayOptionTitle}`}
              className="h-[320px] w-full object-contain sm:h-[400px]"
            />
            <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#FFFFFF] px-5 py-3">
              <span className="font-sans text-xs font-semibold text-[#111827]">
                {displayOptionTitle}
              </span>
              <span className="font-sans text-[11px] font-semibold text-[#6B7280]">
                Catalogue Reference
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
            <p className="mb-3 font-sans text-xs font-semibold uppercase tracking-wider text-[#111827]">
              Combo Options
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {combo.options.map((opt) => {
                const active = opt.id === selectedOption.id;
                const subLabel =
                  opt.comboTitle && opt.comboTitle !== opt.tierLabel
                    ? opt.comboTitle
                    : `${opt.includedItems.length} item${
                        opt.includedItems.length > 1 ? "s" : ""
                      }`;
                const optStock =
                  stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0;
                const optPaused = pausedIds.includes(
                  comboOptionStockKey(combo.slug, opt.id)
                );

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedOptionId(opt.id);
                      setUpgradeSelected(false);
                    }}
                    className={`flex items-start justify-between gap-2 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? "border-[#FF5C35] bg-[#FFF4F0] text-[#111827]"
                        : "border-[#E5E7EB] bg-[#FFFFFF] text-[#111827] hover:bg-[#F8F9FA]"
                    }`}
                  >
                    <div className="min-w-0">
                      <span
                        className={`block font-sans text-xs font-bold uppercase tracking-wider ${
                          active ? "text-[#FF5C35]" : "text-[#6B7280]"
                        }`}
                      >
                        {opt.tierLabel}
                      </span>
                      <span
                        className={`mt-1 block text-[11px] font-semibold ${
                          optStock > 0 && !optPaused
                            ? "text-[#1E9E63]"
                            : "text-red-600"
                        }`}
                      >
                        {optPaused
                          ? "Paused"
                          : optStock > 0
                          ? `${optStock} bundles`
                          : "Out of stock"}
                      </span>
                      <span className="mt-0.5 block truncate font-sans text-lg font-semibold text-[#111827]">
                        {subLabel}
                      </span>
                    </div>
                    {active && (
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-[#FF5C35]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedOption.upgradeOption && (
              <div className="mt-4 border-t border-[#E5E7EB] pt-4">
                <button
                  type="button"
                  onClick={() => setUpgradeSelected((prev) => !prev)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                    upgradeSelected
                      ? "border-[#FF5C35] bg-[#FFF4F0] text-[#111827]"
                      : "border-[#E5E7EB] bg-[#F8F9FA] text-[#111827] hover:bg-[#FFFFFF]"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                        upgradeSelected
                          ? "border-[#FF5C35] bg-[#FF5C35] text-[#FFFFFF]"
                          : "border-[#E5E7EB] bg-[#FFFFFF]"
                      }`}
                    >
                      {upgradeSelected && (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="font-sans text-xs font-semibold text-[#111827]">
                      {selectedOption.upgradeOption.label}
                    </span>
                  </div>
                  <span className="shrink-0 font-sans text-xs font-bold text-[#4F46E5]">
                    +{formatINR(selectedOption.upgradeOption.extraPrice)}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Included Items, Pricing & Manufacturer Inventory Controls */}
        <div className="space-y-5 lg:col-span-6">
          <div className="space-y-5 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-1 font-sans text-xs font-semibold text-[#111827]">
                <Sparkles className="w-3.5 h-3.5 text-[#DB2777]" aria-hidden="true" />
                {combo.name}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  isPaused
                    ? "bg-red-50 text-red-600"
                    : "bg-[#E6F7EE] text-[#1E9E63]"
                }`}
              >
                {isPaused ? "Paused · Inactive" : "Active Combo"}
              </span>
            </div>

            <div>
              <h1 className="font-sans text-3xl font-semibold text-[#111827]">
                {displayOptionTitle}
              </h1>
              <p className="mt-1 text-sm text-[#6B7280] whitespace-pre-line">
                {selectedOption.description || combo.tagline}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              {selectedOption.priceOnRequest ? (
                <p className="font-sans text-2xl font-semibold text-[#6B7280]">
                  Price on Request
                </p>
              ) : (
                <div>
                  {selectedOption.priceSubtitle && (
                    <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      {selectedOption.priceSubtitle}
                    </p>
                  )}
                  <p className="mt-0.5 font-sans text-3xl font-bold text-[#111827] tabular-nums">
                    {formatINR(totalPrice)}
                  </p>
                  {selectedOption.extraNote && (
                    <p className="mt-1.5 inline-flex items-center rounded-full border border-[#FF5C35]/30 bg-[#FFF4F0] px-2.5 py-0.5 font-sans text-[11px] font-semibold text-[#FF5C35]">
                      {selectedOption.extraNote}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <h2 className="mb-3 flex items-center gap-1.5 font-sans text-xs font-semibold uppercase tracking-wider text-[#111827]">
                <Package className="w-4 h-4 text-[#DB2777]" aria-hidden="true" />
                Included Products, Quantities &amp; Sizes
              </h2>
              <ul className="divide-y divide-[#E5E7EB] overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]">
                {selectedOption.includedItems.map((item, idx) => (
                  <li
                    key={`${selectedOption.id}-item-${idx}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0 rounded-md bg-[#F8F9FA] border border-[#E5E7EB] px-2 py-0.5 font-sans text-xs font-bold text-[#111827]">
                        {item.qty}
                      </span>
                      <span className="font-medium text-[#111827]">
                        {item.name}
                      </span>
                    </div>
                    {item.size && (
                      <span className="shrink-0 font-sans text-xs font-semibold text-[#6B7280]">
                        {item.size}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Inventory & Pause Controls */}
            <div className="relative rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111827]">
                  <Boxes className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" /> Current
                  Variant Inventory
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
                    aria-label={`Open inventory adjustment for ${displayOptionTitle}`}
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
                    <Boxes className="h-4 w-4 text-[#FF5C35]" aria-hidden="true" /> Adjust
                    Stock
                  </button>
                </div>
              )}

              <p className="mt-2 font-sans text-3xl font-semibold text-[#111827] tabular-nums">
                {units}{" "}
                <span className="text-sm font-normal text-[#6B7280]">
                  bundles available
                </span>
              </p>
            </div>

            <div className="border-t border-[#E5E7EB] pt-4">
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
