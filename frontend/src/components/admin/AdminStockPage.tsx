"use client";
import NextImage from "next/image";

import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, History, Search, X } from "lucide-react";
import { PRODUCTS, formatINR, resolveProductPrice } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import type { Product } from "@/types/store";
import { comboOptionStockKey, productVariantStockKey, listStockMovements, readProductStock, type ProductStock, type StockMovement } from "@/lib/portal-data";

type StockStatus = "Available" | "Low stock" | "Out of stock" | "Made to Order" | "Not configured";
type StockRecord = {
  id: string;
  itemType: "Product" | "Combo";
  itemId: string;
  itemName: string;
  variant: string;
  previous: number;
  quantity: number;
  change: number;
  status: StockStatus;
  actor: string;
  changedAt: string;
  reason: string;
};


function stockStatus(quantity: number | null): StockStatus {
  if (quantity === null) return "Not configured";
  if (quantity <= 0) return "Out of stock";
  if (quantity <= 5) return "Low stock";
  return "Available";
}

function Status({ value }: { value: string }) {
  const style =
    value === "Available"
      ? "border-[#E6F7EE] bg-[#E6F7EE] text-[#1E9E63]"
      : value === "Made to Order" || value === "Not configured"
        ? "border-[#E5E7EB] bg-[#F8F9FA] text-[#6B7280]"
        : value === "Low stock"
          ? "border-[#FF5C35]/30 bg-[#FFF4F0] text-[#FF5C35]"
          : "border-red-200 bg-red-50 text-red-600";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold ${style}`}>{value}</span>;
}

function variantImage(product: Product, label: string, index: number) {
  const normalized = label.toLowerCase();
  const gallery = product.gallery?.filter(Boolean) ?? [];
  const match = gallery.find((image) => {
    const file = image.toLowerCase();
    return (normalized.includes("12 × 18") && file.includes("12x18")) ||
      (normalized.includes("12 × 8") && file.includes("12x8")) ||
      (normalized.includes("6") && file.includes("6p")) ||
      (normalized.includes("3") && file.includes("3p")) ||
      (normalized.includes("signature") && file.includes("signature")) ||
      (normalized.includes("a3") && (file.includes("premium") || file.includes("a3"))) ||
      (normalized.includes("a4") && file.includes("a4")) ||
      (normalized.includes("daddy") && file.includes("dads")) ||
      (normalized.includes("mom") && file.includes("moms")) ||
      (normalized.includes("family") && file.includes("family"));
  });
  return match || gallery[index] || product.img;
}

function comboQuantity(stock: ProductStock, comboSlug: string, optionId: string, upgraded=false): number | null {
  const key = comboOptionStockKey(comboSlug, optionId, upgraded);
  return Object.prototype.hasOwnProperty.call(stock, key) ? stock[key] : null;
}

function toStockRecords(movements: StockMovement[]): StockRecord[] {
  return movements.map((movement) => {
    const combo = COMBO_COLLECTIONS.find((item) => movement.productId.startsWith(`combo-${item.slug}-`) || movement.productId === `combo-${item.slug}`);
    const comboPrefix = combo ? `combo-${combo.slug}-` : "";
    const optionId = combo && movement.productId.startsWith(comboPrefix) ? movement.productId.slice(comboPrefix.length) : "";
    const upgraded=optionId.endsWith("-upgrade");
    const option = combo?.options.find((item) => item.id === (upgraded?optionId.slice(0,-8):optionId));
    const product = combo ? undefined : PRODUCTS.find((item) => movement.productId === item.id || movement.productId.startsWith(`product-${item.id}-`));
    const productVariant = product && movement.productId.startsWith(`product-${product.id}-`)
      ? movement.productId.slice(`product-${product.id}-`.length).split("&").map((part) => part.split("=").map((value) => decodeURIComponent(value)).join(": ")).join(" · ")
      : "";
    const changedAt = new Date(movement.createdAt);
    return {
      id: movement.id,
      itemType: combo ? "Combo" : "Product",
      itemId: combo?.slug ?? product?.id ?? movement.productId,
      itemName: combo?.name ?? product?.name ?? movement.productId,
      variant: option ? `${option.tierLabel}${option.comboTitle ? ` · ${option.comboTitle}` : ""}${upgraded ? " · Upgraded" : ""}` : combo ? "Legacy collection-level stock" : productVariant || "Legacy product stock",
      previous: movement.previousQuantity,
      quantity: movement.newQuantity,
      change: movement.change,
      status: stockStatus(movement.newQuantity),
      actor: movement.actor || "Manufacturer Portal",
      changedAt: Number.isNaN(changedAt.getTime()) ? movement.createdAt : changedAt.toLocaleString(),
      reason: movement.reason,
    };
  });
}

export function AdminStockPage() {
  const [tab, setTab] = useState<"overview" | "history">("overview");
  const [stock, setStock] = useState<ProductStock>({});
  const [stockRecords, setStockRecords] = useState<StockRecord[]>([]);
  const [, setCatalogueVersion] = useState(0);
  useEffect(() => {
    const refreshInventory = () => {
      setStock(readProductStock());
      setStockRecords(toStockRecords(listStockMovements()));
      setCatalogueVersion((version) => version + 1);
    };
    refreshInventory();
    window.addEventListener("mp-portal-data-updated", refreshInventory);
    window.addEventListener("mp-catalogue-updated", refreshInventory);
    window.addEventListener("storage", refreshInventory);
    return () => {
      window.removeEventListener("mp-portal-data-updated", refreshInventory);
      window.removeEventListener("mp-catalogue-updated", refreshInventory);
      window.removeEventListener("storage", refreshInventory);
    };
  }, []);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<StockRecord | null>(null);

  const filteredProducts = PRODUCTS.filter((product) =>
    [product.name, product.category, product.description, ...product.sizeOptions.map((option) => option.label)]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );

  const filteredCombos = COMBO_COLLECTIONS.filter((combo) =>
    [combo.name, combo.tagline, ...combo.options.map((option) => option.comboTitle + " " + option.tierLabel)]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );

  const filteredHistory = useMemo(() => stockRecords.filter((record) =>
    [record.id, record.itemType, record.itemName, record.variant, record.actor, record.reason, record.changedAt]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ), [query, stockRecords]);

  const selectedProduct = PRODUCTS.find((product) => product.id === selectedId);
  const selectedCombo = COMBO_COLLECTIONS.find((combo) => combo.slug === selectedId);

  const productVariants = (item: Product) => {
    let combinations: Record<string, string>[] = [{}];
    for (const group of item.optionGroups) {
      combinations = combinations.flatMap((current) =>
        group.choices.map((choice) => ({ ...current, [group.label]: choice }))
      );
    }
    if (!combinations.length) combinations = [{}];
    return combinations.map((options, index) => {
      const key = productVariantStockKey(item.id, options);
      const quantity = Object.prototype.hasOwnProperty.call(stock, key) ? stock[key] : null;
      const label = Object.entries(options).map(([group, value]) => `${group}: ${value}`).join(" · ") || "Standard";
      const priceInfo = resolveProductPrice(item, options["Size"], options["Photo Capacity"]);
      return {
        label,
        price: priceInfo.price,
        priceOnRequest: priceInfo.priceOnRequest,
        priceLabel: priceInfo.display,
        image: variantImage(item, label, index),
        quantity,
        status: quantity === null ? "Not configured" as StockStatus : stockStatus(quantity),
      };
    });
  };

  if (selectedProduct || selectedCombo) {
    const isCombo = Boolean(selectedCombo);
    const itemName = selectedProduct?.name ?? selectedCombo!.name;
    const itemHistory = stockRecords.filter((record) => record.itemId === selectedId);
    return (
      <div className="space-y-6">
        <button type="button" onClick={() => setSelectedId(null)} className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]">
          <ArrowLeft size={16} /> Back to Stock Management
        </button>
        <section className="admin-card overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr] md:p-6">
            <NextImage unoptimized width={400} height={300} src={catalogueImageSrc(selectedProduct?.img ?? selectedCombo!.coverImg)} alt={itemName} className="h-52 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] object-cover md:h-56" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#DB2777]">{isCombo ? "Combo collection" : selectedProduct!.category}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">{itemName}</h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-[#6B7280]">{selectedProduct?.description ?? selectedCombo!.tagline}</p>
              <p className="mt-3 text-xs text-[#6B7280]">{isCombo ? `${selectedCombo!.options.length} combo variants` : `Product ID: ${selectedProduct!.id}`}</p>
            </div>
          </div>
        </section>

        {selectedProduct ? (
          <section className="space-y-3">
            <div><h2 className="text-lg font-semibold text-[#111827]">Variants, stock availability and status</h2><p className="mt-1 text-xs text-[#6B7280]">Product variant catalogue details with inventory information.</p></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {productVariants(selectedProduct).map((variant) => (
                <article key={variant.label} className="admin-card overflow-hidden">
                  <NextImage unoptimized width={400} height={300} src={catalogueImageSrc(variant.image)} alt={variant.label} className="h-44 w-full border-b border-[#E5E7EB] bg-[#F8F9FA] object-cover" />
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold text-[#111827]">{variant.label}</h3><Status value={variant.status}/></div>
                    <div className="flex items-center justify-between gap-3 text-sm"><span className="text-xs text-[#6B7280]">Catalogue price</span><strong className="text-[#111827]">{variant.priceOnRequest ? variant.priceLabel || "Contact for Price" : formatINR(variant.price)}</strong></div>
                    <div className="rounded-lg bg-[#F8F9FA] p-3"><p className="text-[11px] text-[#6B7280]">Stock availability</p><p className="mt-1 text-xl font-semibold text-[#111827]">{variant.quantity === null ? "Not configured" : `${variant.quantity} units`}</p><p className="mt-1 text-[11px] text-[#6B7280]">{variant.quantity === null ? "No inventory record has been configured for this item." : variant.quantity === 0 ? "Currently unavailable" : variant.quantity <= 10 ? "Replenishment may be required" : "Available for fulfilment"}</p></div>
                  </div>
                </article>
              ))}
            </div>
            {selectedProduct.photoCountPrices && <section className="admin-card p-4 sm:p-5"><h2 className="text-lg font-semibold text-[#111827]">Photo capacity pricing</h2><div className="mt-4 space-y-4">{Object.entries(selectedProduct.photoCountPrices).map(([size, prices], index) => <div key={size} className="grid gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-[112px_1fr]"><div><NextImage unoptimized width={400} height={300} src={catalogueImageSrc(variantImage(selectedProduct, size, index))} alt={size} className="h-24 w-28 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] object-cover"/><p className="mt-2 text-xs font-semibold text-[#111827]">{size}</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(prices).map(([capacity, price]) => <div key={capacity} className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-3"><p className="text-[11px] text-[#6B7280]">{capacity}</p><p className="mt-1 text-sm font-semibold text-[#111827]">{formatINR(price)}</p></div>)}</div></div>)}</div></section>}
            {selectedProduct.includedItems?.length ? <section className="admin-card p-5"><h2 className="text-base font-semibold text-[#111827]">Included details</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[#6B7280]">{selectedProduct.includedItems.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
          </section>
        ) : (
          <section className="space-y-3">
            <div><h2 className="text-lg font-semibold text-[#111827]">Combo variants and stock availability</h2><p className="mt-1 text-xs text-[#6B7280]">Inventory quantities will appear here when manufacturers add stock records.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              {selectedCombo!.options.map((option) => {
                const quantity = comboQuantity(stock, selectedCombo!.slug, option.id);
                const status = stockStatus(quantity);
                return <article key={option.id} className="admin-card overflow-hidden">
                  <NextImage unoptimized width={400} height={300} src={catalogueImageSrc(option.img || selectedCombo!.coverImg)} alt={option.comboTitle} className="h-48 w-full border-b border-[#E5E7EB] bg-[#F8F9FA] object-cover"/>
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-[#111827]">{option.comboTitle}</h3><p className="mt-1 text-xs text-[#6B7280]">{option.tierLabel}</p></div><Status value={status}/></div>
                    <div className="flex items-center justify-between text-sm"><span className="text-xs text-[#6B7280]">Combo price</span><strong className="text-[#111827]">{option.priceOnRequest ? option.priceSubtitle || "Price on request" : formatINR(option.price)}</strong></div>
                    <div className="rounded-lg bg-[#F8F9FA] p-3"><p className="text-[11px] text-[#6B7280]">Available bundles</p><p className="mt-1 text-xl font-semibold text-[#111827]">{quantity === null ? "Not configured" : `${quantity} bundles`}</p></div>
                    {option.upgradeOption && <div className="rounded-lg bg-[#F8F9FA] p-3"><p className="text-[11px] text-[#6B7280]">Upgraded bundles</p><p className="mt-1 text-xl font-semibold text-[#111827]">{comboQuantity(stock,selectedCombo!.slug,option.id,true) ?? "Not configured"}</p></div>}
                    <div><p className="text-xs font-semibold text-[#111827]">Included in this combo</p><ul className="mt-2 space-y-1 text-xs text-[#6B7280]">{option.includedItems.map((item, itemIndex) => <li key={itemIndex}>{item.qty} {item.name}{item.size ? ` · ${item.size}` : ""}</li>)}</ul></div>
                    {option.extraNote && <p className="text-xs text-[#6B7280]">{option.extraNote}</p>}
                  </div>
                </article>;
              })}
            </div>
          </section>
        )}

        <section className="admin-card overflow-hidden">
          <div className="border-b border-[#E5E7EB] p-4"><h2 className="text-lg font-semibold text-[#111827]">Stock history</h2><p className="mt-1 text-xs text-[#6B7280]">Inventory changes recorded for this {isCombo ? "combo collection" : "product"}.</p></div>
          {itemHistory.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead className="bg-[#F8F9FA]"><tr>{["Variant","Previous stock","Current stock","Change","Status","Updated by","Date & time"].map((label)=><th key={label} className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">{label}</th>)}</tr></thead><tbody className="divide-y divide-[#E5E7EB]">{itemHistory.map((record)=><tr key={record.id} className="hover:bg-[#FFF4F0]/40"><td className="px-4 py-3 text-xs text-[#111827]">{record.variant}</td><td className="px-4 py-3 text-xs text-[#6B7280]">{record.previous} bundles/units</td><td className="px-4 py-3 text-xs text-[#111827]">{record.quantity} bundles/units</td><td className="px-4 py-3 text-xs font-semibold text-[#111827]">{record.change > 0 ? "+" : ""}{record.change}</td><td className="px-4 py-3"><Status value={record.status}/></td><td className="px-4 py-3 text-xs text-[#6B7280]">{record.actor}</td><td className="px-4 py-3 text-xs text-[#6B7280]">{record.changedAt}</td></tr>)}</tbody></table></div> : <p className="p-5 text-sm text-[#6B7280]">No stock history has been recorded for this item.</p>}
        </section>
        <p className="text-xs leading-5 text-[#6B7280]">Read-only inventory view. Quantities and change history are read from the same inventory records updated in the Manufacturer Portal.</p>
      </div>
    );
  }

  const trackedProductVariants = PRODUCTS.flatMap((item) => productVariants(item).map((variant) => ({ item, variant })));
  const trackedComboVariants = COMBO_COLLECTIONS.flatMap(combo=>combo.options.flatMap(option=>[{combo,option,quantity:comboQuantity(stock,combo.slug,option.id)},...(option.upgradeOption?[{combo,option,quantity:comboQuantity(stock,combo.slug,option.id,true)}]:[])]));
  const trackedVariantsCount = trackedProductVariants.length + trackedComboVariants.length;
  const lowCount = trackedProductVariants.filter(({ variant }) => variant.status === "Low stock").length + trackedComboVariants.filter(({ quantity }) => stockStatus(quantity) === "Low stock").length;
  const outCount = trackedProductVariants.filter(({ variant }) => variant.status === "Out of stock").length + trackedComboVariants.filter(({ quantity }) => stockStatus(quantity) === "Out of stock").length;
  const totalUnits = Object.values(stock).reduce((sum, quantity) => sum + quantity, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#DB2777]">Inventory</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">Stock Management</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#6B7280]">Browse individual products and combo packages with their stock quantities, availability status and change history.</p></div>
        <span className="w-fit rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-1.5 text-xs font-medium text-[#6B7280]">Read-only inventory</span>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">Total stock units / bundles</p><p className="mt-1 text-2xl font-semibold text-[#111827]">{totalUnits}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">Tracked variants</p><p className="mt-1 text-2xl font-semibold text-[#111827]">{trackedVariantsCount}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">Low-stock variants</p><p className="mt-1 text-2xl font-semibold text-[#FF5C35]">{lowCount}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">Out of stock</p><p className="mt-1 text-2xl font-semibold text-[#111827]">{outCount}</p></div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2"><button onClick={()=>{setTab("overview");setSelectedId(null);setQuery("");}} className={`rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${tab==="overview"?"border-[#FF5C35] bg-[#FF5C35] text-[#FFFFFF]":"border-[#E5E7EB] bg-[#FFFFFF] text-[#6B7280] hover:bg-[#F8F9FA]"}`}>Stock Overview</button><button onClick={()=>{setTab("history");setSelectedId(null);setQuery("");}} className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer ${tab==="history"?"border-[#FF5C35] bg-[#FF5C35] text-[#FFFFFF]":"border-[#E5E7EB] bg-[#FFFFFF] text-[#6B7280] hover:bg-[#F8F9FA]"}`}><History size={14}/> Stock History</button></div>
        <label className="relative w-full sm:w-80"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]"/><input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder={tab==="history"?"Search stock history...":"Search products or combos..."} className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2 pl-9 pr-3 text-xs text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]"/></label>
      </div>

      {tab === "overview" ? (
        <div className="space-y-8">
          <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#111827]">Individual Products</h2><span className="text-xs text-[#6B7280]">{filteredProducts.length} products</span></div><div className="grid gap-4 xl:grid-cols-2">{filteredProducts.map((item)=><button key={item.id} onClick={()=>setSelectedId(item.id)} className="admin-card group overflow-hidden text-left transition hover:border-[#FF5C35]/40 hover:bg-[#FFF4F0]/30"><div className="flex gap-4 p-4"><NextImage unoptimized width={400} height={300} src={catalogueImageSrc(item.img)} alt={item.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] object-cover"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-[#DB2777]">{item.category}</p><h3 className="mt-1 font-semibold text-[#111827]">{item.name}</h3></div><Status value={item.availability}/></div><p className="mt-2 text-xs leading-5 text-[#6B7280]">{item.description}</p><div className="mt-3 flex flex-wrap gap-3 text-xs text-[#6B7280]"><span>{item.sizeOptions.length} variants</span><span>{productVariants(item).filter((variant)=>variant.status==="Low stock").length} low stock</span><span>{productVariants(item).filter((variant)=>variant.status==="Out of stock").length} out of stock</span></div><span className="mt-2 inline-flex text-xs font-semibold text-[#FF5C35] group-hover:underline">Open stock details →</span></div></div></button>)}</div>{filteredProducts.length===0&&<p className="text-sm text-[#6B7280]">No products match your search.</p>}</section>
          <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#111827]">Combo Collections</h2><span className="text-xs text-[#6B7280]">{filteredCombos.length} collections</span></div><div className="grid gap-4 xl:grid-cols-2">{filteredCombos.map((combo)=><button key={combo.slug} onClick={()=>setSelectedId(combo.slug)} className="admin-card group overflow-hidden text-left transition hover:border-[#FF5C35]/40 hover:bg-[#FFF4F0]/30"><div className="flex gap-4 p-4"><NextImage unoptimized width={400} height={300} src={catalogueImageSrc(combo.coverImg)} alt={combo.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] object-cover"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">Combo collection</p><h3 className="mt-1 font-semibold text-[#111827]">{combo.name}</h3></div><Status value="Available"/></div><p className="mt-2 text-xs leading-5 text-[#6B7280]">{combo.tagline}</p><div className="mt-3 flex flex-wrap gap-3 text-xs text-[#6B7280]"><span>{combo.options.length} variants</span><span>{combo.options.reduce((sum, option)=>sum+(stockStatus(comboQuantity(stock, combo.slug, option.id))==="Low stock"?1:0),0)} low stock</span><span>{combo.options.reduce((sum, option)=>sum+(stockStatus(comboQuantity(stock, combo.slug, option.id))==="Out of stock"?1:0),0)} out of stock</span></div><span className="mt-2 inline-flex text-xs font-semibold text-[#FF5C35] group-hover:underline">Open combo stock details →</span></div></div></button>)}</div>{filteredCombos.length===0&&<p className="text-sm text-[#6B7280]">No combos match your search.</p>}</section>
        </div>
      ) : (
        <section className="admin-card overflow-hidden"><div className="border-b border-[#E5E7EB] p-4"><h2 className="font-semibold text-[#111827]">Stock History</h2><p className="mt-1 text-xs text-[#6B7280]">Select a stock-change record to see exactly what was changed, who changed it, the previous and current quantity, and the date and time.</p></div><div className="grid gap-3 p-4 xl:grid-cols-2">{filteredHistory.map((record)=><button key={record.id} onClick={()=>setSelectedHistory(record)} className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-4 text-left transition hover:border-[#FF5C35]/40 hover:bg-[#FFF4F0]/40"><div className="flex items-start gap-3">{(() => { const imageSrc = record.itemType === "Product" ? PRODUCTS.find((item) => item.id === record.itemId)?.img : COMBO_COLLECTIONS.find((item) => item.slug === record.itemId)?.coverImg; return imageSrc ? <NextImage unoptimized width={400} height={300} src={catalogueImageSrc(imageSrc)} alt="" className="h-16 w-16 shrink-0 rounded-lg border border-[#E5E7EB] object-cover" /> : <div aria-hidden="true" className="h-16 w-16 shrink-0 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA]" />; })()}<div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-[#111827]">{record.itemName}</p><Status value={record.status}/></div><p className="mt-1 text-xs text-[#6B7280]">{record.itemType} · {record.variant} · {record.id}</p><p className="mt-2 text-xs text-[#111827]">{record.previous} → {record.quantity} {record.itemType==="Combo"?"bundles":"units"} ({record.change>0?"+":""}{record.change})</p><p className="mt-1 text-[11px] text-[#6B7280]">{record.actor} · {record.changedAt}</p><span className="mt-2 inline-flex text-xs font-semibold text-[#FF5C35] group-hover:underline">View change details →</span></div></div></button>)}</div>{filteredHistory.length===0&&<p className="p-8 text-center text-sm text-[#6B7280]">No stock history matches your search.</p>}</section>
      )}

      <p className="text-xs leading-5 text-[#6B7280]">Manufacturers manage inventory updates. Admin can inspect the same product and combo quantities and their recorded change history, but cannot edit stock from this screen.</p>

      {selectedHistory && <div className="fixed inset-0 z-[90] grid place-items-center bg-[#111827]/40 p-4" onClick={()=>setSelectedHistory(null)}><div role="dialog" aria-modal="true" aria-labelledby="stock-history-title" className="w-full max-w-xl rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-xl" onClick={(event)=>event.stopPropagation()}><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#6B7280]">Stock change record · {selectedHistory.id}</p><h2 id="stock-history-title" className="mt-1 text-xl font-semibold text-[#111827]">{selectedHistory.itemName}</h2><p className="mt-1 text-sm text-[#6B7280]">{selectedHistory.itemType} · {selectedHistory.variant}</p></div><button onClick={()=>setSelectedHistory(null)} aria-label="Close stock history details" className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F8F9FA]"><X size={18}/></button></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-[#E5E7EB] p-3"><p className="text-[11px] text-[#6B7280]">Previous availability</p><p className="mt-1 text-xl font-semibold text-[#111827]">{selectedHistory.previous} {selectedHistory.itemType==="Combo"?"bundles":"units"}</p></div><div className="rounded-xl border border-[#E5E7EB] p-3"><p className="text-[11px] text-[#6B7280]">Current availability</p><p className="mt-1 text-xl font-semibold text-[#111827]">{selectedHistory.quantity} {selectedHistory.itemType==="Combo"?"bundles":"units"}</p></div><div className="rounded-xl border border-[#E5E7EB] p-3"><p className="text-[11px] text-[#6B7280]">Quantity changed</p><p className="mt-1 text-xl font-semibold text-[#111827]">{selectedHistory.change>0?"+":""}{selectedHistory.change} {selectedHistory.itemType==="Combo"?"bundles":"units"}</p></div><div className="rounded-xl border border-[#E5E7EB] p-3"><p className="text-[11px] text-[#6B7280]">Current status</p><div className="mt-2"><Status value={selectedHistory.status}/></div></div></div><div className="mt-4 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] px-3"><div className="flex justify-between gap-4 py-3 text-sm"><span className="text-[#6B7280]">Updated by manufacturer</span><strong className="text-right text-[#111827]">{selectedHistory.actor}</strong></div><div className="flex justify-between gap-4 py-3 text-sm"><span className="text-[#6B7280]">Date and time changed</span><strong className="text-right text-[#111827]">{selectedHistory.changedAt}</strong></div><div className="flex justify-between gap-4 py-3 text-sm"><span className="text-[#6B7280]">Reason for change</span><strong className="text-right text-[#111827]">{selectedHistory.reason}</strong></div></div><p className="mt-4 text-[11px] leading-5 text-[#6B7280]">This entry records the previous quantity, updated quantity, manufacturer portal and timestamp for this stock change.</p><div className="mt-4 flex justify-end"><button onClick={()=>setSelectedHistory(null)} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Close</button></div></div></div>}
    </div>
  );
}
