import type { CartItem } from "@/types/store";

/**
 * Exact allowlist of the 62 active SKUs verified live in `public.photo_v2_inventory`.
 * Never guesses or synthesizes unknown SKUs.
 */
export const KNOWN_V2_INVENTORY_SKUS: ReadonlySet<string> = new Set([
  "combo-dads-little-princess-dads-budget",
  "combo-dads-little-princess-dads-premium",
  "combo-department-chronicles-dept-c1",
  "combo-department-chronicles-dept-c1-upgrade",
  "combo-department-chronicles-dept-c2",
  "combo-department-chronicles-dept-c2-upgrade",
  "combo-department-chronicles-dept-c3",
  "combo-department-chronicles-dept-c3-upgrade",
  "combo-department-chronicles-dept-c4",
  "combo-department-chronicles-dept-c4-upgrade",
  "combo-family-collection-family-budget",
  "combo-family-collection-family-premium",
  "combo-friends-forever-friends-c1",
  "combo-friends-forever-friends-c2",
  "combo-memory-starter-starter-c1",
  "combo-memory-starter-starter-c2",
  "combo-moms-little-prince-moms-budget",
  "combo-moms-little-prince-moms-premium",
  "combo-my-gang-gang-c1",
  "combo-my-gang-gang-c2",
  "combo-my-gang-gang-c3",
  "combo-my-gang-gang-c4",
  "combo-my-gang-gang-c5",
  "combo-my-gang-gang-c6",
  "combo-signature-collection-sig-c1",
  "combo-signature-collection-sig-c1-upgrade",
  "combo-signature-collection-sig-c2",
  "combo-signature-collection-sig-c3",
  "combo-signature-collection-sig-c3-upgrade",
  "combo-signature-collection-sig-c4",
  "combo-signature-collection-sig-c5",
  "combo-signature-collection-sig-c5-upgrade",
  "combo-signature-collection-sig-c6",
  "combo-teachers-memories-teacher-c1",
  "combo-teachers-memories-teacher-c2",
  "combo-teachers-memories-teacher-c3",
  "combo-teachers-memories-teacher-c3-upgrade",
  "combo-timeless-memories-timeless-c1",
  "combo-timeless-memories-timeless-c1-upgrade",
  "combo-timeless-memories-timeless-c2",
  "combo-timeless-memories-timeless-c2-upgrade",
  "product-mp-albums-01-Photo%20Capacity=100%20Photos&Size=A3",
  "product-mp-albums-01-Photo%20Capacity=100%20Photos&Size=A4",
  "product-mp-albums-01-Photo%20Capacity=100%20Photos&Size=Signature",
  "product-mp-albums-01-Photo%20Capacity=150%20Photos&Size=A3",
  "product-mp-albums-01-Photo%20Capacity=150%20Photos&Size=A4",
  "product-mp-albums-01-Photo%20Capacity=150%20Photos&Size=Signature",
  "product-mp-albums-01-Photo%20Capacity=200%20Photos&Size=A3",
  "product-mp-albums-01-Photo%20Capacity=200%20Photos&Size=A4",
  "product-mp-albums-01-Photo%20Capacity=200%20Photos&Size=Signature",
  "product-mp-albums-01-Photo%20Capacity=80%20Photos&Size=A3",
  "product-mp-albums-01-Photo%20Capacity=80%20Photos&Size=A4",
  "product-mp-albums-01-Photo%20Capacity=80%20Photos&Size=Signature",
  "product-mp-calendars-01-Size=3%20Pages",
  "product-mp-calendars-01-Size=6%20Pages",
  "product-mp-frames-01-Size=12%20%C3%97%2018",
  "product-mp-frames-01-Size=12%20%C3%97%208",
  "product-mp-journal-01-Size=Max",
  "product-mp-journal-01-Size=Normal",
  "product-mp-mini-01-Size=Budget%20Combo",
  "product-mp-mini-02-Size=Premium%20Combo",
  "product-mp-polaroids-01-Size=10%20Photos%20Package",
]);

export interface V2CheckoutLinePayload {
  sku: string;
  qty: number;
  photos: string[];
  googleDriveLink?: string;
  monogram?: string;
}

const SKU_VARIANT_KEYS = new Set(["Photo Capacity", "Size"]);

/**
 * Resolves a cart item strictly to an exact known `photo_v2_inventory.sku`.
 * Returns `null` if the item cannot be mapped without guessing.
 */
export function resolveV2InventorySku(
  item: Pick<CartItem, "productId" | "options" | "isCombo" | "comboSlug">
): string | null {
  if (item.isCombo && item.comboSlug) {
    const base = `combo-${item.comboSlug}-${item.productId}`;
    const isUpgraded =
      item.options?.["Upgrade"] === "true" ||
      item.options?.["Upgrade"] === "Yes" ||
      item.options?.["Upgraded"] === "true";
    const candidate = isUpgraded ? `${base}-upgrade` : base;
    if (KNOWN_V2_INVENTORY_SKUS.has(candidate)) {
      return candidate;
    }
    return KNOWN_V2_INVENTORY_SKUS.has(base) ? base : null;
  }

  const options = item.options ?? {};
  const variantEntries = Object.entries(options)
    .filter(([k, v]) => SKU_VARIANT_KEYS.has(k) && typeof v === "string" && v.trim().length > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  if (variantEntries.length === 0) {
    return null;
  }

  const suffix = variantEntries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v.trim())}`)
    .join("&");
  const candidate = `product-${item.productId}-${suffix}`;
  return KNOWN_V2_INVENTORY_SKUS.has(candidate) ? candidate : null;
}

export function extractCartItemPhotoPaths(item: CartItem): string[] {
  const paths: string[] = [];
  if (typeof item.uploadedPhoto?.storagePath === "string" && item.uploadedPhoto.storagePath.trim()) {
    paths.push(item.uploadedPhoto.storagePath.trim());
  }
  if (Array.isArray(item.uploadedPhotos)) {
    for (const group of item.uploadedPhotos) {
      for (const photo of group.photos ?? []) {
        const candidate = photo.storagePath || photo.backendPath;
        if (typeof candidate === "string" && candidate.trim()) {
          paths.push(candidate.trim());
        }
      }
    }
  }
  return Array.from(new Set(paths));
}

/**
 * Converts cart items into Express `POST /api/v1/orders/v2/checkout` lines.
 * Returns `null` if any line lacks a verified SKU or photo/Drive submission.
 */
export function buildV2CheckoutLines(cart: CartItem[]): V2CheckoutLinePayload[] | null {
  if (!Array.isArray(cart) || cart.length === 0 || cart.length > 20) {
    return null;
  }

  const lines: V2CheckoutLinePayload[] = [];
  for (const item of cart) {
    const sku = resolveV2InventorySku(item);
    if (!sku) return null;

    const photos = extractCartItemPhotoPaths(item);
    const driveLink =
      typeof item.googleDriveLink === "string" &&
      /^https:\/\/drive\.google\.com\//.test(item.googleDriveLink.trim())
        ? item.googleDriveLink.trim()
        : undefined;

    if (photos.length === 0 && !driveLink) {
      return null;
    }

    const monogramRaw =
      typeof item.options?.["Monogram"] === "string" ? item.options["Monogram"].trim() : "";
    const monogram = monogramRaw ? monogramRaw.slice(0, 150) : undefined;

    lines.push({
      sku,
      qty: Math.max(1, Math.min(99, Math.trunc(item.qty || 1))),
      photos,
      ...(driveLink ? { googleDriveLink: driveLink } : {}),
      ...(monogram ? { monogram } : {}),
    });
  }

  return lines;
}

/**
 * Determines which checkout API route to use.
 * Referred checkouts MUST stay on `'v1'` so referral attribution is never dropped.
 */
export function selectCheckoutRoute(params: {
  hasReferralCode: boolean;
  canBuildV2Lines: boolean;
}): "v1" | "v2" {
  if (params.hasReferralCode) {
    return "v1";
  }
  return params.canBuildV2Lines ? "v2" : "v1";
}
