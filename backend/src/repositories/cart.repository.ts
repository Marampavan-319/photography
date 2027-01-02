import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CartItemInput } from '../schemas/cart.schema';
import { ServiceUnavailableError, ValidationError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';

/**
 * Generates a unique timestamped operation key matching the PostgreSQL
 * `public.photo_cart_check_op_key_age_v1` contract (`<prefix>-<uniqueToken>:<unix_seconds>`).
 * Always includes a unique token when `stableToken` is omitted so distinct operations
 * in the same second never collide. Reuse the same key across retries.
 */
export function buildTimestampedOperationKey(
  prefix: string,
  stableToken?: string,
  timestampSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const cleanPrefix = prefix.trim().replace(/[^A-Za-z0-9_.-]/g, '_');
  const uniquePart = stableToken
    ? stableToken.trim().replace(/[^A-Za-z0-9_.-]/g, '_')
    : randomUUID().replace(/-/g, '').slice(0, 16);
  const combined = `${cleanPrefix}-${uniquePart}`;
  if (!combined || combined.toLowerCase().startsWith('checkout-cleanup')) {
    throw new ValidationError('Invalid or reserved operation key prefix.');
  }
  const trimmed = combined.slice(0, 116);
  const epoch = String(Math.floor(timestampSeconds));
  if (!/^[0-9]{10}$/.test(epoch)) {
    throw new ValidationError('Invalid unix-seconds timestamp for operation key.');
  }
  return `${trimmed}:${epoch}`;
}

export interface AtomicCartMutateInput {
  action: 'add' | 'update_qty' | 'remove';
  productId: string;
  operationKey: string;
  sku?: string;
  qty?: number;
  cartItemId?: string;
  options?: Record<string, string>;
  monogram?: string;
  uploadedPhoto?: Record<string, unknown>;
  uploadedPhotos?: Array<Record<string, unknown>>;
  googleDriveLink?: string;
  isCombo?: boolean;
  comboSlug?: string;
  comboOptionId?: string;
}

export interface AtomicCartMutateResult {
  lines: CartItemInput[];
  lineCount: number;
  duplicate: boolean;
  resultMeta: Record<string, unknown>;
}

export interface AtomicCartRemoveLinesResult {
  lines: CartItemInput[];
  removedCount: number;
  preservedCount: number;
  duplicate: boolean;
  resultMeta?: Record<string, unknown>;
}

/**
 * Calls `public.photo_cart_mutate_item_v1` under the authenticated customer JWT.
 * Disabled behind `ATOMIC_CART_WISHLIST_RPCS_ENABLED=true` until DB deployment & cutover.
 */
export async function mutateCartItemAtomic(
  client: SupabaseClient,
  input: AtomicCartMutateInput,
): Promise<AtomicCartMutateResult> {
  try {
    const { data, error } = await client.rpc('photo_cart_mutate_item_v1', {
      p_action: input.action,
      p_product_id: input.productId,
      p_operation_key: input.operationKey,
      p_sku: input.sku ?? null,
      p_qty: input.qty ?? 1,
      p_cart_item_id: input.cartItemId ?? null,
      p_options: input.options ?? null,
      p_monogram: input.monogram ?? null,
      p_uploaded_photo: input.uploadedPhoto ?? null,
      p_uploaded_photos: input.uploadedPhotos ?? null,
      p_google_drive_link: input.googleDriveLink ?? null,
      p_is_combo: input.isCombo ?? false,
      p_combo_slug: input.comboSlug ?? null,
      p_combo_option_id: input.comboOptionId ?? null,
    });

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const lines = Array.isArray(row.lines) ? (row.lines as CartItemInput[]) : [];
    return {
      lines,
      lineCount: typeof row.lineCount === 'number' ? row.lineCount : lines.length,
      duplicate: Boolean(row.duplicate),
      resultMeta:
        row.resultMeta && typeof row.resultMeta === 'object' && !Array.isArray(row.resultMeta)
          ? (row.resultMeta as Record<string, unknown>)
          : {},
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Atomic cart mutation service is temporarily unavailable');
  }
}

/**
 * Calls `public.photo_cart_remove_lines_v1` to selectively remove purchased lines
 * matching the authoritative order `cartItemId` and `cartSnapshotHash`.
 */
export async function removeCheckedOutCartLinesAtomic(
  client: SupabaseClient,
  orderId: string,
  expectedLines: Array<Record<string, unknown>>,
): Promise<AtomicCartRemoveLinesResult> {
  try {
    const { data, error } = await client.rpc('photo_cart_remove_lines_v1', {
      p_order_id: orderId,
      p_expected_lines: expectedLines,
    });

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const lines = Array.isArray(row.lines) ? (row.lines as CartItemInput[]) : [];
    return {
      lines,
      removedCount: typeof row.removedCount === 'number' ? row.removedCount : 0,
      preservedCount: typeof row.preservedCount === 'number' ? row.preservedCount : lines.length,
      duplicate: Boolean(row.duplicate),
      ...(row.resultMeta && typeof row.resultMeta === 'object' && !Array.isArray(row.resultMeta)
        ? { resultMeta: row.resultMeta as Record<string, unknown> }
        : {}),
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Post-checkout cart cleanup service is temporarily unavailable');
  }
}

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
