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

export interface AccessContextRows {
  staff: AccessStaffRow | null;
  profile: AccessProfileRow | null;
  ambassador: AccessAmbassadorRow | null;
}

/**
 * Fetches verified account & role rows strictly from existing Supabase tables
 * (`photo_staff`, `photo_profiles`, `photo_ambassadors`) using the caller's
 * request-scoped RLS client. Never guesses unmodeled staff portal roles.
 */
export async function fetchAccessContextRows(
  client: SupabaseClient,
  userId: string,
): Promise<AccessContextRows> {
  try {
    const [staffResult, profileResult, ambassadorResult] = await Promise.all([
      client.from('photo_staff').select('user_id, active').eq('user_id', userId).maybeSingle(),
      client.from('photo_profiles').select('id, active').eq('id', userId).maybeSingle(),
      client.from('photo_ambassadors').select('user_id, active').eq('user_id', userId).maybeSingle(),
    ]);

    if (staffResult.error) {
      throw mapSupabaseDatabaseError(staffResult.error);
    }
    if (profileResult.error) {
      throw mapSupabaseDatabaseError(profileResult.error);
    }
    if (ambassadorResult.error) {
      throw mapSupabaseDatabaseError(ambassadorResult.error);
    }

    const staffData = staffResult.data as Partial<AccessStaffRow> | null;
    const profileData = profileResult.data as Partial<AccessProfileRow> | null;
    const ambassadorData = ambassadorResult.data as Partial<AccessAmbassadorRow> | null;

    return {
      staff:
        staffData &&
        staffData.user_id === userId &&
        typeof staffData.active === 'boolean'
          ? { user_id: staffData.user_id, active: staffData.active }
          : null,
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
