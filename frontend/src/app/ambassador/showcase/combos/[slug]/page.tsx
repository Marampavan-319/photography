"use client";

import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import { refreshBackendInventory } from "@/lib/backend-v2";
import {useAmbassadorSession} from "@/hooks/useAmbassadorSession";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Package,
  Sparkles,
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { getComboBySlug } from "@/data/combos";
import { AmbassadorShell } from "@/components/ambassador/AmbassadorShell";
import { comboOptionStockKey, isProductPaused, readProductStock } from "@/lib/portal-data";

export default function AmbassadorShowcaseComboPage() {
  const params = useParams<{ slug: string }>();
  const combo = getComboBySlug(params.slug);

  const {session,isError:sessionError,retry}=useAmbassadorSession();
  const ready=Boolean(session);
  const [selectedOptionId, setSelectedOptionId] = useState(
    combo?.options[0]?.id ?? ""
  );
  const [upgradeSelected, setUpgradeSelected] = useState(false);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});
  const [availabilityState,setAvailabilityState]=useState<"loading"|"ready"|"error">("loading");
  const [, setInventoryVersion] = useState(0);

  useEffect(() => {
    const refreshInventory = () => { setStockMap(readProductStock()); setInventoryVersion((v) => v + 1); };
    if(!session)return;let active=true;
    const timer=window.setTimeout(()=>{void refreshBackendInventory().then(()=>{if(active){refreshInventory();setAvailabilityState("ready");}}).catch(()=>{if(active)setAvailabilityState("error");});},0);
    window.addEventListener("mp-portal-data-updated", refreshInventory);
    window.addEventListener("storage", refreshInventory);
    return () => { active=false;window.clearTimeout(timer);window.removeEventListener("mp-portal-data-updated", refreshInventory); window.removeEventListener("storage", refreshInventory); };
  }, [session]);



  const selectedOption = useMemo(() => {
    if (!combo) return undefined;
    return (
      combo.options.find((opt) => opt.id === selectedOptionId) ??
      combo.options[0]
    );
  }, [combo, selectedOptionId]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-[#6B7280]">
        {sessionError?<button type="button" onClick={retry}>Unable to verify session ? Retry</button>:"Opening combo details..."}
      </main>
    );
  }

  if (!combo || !selectedOption) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Combo Collection Not Found"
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

  const selectedStockKey = comboOptionStockKey(combo.slug, selectedOption.id, Boolean(upgradeSelected && selectedOption.upgradeOption));
  const selectedStockConfigured = Object.prototype.hasOwnProperty.call(stockMap, selectedStockKey);
  const selectedStock = stockMap[selectedStockKey] ?? 0;
  const selectedPaused = isProductPaused(selectedStockKey);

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

  return (
    <AmbassadorShell
      session={session}
      activeNav="showcase"
      title={combo.name}
      subtitle={`${selectedOption.description || combo.tagline} · Combo Collection Reference`}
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
          <span className="font-semibold text-[#111827]">{combo.name}</span>
        </nav>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* LEFT: Combo Image + Below-Image Combo Option Selector & Upgrade Toggle */}
          <div className="space-y-5 lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F8F9FA]">
              <Image unoptimized width={768} height={400} loading="eager" fetchPriority="high"
                src={catalogueImageSrc(selectedOption.img, selectedOption.id, undefined, selectedStockKey)}
                alt={`${combo.name} — ${displayOptionTitle}`}
                className="h-[320px] w-full object-contain sm:h-[400px]"
              />
              <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] bg-white px-5 py-3">
                <span className="font-label text-xs font-semibold text-[#111827]">
                  {displayOptionTitle}
                </span>
                <span className="font-label text-[11px] font-semibold text-[#DB2777]">
                  Catalogue Reference
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
              <p className="font-label text-xs font-semibold uppercase tracking-wider text-[#111827] mb-3">
                Compare Combo Options
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {combo.options.map((opt) => {
                  const isActive = opt.id === selectedOption.id;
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
                        isActive
                          ? "border-[#FF5C35] bg-[#FFF4F0] text-[#111827]"
                          : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#FF5C35]/50 hover:bg-[#F8F9FA]"
                      }`}
                    >
                      <div className="min-w-0">
                        <span
                          className={`block font-label text-xs font-bold uppercase tracking-wider ${
                            isActive ? "text-[#FF5C35]" : "text-[#6B7280]"
                          }`}
                        >
                          {opt.tierLabel}
                        </span>
                        <span className="block font-headline text-lg font-semibold mt-0.5 truncate">{subLabel}</span>
                        <span className={`mt-1 block text-[11px] font-semibold ${isProductPaused(comboOptionStockKey(combo.slug, opt.id)) || (Object.prototype.hasOwnProperty.call(stockMap, comboOptionStockKey(combo.slug, opt.id)) && (stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0) === 0) ? "text-[#FF5C35]" : "text-[#1E9E63]"}`}>
                          {availabilityState!=="ready"?(availabilityState==="error"?"Unavailable":"Checking availability?"):isProductPaused(comboOptionStockKey(combo.slug, opt.id))
                            ? "Paused"
                            : !Object.prototype.hasOwnProperty.call(stockMap, comboOptionStockKey(combo.slug, opt.id))
                              ? "Stock not configured"
                              : (stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0) > 0
                                ? `${stockMap[comboOptionStockKey(combo.slug, opt.id)]} bundles available`
                                : "Out of stock"}
                        </span>
                      </div>
                      {isActive && (
                        <CheckCircle2
                          className="h-5 w-5 text-[#FF5C35] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOption.upgradeOption && (
                <div className="mt-4 pt-4 border-t border-[#E5E7EB]">
                  <button
                    type="button"
                    onClick={() => setUpgradeSelected((prev) => !prev)}
                    className={`w-full rounded-xl border p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      upgradeSelected
                        ? "border-[#FF5C35] bg-[#FFF4F0] text-[#111827]"
                        : "border-[#E5E7EB] bg-[#F8F9FA] text-[#111827] hover:border-[#FF5C35]"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`w-5 h-5 rounded border inline-flex items-center justify-center shrink-0 mt-0.5 ${
                          upgradeSelected
                            ? "bg-[#FF5C35] border-[#FF5C35] text-white"
                            : "border-[#E5E7EB] bg-white"
                        }`}
                      >
                        {upgradeSelected && (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="font-label text-xs font-semibold text-[#111827]">
                        {selectedOption.upgradeOption.label}
                      </span>
                    </div>
                    <span className="font-label text-xs font-bold text-[#1E9E63] shrink-0">
                      +{formatINR(selectedOption.upgradeOption.extraPrice)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Included Products, Quantities, Sizes, Pricing & Photo Guidance */}
          <div className="space-y-5 lg:col-span-6">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF2F8] border border-[#DB2777]/20 font-label text-xs font-semibold text-[#DB2777]">
                <Sparkles className="w-3.5 h-3.5 text-[#DB2777]" aria-hidden="true" />
                {combo.name}
              </span>

              <div>
                <h2 className="font-headline text-3xl font-semibold text-[#111827]">
                  {displayOptionTitle}
                </h2>
                <p className="text-sm text-[#6B7280] mt-1">
                  {combo.tagline}
                </p>
              </div>

              <div className="rounded-xl bg-[#F8F9FA] border border-[#E5E7EB] p-4">
                <div className={`mb-3 rounded-lg px-3 py-2 text-xs font-semibold ${selectedPaused || (selectedStockConfigured && selectedStock === 0) ? "bg-[#FFF4F0] text-[#FF5C35]" : "bg-[#E6F7EE] text-[#1E9E63]"}`}>
                  {availabilityState!=="ready"?(availabilityState==="error"?"Availability unavailable; refresh to retry.":"Checking availability?"):selectedPaused
                    ? "This variant is paused"
                    : !selectedStockConfigured
                      ? "Stock has not been configured by the Manufacturer yet."
                      : selectedStock > 0
                        ? `${selectedStock} bundles available`
                        : "This variant is out of stock"}
                </div>
                {selectedOption.priceOnRequest ? (
                  <div>
                    <p className="font-headline text-2xl font-semibold text-[#111827]">
                      Price on Request
                    </p>
                    <p className="text-xs text-[#6B7280] mt-1">
                      Custom studio pricing applies for Journey Book editions.
                    </p>
                  </div>
                ) : (
                  <div>
                    {selectedOption.priceSubtitle && (
                      <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        {selectedOption.priceSubtitle}
                      </p>
                    )}
                    <p className="font-headline text-3xl font-bold text-[#111827] tabular-nums mt-0.5">
                      {formatINR(totalPrice)}
                    </p>
                    {selectedOption.extraNote && (
                      <p className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFF4F0] text-[#FF5C35] border border-[#FF5C35]/30 font-label text-[11px] font-semibold">
                        {selectedOption.extraNote}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-label text-xs font-semibold uppercase tracking-wider text-[#111827] flex items-center gap-1.5 mb-3">
                  <Package className="w-4 h-4 text-[#DB2777]" aria-hidden="true" />
                  Included Products, Quantities &amp; Sizes
                </h3>
                <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] overflow-hidden">
                  {selectedOption.includedItems.map((item, idx) => (
                    <li
                      key={`${selectedOption.id}-item-${idx}`}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] font-label text-xs font-bold text-[#111827] shrink-0">
                          {item.qty}
                        </span>
                        <span className="font-medium text-[#111827]">
                          {item.name}
                        </span>
                      </div>
                      {item.size && (
                        <span className="font-label text-xs font-semibold text-[#6B7280] shrink-0">
                          {item.size}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="font-label text-xs font-semibold uppercase tracking-wider text-[#111827] flex items-center gap-1.5 mb-2.5">
                  <Camera className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                  Customer Photo Requirements Checklist
                </h3>
                <ul className="space-y-2">
                  {selectedOption.photoRequirements.map((req) => (
                    <li
                      key={req.id}
                      className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-[#111827]">
                        {req.label}
                      </span>
                      <span className="font-label font-bold text-[#4F46E5] shrink-0">
                        {req.minRequiredCount &&
                        req.minRequiredCount < req.requiredCount
                          ? `Min ${req.minRequiredCount} (Up to ${req.requiredCount})`
                          : `${req.requiredCount} Photo${
                              req.requiredCount > 1 ? "s" : ""
                            }`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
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
