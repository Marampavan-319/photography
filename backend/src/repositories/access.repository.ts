import type { SupabaseClient } from '@supabase/supabase-js';
import { ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';

export interface AccessProfileRow {
  id: string;
  active: boolean;
}

export interface AccessAmbassadorRow {
  user_id: string;
  active: boolean;
}

export interface AccessStaffRow {
  user_id: string;
  active: boolean;
}

export interface AccessStaffV2Row {
  user_id: string;
  role: 'admin' | 'manufacturer';
  active: boolean;
}

export interface AccessContextRows {
  staffV2: AccessStaffV2Row | null;
  staff: AccessStaffRow | null;
  profile: AccessProfileRow | null;
  ambassador: AccessAmbassadorRow | null;
}

function isV2StaffRole(value: unknown): value is 'admin' | 'manufacturer' {
  return value === 'admin' || value === 'manufacturer';
}

/**
 * Fetches verified account & role rows strictly from existing Supabase tables
 * (`photo_v2_staff`, `photo_profiles`, `photo_ambassadors`) using
 * the caller's request-scoped RLS client. Never trusts user_metadata or guesses roles.
 */
export async function fetchAccessContextRows(
  client: SupabaseClient,
  userId: string,
): Promise<AccessContextRows> {
  try {
    const [staffV2Result, profileResult, ambassadorResult] = await Promise.all([
      client
        .from('photo_v2_staff')
        .select('user_id, role, active')
        .eq('user_id', userId)
        .maybeSingle(),
      client.from('photo_profiles').select('id, active').eq('id', userId).maybeSingle(),
      client.from('photo_ambassadors').select('user_id, active').eq('user_id', userId).maybeSingle(),
    ]);

    if (staffV2Result.error) {
      throw mapSupabaseDatabaseError(staffV2Result.error);
    }
    if (profileResult.error) {
      throw mapSupabaseDatabaseError(profileResult.error);
    }
    if (ambassadorResult.error) {
      throw mapSupabaseDatabaseError(ambassadorResult.error);
    }

    const staffV2Data = staffV2Result.data as Partial<AccessStaffV2Row> | null;
    const profileData = profileResult.data as Partial<AccessProfileRow> | null;
    const ambassadorData = ambassadorResult.data as Partial<AccessAmbassadorRow> | null;

    return {
      staffV2:
        staffV2Data &&
        staffV2Data.user_id === userId &&
        isV2StaffRole(staffV2Data.role) &&
        typeof staffV2Data.active === 'boolean'
          ? { user_id: staffV2Data.user_id, role: staffV2Data.role, active: staffV2Data.active }
          : null,
      staff: staffV2Data && staffV2Data.user_id === userId && !isV2StaffRole(staffV2Data.role) && typeof staffV2Data.active === "boolean" ? {user_id: userId, active: staffV2Data.active} : null, // A malformed V2 role must fail closed; never infer Customer.
      profile:
        profileData &&
        profileData.id === userId &&
        typeof profileData.active === 'boolean'
          ? { id: profileData.id, active: profileData.active }
          : null,
      ambassador:
        ambassadorData &&
        ambassadorData.user_id === userId &&
        typeof ambassadorData.active === 'boolean'
          ? { user_id: ambassadorData.user_id, active: ambassadorData.active }
          : null,
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Authorization service is temporarily unavailable');
  }
}
