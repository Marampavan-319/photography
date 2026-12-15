"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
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
import {
  AMBASSADOR_SESSION_KEY,
  type AmbassadorSession,
  getAmbassadorSession,
} from "@/lib/ambassador-demo";
import { AmbassadorShell } from "@/components/AmbassadorShell";
import { comboOptionStockKey, isProductPaused, readProductStock } from "@/lib/portal-data";

export default function AmbassadorShowcaseComboPage() {
  const router = useRouter();
  const params = useParams<{ slug: string }>();
  const combo = getComboBySlug(params.slug);

  const [session, setSession] = useState<AmbassadorSession | null>(null);
  const [ready, setReady] = useState(false);
  const [selectedOptionId, setSelectedOptionId] = useState(
    combo?.options[0]?.id ?? ""
  );
  const [upgradeSelected, setUpgradeSelected] = useState(false);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});
  const [, setInventoryVersion] = useState(0);

  useEffect(() => {
    const refreshInventory = () => { setStockMap(readProductStock()); setInventoryVersion((v) => v + 1); };
    refreshInventory();
    window.addEventListener("mp-portal-data-updated", refreshInventory);
    window.addEventListener("storage", refreshInventory);
    return () => { window.removeEventListener("mp-portal-data-updated", refreshInventory); window.removeEventListener("storage", refreshInventory); };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const currentSession = getAmbassadorSession();
      if (!currentSession) {
        window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
        router.replace("/ambassador/auth");
        return;
      }
      setSession(currentSession);
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  const selectedOption = useMemo(() => {
    if (!combo) return undefined;
    return (
      combo.options.find((opt) => opt.id === selectedOptionId) ??
      combo.options[0]
    );
  }, [combo, selectedOptionId]);

  if (!ready || !session) {
    return (
      <main className="min-h-screen grid place-items-center text-on-surface-variant">
        Opening combo details...
      </main>
    );
  }

  if (!combo || !selectedOption) {
    return (
      <AmbassadorShell
        session={session}
        activeNav="showcase"
        title="Combo Collection Not Found"
        subtitle="Return to the Ambassador Product Showcase."
      >
        <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest px-6 py-12 text-center">
          <Link
            href="/ambassador/showcase"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Return to
            Product Showcase
          </Link>
        </div>
      </AmbassadorShell>
    );
  }

  const selectedStockKey = comboOptionStockKey(combo.slug, selectedOption.id);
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
      subtitle={`${combo.tagline} · Combo Collection Reference`}
    >
      <div className="space-y-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-sm text-on-surface-variant"
        >
          <Link
            href="/ambassador/showcase"
            className="font-semibold hover:text-primary"
          >
            Product Showcase
          </Link>
          <span>/</span>
          <span className="font-semibold text-primary">{combo.name}</span>
        </nav>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* LEFT: Combo Image + Below-Image Combo Option Selector & Upgrade Toggle */}
          <div className="space-y-5 lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-outline-variant bg-[#FAF6EE] shadow-sm">
              <img
                src={selectedOption.img}
                alt={`${combo.name} — ${displayOptionTitle}`}
                className="h-[320px] w-full object-contain sm:h-[400px]"
              />
              <div className="flex items-center justify-between gap-2 border-t border-outline-variant bg-surface-container-low px-5 py-3">
                <span className="font-label text-xs font-semibold text-primary">
                  {displayOptionTitle}
                </span>
                <span className="font-label text-[11px] font-semibold text-secondary">
                  Catalogue Reference
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm">
              <p className="font-label text-xs font-semibold uppercase tracking-wider text-primary mb-3">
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
                          ? "border-primary bg-primary text-on-primary shadow-sm"
                          : "border-outline-variant bg-surface text-primary hover:border-tertiary hover:bg-primary-container/40"
                      }`}
                    >
                      <div className="min-w-0">
                        <span
                          className={`block font-label text-xs font-bold uppercase tracking-wider ${
                            isActive ? "text-tertiary" : "text-secondary"
                          }`}
                        >
                          {opt.tierLabel}
                        </span>
                        <span className="block font-headline text-lg font-semibold mt-0.5 truncate">{subLabel}</span>
                        <span className={`mt-1 block text-[11px] font-semibold ${isProductPaused(comboOptionStockKey(combo.slug, opt.id)) || (Object.prototype.hasOwnProperty.call(stockMap, comboOptionStockKey(combo.slug, opt.id)) && (stockMap[comboOptionStockKey(combo.slug, opt.id)] ?? 0) === 0) ? "text-error" : "text-on-surface-variant"}`}>
                          {isProductPaused(comboOptionStockKey(combo.slug, opt.id))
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
                          className="h-5 w-5 text-tertiary shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOption.upgradeOption && (
                <div className="mt-4 pt-4 border-t border-outline-variant">
                  <button
                    type="button"
                    onClick={() => setUpgradeSelected((prev) => !prev)}
                    className={`w-full rounded-xl border p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      upgradeSelected
                        ? "border-secondary bg-secondary/10 text-primary"
                        : "border-outline-variant bg-surface hover:border-tertiary"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`w-5 h-5 rounded border inline-flex items-center justify-center shrink-0 mt-0.5 ${
                          upgradeSelected
                            ? "bg-primary border-primary text-on-primary"
                            : "border-outline bg-white"
                        }`}
                      >
                        {upgradeSelected && (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="font-label text-xs font-semibold text-primary">
                        {selectedOption.upgradeOption.label}
                      </span>
                    </div>
                    <span className="font-label text-xs font-bold text-secondary shrink-0">
                      +{formatINR(selectedOption.upgradeOption.extraPrice)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Included Products, Quantities, Sizes, Pricing & Photo Guidance */}
          <div className="space-y-5 lg:col-span-6">
            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm space-y-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container border border-outline-variant font-label text-xs font-semibold text-primary">
                <Sparkles className="w-3.5 h-3.5 text-tertiary" aria-hidden="true" />
                {combo.name}
              </span>

              <div>
                <h2 className="font-headline text-3xl font-semibold text-primary">
                  {displayOptionTitle}
                </h2>
                <p className="text-sm text-on-surface-variant mt-1">
                  {combo.tagline}
                </p>
              </div>

              <div className="rounded-xl bg-primary-container/55 border border-outline-variant p-4">
                <div className={`mb-3 rounded-lg px-3 py-2 text-xs font-semibold ${selectedPaused || (selectedStockConfigured && selectedStock === 0) ? "bg-error-container text-error" : "bg-primary-container text-primary"}`}>
                  {selectedPaused
                    ? "This variant is paused"
                    : !selectedStockConfigured
                      ? "Stock has not been configured by the Manufacturer yet."
                      : selectedStock > 0
                        ? `${selectedStock} bundles available`
                        : "This variant is out of stock"}
                </div>
                {selectedOption.priceOnRequest ? (
                  <div>
                    <p className="font-headline text-2xl font-semibold text-secondary">
                      Price on Request
                    </p>
                    <p className="text-xs text-on-surface-variant mt-1">
                      Custom studio pricing applies for Journey Book editions.
                    </p>
                  </div>
                ) : (
                  <div>
                    {selectedOption.priceSubtitle && (
                      <p className="font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                        {selectedOption.priceSubtitle}
                      </p>
                    )}
                    <p className="font-headline text-3xl font-bold text-primary tabular-nums mt-0.5">
                      {formatINR(totalPrice)}
                    </p>
                    {selectedOption.extraNote && (
                      <p className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-label text-[11px] font-semibold">
                        {selectedOption.extraNote}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-label text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5 mb-3">
                  <Package className="w-4 h-4 text-secondary" aria-hidden="true" />
                  Included Products, Quantities &amp; Sizes
                </h3>
                <ul className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface overflow-hidden">
                  {selectedOption.includedItems.map((item, idx) => (
                    <li
                      key={`${selectedOption.id}-item-${idx}`}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-primary-container font-label text-xs font-bold text-primary shrink-0">
                          {item.qty}
                        </span>
                        <span className="font-medium text-primary">
                          {item.name}
                        </span>
                      </div>
                      {item.size && (
                        <span className="font-label text-xs font-semibold text-secondary shrink-0">
                          {item.size}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="font-label text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5 mb-2.5">
                  <Camera className="w-4 h-4 text-secondary" aria-hidden="true" />
                  Customer Photo Requirements Checklist
                </h3>
                <ul className="space-y-2">
                  {selectedOption.photoRequirements.map((req) => (
                    <li
                      key={req.id}
                      className="rounded-xl border border-outline-variant bg-surface px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-primary">
                        {req.label}
                      </span>
                      <span className="font-label font-bold text-secondary shrink-0">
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

        <div className="flex flex-wrap justify-between gap-3 border-t border-outline-variant pt-6">
          <Link
            href="/ambassador/showcase"
            className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-5 py-3 text-sm font-semibold text-primary hover:bg-primary-container"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Product
            Showcase
          </Link>
          <Link
            href="/ambassador/dashboard"
            className="rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-primary hover:bg-secondary"
          >
            Back to Ambassador Dashboard
          </Link>
        </div>
      </div>
    </AmbassadorShell>
  );
}
