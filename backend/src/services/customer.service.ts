import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getCustomerProfile,
  getCustomerState,
  mutateWishlistAtomic,
  updateCustomerPersonalDetailsRpc,
  updateCustomerProfile,
  updateCustomerStateDetailsAtomic,
  upsertCustomerState,
  type AtomicWishlistMutateResult,
  type CustomerProfileRecord,
  type CustomerStateDetailsUpdateInput,
  type CustomerStateRecord,
} from '../repositories';
import type {
  UpdateCustomerProfileBody,
  UpdateCustomerStateBody,
} from '../schemas/customer.schema';
import { NotFoundError, ServiceUnavailableError } from '../utils/AppError';

function areAtomicCustomerStateRpcsEnabled(): boolean {
  return process.env.ATOMIC_CART_WISHLIST_RPCS_ENABLED === 'true';
}

export interface CustomerProfileResult {
  profile: CustomerProfileRecord;
}

/**
 * Returns the authenticated customer's `photo_profiles` record under RLS.
 */
export async function fetchCustomerProfile(
  client: SupabaseClient,
  userId: string,
): Promise<CustomerProfileResult> {
  const profile = await getCustomerProfile(client, userId);
  if (!profile) {
    throw new NotFoundError('Customer profile not found');
  }

  return { profile };
}

/**
 * Updates allowed profile fields (`name`, `phone`, `city`) for the authenticated customer
 * on `photo_profiles` under RLS.
 */
export async function modifyCustomerProfile(
  client: SupabaseClient,
  userId: string,
  input: UpdateCustomerProfileBody,
): Promise<CustomerProfileResult> {
  const profile = await updateCustomerProfile(client, userId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.city !== undefined ? { city: input.city } : {}),
  });
  if (!profile) {
    throw new NotFoundError('Customer profile not found');
  }

  return { profile };
}

/**
 * Returns the authenticated customer's saved addresses and wishlist from `photo_customer_state`.
 */
export async function fetchCustomerState(
  client: SupabaseClient,
  userId: string,
): Promise<CustomerStateRecord> {
  const existing = await getCustomerState(client, userId);

  return {
    addresses: existing?.addresses ?? [],
    wishlist: existing?.wishlist ?? [],
    ...(existing?.updatedAt ? { updatedAt: existing.updatedAt } : {}),
  };
}

/**
 * Updates the authenticated customer's saved addresses and/or wishlist in `photo_customer_state`,
 * preserving whichever section was omitted from the request.
 */
export async function saveCustomerState(
  client: SupabaseClient,
  userId: string,
  input: UpdateCustomerStateBody,
): Promise<CustomerStateRecord> {
  const existing = await getCustomerState(client, userId);

  const nextAddresses =
    input.addresses !== undefined ? input.addresses : (existing?.addresses ?? []);
  const nextWishlist =
    input.wishlist !== undefined ? input.wishlist : (existing?.wishlist ?? []);

  return upsertCustomerState(client, userId, {
    addresses: nextAddresses,
    wishlist: nextWishlist,
  });
}

/**
 * Staged atomic wishlist mutation service (disabled until DB deployment & cutover).
 */
export async function mutateWishlist(
  client: SupabaseClient,
  input: {
    action: 'add' | 'remove';
    productId: string;
    operationKey: string;
  },
): Promise<AtomicWishlistMutateResult> {
  if (!areAtomicCustomerStateRpcsEnabled()) {
    throw new ServiceUnavailableError(
      'Atomic wishlist mutation RPCs are disabled pending database deployment and cutover.',
    );
  }
  return mutateWishlistAtomic(client, input);
}

/**
 * Staged customer state details update service (addresses, UPI IDs, name, gender).
 */
export async function modifyCustomerStateDetails(
  client: SupabaseClient,
  input: CustomerStateDetailsUpdateInput,
): Promise<CustomerStateRecord & { savedUpiIds: string[]; firstName: string | null; lastName: string | null; gender: string | null }> {
  if (!areAtomicCustomerStateRpcsEnabled()) {
    throw new ServiceUnavailableError(
      'Atomic customer state details RPC is disabled pending database deployment and cutover.',
    );
  }
  return updateCustomerStateDetailsAtomic(client, input);
}

/**
 * Updates personal details via `public.photo_update_customer_personal_details_v2`.
 */
export async function modifyCustomerPersonalDetails(
  client: SupabaseClient,
  input: {
    firstName: string;
    lastName?: string;
    phone?: string;
    gender?: string | null;
  },
): Promise<CustomerProfileResult> {
  const profile = await updateCustomerPersonalDetailsRpc(client, input);
  return { profile };
}
