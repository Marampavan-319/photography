import type { Product } from "@/types/store";

const PREFIX = "product-size:";

export function defaultWishlistSize(product: Product): string {
  return product.optionGroups.find(group => group.label === "Size")?.choices[0]
    ?? product.sizeOptions[0]?.label ?? "";
}

/** Keep legacy bare IDs as the default edition so old favourites still work. */
export function productWishlistKey(product: Product, size?: string): string {
  const defaultSize = defaultWishlistSize(product);
  const chosen = product.sizeOptions.some(option => option.label === size) ? size : defaultSize;
  return !chosen || chosen === defaultSize
    ? product.id
    : PREFIX + encodeURIComponent(product.id) + ":" + encodeURIComponent(chosen);
}

export type ProductWishlistEntry = { key: string; product: Product; size: string; href: string; title: string };

export function resolveProductWishlistEntry(key: string, products: readonly Product[]): ProductWishlistEntry | undefined {
  let id = key, size: string | undefined;
  if (key.startsWith(PREFIX)) {
    const pieces = key.slice(PREFIX.length).split(":");
    if (pieces.length !== 2) return;
    try { id = decodeURIComponent(pieces[0]); size = decodeURIComponent(pieces[1]); }
    catch { return; }
  }
  const product = products.find(item => item.id === id);
  if (!product) return;
  if (size !== undefined && !product.sizeOptions.some(option => option.label === size)) return;
  const chosen = size ?? defaultWishlistSize(product);
  const variant = product.sizeOptions.find(option => option.label === chosen);
  return { key, product, size: chosen,
    href: "/products/" + encodeURIComponent(product.id) + (chosen ? "?size=" + encodeURIComponent(chosen) : ""),
    title: variant?.variantName ?? (product.sizeOptions.length > 1 ? product.name + " - " + chosen : product.name) };
}
