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

// Customer-only freshness policy; staff adapters keep their existing cadence.
export const CUSTOMER_CACHE_MS: Record<CustomerDataResource,number> = {
  inventory:30000, orders:60000, tickets:60000, applications:60000, avatar:300000, cart:30000,
};
export const CUSTOMER_POLL_MS: Partial<Record<CustomerDataResource,number>> = {
  inventory:60000, orders:60000, tickets:120000, applications:120000,
};
export function customerPollingDue(last:number|undefined,now:number,interval:number,visible:boolean):boolean {
  return visible&&(last===undefined||now-last>=interval);
}
