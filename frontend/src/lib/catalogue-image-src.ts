import { CATALOGUE_IMAGE_SLOTS } from "./catalogue-image-slots";

export const CATALOGUE_IMAGE_PLACEHOLDER = "/api/catalogue-images/cat_photo_frames.jpg?local=1";
export const CATALOGUE_IMAGE_OPTIONS = Object.keys(CATALOGUE_IMAGE_SLOTS).sort().map(path => "/images/" + path);

function storageBase(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!configured) return undefined;
  try {
    const url = new URL(configured);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return undefined;
    return url.origin + "/storage/v1/object/public/";
  } catch { return undefined; }
}

function isAlias(alias: string): boolean {
  return Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, alias);
}

/** Canonical logical reference for a known public catalogue asset.
 * Accept local/legacy aliases and direct URLs from the configured public buckets. */
export function catalogueAssetPath(src: unknown): string | undefined {
  if (typeof src !== "string") return undefined;
  const base = storageBase();
  if (base && src.startsWith(base)) {
    const value = src.slice(base.length).split("?")[0];
    const i = value.indexOf("/");
    if (i < 0) return undefined;
    const bucket = value.slice(0, i);
    let path: string;
    try { path = decodeURIComponent(value.slice(i + 1)); } catch { return undefined; }
    if (bucket !== (path.startsWith("catalogue/") ? "catalogue-images" : "website-media")) return undefined;
    return isAlias(path) ? "/images/" + path : undefined;
  }
  const prefix = src.startsWith("/images/") ? "/images/" : src.startsWith("/api/catalogue-images/") ? "/api/catalogue-images/" : null;
  if (!prefix) return undefined;
  const [path, query = ""] = src.slice(prefix.length).split("?", 2);
  if (new URLSearchParams(query).get("local") === "1") return undefined;
  return isAlias(path) ? "/images/" + path : undefined;
}

/** The original public Storage paths match the verified catalogue aliases. */
export function catalogueStorageUrl(src: unknown): string | undefined {
  const path = catalogueAssetPath(src), base = storageBase();
  if (!path || !base) return undefined;
  const alias = path.slice("/images/".length);
  const bucket = alias.startsWith("catalogue/") ? "catalogue-images" : "website-media";
  return base + bucket + "/" + alias.split("/").map(encodeURIComponent).join("/");
}

export function catalogueVariantImage(src: string | undefined, originalPrimary: string, currentPrimary: string): string | undefined {
  const variant = catalogueAssetPath(src);
  const original = catalogueAssetPath(originalPrimary);
  const current = catalogueAssetPath(currentPrimary);
  return variant && original && current && variant === original ? current : variant ?? src;
}

// Deliver known catalogue assets directly from public Storage. Leave private and other media untouched.
export function catalogueImageSrc(src: string, entity?: string, _size?: string, sku?: string): string {
  if (typeof src !== "string" || !src.trim()) {
    const entries = Object.entries(CATALOGUE_IMAGE_SLOTS);
    const fallback = entity && (entries.find(([, slots]) => slots.some(slot => slot[0] === entity && slot[3] && (sku ? slot[1] === sku : slot[1] === null))) ?? entries.find(([, slots]) => slots.some(slot => slot[0] === entity && slot[3])));
    return fallback ? catalogueImageSrc("/images/" + fallback[0]) : CATALOGUE_IMAGE_PLACEHOLDER;
  }
  const path = catalogueAssetPath(src);
  return path ? catalogueStorageUrl(path) ?? "/api/catalogue-images/" + path.slice("/images/".length) : src;
}

export function catalogueAsset(name: string, entity?: string, size?: string): string {
  return catalogueImageSrc("/images/catalogue/" + name + ".jpg", entity, size);
}

export function catalogueThumbnailProps(src: string) {
  return { src, loading: "lazy" as const, decoding: "async" as const };
}

export function catalogueHeroProps(src: string) {
  return { src, fetchPriority: "high" as const, decoding: "async" as const };
}

