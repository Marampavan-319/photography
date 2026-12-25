import type { SupabaseClient } from '@supabase/supabase-js';
import { getSavedCart, upsertSavedCart } from '../repositories';
import type { CartItemInput, UpdateSavedCartBody } from '../schemas/cart.schema';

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
