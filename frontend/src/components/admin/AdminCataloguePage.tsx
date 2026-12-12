"use client";

import { useMemo, useState } from "react";
import { COMBO_COLLECTIONS } from "@/data/combos";
import { CATEGORIES, PRODUCTS, formatINR } from "@/data/catalogue";

type CatalogueTab = "All" | "Products" | "Combos";

export function AdminCataloguePage() {
  const [tab, setTab] = useState<CatalogueTab>("All");
  const [query, setQuery] = useState("");

  const productRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return PRODUCTS.filter((product) =>
      !term ||
      [product.name, product.category, product.description, ...product.optionGroups.flatMap((group) => group.choices)]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [query]);

  const comboRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return COMBO_COLLECTIONS.filter((combo) =>
      !term ||
      [combo.name, combo.tagline, ...combo.options.flatMap((option) => [
        option.tierLabel,
        option.comboTitle,
        ...option.includedItems.map((item) => item.name),
      ])]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [query]);

  const showProducts = tab !== "Combos";
  const showCombos = tab !== "Products";

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">Shared catalogue</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">Products &amp; Combos</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-[#77736D]">
            This is the live catalogue source used by the Customer, Ambassador and Manufacturer portals. Product changes are made by the Team Leader in the shared catalogue code, not from this page.
          </p>
        </div>
        <span className="w-fit rounded-full border border-[#D8E5D9] bg-[#F1F7F1] px-3 py-1.5 text-xs font-medium text-[#496B4C]">Shared source · Read only</span>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Individual products</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{PRODUCTS.length}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Product categories</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{CATEGORIES.length}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#8B8178]">Studio combo collections</p><p className="mt-1 text-2xl font-semibold text-[#34312E]">{COMBO_COLLECTIONS.length}</p></div>
      </div>

      <section className="admin-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(["All", "Products", "Combos"] as CatalogueTab[]).map((item) => (
              <button key={item} type="button" onClick={() => setTab(item)} className={`rounded-lg border px-4 py-2 text-xs font-medium ${tab === item ? "border-[#B9AFA5] bg-[#EFEBE6] text-[#5E5751]" : "border-[#E6E2DC] bg-white text-[#77736D] hover:bg-[#F7F6F3]"}`}>
                {item}
              </button>
            ))}
          </div>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, variants or combos..." className="w-full rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-xs outline-none focus:border-[#B9AFA5] sm:w-80" />
        </div>
      </section>

      {showProducts && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#34312E]">Individual Products</h2><span className="text-xs text-[#8B8178]">{productRows.length} products</span></div>
          <div className="grid gap-4 xl:grid-cols-2">
            {productRows.map((product) => (
              <article key={product.id} className="admin-card overflow-hidden">
                <div className="flex gap-4 p-4">
                  <img src={product.img} alt={product.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[11px] uppercase tracking-wider text-[#99938B]">{product.category}</p><h3 className="mt-1 font-semibold text-[#34312E]">{product.name}</h3></div><span className="rounded-full border border-[#E6E2DC] px-2.5 py-1 text-[10px] text-[#77736D]">{product.availability}</span></div>
                    <p className="mt-2 text-xs leading-5 text-[#77736D]">{product.description}</p>
                    <p className="mt-2 text-xs font-semibold text-[#625A53]">{product.priceOnRequest ? product.priceLabel || "Contact for Price" : `From ${formatINR(product.price)}`}</p>
                  </div>
                </div>
                <details className="border-t border-[#EEEAE5]">
                  <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-[#625A53] hover:bg-[#FAF9F7]">View variants, prices and product details</summary>
                  <div className="space-y-3 px-4 pb-4">
                    {product.sizeOptions.length > 0 && <div><p className="mb-2 text-xs font-semibold text-[#45413D]">Variants / Size options</p><div className="overflow-x-auto"><table className="w-full text-left text-xs"><tbody className="divide-y divide-[#EEEAE5]">{product.sizeOptions.map((option) => <tr key={option.label}><td className="py-2 pr-3 text-[#625A53]">{option.label}</td><td className="py-2 text-right font-semibold text-[#45413D]">{option.priceOnRequest ? option.priceLabel || "Contact for Price" : formatINR(option.price)}</td></tr>)}</tbody></table></div></div>}
                    {product.photoCountPrices && <div><p className="mb-2 text-xs font-semibold text-[#45413D]">Photo capacity pricing</p><div className="overflow-x-auto"><table className="w-full min-w-[360px] text-xs"><thead><tr className="border-b border-[#EEEAE5] text-[#99938B]"><th className="py-2 text-left">Size</th>{Object.keys(Object.values(product.photoCountPrices)[0] || {}).map((capacity) => <th key={capacity} className="px-2 py-2 text-right">{capacity}</th>)}</tr></thead><tbody>{Object.entries(product.photoCountPrices).map(([size, prices]) => <tr key={size} className="border-b border-[#EEEAE5]"><td className="py-2 font-medium text-[#625A53]">{size}</td>{Object.keys(Object.values(product.photoCountPrices!)[0] || {}).map((capacity) => <td key={capacity} className="px-2 py-2 text-right text-[#625A53]">{prices[capacity] !== undefined ? formatINR(prices[capacity]) : "—"}</td>)}</tr>)}</tbody></table></div></div>}
                    <div><p className="mb-1 text-xs font-semibold text-[#45413D]">Description / included details</p><ul className="list-disc space-y-1 pl-4 text-xs text-[#77736D]">{(product.includedItems || []).map((item) => <li key={item}>{item}</li>)}</ul></div>
                    <div className="text-[11px] text-[#8B8178]">Product ID: {product.id}</div>
                  </div>
                </details>
              </article>
            ))}
          </div>
        </section>
      )}

      {showCombos && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#34312E]">Featured Studio Editions / Combos</h2><span className="text-xs text-[#8B8178]">{comboRows.length} collections</span></div>
          <div className="grid gap-4 xl:grid-cols-2">
            {comboRows.map((combo) => (
              <article key={combo.slug} className="admin-card overflow-hidden">
                <div className="flex gap-4 p-4">
                  <img src={combo.coverImg} alt={combo.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover" />
                  <div className="min-w-0 flex-1"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Studio Combo</p><h3 className="mt-1 font-semibold text-[#34312E]">{combo.name}</h3><p className="mt-1 text-xs leading-5 text-[#77736D]">{combo.tagline}</p><p className="mt-2 text-xs font-semibold text-[#625A53]">{combo.options.some((option) => !option.priceOnRequest) ? `From ${formatINR(Math.min(...combo.options.filter((option) => !option.priceOnRequest).map((option) => option.price)))}` : "Price on Request"}</p></div>
                </div>
                <details className="border-t border-[#EEEAE5]">
                  <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-[#625A53] hover:bg-[#FAF9F7]">View combo tiers, included products, prices and photo requirements</summary>
                  <div className="space-y-4 px-4 pb-4">
                    {combo.options.map((option) => (
                      <div key={option.id} className="rounded-xl border border-[#EEEAE5] p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="text-sm font-semibold text-[#45413D]">{option.tierLabel}{option.comboTitle && option.comboTitle !== option.tierLabel ? ` · ${option.comboTitle}` : ""}</h4><p className="mt-1 text-xs text-[#77736D]">{option.priceSubtitle || option.extraNote || "Combo option"}</p></div><span className="text-sm font-semibold text-[#45413D]">{option.priceOnRequest ? option.priceSubtitle || "Price on Request" : formatINR(option.price)}</span></div>
                        <p className="mb-1 mt-3 text-xs font-semibold text-[#625A53]">Included items</p>
                        <ul className="list-disc space-y-1 pl-4 text-xs text-[#77736D]">{option.includedItems.map((item, index) => <li key={index}>{item.qty} × {item.name}{item.size ? ` · ${item.size}` : ""}</li>)}</ul>
                        {option.upgradeOption && <p className="mt-2 text-xs text-[#625A53]">Upgrade: {option.upgradeOption.label} · +{formatINR(option.upgradeOption.extraPrice)}</p>}
                        {option.photoRequirements.length > 0 && <div className="mt-3"><p className="mb-1 text-xs font-semibold text-[#625A53]">Customer photo requirements</p><ul className="list-disc space-y-1 pl-4 text-xs text-[#77736D]">{option.photoRequirements.map((requirement) => <li key={requirement.id}>{requirement.label}: {requirement.minRequiredCount ?? requirement.requiredCount} to {requirement.requiredCount} photo(s)</li>)}</ul></div>}
                        {option.albumNote && <p className="mt-2 text-xs text-[#77736D]">{option.albumNote}</p>}
                      </div>
                    ))}
                    <p className="text-[11px] text-[#8B8178]">Combo ID: {combo.slug}</p>
                  </div>
                </details>
              </article>
            ))}
          </div>
        </section>
      )}

      {((showProducts && productRows.length === 0) || (showCombos && comboRows.length === 0 && !showProducts)) && <div className="admin-card p-8 text-center text-sm text-[#77736D]">No catalogue items match your search.</div>}
      <p className="text-xs leading-5 text-[#99938B]">Read-only catalogue view. To change a product or combo, the Team Leader updates the shared source files in the project. All portals that use the shared catalogue then receive the same updated details on the next application build/deployment.</p>
    </div>
  );
}
