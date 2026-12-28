import { CATALOGUE_IMAGE_SLOTS } from "./catalogue-image-slots";

export const CATALOGUE_IMAGE_PLACEHOLDER = "/api/catalogue-images/cat_photo_frames.jpg?local=1";

// Stable aliases resolve through the server; private uploads and unknown media stay untouched.
export function catalogueImageSrc(src: string, entity?: string, size?: string, sku?: string): string {
  if (typeof src !== "string" || !src.trim()) {
    // Older saved carts or incomplete metadata must not render an empty image URL.
    const entries = Object.entries(CATALOGUE_IMAGE_SLOTS);
    const fallback = entity && (entries.find(([, slots]) => slots.some(slot => slot[0] === entity && slot[3] && (sku ? slot[1] === sku : slot[1] === null))) ?? entries.find(([, slots]) => slots.some(slot => slot[0] === entity && slot[3])));
    return fallback ? catalogueImageSrc("/images/" + fallback[0], entity, size, sku) : CATALOGUE_IMAGE_PLACEHOLDER;
  }
  const legacy = "/images/";
  const api = "/api/catalogue-images/";
  const prefix = src.startsWith(legacy) ? legacy : src.startsWith(api) ? api : null;
  if (!prefix) return src;
  const [path, existing = ""] = src.slice(prefix.length).split("?", 2);
  if (!Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, path)) return src;
  const query = new URLSearchParams(existing);
  if (entity) query.set("entity", entity);
  if (size) query.set("size", size);
  if (sku) query.set("sku", sku);
  return api + path + (query.size ? "?" + query.toString() : "");
}

// Catalogue definitions use logical asset names rather than public-folder URLs.
export function catalogueAsset(name: string, entity?: string, size?: string): string {
  return catalogueImageSrc("/images/catalogue/" + name + ".jpg", entity, size);
}

// Catalogue aliases already redirect to public Storage. Keep image delivery direct
// rather than sending redirects or SVG fallbacks through the Next image optimizer.
export function catalogueThumbnailProps(src: string) {
  return {
    src,
    loading: "lazy" as const,
    decoding: "async" as const,
  };
}

export function catalogueHeroProps(src: string) {
  return {
    src,
    fetchPriority: "high" as const,
    decoding: "async" as const,
  };
}
