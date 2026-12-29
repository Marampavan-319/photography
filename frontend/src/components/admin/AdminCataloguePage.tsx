"use client";
import NextImage from "next/image";

import { catalogueThumbnailProps, catalogueImageSrc, CATALOGUE_IMAGE_OPTIONS, frontendCatalogueImagePath } from "@/lib/catalogue-image-src";
import { useEffect, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { COMBO_COLLECTIONS } from "@/data/combos";
import { CATEGORIES, PRODUCTS, formatINR } from "@/data/catalogue";
import { backendSaveCatalogueMetadata } from "@/lib/backend-v2";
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

function AssetSelect({ label, value, onChange }: { label: string; value: unknown; onChange: (path: string) => void }) {
  const path = frontendCatalogueImagePath(value);
  return <label className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E5E7EB] p-2">
    {path && <NextImage unoptimized width={96} height={72} src={path} alt={label + " preview"} className="h-16 w-24 rounded object-cover" />}
    <span className="min-w-[180px] flex-1 text-sm font-medium text-[#111827]">{label}
      <select value={path ?? ""} onChange={event=>onChange(event.target.value)} aria-label={label} className="mt-1 block w-full rounded-md border border-[#E5E7EB] bg-white p-2 text-sm">
        <option value="" disabled>Select frontend image</option>
        {CATALOGUE_IMAGE_OPTIONS.map(asset=><option key={asset} value={asset}>{asset.replace("/images/","")}</option>)}
      </select>
    </span>
  </label>;
}

function CatalogueImageEditor({draft,onChange,product}:{draft:string;onChange:(json:string)=>void;product:boolean}){
  let item:Record<string,unknown>;
  try{item=JSON.parse(draft);if(!item||typeof item!=="object"||Array.isArray(item))return null;}catch{return null;}
  const field=product?"img":"coverImg";
  const gallery=Array.isArray(item.gallery)?item.gallery:[];
  const update=(path:string)=>{
    const previous=frontendCatalogueImagePath(item[field]);
    const next={...item,[field]:path};
    if(product&&previous)next.gallery=gallery.map(image=>frontendCatalogueImagePath(image)===previous?path:image);
    onChange(JSON.stringify(next,null,2));
  };
  return <div className="space-y-2 rounded-lg bg-[#F8F9FA] p-3">
    <p className="text-sm font-semibold text-[#111827]">Shared frontend images</p>
    <p className="text-xs text-[#6B7280]">Choose a bundled image. Saved selections update all catalogue portals. New files must be added to the frontend asset folder and catalogue asset registry, then deployed, before they can be selected.</p>
    <AssetSelect label={product?"Main product image":"Combo cover image"} value={item[field]} onChange={update}/>
    {product&&gallery.map((image,index)=><div key={index} className="flex items-center gap-2">
      <div className="min-w-0 flex-1"><AssetSelect label={"Gallery image "+(index+1)} value={image} onChange={path=>onChange(JSON.stringify({...item,gallery:gallery.map((existing,i)=>i===index?path:existing)},null,2))}/></div>
      <button type="button" className="rounded px-2 py-1 text-xs text-red-700" onClick={()=>onChange(JSON.stringify({...item,gallery:gallery.filter((_,i)=>i!==index)},null,2))}>Remove</button>
    </div>)}
    {product&&<button type="button" className="rounded-md border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827]" onClick={()=>onChange(JSON.stringify({...item,gallery:[...gallery,frontendCatalogueImagePath(item.img)??CATALOGUE_IMAGE_OPTIONS[0]]},null,2))}>Add gallery image</button>}
  </div>;
}

export function AdminCataloguePage() {
  const [tab, setTab] = useState<CatalogueTab>("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [editing, setEditing] = useState(false);
  const [draftJson, setDraftJson] = useState("");
  const [editorError, setEditorError] = useState("");
  const [, setCatalogueVersion] = useState(0);

  useEffect(()=>{const refresh=()=>setCatalogueVersion(v=>v+1);window.addEventListener("mp-portal-data-updated",refresh);return()=>window.removeEventListener("mp-portal-data-updated",refresh);},[]);

  function beginEditing(item: Product | (typeof COMBO_COLLECTIONS)[number]) {
    setDraftJson(JSON.stringify(item, null, 2));
    setEditorError("");
    setEditing(true);
  }

  async function saveEditedItem() {
    try {
      const parsed: unknown = JSON.parse(draftJson);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setEditorError("Enter a valid catalogue object.");
        return;
      }
      if(!selected)throw Error("Select a catalogue item first.");
      const original=selected.type==="product"?PRODUCTS.find(p=>p.id===selected.id):COMBO_COLLECTIONS.find(c=>c.slug===selected.id);
      if(!original)throw Error("Catalogue record not found.");
      const editable=selected.type==="product"?["name","description","catalogueNote","img","gallery"]:["name","tagline","coverImg"];
      const candidate=parsed as Record<string,unknown>,before=JSON.parse(JSON.stringify(original)) as Record<string,unknown>;
      for(const key of new Set([...Object.keys(candidate),...Object.keys(before)]))if(!editable.includes(key)&&JSON.stringify(candidate[key])!==JSON.stringify(before[key]))throw Error("Only catalogue presentation fields may be edited. Pricing and variants are database managed.");
      const changes=Object.fromEntries(editable.filter(key=>candidate[key]!==undefined&&JSON.stringify(candidate[key])!==JSON.stringify(before[key])).map(key=>[key,candidate[key]]));
      for(const key of ["img","coverImg"]){if(key in changes){const path=frontendCatalogueImagePath(changes[key]);if(!path)throw Error("Select a valid bundled frontend image.");changes[key]=path;}}
      if("gallery" in changes){if(!Array.isArray(changes.gallery)||changes.gallery.some(image=>!frontendCatalogueImagePath(image)))throw Error("Gallery must contain valid frontend images.");changes.gallery=changes.gallery.map(image=>frontendCatalogueImagePath(image));}
      await backendSaveCatalogueMetadata(selected.type==="product"?selected.id:"collection:"+selected.id,changes);
      setEditing(false);
      setEditorError("");
      setCatalogueVersion((version) => version + 1);
    } catch (error) {
      setEditorError(error instanceof Error ? error.message : "Unable to save catalogue changes.");
    }
  }

  const productRows = (() => {
    const term = query.trim().toLowerCase();
    return PRODUCTS.filter((product) =>
      !term ||
      [product.name, product.category, product.description, ...product.optionGroups.flatMap((group) => group.choices)]
        .join(" ").toLowerCase().includes(term)
    );
  })();

  const comboRows = (() => {
    const term = query.trim().toLowerCase();
    return COMBO_COLLECTIONS.filter((combo) =>
      !term ||
      [combo.name, combo.tagline, ...combo.options.flatMap((option) => [
        option.tierLabel, option.comboTitle, ...option.includedItems.map((item) => item.name),
      ])].join(" ").toLowerCase().includes(term)
    );
  })();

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
          <button type="button" onClick={() => { setSelected(null); setEditing(false); }} className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]">
            <ArrowLeft size={16} /> Back to Our Product
          </button>
          <button type="button" onClick={() => beginEditing(selectedProduct)} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Edit full product details</button>
        </div>
        {editing && (
          <section className="admin-card space-y-3 p-4">
            <div><h2 className="font-semibold text-[#111827]">Edit complete product record</h2><p className="mt-1 text-xs leading-5 text-[#6B7280]">Update shared presentation details and select frontend images. Pricing, sizes and sellable variants remain database-managed.</p></div>
            <CatalogueImageEditor draft={draftJson} onChange={setDraftJson} product={true}/><textarea value={draftJson} onChange={(event) => setDraftJson(event.target.value)} rows={22} spellCheck={false} className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-3 font-mono text-xs leading-5 text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" />
            {editorError && <p role="alert" className="text-sm text-red-700">{editorError}</p>}
            <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { setEditing(false); setEditorError(""); }} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-sm text-[#6B7280] hover:bg-[#F8F9FA]">Cancel</button><button type="button" onClick={saveEditedItem} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Save product changes</button></div>
          </section>
        )}

        <section className="admin-card overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr] md:p-6">
            <NextImage unoptimized width={400} height={300} {...catalogueThumbnailProps(catalogueImageSrc(selectedProduct.img, selectedProduct.id))} alt={selectedProduct.name} className="h-52 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] object-cover md:h-56" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#DB2777]">{selectedProduct.category}</p>
              <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">{selectedProduct.name}</h1>
                <span className="rounded-full bg-[#E6F7EE] px-3 py-1.5 text-xs font-semibold text-[#1E9E63]">{selectedProduct.availability}</span>
              </div>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-[#6B7280]">{selectedProduct.description}</p>
              <p className="mt-3 text-base font-semibold text-[#111827]">
                {selectedProduct.priceOnRequest ? selectedProduct.priceLabel || "Contact for Price" : `From ${formatINR(selectedProduct.price)}`}
              </p>
              <p className="mt-3 text-xs text-[#6B7280]">Product ID: {selectedProduct.id}</p>
            </div>
          </div>
        </section>

        {selectedProduct.sizeOptions.length > 0 && (
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-[#111827]">Variants / Size options</h2>
              <p className="mt-1 text-xs text-[#6B7280]">Each option includes its catalogue image and current price.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {selectedProduct.sizeOptions.map((option, index) => (
                <article key={option.label} className="admin-card overflow-hidden">
                  <NextImage unoptimized width={400} height={300} {...catalogueThumbnailProps(catalogueImageSrc(variantImage(selectedProduct, option.label, index), selectedProduct.id, option.label))} alt={option.label} className="h-44 w-full border-b border-[#E5E7EB] bg-[#F8F9FA] object-cover" />
                  <div className="flex items-center justify-between gap-3 p-4">
                    <h3 className="text-sm font-semibold text-[#111827]">{option.label}</h3>
                    <p className="text-sm font-semibold text-[#111827]"><Price value={option.price} priceOnRequest={option.priceOnRequest} priceLabel={option.priceLabel} /></p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {selectedProduct.photoCountPrices && (
          <section className="admin-card p-4 sm:p-5">
            <h2 className="text-lg font-semibold text-[#111827]">Photo capacity pricing</h2>
            <p className="mt-1 text-xs text-[#6B7280]">The image for each size is shown beside its capacity prices.</p>
            <div className="mt-4 space-y-4">
              {Object.entries(selectedProduct.photoCountPrices).map(([size, prices], index) => (
                <div key={size} className="grid gap-3 border-t border-[#E5E7EB] pt-4 sm:grid-cols-[112px_1fr]">
                  <div>
                    <NextImage unoptimized width={400} height={300} {...catalogueThumbnailProps(catalogueImageSrc(variantImage(selectedProduct, size, index), selectedProduct.id, size))} alt={size} className="h-24 w-28 rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] object-cover" />
                    <p className="mt-2 text-xs font-semibold text-[#111827]">{size}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(prices).map(([capacity, price]) => (
                      <div key={capacity} className="rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-3">
                        <p className="text-[11px] text-[#6B7280]">{capacity}</p>
                        <p className="mt-1 text-sm font-semibold text-[#111827]">{formatINR(price)}</p>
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
            <h2 className="text-base font-semibold text-[#111827]">Description / included details</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[#6B7280]">
              {selectedProduct.includedItems.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        )}
        <p className="text-xs leading-5 text-[#6B7280]">Shared catalogue record. Saved edits are reflected in the other portal views after the database saves the change.</p>
      </div>
    );
  }

  if (selectedCombo) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => { setSelected(null); setEditing(false); }} className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-sm font-medium text-[#111827] hover:bg-[#F8F9FA]">
            <ArrowLeft size={16} /> Back to Our Product
          </button>
          <button type="button" onClick={() => beginEditing(selectedCombo)} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Edit full combo details</button>
        </div>
        {editing && (
          <section className="admin-card space-y-3 p-4">
            <div><h2 className="font-semibold text-[#111827]">Edit complete combo record</h2><p className="mt-1 text-xs leading-5 text-[#6B7280]">Update the combo name, description and shared cover image. Pricing, option definitions and photo requirements remain database-managed.</p></div>
            <CatalogueImageEditor draft={draftJson} onChange={setDraftJson} product={false}/><textarea value={draftJson} onChange={(event) => setDraftJson(event.target.value)} rows={22} spellCheck={false} className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-3 font-mono text-xs leading-5 text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" />
            {editorError && <p role="alert" className="text-sm text-red-700">{editorError}</p>}
            <div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => { setEditing(false); setEditorError(""); }} className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-sm text-[#6B7280] hover:bg-[#F8F9FA]">Cancel</button><button type="button" onClick={saveEditedItem} className="rounded-lg bg-[#FF5C35] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#E04A26]">Save combo changes</button></div>
          </section>
        )}

        <section className="admin-card overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[220px_1fr] md:p-6">
            <NextImage unoptimized width={400} height={300} {...catalogueThumbnailProps(catalogueImageSrc(selectedCombo.coverImg, "collection:" + selectedCombo.slug))} alt={selectedCombo.name} className="h-52 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] object-cover md:h-56" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#DB2777]">Studio Combo</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">{selectedCombo.name}</h1>
              <p className="mt-3 text-sm leading-6 text-[#6B7280]">{selectedCombo.tagline}</p>
              <p className="mt-3 text-xs text-[#6B7280]">Combo ID: {selectedCombo.slug}</p>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-[#111827]">Combo variants and pricing</h2>
            <p className="mt-1 text-xs text-[#6B7280]">Each tier displays its own catalogue image, inclusions and requirements.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {selectedCombo.options.map((option) => (
              <article key={option.id} className="admin-card overflow-hidden">
                <div className="grid gap-4 p-4 md:grid-cols-[180px_1fr]">
                  <NextImage unoptimized width={400} height={300} {...catalogueThumbnailProps(catalogueImageSrc(option.img || selectedCombo.coverImg, option.id))} alt={option.comboTitle || option.tierLabel} className="h-44 w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] object-cover" />
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-[#111827]">{option.tierLabel}{option.comboTitle && option.comboTitle !== option.tierLabel ? ` · ${option.comboTitle}` : ""}</h3>
                        <p className="mt-1 text-xs leading-5 text-[#6B7280]">{option.priceSubtitle || option.extraNote || "Combo option"}</p>
                      </div>
                      <p className="text-base font-semibold text-[#111827]"><Price value={option.price} priceOnRequest={option.priceOnRequest} priceLabel={option.priceSubtitle} /></p>
                    </div>
                    <h4 className="mb-2 mt-4 text-xs font-semibold text-[#111827]">Included items</h4>
                    <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-[#6B7280]">
                      {option.includedItems.map((item, index) => <li key={index}>{item.qty} × {item.name}{item.size ? ` · ${item.size}` : ""}</li>)}
                    </ul>
                    {option.upgradeOption && <p className="mt-3 text-xs font-medium text-[#4F46E5]">Upgrade: {option.upgradeOption.label} · +{formatINR(option.upgradeOption.extraPrice)}</p>}
                    {option.photoRequirements.length > 0 && (
                      <div className="mt-3">
                        <h4 className="mb-1 text-xs font-semibold text-[#111827]">Customer photo requirements</h4>
                        <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-[#6B7280]">
                          {option.photoRequirements.map((requirement) => <li key={requirement.id}>{requirement.label}: {requirement.minRequiredCount ?? requirement.requiredCount} to {requirement.requiredCount} photo(s)</li>)}
                        </ul>
                      </div>
                    )}
                    {option.albumNote && <p className="mt-3 text-xs text-[#6B7280]">{option.albumNote}</p>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
        <p className="text-xs leading-5 text-[#6B7280]">Shared catalogue record. Saved edits are reflected in the other portal views after the database saves the change.</p>
      </div>
    );
  }

  const showProducts = tab !== "Combos";
  const showCombos = tab !== "Products";

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#DB2777]">Shared catalogue</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#111827]">Our Product</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-[#6B7280]">
            Browse the shared catalogue used by the Customer, Ambassador and Manufacturer portals. Open any item to inspect its images, variants, prices and full details.
          </p>
        </div>
        <span className="w-fit rounded-full bg-[#E6F7EE] px-3 py-1.5 text-xs font-semibold text-[#1E9E63]">Shared editable catalogue</span>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">Individual products</p><p className="mt-1 text-2xl font-semibold text-[#111827]">{PRODUCTS.length}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">Product categories</p><p className="mt-1 text-2xl font-semibold text-[#111827]">{CATEGORIES.length}</p></div>
        <div className="admin-card p-4"><p className="text-xs text-[#6B7280]">Studio combo collections</p><p className="mt-1 text-2xl font-semibold text-[#111827]">{COMBO_COLLECTIONS.length}</p></div>
      </div>

      <section className="admin-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(["All", "Products", "Combos"] as CatalogueTab[]).map((item) => (
              <button key={item} type="button" onClick={() => setTab(item)} className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${tab === item ? "border-[#FF5C35] bg-[#FF5C35] text-[#FFFFFF]" : "border-[#E5E7EB] bg-[#FFFFFF] text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]"}`}>
                {item}
              </button>
            ))}
          </div>
          <label className="relative w-full sm:w-80">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, variants or combos..." className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2 pl-9 pr-3 text-xs text-[#111827] outline-none focus:bg-[#FFFFFF] focus:border-[#FF5C35]" />
          </label>
        </div>
      </section>

      {showProducts && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#111827]">Individual Products</h2><span className="text-xs font-medium text-[#6B7280]">{productRows.length} products</span></div>
          <div className="grid gap-4 xl:grid-cols-2">
            {productRows.map((product) => (
              <button key={product.id} type="button" onClick={() => setSelected({ type: "product", id: product.id })} className="admin-card group overflow-hidden text-left transition hover:border-[#FF5C35]/40 hover:bg-[#FFF4F0]/30">
                <div className="flex gap-4 p-4">
                  <NextImage unoptimized width={400} height={300} {...catalogueThumbnailProps(catalogueImageSrc(product.img, product.id))} alt={product.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#DB2777]">{product.category}</p><h3 className="mt-1 font-semibold text-[#111827]">{product.name}</h3></div><span className="rounded-full bg-[#E6F7EE] px-2.5 py-1 text-[10px] font-semibold text-[#1E9E63]">{product.availability}</span></div>
                    <p className="mt-2 text-xs leading-5 text-[#6B7280]">{product.description}</p>
                    <p className="mt-2 text-xs font-semibold text-[#111827]">{product.priceOnRequest ? product.priceLabel || "Contact for Price" : `From ${formatINR(product.price)}`}</p>
                    <span className="mt-2 inline-flex text-xs font-semibold text-[#FF5C35] group-hover:underline">Open product details →</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {showCombos && (
        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-[#111827]">Featured Studio Editions / Combos</h2><span className="text-xs font-medium text-[#6B7280]">{comboRows.length} collections</span></div>
          <div className="grid gap-4 xl:grid-cols-2">
            {comboRows.map((combo) => (
              <button key={combo.slug} type="button" onClick={() => setSelected({ type: "combo", id: combo.slug })} className="admin-card group overflow-hidden text-left transition hover:border-[#FF5C35]/40 hover:bg-[#FFF4F0]/30">
                <div className="flex gap-4 p-4">
                  <NextImage unoptimized width={400} height={300} {...catalogueThumbnailProps(catalogueImageSrc(combo.coverImg, "collection:" + combo.slug))} alt={combo.name} className="h-24 w-24 shrink-0 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] object-cover" />
                  <div className="min-w-0 flex-1"><p className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">Studio Combo</p><h3 className="mt-1 font-semibold text-[#111827]">{combo.name}</h3><p className="mt-1 text-xs leading-5 text-[#6B7280]">{combo.tagline}</p><p className="mt-2 text-xs font-semibold text-[#111827]">{combo.options.some((option) => !option.priceOnRequest) ? `From ${formatINR(Math.min(...combo.options.filter((option) => !option.priceOnRequest).map((option) => option.price)))}` : "Price on Request"}</p><span className="mt-2 inline-flex text-xs font-semibold text-[#FF5C35] group-hover:underline">Open combo details →</span></div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {((showProducts && productRows.length === 0) || (showCombos && comboRows.length === 0 && !showProducts)) && <div className="admin-card p-8 text-center text-sm text-[#6B7280]">No catalogue items match your search.</div>}
      <p className="text-xs leading-5 text-[#6B7280]">Changes saved here update the shared catalogue used by Customer, Ambassador, Manufacturer and Admin views after the database saves the change.</p>
    </div>
  );
}
