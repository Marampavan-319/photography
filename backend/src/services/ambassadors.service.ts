import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getAmbassadorProfile,
  listAmbassadorReferrals,
  updateAmbassadorProfile,
  type AmbassadorProfileRecord,
  type AmbassadorReferralRecord,
  type PaginatedResult,
} from '../repositories';
import type {
  ListAmbassadorReferralsQuery,
  UpdateAmbassadorProfileBody,
} from '../schemas/ambassadors.schema';
import { NotFoundError } from '../utils/AppError';

export interface AmbassadorProfileResult {
  profile: AmbassadorProfileRecord;
}

/**
 * Retrieves the authenticated Ambassador's merged profile under RLS.
 */
export async function fetchAmbassadorProfile(
  client: SupabaseClient,
  userId: string,
): Promise<AmbassadorProfileResult> {
  const profile = await getAmbassadorProfile(client, userId);
  if (!profile) {
    throw new NotFoundError('Ambassador profile not found');
  }

  return { profile };
}

/**
 * Updates allowed fields (`name`, `phone`, `city`) on the authenticated Ambassador's
 * `photo_profiles` record under RLS and returns the refreshed profile.
 */
export async function modifyAmbassadorProfile(
  client: SupabaseClient,
  userId: string,
  input: UpdateAmbassadorProfileBody,
): Promise<AmbassadorProfileResult> {
  const profile = await updateAmbassadorProfile(client, userId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.city !== undefined ? { city: input.city } : {}),
    ...(input.socialLinks !== undefined ? { socialLinks: input.socialLinks } : {}),
    ...(input.bio !== undefined ? { bio: input.bio } : {}),
    ...(input.college !== undefined ? { college: input.college } : {}),
    ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
  });

  if (!profile) {
    throw new NotFoundError('Ambassador profile not found');
  }

  return { profile };
}

/**
 * Lists paginated referral attribution records belonging to the authenticated Ambassador.
 */
export async function fetchAmbassadorReferrals(
  client: SupabaseClient,
  ambassadorId: string,
  query: ListAmbassadorReferralsQuery,
): Promise<PaginatedResult<AmbassadorReferralRecord>> {
  return listAmbassadorReferrals(client, ambassadorId, query);
}
