import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogueQuery } from '../schemas/catalogue.schema';
import { ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

export interface CatalogueProductRecord {
  id: string;
  details: Record<string, unknown>;
  price: number;
  stock: number;
  paused: boolean;
}

interface RawCatalogueRow {
  id: string;
  details: unknown;
  price: number | string;
  stock: number | string;
  paused: boolean;
}

function sanitizePostgrestSearchTerm(rawTerm: string): string {
  return rawTerm
    .replace(/[,()*]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .trim();
}

function normalizeCatalogueRow(row: RawCatalogueRow): CatalogueProductRecord {
  const details =
    row.details && typeof row.details === 'object' && !Array.isArray(row.details)
      ? (row.details as Record<string, unknown>)
      : {};

  return {
    id: row.id,
    details,
    price: Number(row.price),
    stock: Number(row.stock),
    paused: Boolean(row.paused),
  };
}

/**
 * Lists published products from `photo_catalogue` with optional JSONB category/search filtering.
 */
export async function listPublishedCatalogue(
  client: SupabaseClient,
  params: CatalogueQuery,
): Promise<PaginatedResult<CatalogueProductRecord>> {
  try {
    let query = client
      .from('photo_catalogue')
      .select('id, details, price, stock, paused', { count: 'exact' })
      .eq('published', true);

    if (params.category) {
      query = query.eq('details->>category', params.category);
    }

    if (params.q) {
      const safeTerm = sanitizePostgrestSearchTerm(params.q);
      if (safeTerm.length > 0) {
        const pattern = `%${safeTerm}%`;
        query = query.or(
          `details->>name.ilike.${pattern},details->>description.ilike.${pattern},details->>category.ilike.${pattern}`,
        );
      }
    }

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;

    const { data, error, count } = await query
      .order('id', { ascending: true })
      .range(from, to);

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const items = ((data ?? []) as RawCatalogueRow[]).map(normalizeCatalogueRow);
    const total = count ?? items.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / params.limit);

    return {
      items,
      total,
      page: params.page,
      limit: params.limit,
      totalPages,
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Catalogue service is temporarily unavailable');
  }
}

/**
 * Fetches a single published product by ID from `photo_catalogue`.
 * Unpublished records are never returned.
 */
export async function getPublishedCatalogueById(
  client: SupabaseClient,
  productId: string,
): Promise<CatalogueProductRecord | null> {
  try {
    const { data, error } = await client
      .from('photo_catalogue')
      .select('id, details, price, stock, paused')
      .eq('id', productId)
      .eq('published', true)
      .maybeSingle();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    if (!data) {
      return null;
    }

    return normalizeCatalogueRow(data as RawCatalogueRow);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Catalogue service is temporarily unavailable');
  }
}

export interface PublicV2InventoryRecord {
  sku: string;
  productId: string;
  stock: number;
  active: boolean;
}

interface RawPublicV2InventoryRow {
  sku: string;
  product_id: string;
  stock: number | string;
  active: boolean;
}

/**
 * Lists active SKUs from `photo_v2_inventory` using the public RLS policy (`using (active)`).
 * Returns only public availability fields (`sku`, `productId`, `stock`, `active`).
 */
export async function listPublicV2Inventory(
  client: SupabaseClient,
): Promise<PublicV2InventoryRecord[]> {
  try {
    const { data, error } = await client
      .from('photo_v2_inventory')
      .select('sku, product_id, stock, active')
      .eq('active', true)
      .order('product_id', { ascending: true })
      .order('sku', { ascending: true });

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    return ((data ?? []) as RawPublicV2InventoryRow[]).map((row) => ({
      sku: String(row.sku ?? ''),
      productId: String(row.product_id ?? ''),
      stock: Math.max(0, Math.floor(Number(row.stock) || 0)),
      active: Boolean(row.active),
    }));
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Catalogue inventory service is temporarily unavailable');
  }
}
