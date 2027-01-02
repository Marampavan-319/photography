import { CATEGORIES, PRODUCTS } from "@/data/catalogue";
import { COMBO_COLLECTIONS } from "@/data/combos";
import { catalogueAssetPath, catalogueVariantImage, catalogueImageSrc } from "@/lib/catalogue-image-src";
import type { CartItem, Product, ComboCollection, ComboOption, ComboPhotoRequirement } from "@/types/store";

export type InventoryPriceRow = {
  sku: string;
  product_id: string;
  stock: number;
  active: boolean;
  price: number;
  details?: { options?: Record<string,string>; submissionRequirements?: DatabaseSubmissionRule[] };
};
export type DatabaseSubmissionRule={id:string;method:"upload"|"drive";min:number;max:number};
let rows: readonly InventoryPriceRow[] = [];
let publishedProducts=new Set<string>(), publishedCombos=new Set<string>();
export function storefrontProducts(){return PRODUCTS.filter(p=>publishedProducts.has(p.id)&&rows.some(r=>r.product_id===p.id&&r.active));}
export function storefrontCombos(){return COMBO_COLLECTIONS.filter(c=>publishedCombos.has(c.slug)&&rows.some(r=>r.sku.startsWith("combo-"+c.slug+"-")&&r.active));}
const normalized = (value: string) => value.replace(/×/g,"x").trim().toLowerCase();
const validPrice = (row?: InventoryPriceRow) => typeof row?.price === "number" && Number.isFinite(row.price) && row.price >= 0 ? row.price : NaN;
function productPrice(id: string, size: string, capacity?: string) {
  const variants = PRODUCTS.find(product=>product.id===id)?.photoCountPrices;
  if (variants && (!capacity || !Object.keys(variants).some(key=>normalized(key)===normalized(size)&&Object.hasOwn(variants[key],capacity)))) return NaN;
  const row = rows.find(r => r.product_id === id && normalized(r.details?.options?.Size ?? "") === normalized(size) &&
    (capacity === undefined || r.details?.options?.["Photo Capacity"] === capacity));
  return validPrice(row);
}
export function comboPrice(slug: string, optionId: string, upgrade = false) {
  return validPrice(rows.find(r => r.sku === "combo-"+slug+"-"+optionId+(upgrade?"-upgrade":"")));
}
// Prices originate exclusively in inventory, including all selectable SKUs.
// NaN represents unavailable, never a free product or a hardcoded fallback.
export function applyInventoryPricing(next: readonly InventoryPriceRow[]) {
  rows = next;
  for (const product of PRODUCTS) {
    // The inventory supplies photo-capacity keys for new products and newly added variants.
    const capacityRows=next.filter(r=>r.product_id===product.id&&r.details?.options?.["Photo Capacity"]);
    if(capacityRows.length){
      const capacities:Record<string,Record<string,number>>={};
      for(const row of capacityRows){const size=product.sizeOptions.find(s=>normalized(s.label)===normalized(row.details?.options?.Size??""))?.label;const capacity=row.details?.options?.["Photo Capacity"];if(size&&capacity)(capacities[size]??={})[capacity]=NaN;}
      product.photoCountPrices=capacities;
    }
    for (const size of product.sizeOptions) {
      const capacities = product.photoCountPrices?.[size.label];
      if (capacities) {
        for (const capacity of Object.keys(capacities)) capacities[capacity] = productPrice(product.id,size.label,capacity);
        size.price = Math.min(...Object.values(capacities).filter(Number.isFinite));
        if (!Number.isFinite(size.price)) size.price = NaN;
      } else size.price = productPrice(product.id,size.label);
    }
    const prices = product.sizeOptions.map(s=>s.price).filter(Number.isFinite);
    product.price = prices.length ? Math.min(...prices) : NaN;
  }
  for (const combo of COMBO_COLLECTIONS) for (const option of combo.options) {
    option.price = comboPrice(combo.slug,option.id);
    if (option.upgradeOption) option.upgradeOption.extraPrice = comboPrice(combo.slug,option.id,true)-option.price;
  }
}
export function currentCartPrice(item: CartItem): number {
  if (item.isCombo && item.comboSlug && item.comboOptionId) return comboPrice(item.comboSlug,item.comboOptionId,Boolean(item.options.Upgrade));
  return productPrice(item.productId,item.options.Size??"",item.options["Photo Capacity"]);
}
export function repriceCart(lines: readonly CartItem[]): CartItem[] {
  return lines.map(item => ({...item,price:currentCartPrice(item)}));
}

// The bundled catalogue records retain their canonical primary asset independently
// of any database presentation override, so shared/default variant images follow it.
const originalPrimaryImages = new Map(PRODUCTS.map(product=>[product.id,product.img]));
const originalCategoryImages = new Map(CATEGORIES.map(category=>[category.name,category.img]));
export type CatalogueMetadataRow={id:string;kind:string;metadata:Record<string,unknown>};
export function applyCatalogueMetadata(records:readonly CatalogueMetadataRow[]){
  const productIds=new Set<string>(), comboSlugs=new Set<string>();
  for(const row of records){
    if(row.kind==="product"){
      let product=PRODUCTS.find(p=>p.id===row.id);
      const m=row.metadata;
      if(m.id!==row.id||typeof m.name!=="string"||typeof m.description!=="string"||typeof m.img!=="string"||!Array.isArray(m.gallery)||!Array.isArray(m.sizeOptions)||!m.sizeOptions.length||!Array.isArray(m.optionGroups)||!CATEGORIES.some(c=>c.name===m.category))continue;
      if(!product){product={...m,price:NaN} as unknown as Product;PRODUCTS.push(product);originalPrimaryImages.set(product.id,product.img);}
      if(product){
        productIds.add(row.id);
        const {price: _price, photoCountPrices: _capacity, rating: _rating, reviewCount: _reviewCount, ...metadata}=row.metadata;
        const primary=catalogueAssetPath(metadata.img);
        if(primary)metadata.img=catalogueImageSrc(primary);
        if(Array.isArray(metadata.gallery))metadata.gallery=metadata.gallery.map(image=>catalogueAssetPath(image)?catalogueImageSrc(image):image);
        if(Array.isArray(metadata.sizeOptions))metadata.sizeOptions=metadata.sizeOptions.map(option=>{
          if(!option||typeof option!=="object"||typeof option.img!=="string")return option;
          return {...option,img:catalogueImageSrc(catalogueVariantImage(option.img,originalPrimaryImages.get(product.id)??"",primary??"")??option.img)};
        });
        Object.assign(product,metadata);
      }
    }else if(row.kind==="combo_collection"){
      let combo=COMBO_COLLECTIONS.find(c=>"collection:"+c.slug===row.id);
      const m=row.metadata;
      if(typeof m.slug!=="string"||row.id!=="collection:"+m.slug||typeof m.name!=="string"||typeof m.tagline!=="string"||typeof m.coverImg!=="string"||!Array.isArray(m.options)||!m.options.length)continue;
      if(!combo){combo={...m,options:[]} as unknown as ComboCollection;COMBO_COLLECTIONS.push(combo);}
      comboSlugs.add(combo.slug);
      if(combo&&row.metadata.slug===combo.slug){const {options,...rest}=row.metadata;const cover=catalogueAssetPath(rest.coverImg);if(cover)rest.coverImg=catalogueImageSrc(cover);if(Array.isArray(options)){const previous=combo.options;combo.options=options.map(raw=>{const option={...raw,img:catalogueAssetPath(raw.img)?catalogueImageSrc(raw.img):raw.img};const existing=previous.find(o=>o.id===raw.id);return existing?Object.assign(existing,option):option;});}Object.assign(combo,rest);}
    }
  }
  publishedProducts=productIds;publishedCombos=comboSlugs;
  // Category thumbnails used elsewhere can follow the product. If a category originally
  // shared a product's primary asset, follow that product's admin image choice.
  for(const category of CATEGORIES){
    const base=catalogueAssetPath(originalCategoryImages.get(category.name));
    const linked=base&&PRODUCTS.find(product=>product.category===category.name&&catalogueAssetPath(originalPrimaryImages.get(product.id))===base);
    if(linked)category.img=linked.img;
  }
}

export function resolveProductSubmissionRule(product:Product,options:Record<string,string>):DatabaseSubmissionRule|undefined{
 const size=options.Size??product.sizeOptions[0]?.label??"";
 const capacity=options["Photo Capacity"];
 const row=rows.find(r=>r.product_id===product.id&&normalized(r.details?.options?.Size??"")===normalized(size)&&(r.details?.options?.["Photo Capacity"]??"")===(capacity??""));
 return row?.details?.submissionRequirements?.find(rule=>rule.id==="product");
}
export type ResolvedComboRequirement=ComboPhotoRequirement&{submissionMethod:"upload"|"drive"};
export function resolveComboSubmissionRequirements(combo:ComboCollection,option:ComboOption,upgrade=false):ResolvedComboRequirement[]{
 const rules=rows.find(r=>r.sku==="combo-"+combo.slug+"-"+option.id+(upgrade?"-upgrade":""))?.details?.submissionRequirements;
 if(!rules?.length)return [];
 return rules.map(rule=>{
  const metadata=option.photoRequirements.find(req=>req.id===rule.id);
  return {id:rule.id,kind:metadata?.kind??"frame",label:metadata?.label??rule.id,hint:metadata?.hint??"",requiredCount:rule.max,minRequiredCount:rule.min,submissionMethod:rule.method};
 });
}
