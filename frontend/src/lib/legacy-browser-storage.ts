// Retired prototype caches are not used by any database-backed portal.
// Keep carts, saved addresses and wishlists until the existing owner-scoped
// migration has successfully saved them in Supabase.
const RETIRED_KEYS = new Set([
  "mp_customer_credentials_v1", "mp_customer_session_v2", "mp_backend_session_v2",
  "mp_manufacturer_accounts_v1", "mp_manufacturer_session_v1",
  "mp_manufacturer_auth_digest_v1", "mp_ambassador_session_v1",
  "mp_approved_ambassadors_v1", "mindful_admin_authenticated",
  "mp_customers_v1", "mp_ambassadors_v1", "mp_customer_profile_v1",
  "mp_ambassador_profile_v1", "mp_ambassador_applications_v1", "mindful_admin_profile",
  "mp_orders_v1", "mp_support_tickets_v1", "mp_customer_notifications_v1",
  "mp_reviews_v1", "mp_admin_posts_v1", "mp_admin_activity_v1",
  "mp_ambassador_post_notifications_v1", "mp_paused_products_v1", "mp_stock_movements_v1",
  "mp_local_account_cleanup_v4",
]);
const RETIRED_PREFIXES = ["mp_customer_profile_v1:", "mp_orders_v1:", "mp_support_tickets_v1:", "mp_customer_notifications_v1:", "mp_reviews_v1:"];

export function clearRetiredBrowserCaches(storage: Storage): void {
  // Iterate backwards so removals cannot skip adjacent old entries.
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index);
    if (key && (RETIRED_KEYS.has(key) || RETIRED_PREFIXES.some(prefix => key.startsWith(prefix)))) {
      storage.removeItem(key);
    }
  }
  storage.setItem("mp_local_account_cleanup_v5", "done");
}

export function cleanupLegacyAuthenticationStorage(): void {
  if (typeof window === "undefined") return;
  try { clearRetiredBrowserCaches(window.localStorage); } catch { /* Browser storage can be disabled. */ }
}
