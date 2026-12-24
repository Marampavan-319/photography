// Route policy is intentionally independent of React for regression testing.
export type CustomerDataResource = "inventory" | "orders" | "tickets" | "applications" | "avatar" | "cart";
export function isPartnerRoute(path: string): boolean {
  return ["/admin", "/manufacturer", "/ambassador"].some(prefix => path === prefix || path.startsWith(prefix + "/"));
}
export function customerPageResources(path: string, signedIn: boolean): CustomerDataResource[] {
  if (isPartnerRoute(path)) return [];
  const resources: CustomerDataResource[] = [];
  const catalogue = path === "/" || path === "/products" || path.startsWith("/products/") || path.startsWith("/combos/") || path === "/wishlist";
  if (catalogue || path === "/cart" || path === "/checkout") resources.push("inventory");
  if (!signedIn) return resources;
  if (path === "/cart" || path === "/checkout") resources.push("cart");
  // Header avatar is visible throughout the signed-in customer experience.
  resources.push("avatar");
  if (path === "/support") resources.push("tickets");
  if (path === "/apply-ambassador") resources.push("applications");
  // Profile tab selection is local state; the active tab requests its own data.
  return resources;
}
