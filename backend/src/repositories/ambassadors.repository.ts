import type { SupabaseClient } from '@supabase/supabase-js';
import type { ListAmbassadorReferralsQuery } from '../schemas/ambassadors.schema';
import { ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

const PROFILE_COLUMNS = 'id, email, name, phone, city, active, created_at';
const AMBASSADOR_COLUMNS =
  'user_id, application_id, referral_code, active, created_at, social_links, bio, college, pincode';
const APPLICATION_COLUMNS = 'id, customer_id, social, experience';
const REFERRAL_ORDER_COLUMNS = 'order_id, ambassador_id, created_at';

export interface AmbassadorReferralRecord {
  orderId: string;
  createdAt: string;
}

interface RawReferralOrderRow {
  order_id?: unknown;
  ambassador_id?: unknown;
  created_at?: unknown;
}

export interface AmbassadorProfileRecord {
  userId: string;
  email: string;
  name: string;
  phone: string;
  city: string;
  profileActive: boolean;
  ambassadorActive: boolean;
  referralCode: string;
  applicationId: string;
  createdAt: string;
  social: string;
  experience: string;
  socialLinks: Record<string, string> | null;
  bio: string | null;
  college: string | null;
  pincode: string | null;
}

export interface AmbassadorProfileUpdateInput {
  name?: string;
  phone?: string;
  city?: string;
  socialLinks?: Record<string, string> | null;
  bio?: string | null;
  college?: string | null;
  pincode?: string | null;
}

interface RawProfileRow {
  id?: unknown;
  email?: unknown;
  name?: unknown;
  phone?: unknown;
  city?: unknown;
  active?: unknown;
  created_at?: unknown;
}

interface RawAmbassadorRow {
  user_id?: unknown;
  application_id?: unknown;
  referral_code?: unknown;
  active?: unknown;
  created_at?: unknown;
  social_links?: unknown;
  bio?: unknown;
  college?: unknown;
  pincode?: unknown;
}

interface RawApplicationRow {
  id?: unknown;
  customer_id?: unknown;
  social?: unknown;
  experience?: unknown;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asBoolean(value: unknown): boolean {
  return typeof value === 'boolean' ? value : false;
}

function isOwnedProfileRow(row: unknown, userId: string): row is RawProfileRow {
  return Boolean(
    row &&
      typeof row === 'object' &&
      !Array.isArray(row) &&
      (row as RawProfileRow).id === userId,
  );
}

function isOwnedAmbassadorRow(row: unknown, userId: string): row is RawAmbassadorRow {
  return Boolean(
    row &&
      typeof row === 'object' &&
      !Array.isArray(row) &&
      (row as RawAmbassadorRow).user_id === userId,
  );
}

function isOwnedApplicationRow(
  row: unknown,
  userId: string,
  applicationId: string,
): row is RawApplicationRow {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return false;
  }
  const candidate = row as RawApplicationRow;
  return candidate.customer_id === userId && candidate.id === applicationId;
}

function isOwnedReferralOrderRow(row: unknown, ambassadorId: string): row is RawReferralOrderRow {
  return Boolean(
    row &&
      typeof row === 'object' &&
      !Array.isArray(row) &&
      typeof (row as RawReferralOrderRow).ambassador_id === 'string' &&
      (row as RawReferralOrderRow).ambassador_id === ambassadorId &&
      typeof (row as RawReferralOrderRow).order_id === 'string',
  );
}

function normalizeReferralOrderRow(row: RawReferralOrderRow): AmbassadorReferralRecord {
  return {
    orderId: asString(row.order_id),
    createdAt: asString(row.created_at),
  };
}

function normalizeAmbassadorProfile(
  profile: RawProfileRow,
  ambassador: RawAmbassadorRow,
  application: RawApplicationRow | null,
): AmbassadorProfileRecord {
  const createdAt = asString(ambassador.created_at) || asString(profile.created_at);

  return {
    userId: asString(profile.id),
    email: asString(profile.email),
    name: asString(profile.name),
    phone: asString(profile.phone),
    city: asString(profile.city),
    profileActive: asBoolean(profile.active),
    ambassadorActive: asBoolean(ambassador.active),
    referralCode: asString(ambassador.referral_code),
    applicationId: asString(ambassador.application_id),
    createdAt,
    social: application ? asString(application.social) : '',
    experience: application ? asString(application.experience) : '',
    socialLinks:
      ambassador.social_links &&
      typeof ambassador.social_links === 'object' &&
      !Array.isArray(ambassador.social_links)
        ? (ambassador.social_links as Record<string, string>)
        : null,
    bio: typeof ambassador.bio === 'string' ? ambassador.bio : null,
    college: typeof ambassador.college === 'string' ? ambassador.college : null,
    pincode: typeof ambassador.pincode === 'string' ? ambassador.pincode : null,
  };
}

async function fetchAmbassadorAndApplication(
  client: SupabaseClient,
  userId: string,
): Promise<{ ambassador: RawAmbassadorRow; application: RawApplicationRow | null } | null> {
  const { data: ambassadorData, error: ambassadorError } = await client
    .from('photo_ambassadors')
    .select(AMBASSADOR_COLUMNS)
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();

  if (ambassadorError) {
    throw mapSupabaseDatabaseError(ambassadorError);
  }

  if (!isOwnedAmbassadorRow(ambassadorData, userId)) {
    return null;
  }

  const applicationId = asString(ambassadorData.application_id);
  let application: RawApplicationRow | null = null;

  if (applicationId) {
    const { data: appData, error: appError } = await client
      .from('photo_applications')
      .select(APPLICATION_COLUMNS)
      .eq('id', applicationId)
      .eq('customer_id', userId)
      .limit(1)
      .maybeSingle();

    if (appError) {
      throw mapSupabaseDatabaseError(appError);
    }

    if (isOwnedApplicationRow(appData, userId, applicationId)) {
      application = appData;
    }
  }

  return {
    ambassador: ambassadorData,
    application,
  };
}

/**
 * Fetches the authenticated Ambassador's merged profile from `photo_profiles`,
 * `photo_ambassadors`, and their own `photo_applications` row under RLS.
 */
export async function getAmbassadorProfile(
  client: SupabaseClient,
  userId: string,
): Promise<AmbassadorProfileRecord | null> {
  try {
    const [profileResult, ambassadorBundle] = await Promise.all([
      client
        .from('photo_profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', userId)
        .limit(1)
        .maybeSingle(),
      fetchAmbassadorAndApplication(client, userId),
    ]);

    if (profileResult.error) {
      throw mapSupabaseDatabaseError(profileResult.error);
    }

    if (!isOwnedProfileRow(profileResult.data, userId) || !ambassadorBundle) {
      return null;
    }

    return normalizeAmbassadorProfile(
      profileResult.data,
      ambassadorBundle.ambassador,
      ambassadorBundle.application,
    );
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Ambassador profile service is temporarily unavailable');
  }
}

/**
 * Updates allowed `photo_profiles` fields (`name`, `phone`, `city`) for the
 * authenticated Ambassador under RLS and returns the refreshed merged profile.
 */
export async function updateAmbassadorProfile(
  client: SupabaseClient,
  userId: string,
  patch: AmbassadorProfileUpdateInput,
): Promise<AmbassadorProfileRecord | null> {
  const profilePayload: { name?: string; phone?: string; city?: string } = {};
  if (patch.name !== undefined) {
    profilePayload.name = patch.name;
  }
  if (patch.phone !== undefined) {
    profilePayload.phone = patch.phone;
  }
  if (patch.city !== undefined) {
    profilePayload.city = patch.city;
  }

  const ambassadorPayload: {
    social_links?: Record<string, string> | null;
    bio?: string | null;
    college?: string | null;
    pincode?: string | null;
  } = {};
  if (patch.socialLinks !== undefined) {
    ambassadorPayload.social_links = patch.socialLinks;
  }
  if (patch.bio !== undefined) {
    ambassadorPayload.bio = patch.bio;
  }
  if (patch.college !== undefined) {
    ambassadorPayload.college = patch.college;
  }
  if (patch.pincode !== undefined) {
    ambassadorPayload.pincode = patch.pincode;
  }

  try {
    let profileRow: RawProfileRow | null = null;
    if (Object.keys(profilePayload).length > 0) {
      const { data: updatedProfileData, error: updateError } = await client
        .from('photo_profiles')
        .update(profilePayload)
        .eq('id', userId)
        .select(PROFILE_COLUMNS)
        .maybeSingle();

      if (updateError) {
        throw mapSupabaseDatabaseError(updateError);
      }

      if (!isOwnedProfileRow(updatedProfileData, userId)) {
        return null;
      }
      profileRow = updatedProfileData;
    } else {
      const { data: existingProfile, error: profileError } = await client
        .from('photo_profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', userId)
        .limit(1)
        .maybeSingle();

      if (profileError) {
        throw mapSupabaseDatabaseError(profileError);
      }
      if (!isOwnedProfileRow(existingProfile, userId)) {
        return null;
      }
      profileRow = existingProfile;
    }

    if (Object.keys(ambassadorPayload).length > 0) {
      const { data: updatedAmbassadorData, error: ambUpdateError } = await client
        .from('photo_ambassadors')
        .update(ambassadorPayload)
        .eq('user_id', userId)
        .select(AMBASSADOR_COLUMNS)
        .maybeSingle();

      if (ambUpdateError) {
        throw mapSupabaseDatabaseError(ambUpdateError);
      }

      if (!isOwnedAmbassadorRow(updatedAmbassadorData, userId)) {
        return null;
      }
    }

    const ambassadorBundle = await fetchAmbassadorAndApplication(client, userId);
    if (!ambassadorBundle) {
      return null;
    }

    return normalizeAmbassadorProfile(
      profileRow,
      ambassadorBundle.ambassador,
      ambassadorBundle.application,
    );
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Ambassador profile service is temporarily unavailable');
  }
}

/**
 * Lists paginated referral attribution rows from `photo_referral_orders` strictly
 * belonging to the authenticated Ambassador (`ambassador_id` filter + RLS), newest-first.
 */
export async function listAmbassadorReferrals(
  client: SupabaseClient,
  ambassadorId: string,
  params: ListAmbassadorReferralsQuery,
): Promise<PaginatedResult<AmbassadorReferralRecord>> {
  try {
    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;

    let query = client
      .from('photo_referral_orders')
      .select(REFERRAL_ORDER_COLUMNS, { count: 'exact' })
      .eq('ambassador_id', ambassadorId);

    if (params.from) {
      query = query.gte('created_at', params.from);
    }
    if (params.to) {
      query = query.lte('created_at', params.to);
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const rawRows = (data ?? []) as unknown[];
    const ownedRows = rawRows.filter((row): row is RawReferralOrderRow =>
      isOwnedReferralOrderRow(row, ambassadorId),
    );
    const items = ownedRows.map(normalizeReferralOrderRow);

    const hasFilteredUnowned = ownedRows.length !== rawRows.length;
    const total = hasFilteredUnowned ? items.length : (count ?? items.length);
    const totalPages = total === 0 ? 0 : Math.ceil(total / params.limit);

    return {
      items,
      total,
      page: params.page,
      limit: params.limit,
      totalPages,
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Ambassador referral service is temporarily unavailable');
  }
}
