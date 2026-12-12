"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, History, Search, X } from "lucide-react";
import { PRODUCTS, formatINR } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import type { Product } from "@/types/store";

type StockStatus = "Available" | "Low stock" | "Out of stock" | "Made to Order";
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

const STOCK_RECORDS: StockRecord[] = [
  { id: "STK-LOG-024", itemType: "Product", itemId: "mp-frames-01", itemName: "Studio Photo Frame", variant: "12 × 8", previous: 24, quantity: 48, change: 24, status: "Available", actor: "Studio North", changedAt: "Dec 11, 2026 · 9:20 AM", reason: "New stock received" },
  { id: "STK-LOG-023", itemType: "Product", itemId: "mp-albums-01", itemName: "Studio Photo Album", variant: "A3 · 150 Photos", previous: 5, quantity: 0, change: -5, status: "Out of stock", actor: "Print House", changedAt: "Dec 10, 2026 · 4:15 PM", reason: "Orders fulfilled" },
  { id: "STK-LOG-022", itemType: "Product", itemId: "mp-polaroids-01", itemName: "Polaroid Photos", variant: "10 Photos Package", previous: 0, quantity: 10, change: 10, status: "Low stock", actor: "Memories Lab", changedAt: "Dec 9, 2026 · 1:05 PM", reason: "Restocked" },
  { id: "STK-LOG-021", itemType: "Product", itemId: "mp-frames-01", itemName: "Studio Photo Frame", variant: "12 × 18", previous: 12, quantity: 7, change: -5, status: "Low stock", actor: "Studio North", changedAt: "Dec 8, 2026 · 3:35 PM", reason: "Orders fulfilled" },
  { id: "STK-LOG-020", itemType: "Product", itemId: "mp-albums-01", itemName: "Studio Photo Album", variant: "A4 · 100 Photos", previous: 20, quantity: 32, change: 12, status: "Available", actor: "Print House", changedAt: "Dec 7, 2026 · 11:10 AM", reason: "New stock received" },
  { id: "STK-LOG-019", itemType: "Product", itemId: "mp-calendars-01", itemName: "Wall Calendar", variant: "3 Pages", previous: 25, quantity: 18, change: -7, status: "Available", actor: "Memories Lab", changedAt: "Dec 6, 2026 · 2:45 PM", reason: "Orders fulfilled" },
  { id: "STK-LOG-018", itemType: "Product", itemId: "mp-calendars-01", itemName: "Wall Calendar", variant: "6 Pages", previous: 4, quantity: 0, change: -4, status: "Out of stock", actor: "Memories Lab", changedAt: "Dec 5, 2026 · 5:05 PM", reason: "Orders fulfilled" },
  { id: "STK-LOG-017", itemType: "Combo", itemId: "memory-starter", itemName: "Memory Starter", variant: "Combo 2", previous: 18, quantity: 12, change: -6, status: "Available", actor: "Studio North", changedAt: "Dec 4, 2026 · 12:40 PM", reason: "Combo orders fulfilled" },
  { id: "STK-LOG-016", itemType: "Combo", itemId: "signature-collection", itemName: "Signature Collection", variant: "Combo 4", previous: 8, quantity: 5, change: -3, status: "Low stock", actor: "Print House", changedAt: "Dec 3, 2026 · 10:15 AM", reason: "Combo orders fulfilled" },
];

function stockStatus(quantity: number): StockStatus {
  if (quantity <= 0) return "Out of stock";
  if (quantity <= 10) return "Low stock";
  return "Available";
}

function Status({ value }: { value: string }) {
  const style = value === "Available" || value === "Made to Order"
    ? "border-[#DCD6CF] bg-[#F4F1ED] text-[#625A53]"
    : value === "Low stock"
      ? "border-[#E8DFD2] bg-[#F8F4ED] text-[#806E55]"
      : "border-[#E9DAD6] bg-[#F8F0EE] text-[#8B625B]";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium ${style}`}>{value}</span>;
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

function productQuantity(productId: string, variant: string) {
  const record = [...STOCK_RECORDS].reverse().find((entry) => entry.itemType === "Product" && entry.itemId === productId && entry.variant.toLowerCase() === variant.toLowerCase());
  if (record) return record.quantity;
  if (productId === "mp-mini-01") return 14;
  if (productId === "mp-journal-01") return null;
  if (productId === "mp-albums-01" && variant.includes("Signature")) return 16;
  if (productId === "mp-albums-01" && variant.startsWith("A3")) return 9;
  if (productId === "mp-albums-01" && variant.startsWith("A4")) return 32;
  return 12;
}

function comboQuantity(comboSlug: string, optionId: string, optionIndex: number) {
  const matching = [...STOCK_RECORDS].reverse().find((entry) => entry.itemType === "Combo" && entry.itemId === comboSlug && entry.variant.toLowerCase() === optionId.toLowerCase());
  if (matching) return matching.quantity;
  return Math.max(0, 18 - optionIndex * 2);
}

export function AdminStockPage() {
  const [tab, setTab] = useState<"overview" | "history">("overview");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<StockRecord | null>(null);

  const filteredProducts = useMemo(() => PRODUCTS.filter((product) =>
    [product.name, product.category, product.description, ...product.sizeOptions.map((option) => option.label)]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ), [query]);

  const filteredCombos = useMemo(() => COMBO_COLLECTIONS.filter((combo) =>
    [combo.name, combo.tagline, ...combo.options.map((option) => option.comboTitle + " " + option.tierLabel)]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ), [query]);

  const filteredHistory = useMemo(() => STOCK_RECORDS.filter((record) =>
    [record.id, record.itemType, record.itemName, record.variant, record.actor, record.reason, record.changedAt]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ), [query]);

  const selectedProduct = PRODUCTS.find((product) => product.id === selectedId);
  const selectedCombo = COMBO_COLLECTIONS.find((combo) => combo.slug === selectedId);

  const productVariants = (item: Product) => item.sizeOptions.map((option, index) => {
    const quantity = productQuantity(item.id, option.label);
    return { ...option, image: variantImage(item, option.label, index), quantity, status: quantity === null ? "Made to Order" as StockStatus : stockStatus(quantity) };
  });

  if (selectedProduct || selectedCombo) {
    const isCombo = Boolean(selectedCombo);
    const itemName = selectedProduct?.name ?? selectedCombo!.name;
    const itemHistory = STOCK_RECORDS.filter((record) => record.itemId === selectedId);
    return (
      <div className="space-y-6">
        <button type="button" onClick={() => setSelectedId(null)} className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-medium text-[#625A53] hover:bg-[#F7F6F3]">
          <ArrowLeft size={16} /> Back to Stock Management
        </button>
        <section className="admin-card overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr] md:p-6">
            <img src={selectedProduct?.img ?? selectedCombo!.coverImg} alt={itemName} className="h-52 w-full rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover md:h-56" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">{isCombo ? "Combo collection" : selectedProduct!.category}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{itemName}</h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-[#77736D]">{selectedProduct?.description ?? selectedCombo!.tagline}</p>
              <p className="mt-3 text-xs text-[#99938B]">{isCombo ? `${selectedCombo!.options.length} combo variants` : `Product ID: ${selectedProduct!.id}`}</p>
            </div>
          </div>
        </section>

        {selectedProduct ? (
          <section className="space-y-3">
            <div><h2 className="text-lg font-semibold text-[#34312E]">Variants, stock availability and status</h2><p className="mt-1 text-xs text-[#8B8178]">Product variant catalogue details with inventory information.</p></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {productVariants(selectedProduct).map((variant) => (
                <article key={variant.label} className="admin-card overflow-hidden">
                  <img src={variant.image} alt={variant.label} className="h-44 w-full border-b border-[#EEEAE5] bg-[#F7F6F3] object-cover" />
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2"><h3 className="text-sm font-semibold text-[#45413D]">{variant.label}</h3><Status value={variant.status}/></div>
                    <div className="flex items-center justify-between gap-3 text-sm"><span className="text-xs text-[#8B8178]">Catalogue price</span><strong className="text-[#45413D]">{variant.priceOnRequest ? variant.priceLabel || "Contact for Price" : formatINR(variant.price)}</strong></div>
                    <div className="rounded-lg bg-[#F7F6F3] p-3"><p className="text-[11px] text-[#8B8178]">Stock availability</p><p className="mt-1 text-xl font-semibold text-[#34312E]">{variant.quantity === null ? "Made to Order" : `${variant.quantity} units`}</p><p className="mt-1 text-[11px] text-[#77736D]">{variant.quantity === null ? "No physical stock count is maintained for this item." : variant.quantity === 0 ? "Currently unavailable" : variant.quantity <= 10 ? "Replenishment may be required" : "Available for fulfilment"}</p></div>
                  </div>
                </article>
              ))}
            </div>
            {selectedProduct.photoCountPrices && <section className="admin-card p-4 sm:p-5"><h2 className="text-lg font-semibold text-[#34312E]">Photo capacity pricing</h2><div className="mt-4 space-y-4">{Object.entries(selectedProduct.photoCountPrices).map(([size, prices], index) => <div key={size} className="grid gap-3 border-t border-[#EEEAE5] pt-4 sm:grid-cols-[112px_1fr]"><div><img src={variantImage(selectedProduct, size, index)} alt={size} className="h-24 w-28 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] object-cover"/><p className="mt-2 text-xs font-semibold text-[#45413D]">{size}</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(prices).map(([capacity, price]) => <div key={capacity} className="rounded-lg border border-[#EEEAE5] p-3"><p className="text-[11px] text-[#8B8178]">{capacity}</p><p className="mt-1 text-sm font-semibold text-[#45413D]">{formatINR(price)}</p></div>)}</div></div>)}</div></section>}
            {selectedProduct.includedItems?.length ? <section className="admin-card p-5"><h2 className="text-base font-semibold text-[#34312E]">Included details</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[#77736D]">{selectedProduct.includedItems.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
          </section>
        ) : (
          <section className="space-y-3">
            <div><h2 className="text-lg font-semibold text-[#34312E]">Combo variants and stock availability</h2><p className="mt-1 text-xs text-[#8B8178]">Each package option has its own illustrative bundle quantity and availability status.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              {selectedCombo!.options.map((option, index) => {
                const quantity = comboQuantity(selectedCombo!.slug, option.id, index);
                const status = stockStatus(quantity);
                return <article key={option.id} className="admin-card overflow-hidden">
                  <img src={option.img || selectedCombo!.coverImg} alt={option.comboTitle} className="h-48 w-full border-b border-[#EEEAE5] bg-[#F7F6F3] object-cover"/>
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2"><div><h3 className="text-sm font-semibold text-[#45413D]">{option.comboTitle}</h3><p className="mt-1 text-xs text-[#8B8178]">{option.tierLabel}</p></div><Status value={status}/></div>
                    <div className="flex items-center justify-between text-sm"><span className="text-xs text-[#8B8178]">Combo price</span><strong className="text-[#45413D]">{option.priceOnRequest ? option.priceSubtitle || "Price on request" : formatINR(option.price)}</strong></div>
                    <div className="rounded-lg bg-[#F7F6F3] p-3"><p className="text-[11px] text-[#8B8178]">Available bundles</p><p className="mt-1 text-xl font-semibold text-[#34312E]">{quantity} bundles</p></div>
                    <div><p className="text-xs font-semibold text-[#625A53]">Included in this combo</p><ul className="mt-2 space-y-1 text-xs text-[#77736D]">{option.includedItems.map((item, itemIndex) => <li key={itemIndex}>{item.qty} {item.name}{item.size ? ` · ${item.size}` : ""}</li>)}</ul></div>
                    {option.extraNote && <p className="text-xs text-[#8B8178]">{option.extraNote}</p>}
                  </div>
                </article>;
              })}
            </div>
          </section>
        )}

        <section className="admin-card overflow-hidden">
          <div className="border-b border-[#E6E2DC] p-4"><h2 className="text-lg font-semibold text-[#34312E]">Stock history</h2><p className="mt-1 text-xs text-[#8B8178]">Inventory changes recorded for this {isCombo ? "combo collection" : "product"}.</p></div>
          {itemHistory.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead className="bg-[#FAF9F7]"><tr>{["Variant","Previous stock","Current stock","Change","Status","Updated by","Date & time"].map((label)=><th key={label} className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#99938B]">{label}</th>)}</tr></thead><tbody className="divide-y divide-[#EEEAE5]">{itemHistory.map((record)=><tr key={record.id}><td className="px-4 py-3 text-xs text-[#625A53]">{record.variant}</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.previous} bundles/units</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.quantity} bundles/units</td><td className="px-4 py-3 text-xs font-semibold text-[#625A53]">{record.change > 0 ? "+" : ""}{record.change}</td><td className="px-4 py-3"><Status value={record.status}/></td><td className="px-4 py-3 text-xs text-[#625A53]">{record.actor}</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.changedAt}</td></tr>)}</tbody></table></div> : <p className="p-5 text-sm text-[#99938B]">No stock history is recorded for this item in the sample data.</p>}
        </section>
        <p className="text-xs leading-5 text-[#99938B]">Read-only inventory view. Quantities and history shown here are sample records until connected to the central inventory data source.</p>
      </div>
    );
  }

  const trackedProductVariants = PRODUCTS.flatMap((item) => productVariants(item).map((variant) => ({ item, variant })));
  const trackedComboVariants = COMBO_COLLECTIONS.flatMap((combo) => combo.options.map((option, index) => ({ combo, option, quantity: comboQuantity(combo.slug, option.id, index) })));
  const trackedVariantsCount = trackedProductVariants.length + trackedComboVariants.length;
  const lowCount = trackedProductVariants.filter(({ variant }) => variant.status === "Low stock").length + trackedComboVariants.filter(({ quantity }) => stockStatus(quantity) === "Low stock").length;
  const outCount = trackedProductVariants.filter(({ variant }) => variant.status === "Out of stock").length + trackedComboVariants.filter(({ quantity }) => stockStatus(quantity) === "Out of stock").length;
  const totalUnits = trackedProductVariants.reduce((sum, { variant }) => sum + (variant.quantity ?? 0), 0) + trackedComboVariants.reduce((sum, { quantity }) => sum + quantity, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">Inventory</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">Stock Management</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#77736D]">Browse individual products and combo packages with their stock quantities, availability status and change history.</p></div>
        <span className="w-fit rounded-full border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs text-[#77736D]">Read-only · Sample inventory</span>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Total stock units / bundles</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{totalUnits}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Tracked variants</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{trackedVariantsCount}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Low-stock variants</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{lowCount}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Out of stock</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{outCount}</p></div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2"><button onClick={()=>{setTab("overview");setSelectedId(null);setQuery("");}} className={`rounded-lg border px-4 py-2 text-xs font-medium ${tab==="overview"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>Stock Overview</button><button onClick={()=>{setTab("history");setSelectedId(null);setQuery("");}} className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium ${tab==="history"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}><History size={14}/> Stock History</button></div>
        <label className="relative w-full sm:w-80"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#99938B]"/><input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder={tab==="history"?"Search stock history...":"Search products or combos..."} className="w-full rounded-lg border border-[#E6E2DC] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#B9AFA5]"/></label>
      </div>

      {tab === "overview" ? (
        <div className="space-y-8">
          <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#34312E]">Individual Products</h2><span className="text-xs text-[#8B8178]">{filteredProducts.length} products</span></div><div className="grid gap-4 xl:grid-cols-2">{filteredProducts.map((item)=><button key={item.id} onClick={()=>setSelectedId(item.id)} className="admin-card group overflow-hidden text-left transition hover:border-[#CFC5BA] hover:shadow-sm"><div className="flex gap-4 p-4"><img src={item.img} alt={item.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[11px] uppercase tracking-wider text-[#99938B]">{item.category}</p><h3 className="mt-1 font-semibold text-[#34312E]">{item.name}</h3></div><Status value={item.availability}/></div><p className="mt-2 text-xs leading-5 text-[#77736D]">{item.description}</p><div className="mt-3 flex flex-wrap gap-3 text-xs text-[#625A53]"><span>{item.sizeOptions.length} variants</span><span>{productVariants(item).filter((variant)=>variant.status==="Low stock").length} low stock</span><span>{productVariants(item).filter((variant)=>variant.status==="Out of stock").length} out of stock</span></div><span className="mt-2 inline-flex text-xs font-semibold text-[#756B63] group-hover:underline">Open stock details →</span></div></div></button>)}</div>{filteredProducts.length===0&&<p className="text-sm text-[#99938B]">No products match your search.</p>}</section>
          <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#34312E]">Combo Collections</h2><span className="text-xs text-[#8B8178]">{filteredCombos.length} collections</span></div><div className="grid gap-4 xl:grid-cols-2">{filteredCombos.map((combo)=><button key={combo.slug} onClick={()=>setSelectedId(combo.slug)} className="admin-card group overflow-hidden text-left transition hover:border-[#CFC5BA] hover:shadow-sm"><div className="flex gap-4 p-4"><img src={combo.coverImg} alt={combo.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Combo collection</p><h3 className="mt-1 font-semibold text-[#34312E]">{combo.name}</h3></div><Status value="Available"/></div><p className="mt-2 text-xs leading-5 text-[#77736D]">{combo.tagline}</p><div className="mt-3 flex flex-wrap gap-3 text-xs text-[#625A53]"><span>{combo.options.length} variants</span><span>{combo.options.reduce((sum, option, index)=>sum+(stockStatus(comboQuantity(combo.slug,option.id,index))==="Low stock"?1:0),0)} low stock</span><span>{combo.options.reduce((sum, option, index)=>sum+(stockStatus(comboQuantity(combo.slug,option.id,index))==="Out of stock"?1:0),0)} out of stock</span></div><span className="mt-2 inline-flex text-xs font-semibold text-[#756B63] group-hover:underline">Open combo stock details →</span></div></div></button>)}</div>{filteredCombos.length===0&&<p className="text-sm text-[#99938B]">No combos match your search.</p>}</section>
        </div>
      ) : (
        <section className="admin-card overflow-hidden"><div className="border-b border-[#E6E2DC] p-4"><h2 className="font-semibold text-[#34312E]">Stock History</h2><p className="mt-1 text-xs text-[#77736D]">Select a stock-change record to see exactly what was changed, who changed it, the previous and current quantity, and the date and time.</p></div><div className="grid gap-3 p-4 xl:grid-cols-2">{filteredHistory.map((record)=><button key={record.id} onClick={()=>setSelectedHistory(record)} className="rounded-xl border border-[#E6E2DC] bg-white p-4 text-left transition hover:border-[#CFC5BA] hover:bg-[#FCFBFA]"><div className="flex items-start gap-3"><img src={record.itemType==="Product"?(PRODUCTS.find((item)=>item.id===record.itemId)?.img ?? ""):(COMBO_COLLECTIONS.find((item)=>item.slug===record.itemId)?.coverImg ?? "")} alt="" className="h-16 w-16 rounded-lg border border-[#E6E2DC] object-cover"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-[#34312E]">{record.itemName}</p><Status value={record.status}/></div><p className="mt-1 text-xs text-[#77736D]">{record.itemType} · {record.variant} · {record.id}</p><p className="mt-2 text-xs text-[#625A53]">{record.previous} → {record.quantity} {record.itemType==="Combo"?"bundles":"units"} ({record.change>0?"+":""}{record.change})</p><p className="mt-1 text-[11px] text-[#99938B]">{record.actor} · {record.changedAt}</p><span className="mt-2 inline-flex text-xs font-semibold text-[#756B63] group-hover:underline">View change details →</span></div></div></button>)}</div>{filteredHistory.length===0&&<p className="p-8 text-center text-sm text-[#99938B]">No stock history matches your search.</p>}</section>
      )}

      <p className="text-xs leading-5 text-[#99938B]">Manufacturers manage inventory updates. Admin can inspect individual product stock and combo bundle availability, but cannot edit stock from this screen. All quantities and history in this view are illustrative sample records.</p>

      {selectedHistory && <div className="fixed inset-0 z-[90] grid place-items-center bg-[#292725]/40 p-4" onClick={()=>setSelectedHistory(null)}><div role="dialog" aria-modal="true" aria-labelledby="stock-history-title" className="w-full max-w-xl rounded-2xl border border-[#E6E2DC] bg-white p-5 shadow-xl" onClick={(event)=>event.stopPropagation()}><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">Stock change record · {selectedHistory.id}</p><h2 id="stock-history-title" className="mt-1 text-xl font-semibold text-[#34312E]">{selectedHistory.itemName}</h2><p className="mt-1 text-sm text-[#77736D]">{selectedHistory.itemType} · {selectedHistory.variant}</p></div><button onClick={()=>setSelectedHistory(null)} aria-label="Close stock history details" className="rounded-lg p-2 text-[#77736D] hover:bg-[#F4F1ED]"><X size={18}/></button></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] text-[#8B8178]">Previous availability</p><p className="mt-1 text-xl font-semibold text-[#34312E]">{selectedHistory.previous} {selectedHistory.itemType==="Combo"?"bundles":"units"}</p></div><div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] text-[#8B8178]">Current availability</p><p className="mt-1 text-xl font-semibold text-[#34312E]">{selectedHistory.quantity} {selectedHistory.itemType==="Combo"?"bundles":"units"}</p></div><div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] text-[#8B8178]">Quantity changed</p><p className="mt-1 text-xl font-semibold text-[#34312E]">{selectedHistory.change>0?"+":""}{selectedHistory.change} {selectedHistory.itemType==="Combo"?"bundles":"units"}</p></div><div className="rounded-xl border border-[#EEEAE5] p-3"><p className="text-[11px] text-[#8B8178]">Current status</p><div className="mt-2"><Status value={selectedHistory.status}/></div></div></div><div className="mt-4 divide-y divide-[#EEEAE5] rounded-xl border border-[#EEEAE5] px-3"><div className="flex justify-between gap-4 py-3 text-sm"><span className="text-[#8B8178]">Updated by manufacturer</span><strong className="text-right text-[#45413D]">{selectedHistory.actor}</strong></div><div className="flex justify-between gap-4 py-3 text-sm"><span className="text-[#8B8178]">Date and time changed</span><strong className="text-right text-[#45413D]">{selectedHistory.changedAt}</strong></div><div className="flex justify-between gap-4 py-3 text-sm"><span className="text-[#8B8178]">Reason for change</span><strong className="text-right text-[#45413D]">{selectedHistory.reason}</strong></div></div><p className="mt-4 text-[11px] leading-5 text-[#99938B]">This is a sample audit record. In the live inventory system, the previous quantity, updated quantity, manufacturer identity and timestamp must be saved with every stock change.</p><div className="mt-4 flex justify-end"><button onClick={()=>setSelectedHistory(null)} className="rounded-lg bg-[#756B63] px-4 py-2 text-sm font-medium text-white">Close</button></div></div></div>}
    </div>
  );
}
