import type { SupabaseClient } from '@supabase/supabase-js';
import type { ListAmbassadorReferralsQuery } from '../schemas/ambassadors.schema';
import { ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

const PROFILE_COLUMNS = 'id, email, name, phone, city, active, created_at';
const AMBASSADOR_COLUMNS = 'user_id, application_id, referral_code, active, created_at';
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
}

export interface AmbassadorProfileUpdateInput {
  name?: string;
  phone?: string;
  city?: string;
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
  const updatePayload: AmbassadorProfileUpdateInput = {};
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
    const { data: updatedProfileData, error: updateError } = await client
      .from('photo_profiles')
      .update(updatePayload)
      .eq('id', userId)
      .select(PROFILE_COLUMNS)
      .maybeSingle();

    if (updateError) {
      throw mapSupabaseDatabaseError(updateError);
    }

    if (!isOwnedProfileRow(updatedProfileData, userId)) {
      return null;
    }

    const ambassadorBundle = await fetchAmbassadorAndApplication(client, userId);
    if (!ambassadorBundle) {
      return null;
    }

    return normalizeAmbassadorProfile(
      updatedProfileData,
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

    const { data, error, count } = await client
      .from('photo_referral_orders')
      .select(REFERRAL_ORDER_COLUMNS, { count: 'exact' })
      .eq('ambassador_id', ambassadorId)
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
