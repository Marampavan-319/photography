import type { SupabaseClient } from '@supabase/supabase-js';
import type { SavedAddressInput } from '../schemas/customer.schema';
import { ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';

export type CustomerProfileRecord = Record<string, unknown>;

export interface CustomerProfileUpdateInput {
  name?: string;
  phone?: string;
  city?: string;
}

export interface CustomerStateRecord {
  addresses: SavedAddressInput[];
  wishlist: string[];
  updatedAt?: string;
}

interface RawCustomerStateRow {
  user_id?: string;
  addresses?: unknown;
  wishlist?: unknown;
  updated_at?: string;
}

function normalizeCustomerStateRow(row: RawCustomerStateRow): CustomerStateRecord {
  return {
    addresses: Array.isArray(row.addresses) ? (row.addresses as SavedAddressInput[]) : [],
    wishlist: Array.isArray(row.wishlist)
      ? row.wishlist.filter((entry): entry is string => typeof entry === 'string')
      : [],
    ...(typeof row.updated_at === 'string' ? { updatedAt: row.updated_at } : {}),
  };
}

/**
 * Reads the authenticated customer's record from `photo_profiles` under RLS.
 */
export async function getCustomerProfile(
  client: SupabaseClient,
  userId: string,
): Promise<CustomerProfileRecord | null> {
  try {
    const { data, error } = await client
      .from('photo_profiles')
      .select('*')
      .eq('id', userId)
      .limit(1)
      .maybeSingle();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }

    return data as CustomerProfileRecord;
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Customer profile service is temporarily unavailable');
  }
}

/**
 * Updates allowed profile fields (`name`, `phone`, `city`) on the authenticated customer's
 * `photo_profiles` record under RLS using column-level UPDATE privileges.
 */
export async function updateCustomerProfile(
  client: SupabaseClient,
  userId: string,
  patch: CustomerProfileUpdateInput,
): Promise<CustomerProfileRecord | null> {
  const updatePayload: CustomerProfileUpdateInput = {};
  if (patch.name !== undefined) {
    updatePayload.name = patch.name;
  }
  if (patch.phone !== undefined) {
    updatePayload.phone = patch.phone;
  }
  if (patch.city !== undefined) {
    updatePayload.city = patch.city;
  }

  try {
    const { data, error } = await client
      .from('photo_profiles')
      .update(updatePayload)
      .eq('id', userId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }

    return data as CustomerProfileRecord;
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Customer profile service is temporarily unavailable');
  }
}

/**
 * Reads the authenticated customer's saved addresses and wishlist from `photo_customer_state` under RLS.
 */
export async function getCustomerState(
  client: SupabaseClient,
  userId: string,
): Promise<CustomerStateRecord | null> {
  try {
    const { data, error } = await client
      .from('photo_customer_state')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    if (!data) {
      return null;
    }

    return normalizeCustomerStateRow(data as RawCustomerStateRow);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Customer state service is temporarily unavailable');
  }
}

/**
 * Upserts the authenticated customer's state in `photo_customer_state` using the verified `userId`.
 */
export async function upsertCustomerState(
  client: SupabaseClient,
  userId: string,
  state: Pick<CustomerStateRecord, 'addresses' | 'wishlist'>,
): Promise<CustomerStateRecord> {
  try {
    const { data, error } = await client
      .from('photo_customer_state')
      .upsert(
        {
          user_id: userId,
          addresses: state.addresses,
          wishlist: state.wishlist,
        },
        { onConflict: 'user_id' },
      )
      .select('*')
      .single();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    return normalizeCustomerStateRow(data as RawCustomerStateRow);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Customer state service is temporarily unavailable');
  }
}
