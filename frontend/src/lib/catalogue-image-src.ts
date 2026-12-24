import { CATALOGUE_IMAGE_SLOTS } from "./catalogue-image-slots";

// Stable aliases resolve through the server; private uploads and unknown media stay untouched.
export function catalogueImageSrc(src: string, entity?: string, size?: string, sku?: string): string {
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

// Only stable, allowlisted catalogue aliases use the Next image optimizer.
export function catalogueThumbnailProps(src: string) {
  const prefix = "/api/catalogue-images/";
  const alias = src.startsWith(prefix) ? src.slice(prefix.length).split("?")[0] : "";
  const allowed = Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, alias);
  return {
    src,
    loading: "lazy" as const,
    decoding: "async" as const,
    ...(allowed ? {
      srcSet: [256, 384, 640].map(w => "/_next/image?url=" + encodeURIComponent(src) + "&w=" + w + "&q=75 " + w + "w").join(", "),
      sizes: "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 256px",
    } : {}),
  };
}

export function catalogueHeroProps(src: string) {
  return {
    src,
    srcSet: [640, 828, 1200].map(w => "/_next/image?url=" + encodeURIComponent(src) + "&w=" + w + "&q=75 " + w + "w").join(", "),
    sizes: "(max-width: 1024px) 90vw, 720px",
    fetchPriority: "high" as const,
    decoding: "async" as const,
  };
}
