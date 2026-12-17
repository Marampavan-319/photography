import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getPublishedCatalogueById,
  listPublishedCatalogue,
  type CatalogueProductRecord,
  type PaginatedResult,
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
