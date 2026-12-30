import type { Product, ComboOption } from "@/types/store";
import { CATALOGUE_IMAGE_PLACEHOLDER, catalogueImageSrc } from "@/lib/catalogue-image-src";
import { CATALOGUE_IMAGE_SLOTS } from "@/lib/catalogue-image-slots";

export type ProductVariantMediaRow = {
  id: string;
  is_active: boolean;
  entity_id: string;
  variant_sku: string | null;
  bucket_name: string;
  storage_path: string;
  image_type: string;
  alt_text: string;
  is_primary: boolean;
  display_order: number;
};

export type ProductVariantMedia = { kind: "image" | "video"; src: string; alt: string };

function publicMediaUrl(row: ProductVariantMediaRow): string | undefined {
  const bucket = row.bucket_name;
  const isVideo = row.image_type === "video";
  if (isVideo ? bucket !== "catalogue-videos" : !["catalogue-images", "website-media"].includes(bucket)) return;
  const segments = row.storage_path.split("/");
  if (segments.some(part => !part || part === "." || part === ".." || /[\\?#]/.test(part))) return;
  try {
    const base = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (base.protocol !== "https:" && !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname))) return;
    return base.origin + "/storage/v1/object/public/" + bucket + "/" + segments.map(encodeURIComponent).join("/");
  } catch { return; }
}

function scopedVariantMedia(entityId: string, sku: string, label: string, records: readonly ProductVariantMediaRow[]): ProductVariantMedia[] {
  const seen = new Set<string>();
  return records.filter(row => row.entity_id === entityId && row.variant_sku === sku && row.is_active && ["thumbnail", "gallery", "video"].includes(row.image_type))
    .sort((a,b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order || a.id.localeCompare(b.id))
    .flatMap((row): ProductVariantMedia[] => {
      const src = publicMediaUrl(row);
      if (!src || seen.has(src)) return [];
      seen.add(src);
      const kind = row.image_type === "video" ? "video" : "image";
      return [{ kind, src, alt: row.alt_text || label + " " + kind }];
    });
}

/** Each combo edition and its upgrade SKU has independent ordered media. */
export function comboVariantMedia(option: ComboOption, sku: string, records: readonly ProductVariantMediaRow[]): ProductVariantMedia[] {
  const label = option.comboTitle || option.tierLabel;
  const selected = scopedVariantMedia(option.id, sku, label, records);
  if (selected.length) return selected;
  const own = option.gallery?.length ? option.gallery : option.img ? [option.img] : [];
  return Array.from(new Set(own)).map(src => ({ kind: "image" as const, src: catalogueImageSrc(src, option.id), alt: label })).concat(own.length ? [] : [{kind:"image",src:CATALOGUE_IMAGE_PLACEHOLDER,alt:label}]);
}

/** Use only media assigned to the exact inventory SKU; never append a shared gallery from another variant. */
export function productVariantMedia(product: Product, sku: string, size: string, records: readonly ProductVariantMediaRow[]): ProductVariantMedia[] {
  const selected = scopedVariantMedia(product.id, sku, product.name + " " + size, records);
  if (selected.length) return selected;
  const variant = product.sizeOptions.find(option => option.label === size);
  // Admin metadata can omit size-specific images. The exact registered SKU
  // provides a stable initial Storage URL without borrowing another variant.
  const exact = Object.entries(CATALOGUE_IMAGE_SLOTS).find(([, slots]) =>
    slots.some(([entity, variantSku, , primary]) => entity === product.id && variantSku === sku && primary));
  const explicitImage = variant?.img || (exact ? "/images/" + exact[0] : undefined) || (product.sizeOptions.length === 1 ? product.gallery[0] || product.img : undefined);
  return [{ kind: "image", src: explicitImage ? catalogueImageSrc(explicitImage, product.id) : CATALOGUE_IMAGE_PLACEHOLDER, alt: product.name + " " + size }];
}

/** Keep the selected file stable if additional media is inserted or reordered. */
export function selectedProductMediaIndex(items: readonly ProductVariantMedia[], selectedSrc: string | null): number {
  return Math.max(0, items.findIndex(item => item.src === selectedSrc));
}

export function stepProductMedia(items: readonly ProductVariantMedia[], selectedSrc: string | null, direction: -1 | 1): string | null {
  if (!items.length) return null;
  const index = selectedProductMediaIndex(items, selectedSrc);
  return items[(index + direction + items.length) % items.length].src;
}
