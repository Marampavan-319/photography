"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, History, Search } from "lucide-react";
import { PRODUCTS, formatINR } from "@/data/catalogue";
import type { Product } from "@/types/store";

type StockRecord = {
  id: string;
  productId: string;
  variant: string;
  quantity: number;
  status: "Available" | "Low stock" | "Out of stock" | "Made to Order";
  previous: number;
  change: number;
  actor: string;
  time: string;
  reason: string;
};

const STOCK_RECORDS: StockRecord[] = [
  { id: "STK-LOG-024", productId: "mp-frames-01", variant: "12 × 8", quantity: 48, status: "Available", previous: 24, change: 24, actor: "Studio North", time: "Dec 11, 2026 · 9:20 AM", reason: "New stock received" },
  { id: "STK-LOG-023", productId: "mp-albums-01", variant: "A3 · 150 Photos", quantity: 0, status: "Out of stock", previous: 5, change: -5, actor: "Print House", time: "Dec 10, 2026 · 4:15 PM", reason: "Orders fulfilled" },
  { id: "STK-LOG-022", productId: "mp-polaroids-01", variant: "10 Photos Package", quantity: 10, status: "Low stock", previous: 0, change: 10, actor: "Memories Lab", time: "Dec 9, 2026 · 1:05 PM", reason: "Restocked" },
  { id: "STK-LOG-021", productId: "mp-frames-01", variant: "12 × 18", quantity: 7, status: "Low stock", previous: 12, change: -5, actor: "Studio North", time: "Dec 8, 2026 · 3:35 PM", reason: "Orders fulfilled" },
  { id: "STK-LOG-020", productId: "mp-albums-01", variant: "A4 · 100 Photos", quantity: 32, status: "Available", previous: 20, change: 12, actor: "Print House", time: "Dec 7, 2026 · 11:10 AM", reason: "New stock received" },
  { id: "STK-LOG-019", productId: "mp-calendars-01", variant: "3 Pages", quantity: 18, status: "Available", previous: 25, change: -7, actor: "Memories Lab", time: "Dec 6, 2026 · 2:45 PM", reason: "Orders fulfilled" },
  { id: "STK-LOG-018", productId: "mp-calendars-01", variant: "6 Pages", quantity: 0, status: "Out of stock", previous: 4, change: -4, actor: "Memories Lab", time: "Dec 5, 2026 · 5:05 PM", reason: "Orders fulfilled" },
];

function stockStatus(quantity: number) {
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

function quantityFor(productId: string, variant: string) {
  const exact = STOCK_RECORDS.find((record) => record.productId === productId && record.variant.toLowerCase() === variant.toLowerCase());
  if (exact) return exact.quantity;
  const productRecords = STOCK_RECORDS.filter((record) => record.productId === productId);
  if (productId === "mp-mini-01") return 14;
  if (productId === "mp-journal-01") return null;
  if (productId === "mp-albums-01" && variant.includes("Signature")) return 16;
  if (productId === "mp-albums-01" && variant.startsWith("A3")) return 9;
  if (productId === "mp-albums-01" && variant.startsWith("A4")) return 32;
  return productRecords.length ? productRecords[0].quantity : 12;
}

export function AdminStockPage() {
  const [tab, setTab] = useState<"overview" | "history">("overview");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);

  const filteredProducts = useMemo(() => PRODUCTS.filter((product) =>
    [product.name, product.category, product.description, ...product.sizeOptions.map((option) => option.label)]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ), [query]);

  const filteredHistory = useMemo(() => STOCK_RECORDS.filter((record) => {
    const product = PRODUCTS.find((item) => item.id === record.productId);
    return [record.id, record.variant, record.actor, record.reason, product?.name ?? ""]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase());
  }), [query]);

  const selectedProduct = PRODUCTS.find((product) => product.id === selectedId);
  const selectedHistory = STOCK_RECORDS.find((record) => record.id === selectedHistoryId);
  const historyProduct = selectedHistory ? PRODUCTS.find((product) => product.id === selectedHistory.productId) : undefined;
  const product = selectedProduct || historyProduct;

  const allVariants = (item: Product) => item.sizeOptions.map((option, index) => {
    const quantity = quantityFor(item.id, option.label);
    return { ...option, image: variantImage(item, option.label, index), quantity, status: quantity === null ? "Made to Order" : stockStatus(quantity) };
  });

  if (product) {
    const variants = allVariants(product);
    const history = STOCK_RECORDS.filter((record) => record.productId === product.id);
    return (
      <div className="space-y-6">
        <button type="button" onClick={() => { setSelectedId(null); setSelectedHistoryId(null); }} className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-medium text-[#625A53] hover:bg-[#F7F6F3]">
          <ArrowLeft size={16} /> Back to Stock Management
        </button>

        <section className="admin-card overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr] md:p-6">
            <img src={product.img} alt={product.name} className="h-52 w-full rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover md:h-56" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">{product.category}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{product.name}</h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-[#77736D]">{product.description}</p>
              <p className="mt-3 text-base font-semibold text-[#45413D]">{product.priceOnRequest ? product.priceLabel || "Contact for Price" : `From ${formatINR(product.price)}`}</p>
              <p className="mt-3 text-xs text-[#99938B]">Product ID: {product.id}</p>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <div><h2 className="text-lg font-semibold text-[#34312E]">Variants, stock availability and status</h2><p className="mt-1 text-xs text-[#8B8178]">Every variant shows the same catalogue details as Products & Combos, with inventory information added.</p></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {variants.map((variant) => (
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
        </section>

        {product.photoCountPrices && <section className="admin-card p-4 sm:p-5"><h2 className="text-lg font-semibold text-[#34312E]">Photo capacity pricing</h2><div className="mt-4 space-y-4">{Object.entries(product.photoCountPrices).map(([size, prices], index) => <div key={size} className="grid gap-3 border-t border-[#EEEAE5] pt-4 sm:grid-cols-[112px_1fr]"><div><img src={variantImage(product, size, index)} alt={size} className="h-24 w-28 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] object-cover"/><p className="mt-2 text-xs font-semibold text-[#45413D]">{size}</p></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(prices).map(([capacity, price]) => <div key={capacity} className="rounded-lg border border-[#EEEAE5] p-3"><p className="text-[11px] text-[#8B8178]">{capacity}</p><p className="mt-1 text-sm font-semibold text-[#45413D]">{formatINR(price)}</p></div>)}</div></div>)}</div></section>}

        {product.includedItems?.length ? <section className="admin-card p-5"><h2 className="text-base font-semibold text-[#34312E]">Description / included details</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[#77736D]">{product.includedItems.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}

        <section className="admin-card overflow-hidden">
          <div className="border-b border-[#E6E2DC] p-4"><h2 className="text-lg font-semibold text-[#34312E]">Stock history</h2><p className="mt-1 text-xs text-[#8B8178]">Previous and updated quantities, change reason, responsible manufacturer and timestamp.</p></div>
          {history.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead className="bg-[#FAF9F7]"><tr>{["History ID","Variant","Previous stock","Updated stock","Change","Status","Updated by","Date & time","Reason"].map((label)=><th key={label} className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#99938B]">{label}</th>)}</tr></thead><tbody className="divide-y divide-[#EEEAE5]">{history.map((record)=><tr key={record.id}><td className="px-4 py-3 text-xs font-semibold text-[#45413D]">{record.id}</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.variant}</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.previous} units</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.quantity} units</td><td className="px-4 py-3 text-xs font-semibold text-[#625A53]">{record.change > 0 ? "+" : ""}{record.change} units</td><td className="px-4 py-3"><Status value={record.status}/></td><td className="px-4 py-3 text-xs text-[#625A53]">{record.actor}</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.time}</td><td className="px-4 py-3 text-xs text-[#625A53]">{record.reason}</td></tr>)}</tbody></table></div> : <p className="p-5 text-sm text-[#99938B]">No stock history is recorded for this product in the sample data.</p>}
        </section>
        {selectedHistory && <section className="admin-card p-5"><div className="flex items-center gap-2"><History size={17} className="text-[#756B63]"/><h2 className="font-semibold text-[#34312E]">Selected stock history record</h2></div><div className="mt-3 grid gap-3 sm:grid-cols-2">{Object.entries({ "History ID":selectedHistory.id, "Variant":selectedHistory.variant, "Previous stock":`${selectedHistory.previous} units`, "Updated stock":`${selectedHistory.quantity} units`, "Change":`${selectedHistory.change > 0 ? "+" : ""}${selectedHistory.change} units`, "Current status":selectedHistory.status, "Updated by":selectedHistory.actor, "Date & time":selectedHistory.time, "Reason":selectedHistory.reason }).map(([label,value])=><div key={label} className="rounded-lg border border-[#EEEAE5] p-3"><p className="text-[11px] text-[#8B8178]">{label}</p><p className="mt-1 text-sm font-semibold text-[#45413D]">{value}</p></div>)}</div></section>}
        <p className="text-xs leading-5 text-[#99938B]">Read-only inventory view. Quantities and history shown here are sample records until connected to the central inventory data source.</p>
      </div>
    );
  }

  const trackedVariants = PRODUCTS.flatMap((item) => allVariants(item).map((variant) => ({ product: item, variant })));
  const lowCount = trackedVariants.filter(({ variant }) => variant.status === "Low stock").length;
  const outCount = trackedVariants.filter(({ variant }) => variant.status === "Out of stock").length;
  const totalUnits = trackedVariants.reduce((sum, { variant }) => sum + (variant.quantity ?? 0), 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">Inventory</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">Stock Management</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-[#77736D]">Browse products and variants with their catalogue details, stock quantities, availability status and stock history.</p></div>
        <span className="w-fit rounded-full border border-[#E6E2DC] bg-white px-3 py-1.5 text-xs text-[#77736D]">Read-only · Sample inventory</span>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Total stock units</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{totalUnits}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Tracked variants</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{trackedVariants.length}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Low-stock variants</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{lowCount}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Out of stock</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{outCount}</p></div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2"><button onClick={()=>setTab("overview")} className={`rounded-lg border px-4 py-2 text-xs font-medium ${tab==="overview"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}>Stock Overview</button><button onClick={()=>setTab("history")} className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium ${tab==="history"?"border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]":"border-[#E6E2DC] bg-white text-[#77736D]"}`}><History size={14}/> Stock History</button></div>
        <label className="relative w-full sm:w-80"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#99938B]"/><input value={query} onChange={(event)=>setQuery(event.target.value)} placeholder={tab==="history"?"Search stock history...":"Search products or variants..."} className="w-full rounded-lg border border-[#E6E2DC] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#B9AFA5]"/></label>
      </div>

      {tab === "overview" ? <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#34312E]">Individual Products</h2><span className="text-xs text-[#8B8178]">{filteredProducts.length} products</span></div><div className="grid gap-4 xl:grid-cols-2">{filteredProducts.map((item)=><button key={item.id} onClick={()=>setSelectedId(item.id)} className="admin-card group overflow-hidden text-left transition hover:border-[#CFC5BA] hover:shadow-sm"><div className="flex gap-4 p-4"><img src={item.img} alt={item.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[11px] uppercase tracking-wider text-[#99938B]">{item.category}</p><h3 className="mt-1 font-semibold text-[#34312E]">{item.name}</h3></div><Status value={item.availability}/></div><p className="mt-2 text-xs leading-5 text-[#77736D]">{item.description}</p><div className="mt-3 flex flex-wrap gap-3 text-xs text-[#625A53]"><span>{item.sizeOptions.length} variants</span><span>{allVariants(item).filter((variant)=>variant.status==="Low stock").length} low stock</span><span>{allVariants(item).filter((variant)=>variant.status==="Out of stock").length} out of stock</span></div><span className="mt-2 inline-flex text-xs font-semibold text-[#756B63] group-hover:underline">Open stock details →</span></div></div></button>)}</div></section> : <section className="admin-card overflow-hidden"><div className="border-b border-[#E6E2DC] p-4"><h2 className="font-semibold text-[#34312E]">Stock History</h2><p className="mt-1 text-xs text-[#77736D]">Select any history entry to open the full product, variant, stock status, availability and complete history details.</p></div><div className="grid gap-3 p-4 xl:grid-cols-2">{filteredHistory.map((record)=><button key={record.id} onClick={()=>setSelectedHistoryId(record.id)} className="rounded-xl border border-[#E6E2DC] bg-white p-4 text-left transition hover:border-[#CFC5BA] hover:bg-[#FCFBFA]"><div className="flex items-start gap-3"><img src={PRODUCTS.find((item)=>item.id===record.productId)?.img} alt="" className="h-16 w-16 rounded-lg border border-[#E6E2DC] object-cover"/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-[#34312E]">{PRODUCTS.find((item)=>item.id===record.productId)?.name}</p><Status value={record.status}/></div><p className="mt-1 text-xs text-[#77736D]">{record.variant} · {record.id}</p><p className="mt-2 text-xs text-[#625A53]">{record.previous} → {record.quantity} units ({record.change>0?"+":""}{record.change})</p><p className="mt-1 text-[11px] text-[#99938B]">{record.actor} · {record.time} · {record.reason}</p><span className="mt-2 inline-flex text-xs font-semibold text-[#756B63] group-hover:underline">Open full stock details →</span></div></div></button>)}</div>{filteredHistory.length===0&&<p className="p-8 text-center text-sm text-[#99938B]">No stock history matches your search.</p>}</section>}

      <p className="text-xs leading-5 text-[#99938B]">Manufacturers manage inventory updates. Admin can inspect the shared product information, quantities, availability, statuses and audit history, but cannot edit stock from this screen.</p>
    </div>
  );
}
