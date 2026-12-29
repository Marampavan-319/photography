import { CATALOGUE_IMAGE_SLOTS } from "./catalogue-image-slots";

export const CATALOGUE_IMAGE_PLACEHOLDER = "/api/catalogue-images/cat_photo_frames.jpg?local=1";
export const CATALOGUE_IMAGE_OPTIONS = Object.keys(CATALOGUE_IMAGE_SLOTS).sort().map(path => "/images/" + path);

/** Normalize an existing frontend asset or its legacy API alias. */
export function frontendCatalogueImagePath(src: unknown): string | undefined {
  if (typeof src !== "string") return undefined;
  const prefix = src.startsWith("/images/") ? "/images/" : src.startsWith("/api/catalogue-images/") ? "/api/catalogue-images/" : null;
  if (!prefix) return undefined;
  const [path, query = ""] = src.slice(prefix.length).split("?", 2);
  if (new URLSearchParams(query).get("local") === "1") return undefined;
  return Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, path) ? "/images/" + path : undefined;
}

/** A variant using the original primary asset follows an admin primary-image selection;
 * explicitly distinct variant artwork remains independent. */
export function catalogueVariantImage(src: string | undefined, originalPrimary: string, currentPrimary: string): string | undefined {
  const variant = frontendCatalogueImagePath(src);
  const original = frontendCatalogueImagePath(originalPrimary);
  const current = frontendCatalogueImagePath(currentPrimary);
  return variant && original && current && variant === original ? current : variant ?? src;
}

// Static frontend image assets. Private uploads and unknown media stay untouched.
export function catalogueImageSrc(src: string, entity?: string, _size?: string, sku?: string): string {
  if (typeof src !== "string" || !src.trim()) {
    const entries = Object.entries(CATALOGUE_IMAGE_SLOTS);
    const fallback = entity && (entries.find(([, slots]) => slots.some(slot => slot[0] === entity && slot[3] && (sku ? slot[1] === sku : slot[1] === null))) ?? entries.find(([, slots]) => slots.some(slot => slot[0] === entity && slot[3])));
    return fallback ? "/images/" + fallback[0] : CATALOGUE_IMAGE_PLACEHOLDER;
  }
  return frontendCatalogueImagePath(src) ?? src;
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
