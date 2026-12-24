import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getPublishedCatalogueById,
  listPublicV2Inventory,
  listPublishedCatalogue,
  type CatalogueProductRecord,
  type PaginatedResult,
  type PublicV2InventoryRecord,
} from '../repositories';
import type { CatalogueQuery } from '../schemas/catalogue.schema';
import { NotFoundError, ServiceUnavailableError } from '../utils/AppError';

/**
 * Lists published catalogue products from `photo_catalogue`.
 */
export async function getCatalogueProducts(
  supabaseClient: SupabaseClient | null,
  query: CatalogueQuery,
): Promise<PaginatedResult<CatalogueProductRecord>> {
  if (!supabaseClient) {
    throw new ServiceUnavailableError('Catalogue service is not configured');
  }

  return listPublishedCatalogue(supabaseClient, query);
}

/**
 * Lists active public v2 inventory SKUs from `photo_v2_inventory`.
 */
export async function getPublicV2Inventory(
  supabaseClient: SupabaseClient | null,
): Promise<PublicV2InventoryRecord[]> {
  if (!supabaseClient) {
    throw new ServiceUnavailableError('Catalogue inventory service is not configured');
  }

  return listPublicV2Inventory(supabaseClient);
}

/**
 * Retrieves a single published product by ID from `photo_catalogue`.
 */
export async function getCatalogueProductById(
  supabaseClient: SupabaseClient | null,
  productId: string,
): Promise<CatalogueProductRecord> {
  if (!supabaseClient) {
    throw new ServiceUnavailableError('Catalogue service is not configured');
  }

  const product = await getPublishedCatalogueById(supabaseClient, productId);
  if (!product) {
    throw new NotFoundError('Product not found');
  }

  return product;
}
