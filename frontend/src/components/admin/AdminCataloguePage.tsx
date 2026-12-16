"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { COMBO_COLLECTIONS, updateComboCatalogue } from "@/data/combos";
import { CATEGORIES, PRODUCTS, formatINR, updateProductCatalogue } from "@/data/catalogue";
import type { Product } from "@/types/store";

type CatalogueTab = "All" | "Products" | "Combos";
type SelectedItem =
  | { type: "product"; id: string }
  | { type: "combo"; id: string }
  | null;

function variantImage(product: Product, label: string, index: number) {
  const direct = product.sizeOptions.find((opt) => opt.label === label)?.img;
  if (direct) return direct;
  const normalized = label.toLowerCase();
  const gallery = product.gallery?.filter(Boolean) ?? [];
  const matching = gallery.find((image) => {
    const file = image.toLowerCase();
    return (
      (normalized.includes("12 × 18") && file.includes("12x18")) ||
      (normalized.includes("12 × 8") && file.includes("12x8")) ||
      (normalized.includes("6 page") && file.includes("6p")) ||
      (normalized.includes("3 page") && file.includes("3p")) ||
      (normalized.includes("signature") && file.includes("signature")) ||
      (normalized.includes("a3") && (file.includes("premium") || file.includes("a3"))) ||
      (normalized.includes("a4") && file.includes("a4")) ||
      (normalized.includes("daddy") && file.includes("dads")) ||
      (normalized.includes("mom") && file.includes("moms")) ||
      (normalized.includes("family") && file.includes("family"))
    );
  });
  return matching || gallery[index] || product.img;
}

function Price({ value, priceOnRequest, priceLabel }: { value: number; priceOnRequest?: boolean; priceLabel?: string }) {
  return <>{priceOnRequest ? priceLabel || "Contact for Price" : formatINR(value)}</>;
}

export function AdminCataloguePage() {
  const [tab, setTab] = useState<CatalogueTab>("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [editing, setEditing] = useState(false);
  const [draftJson, setDraftJson] = useState("");
  const [editorError, setEditorError] = useState("");
  const [catalogueVersion, setCatalogueVersion] = useState(0);

  function beginEditing(item: Product | (typeof COMBO_COLLECTIONS)[number]) {
    setDraftJson(JSON.stringify(item, null, 2));
    setEditorError("");
    setEditing(true);
  }

  function saveEditedItem() {
    try {
      const parsed: unknown = JSON.parse(draftJson);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setEditorError("Enter a valid catalogue object.");
        return;
      }
      const result = selected?.type === "product"
        ? updateProductCatalogue(parsed as Product)
        : selected?.type === "combo"
          ? updateComboCatalogue(parsed as (typeof COMBO_COLLECTIONS)[number])
          : { ok: false as const, error: "Select a catalogue item first." };
      if (!result.ok) {
        setEditorError(result.error);
        return;
      }
      setEditing(false);
      setEditorError("");
      setCatalogueVersion((version) => version + 1);
    } catch {
      setEditorError("The details are not valid JSON. Check the format and try again.");
    }
  }

  const productRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return PRODUCTS.filter((product) =>
      !term ||
      [product.name, product.category, product.description, ...product.optionGroups.flatMap((group) => group.choices)]
        .join(" ").toLowerCase().includes(term)
    );
  }, [query, catalogueVersion]);

  const comboRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    return COMBO_COLLECTIONS.filter((combo) =>
      !term ||
      [combo.name, combo.tagline, ...combo.options.flatMap((option) => [
        option.tierLabel, option.comboTitle, ...option.includedItems.map((item) => item.name),
      ])].join(" ").toLowerCase().includes(term)
    );
  }, [query, catalogueVersion]);

  const selectedProduct = selected?.type === "product"
    ? PRODUCTS.find((product) => product.id === selected.id)
    : undefined;
  const selectedCombo = selected?.type === "combo"
    ? COMBO_COLLECTIONS.find((combo) => combo.slug === selected.id)
    : undefined;

  if (selectedProduct) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => { setSelected(null); setEditing(false); }} className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-medium text-[#625A53] hover:bg-[#F7F6F3]">
            <ArrowLeft size={16} /> Back to Products &amp; Combos
          </button>
          <button type="button" onClick={() => beginEditing(selectedProduct)} className="rounded-lg bg-[#756B63] px-4 py-2 text-sm font-semibold text-white hover:bg-[#625A53]">Edit full product details</button>
        </div>
        {editing && (
          <section className="admin-card space-y-3 p-4">
            <div><h2 className="font-semibold text-[#34312E]">Edit complete product record</h2><p className="mt-1 text-xs leading-5 text-[#77736D]">You can update all product fields, including images, gallery, prices, size variants, photo-capacity pricing, descriptions and availability. Keep the existing product ID unchanged.</p></div>
            <textarea value={draftJson} onChange={(event) => setDraftJson(event.target.value)} rows={22} spellCheck={false} className="w-full rounded-lg border border-[#D9D2CA] bg-[#FCFBFA] p-3 font-mono text-xs leading-5 text-[#34312E] outline-none focus:border-[#8B8178]" />
            {editorError && <p role="alert" className="text-sm text-red-700">{editorError}</p>}
            <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { setEditing(false); setEditorError(""); }} className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-sm text-[#625A53]">Cancel</button><button type="button" onClick={saveEditedItem} className="rounded-lg bg-[#756B63] px-4 py-2 text-sm font-semibold text-white">Save product changes</button></div>
          </section>
        )}

        <section className="admin-card overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr] md:p-6">
            <img src={selectedProduct.img} alt={selectedProduct.name} className="h-52 w-full rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover md:h-56" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">{selectedProduct.category}</p>
              <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-2xl font-semibold tracking-tight text-[#34312E]">{selectedProduct.name}</h1>
                <span className="rounded-full border border-[#E6E2DC] px-3 py-1.5 text-xs text-[#77736D]">{selectedProduct.availability}</span>
              </div>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-[#77736D]">{selectedProduct.description}</p>
              <p className="mt-3 text-base font-semibold text-[#45413D]">
                {selectedProduct.priceOnRequest ? selectedProduct.priceLabel || "Contact for Price" : `From ${formatINR(selectedProduct.price)}`}
              </p>
              <p className="mt-3 text-xs text-[#99938B]">Product ID: {selectedProduct.id}</p>
            </div>
          </div>
        </section>

        {selectedProduct.sizeOptions.length > 0 && (
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-[#34312E]">Variants / Size options</h2>
              <p className="mt-1 text-xs text-[#8B8178]">Each option includes its catalogue image and current price.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {selectedProduct.sizeOptions.map((option, index) => (
                <article key={option.label} className="admin-card overflow-hidden">
                  <img src={variantImage(selectedProduct, option.label, index)} alt={option.label} className="h-44 w-full border-b border-[#EEEAE5] bg-[#F7F6F3] object-cover" />
                  <div className="flex items-center justify-between gap-3 p-4">
                    <h3 className="text-sm font-semibold text-[#45413D]">{option.label}</h3>
                    <p className="text-sm font-semibold text-[#45413D]"><Price value={option.price} priceOnRequest={option.priceOnRequest} priceLabel={option.priceLabel} /></p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {selectedProduct.photoCountPrices && (
          <section className="admin-card p-4 sm:p-5">
            <h2 className="text-lg font-semibold text-[#34312E]">Photo capacity pricing</h2>
            <p className="mt-1 text-xs text-[#8B8178]">The image for each size is shown beside its capacity prices.</p>
            <div className="mt-4 space-y-4">
              {Object.entries(selectedProduct.photoCountPrices).map(([size, prices], index) => (
                <div key={size} className="grid gap-3 border-t border-[#EEEAE5] pt-4 sm:grid-cols-[112px_1fr]">
                  <div>
                    <img src={variantImage(selectedProduct, size, index)} alt={size} className="h-24 w-28 rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] object-cover" />
                    <p className="mt-2 text-xs font-semibold text-[#45413D]">{size}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(prices).map(([capacity, price]) => (
                      <div key={capacity} className="rounded-lg border border-[#EEEAE5] p-3">
                        <p className="text-[11px] text-[#8B8178]">{capacity}</p>
                        <p className="mt-1 text-sm font-semibold text-[#45413D]">{formatINR(price)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {selectedProduct.includedItems && selectedProduct.includedItems.length > 0 && (
          <section className="admin-card p-5">
            <h2 className="text-base font-semibold text-[#34312E]">Description / included details</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[#77736D]">
              {selectedProduct.includedItems.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        )}
        <p className="text-xs leading-5 text-[#99938B]">Shared catalogue record. Saved edits are reflected in the other portal views during this running application session.</p>
      </div>
    );
  }

  if (selectedCombo) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => { setSelected(null); setEditing(false); }} className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2 text-sm font-medium text-[#625A53] hover:bg-[#F7F6F3]">
            <ArrowLeft size={16} /> Back to Products &amp; Combos
          </button>
          <button type="button" onClick={() => beginEditing(selectedCombo)} className="rounded-lg bg-[#756B63] px-4 py-2 text-sm font-semibold text-white hover:bg-[#625A53]">Edit full combo details</button>
        </div>
        {editing && (
          <section className="admin-card space-y-3 p-4">
            <div><h2 className="font-semibold text-[#34312E]">Edit complete combo record</h2><p className="mt-1 text-xs leading-5 text-[#77736D]">You can update all combo fields, including cover and option images, tier prices, included items, upgrades, photo requirements and descriptions. Keep the existing combo slug unchanged.</p></div>
            <textarea value={draftJson} onChange={(event) => setDraftJson(event.target.value)} rows={22} spellCheck={false} className="w-full rounded-lg border border-[#D9D2CA] bg-[#FCFBFA] p-3 font-mono text-xs leading-5 text-[#34312E] outline-none focus:border-[#8B8178]" />
            {editorError && <p role="alert" className="text-sm text-red-700">{editorError}</p>}
            <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { setEditing(false); setEditorError(""); }} className="rounded-lg border border-[#E6E2DC] px-4 py-2 text-sm text-[#625A53]">Cancel</button><button type="button" onClick={saveEditedItem} className="rounded-lg bg-[#756B63] px-4 py-2 text-sm font-semibold text-white">Save combo changes</button></div>
          </section>
        )}

        <section className="admin-card overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr] md:p-6">
            <img src={selectedCombo.coverImg} alt={selectedCombo.name} className="h-52 w-full rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover md:h-56" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">Studio Combo</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">{selectedCombo.name}</h1>
              <p className="mt-3 text-sm leading-6 text-[#77736D]">{selectedCombo.tagline}</p>
              <p className="mt-3 text-xs text-[#99938B]">Combo ID: {selectedCombo.slug}</p>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-[#34312E]">Combo variants and pricing</h2>
            <p className="mt-1 text-xs text-[#8B8178]">Each tier displays its own catalogue image, inclusions and requirements.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {selectedCombo.options.map((option) => (
              <article key={option.id} className="admin-card overflow-hidden">
                <div className="grid gap-4 p-4 md:grid-cols-[180px_1fr]">
                  <img src={option.img || selectedCombo.coverImg} alt={option.comboTitle || option.tierLabel} className="h-44 w-full rounded-lg border border-[#E6E2DC] bg-[#F7F6F3] object-cover" />
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-[#34312E]">{option.tierLabel}{option.comboTitle && option.comboTitle !== option.tierLabel ? ` · ${option.comboTitle}` : ""}</h3>
                        <p className="mt-1 text-xs leading-5 text-[#77736D]">{option.priceSubtitle || option.extraNote || "Combo option"}</p>
                      </div>
                      <p className="text-base font-semibold text-[#45413D]"><Price value={option.price} priceOnRequest={option.priceOnRequest} priceLabel={option.priceSubtitle} /></p>
                    </div>
                    <h4 className="mb-2 mt-4 text-xs font-semibold text-[#45413D]">Included items</h4>
                    <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-[#77736D]">
                      {option.includedItems.map((item, index) => <li key={index}>{item.qty} × {item.name}{item.size ? ` · ${item.size}` : ""}</li>)}
                    </ul>
                    {option.upgradeOption && <p className="mt-3 text-xs text-[#625A53]">Upgrade: {option.upgradeOption.label} · +{formatINR(option.upgradeOption.extraPrice)}</p>}
                    {option.photoRequirements.length > 0 && (
                      <div className="mt-3">
                        <h4 className="mb-1 text-xs font-semibold text-[#45413D]">Customer photo requirements</h4>
                        <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-[#77736D]">
                          {option.photoRequirements.map((requirement) => <li key={requirement.id}>{requirement.label}: {requirement.minRequiredCount ?? requirement.requiredCount} to {requirement.requiredCount} photo(s)</li>)}
                        </ul>
                      </div>
                    )}
                    {option.albumNote && <p className="mt-3 text-xs text-[#77736D]">{option.albumNote}</p>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
        <p className="text-xs leading-5 text-[#99938B]">Shared catalogue record. Saved edits are reflected in the other portal views during this running application session.</p>
      </div>
    );
  }

  const showProducts = tab !== "Combos";
  const showCombos = tab !== "Products";

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#8B8178]">Shared catalogue</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#34312E]">Products &amp; Combos</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-[#77736D]">
            Browse the shared catalogue used by the Customer, Ambassador and Manufacturer portals. Open any item to inspect its images, variants, prices and full details.
          </p>
        </div>
        <span className="w-fit rounded-full border border-[#D8E5D9] bg-[#F1F7F1] px-3 py-1.5 text-xs font-medium text-[#496B4C]">Shared editable catalogue</span>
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
          <label className="relative w-full sm:w-80">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#99938B]" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, variants or combos..." className="w-full rounded-lg border border-[#E6E2DC] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#B9AFA5]" />
          </label>
        </div>
      </section>

      {showProducts && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#34312E]">Individual Products</h2><span className="text-xs text-[#8B8178]">{productRows.length} products</span></div>
          <div className="grid gap-4 xl:grid-cols-2">
            {productRows.map((product) => (
              <button key={product.id} type="button" onClick={() => setSelected({ type: "product", id: product.id })} className="admin-card group overflow-hidden text-left transition hover:border-[#CFC5BA] hover:shadow-sm">
                <div className="flex gap-4 p-4">
                  <img src={product.img} alt={product.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[11px] uppercase tracking-wider text-[#99938B]">{product.category}</p><h3 className="mt-1 font-semibold text-[#34312E]">{product.name}</h3></div><span className="rounded-full border border-[#E6E2DC] px-2.5 py-1 text-[10px] text-[#77736D]">{product.availability}</span></div>
                    <p className="mt-2 text-xs leading-5 text-[#77736D]">{product.description}</p>
                    <p className="mt-2 text-xs font-semibold text-[#625A53]">{product.priceOnRequest ? product.priceLabel || "Contact for Price" : `From ${formatINR(product.price)}`}</p>
                    <span className="mt-2 inline-flex text-xs font-semibold text-[#756B63] group-hover:underline">Open product details →</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {showCombos && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#34312E]">Featured Studio Editions / Combos</h2><span className="text-xs text-[#8B8178]">{comboRows.length} collections</span></div>
          <div className="grid gap-4 xl:grid-cols-2">
            {comboRows.map((combo) => (
              <button key={combo.slug} type="button" onClick={() => setSelected({ type: "combo", id: combo.slug })} className="admin-card group overflow-hidden text-left transition hover:border-[#CFC5BA] hover:shadow-sm">
                <div className="flex gap-4 p-4">
                  <img src={combo.coverImg} alt={combo.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E6E2DC] bg-[#F7F6F3] object-cover" />
                  <div className="min-w-0 flex-1"><p className="text-[11px] uppercase tracking-wider text-[#99938B]">Studio Combo</p><h3 className="mt-1 font-semibold text-[#34312E]">{combo.name}</h3><p className="mt-1 text-xs leading-5 text-[#77736D]">{combo.tagline}</p><p className="mt-2 text-xs font-semibold text-[#625A53]">{combo.options.some((option) => !option.priceOnRequest) ? `From ${formatINR(Math.min(...combo.options.filter((option) => !option.priceOnRequest).map((option) => option.price)))}` : "Price on Request"}</p><span className="mt-2 inline-flex text-xs font-semibold text-[#756B63] group-hover:underline">Open combo details →</span></div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {((showProducts && productRows.length === 0) || (showCombos && comboRows.length === 0 && !showProducts)) && <div className="admin-card p-8 text-center text-sm text-[#77736D]">No catalogue items match your search.</div>}
      <p className="text-xs leading-5 text-[#99938B]">Changes saved here update the shared catalogue used by Customer, Ambassador, Manufacturer and Admin views in this running application session.</p>
    </div>
  );
}
