import type { SupabaseClient } from '@supabase/supabase-js';
import type { CartItemInput } from '../schemas/cart.schema';
import { ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';

export interface SavedCartRecord {
  items: CartItemInput[];
  updatedAt?: string;
}

interface RawSavedCartRow {
  user_id?: string;
  lines?: unknown;
  items?: unknown;
  updated_at?: string;
}

function normalizeSavedCartRow(row: RawSavedCartRow): SavedCartRecord {
  const rawLines = Array.isArray(row.lines)
    ? row.lines
    : Array.isArray(row.items)
      ? row.items
      : [];

  return {
    items: rawLines as CartItemInput[],
    ...(typeof row.updated_at === 'string' ? { updatedAt: row.updated_at } : {}),
  };
}

/**
 * Reads the authenticated user's saved cart from `photo_saved_cart` under RLS.
 */
export async function getSavedCart(
  client: SupabaseClient,
  userId: string,
): Promise<SavedCartRecord | null> {
  try {
    const { data, error } = await client
      .from('photo_saved_cart')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    if (!data) {
      return null;
    }

    return normalizeSavedCartRow(data as RawSavedCartRow);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Saved cart service is temporarily unavailable');
  }
}

/**
 * Upserts the authenticated user's saved cart in `photo_saved_cart` using the verified `userId`.
 */
export async function upsertSavedCart(
  client: SupabaseClient,
  userId: string,
  items: CartItemInput[],
): Promise<SavedCartRecord> {
  try {
    const { data, error } = await client
      .from('photo_saved_cart')
      .upsert(
        {
          user_id: userId,
          lines: items,
        },
        { onConflict: 'user_id' },
      )
      .select('*')
      .single();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    return normalizeSavedCartRow(data as RawSavedCartRow);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Saved cart service is temporarily unavailable');
  }
}
