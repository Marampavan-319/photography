import { CATALOGUE_IMAGE_SLOTS, type ImageSlot } from "./catalogue-image-slots";

export type CatalogueImage = {
  id: string;
  entity_id: string;
  variant_sku: string | null;
  bucket_name: "catalogue-images" | "website-media";
  storage_path: string;
  is_primary: boolean;
  display_order: number;
};

type ImageIndex = { rows: CatalogueImage[]; base: string };
const TTL = 5 * 60_000;
const RETRY_DELAY = 30_000;
const MAX_STALE = 30 * 60_000;
let lastSuccess = 0;
let cached: ImageIndex | null = null;
let refreshAt = 0;
let pending: Promise<ImageIndex | null> | null = null;

function validPath(path: unknown): path is string {
  return typeof path === "string" && path.length > 0 && path.length <= 1024 &&
    !/[\\?#]/.test(path) && path.split("/").every(part => part !== "" && part !== "." && part !== "..");
}

function validRow(row: unknown): row is CatalogueImage {
  if (!row || typeof row !== "object") return false;
  const value = row as Partial<CatalogueImage>;
  return typeof value.id === "string" && typeof value.entity_id === "string" &&
    (value.variant_sku === null || typeof value.variant_sku === "string") &&
    (value.bucket_name === "catalogue-images" || value.bucket_name === "website-media") &&
    validPath(value.storage_path) && typeof value.is_primary === "boolean" &&
    typeof value.display_order === "number" && Number.isInteger(value.display_order) && value.display_order >= 0;
}

async function readIndex(): Promise<ImageIndex> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const backend = process.env.BACKEND_API_URL?.replace(/\/+$/, ""), gateway = process.env.PORTAL_GATEWAY_KEY;
  if (!base || !backend || !gateway) throw new Error("Catalogue backend configuration is missing.");
  const origin = new URL(base);
  if (origin.protocol !== "https:" && !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname))) {
    throw new Error("Invalid Supabase origin.");
  }
  const headers: Record<string, string> = { "X-MP-Gateway-Key": gateway, Accept: "application/json" };
  const rows: CatalogueImage[] = [];
  const pageSize = 500;
  // Current catalogue fits in one read. Pagination prevents silently losing future rows.
  for (let offset = 0; offset < 10_000; offset += pageSize) {
    const query = new URLSearchParams({
      select: "id,entity_id,variant_sku,bucket_name,storage_path,is_primary,display_order",
      is_active: "eq.true",
      order: "entity_id.asc,variant_sku.asc.nullsfirst,display_order.asc,id.asc",
      limit: String(pageSize),
      offset: String(offset),
    });
    const response = await fetch(backend + "/portal-data?path=" + encodeURIComponent("/rest/v1/photo_images?" + query.toString()), {
      headers, next: { revalidate: 300 }, signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Catalogue image metadata unavailable (" + response.status + ").");
    const page: unknown = await response.json();
    if (!Array.isArray(page) || !page.every(validRow)) throw new Error("Invalid catalogue image metadata.");
    rows.push(...page);
    if (page.length < pageSize) return { rows, base };
  }
  throw new Error("Catalogue image pagination limit exceeded.");
}

export async function loadCatalogueImageIndex(): Promise<ImageIndex | null> {
  if (Date.now() < refreshAt) return cached;
  if (pending) return pending;
  pending = readIndex().then(index => {
    cached = index;
    lastSuccess = Date.now();
    refreshAt = lastSuccess + TTL;
    return index;
  }).catch(() => {
    refreshAt = Date.now() + RETRY_DELAY;
    if (Date.now() - lastSuccess >= MAX_STALE) cached = null;
    return cached;
  }).finally(() => { pending = null; });
  return pending;
}

export function isCatalogueAlias(alias: string): boolean {
  return Object.prototype.hasOwnProperty.call(CATALOGUE_IMAGE_SLOTS, alias);
}

function normalizeSize(size: string): string {
  return size.toLowerCase().replace(/×/g, "x").replace(/\s+/g, "");
}

function skuSize(sku: string, entity: string): string | null {
  const prefix = "product-" + entity + "-";
  return sku.startsWith(prefix) ? new URLSearchParams(sku.slice(prefix.length)).get("Size") : null;
}

export function chooseImageSlot(alias: string, entity?: string | null, sku?: string | null, size?: string | null): ImageSlot | undefined {
  if (!isCatalogueAlias(alias)) return undefined;
  const slots = CATALOGUE_IMAGE_SLOTS[alias];
  const relevant = entity ? slots.filter(slot => slot[0] === entity) : slots;
  if (sku) {
    const exact = relevant.find(slot => slot[1] === sku);
    if (exact) return exact;
  }
  if (entity && size) {
    const variant = relevant.find(slot => {
      const actual = slot[1] && skuSize(slot[1], entity);
      return actual && normalizeSize(actual) === normalizeSize(size);
    });
    if (variant) return variant;
  }
  return relevant.find(slot => slot[1] === null) ?? relevant[0] ?? slots[0];
}

export function imageForSlot(rows: readonly CatalogueImage[], slot: ImageSlot): CatalogueImage | undefined {
  const [entity, sku, order, primary] = slot;
  const matching = rows.filter(row => row.entity_id === entity && row.variant_sku === sku);
  return primary
    ? matching.find(row => row.is_primary)
    : matching.find(row => row.display_order === order && !row.is_primary);
}

export function catalogueGallery(rows: readonly CatalogueImage[], entity: string, sku: string | null = null): CatalogueImage[] {
  const select = (variant: string | null) => rows.filter(row => row.entity_id === entity && row.variant_sku === variant);
  const exact = sku ? select(sku) : [];
  return (exact.length ? exact : select(null)).sort((a, b) => a.display_order - b.display_order || a.id.localeCompare(b.id));
}

export function publicCatalogueImageUrl(base: string, row: CatalogueImage): string {
  return base + "/storage/v1/object/public/" + row.bucket_name + "/" + row.storage_path.split("/").map(encodeURIComponent).join("/");
}
