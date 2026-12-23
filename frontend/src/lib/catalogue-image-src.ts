// Catalogue URLs are stable application aliases, not physical storage URLs.
// Preserve legacy saved cart/order paths and leave private uploads untouched.
export function catalogueImageSrc(src: string, entity?: string, size?: string, sku?: string): string {
  if (!src.startsWith("/images/")) return src;
  const path = src.slice("/images/".length);
  if (!/^[a-zA-Z0-9_/-]+\.jpg$/.test(path) || path.split("/").some(part => !part || part === ".." || part === ".")) return src;
  const query = new URLSearchParams();
  if (entity) query.set("entity", entity);
  if (size) query.set("size", size);
  if (sku) query.set("sku", sku);
  return "/api/catalogue-images/" + path + (query.size ? "?" + query.toString() : "");
}
