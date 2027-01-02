import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getSavedCart,
  mutateCartItemAtomic,
  removeCheckedOutCartLinesAtomic,
  upsertSavedCart,
  type AtomicCartMutateInput,
  type AtomicCartMutateResult,
  type AtomicCartRemoveLinesResult,
} from '../repositories';
import type { CartItemInput, UpdateSavedCartBody } from '../schemas/cart.schema';
import { ServiceUnavailableError } from '../utils/AppError';

function areAtomicCartRpcsEnabled(): boolean {
  return process.env.ATOMIC_CART_WISHLIST_RPCS_ENABLED === 'true';
}

export interface SavedCartResult {
  items: CartItemInput[];
  itemCount: number;
  updatedAt?: string;
}

function countCartItems(items: CartItemInput[]): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

/**
 * Returns the authenticated user's saved cart from `photo_saved_cart` under RLS.
 */
export async function fetchSavedCart(
  client: SupabaseClient,
  userId: string,
): Promise<SavedCartResult> {
  const existing = await getSavedCart(client, userId);
  const items = existing?.items ?? [];

  return {
    items,
    itemCount: countCartItems(items),
    ...(existing?.updatedAt ? { updatedAt: existing.updatedAt } : {}),
  };
}

/**
 * Persists the authenticated user's saved cart in `photo_saved_cart` using the verified `userId`.
 */
export async function saveCart(
  client: SupabaseClient,
  userId: string,
  input: UpdateSavedCartBody,
): Promise<SavedCartResult> {
  const saved = await upsertSavedCart(client, userId, input.items);

  return {
    items: saved.items,
    itemCount: countCartItems(saved.items),
    ...(saved.updatedAt ? { updatedAt: saved.updatedAt } : {}),
  };
}

/**
 * Staged atomic cart item mutation service (disabled until DB deployment & cutover).
 */
export async function mutateCartItem(
  client: SupabaseClient,
  input: AtomicCartMutateInput,
): Promise<AtomicCartMutateResult> {
  if (!areAtomicCartRpcsEnabled()) {
    throw new ServiceUnavailableError(
      'Atomic cart mutation RPCs are disabled pending database deployment and cutover.',
    );
  }
  return mutateCartItemAtomic(client, input);
}

/**
 * Staged post-checkout selective cart cleanup service (disabled until DB deployment & cutover).
 */
export async function cleanupCartAfterCheckout(
  client: SupabaseClient,
  orderId: string,
  expectedLines: Array<Record<string, unknown>>,
): Promise<AtomicCartRemoveLinesResult> {
  if (!areAtomicCartRpcsEnabled()) {
    throw new ServiceUnavailableError(
      'Post-checkout cart cleanup RPC is disabled pending database deployment and cutover.',
    );
  }
  return removeCheckedOutCartLinesAtomic(client, orderId, expectedLines);
}
