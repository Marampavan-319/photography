import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getCustomerProfile,
  getCustomerState,
  updateCustomerProfile,
  upsertCustomerState,
  type CustomerProfileRecord,
  type CustomerStateRecord,
} from '../repositories';
import type {
  UpdateCustomerProfileBody,
  UpdateCustomerStateBody,
} from '../schemas/customer.schema';
import { NotFoundError } from '../utils/AppError';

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
