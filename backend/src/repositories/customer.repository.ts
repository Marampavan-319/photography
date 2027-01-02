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

export interface AtomicWishlistMutateResult {
  wishlist: string[];
  duplicate: boolean;
  resultMeta: Record<string, unknown>;
}

/**
 * Calls `public.photo_wishlist_mutate_v1` under the authenticated customer JWT.
 */
export async function mutateWishlistAtomic(
  client: SupabaseClient,
  input: {
    action: 'add' | 'remove';
    productId: string;
    operationKey: string;
  },
): Promise<AtomicWishlistMutateResult> {
  try {
    const { data, error } = await client.rpc('photo_wishlist_mutate_v1', {
      p_action: input.action,
      p_product_id: input.productId,
      p_operation_key: input.operationKey,
    });

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const wishlist = Array.isArray(row.wishlist)
      ? row.wishlist.filter((entry): entry is string => typeof entry === 'string')
      : [];
    return {
      wishlist,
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
    throw new ServiceUnavailableError('Atomic wishlist mutation service is temporarily unavailable');
  }
}

export interface CustomerStateDetailsUpdateInput {
  addresses?: SavedAddressInput[];
  savedUpiIds?: string[];
  firstName?: string | null;
  lastName?: string | null;
  gender?: string | null;
}

/**
 * Calls `public.photo_customer_state_update_details_v1` using explicit `p_set_*` flags
 * so omitted fields are never overwritten by stale values while explicit null clears fields.
 */
export async function updateCustomerStateDetailsAtomic(
  client: SupabaseClient,
  input: CustomerStateDetailsUpdateInput,
): Promise<CustomerStateRecord & { savedUpiIds: string[]; firstName: string | null; lastName: string | null; gender: string | null }> {
  try {
    const { data, error } = await client.rpc('photo_customer_state_update_details_v1', {
      p_set_addresses: input.addresses !== undefined,
      p_addresses: input.addresses ?? null,
      p_set_saved_upi_ids: input.savedUpiIds !== undefined,
      p_saved_upi_ids: input.savedUpiIds ?? null,
      p_set_first_name: input.firstName !== undefined,
      p_first_name: input.firstName ?? null,
      p_set_last_name: input.lastName !== undefined,
      p_last_name: input.lastName ?? null,
      p_set_gender: input.gender !== undefined,
      p_gender: input.gender ?? null,
    });

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    return {
      addresses: Array.isArray(row.addresses) ? (row.addresses as SavedAddressInput[]) : [],
      wishlist: Array.isArray(row.wishlist)
        ? row.wishlist.filter((entry): entry is string => typeof entry === 'string')
        : [],
      savedUpiIds: Array.isArray(row.saved_upi_ids)
        ? row.saved_upi_ids.filter((entry): entry is string => typeof entry === 'string')
        : [],
      firstName: typeof row.first_name === 'string' ? row.first_name : null,
      lastName: typeof row.last_name === 'string' ? row.last_name : null,
      gender: typeof row.gender === 'string' ? row.gender : null,
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Customer details update service is temporarily unavailable');
  }
}

/**
 * Calls the secured public wrapper `public.photo_update_customer_personal_details_v2`
 * preserving profile name, Indian mobile validation, gender allowlist, and response shape.
 */
export async function updateCustomerPersonalDetailsRpc(
  client: SupabaseClient,
  input: {
    firstName: string;
    lastName?: string;
    phone?: string;
    gender?: string | null;
  },
): Promise<CustomerProfileRecord> {
  try {
    const { data, error } = await client.rpc('photo_update_customer_personal_details_v2', {
      p_first: input.firstName,
      p_last: input.lastName ?? '',
      p_phone: input.phone ?? '',
      p_gender: input.gender ?? null,
    });

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new ServiceUnavailableError('Unexpected response from personal details RPC');
    }

    return data as CustomerProfileRecord;
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Customer personal details service is temporarily unavailable');
  }
}
