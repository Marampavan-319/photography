import type { SupabaseClient } from '@supabase/supabase-js';
import { ERROR_CODES } from '../constants/http';
import { fetchAccessContextRows } from '../repositories';
import type { AccessContextResolver, PortalRole, VerifiedAccessContext } from '../types/auth';
import { ForbiddenError } from '../utils/AppError';

/**
 * Resolves a verified `VerifiedAccessContext` from existing database tables
 * (`photo_staff`, `photo_profiles`, `photo_ambassadors`) under RLS:
 *
 * - Inactive `photo_staff` rows raise `403 ACCOUNT_INACTIVE`.
 * - Active `photo_staff` rows return `null` rather than guessing `admin` vs `manufacturer`
 *   until the database adds an explicit staff role column, and never fall back to `customer`.
 * - Missing `photo_profiles` rows return `null` (`403 FORBIDDEN`).
 * - Users present in `photo_ambassadors` resolve strictly as `'ambassador'` (never `'customer'`),
 *   so Customer-only routes do not grant Ambassadors unrestricted Customer API access.
 * - Activation requires `photo_profiles.active` (and `photo_ambassadors.active` for ambassadors).
 */
export async function resolveVerifiedAccessContext(params: {
  userId: string;
  supabase: SupabaseClient;
}): Promise<VerifiedAccessContext | null> {
  const rows = await fetchAccessContextRows(params.supabase, params.userId);

  if (rows.staff) {
    if (!rows.staff.active) {
      throw new ForbiddenError(
        'This account has been deactivated. Please contact an administrator.',
        ERROR_CODES.ACCOUNT_INACTIVE,
      );
    }
    return null;
  }

  if (!rows.profile) {
    return null;
  }

  const role: PortalRole = rows.ambassador ? 'ambassador' : 'customer';
  const active = rows.profile.active && (rows.ambassador ? rows.ambassador.active : true);

  return {
    userId: params.userId,
    role,
    active,
    profileId: rows.profile.id,
  };
}

/**
 * Enforces that an authenticated user's database account is not inactive (`403 ACCOUNT_INACTIVE`)
 * and returns any safely resolved access context (`null` when role separation is pending).
 */
export async function assertAccountActiveAndResolveAccess(params: {
  userId: string;
  supabase: SupabaseClient;
}): Promise<VerifiedAccessContext | null> {
  const context = await resolveVerifiedAccessContext(params);

  if (context && !context.active) {
    throw new ForbiddenError(
      'This account has been deactivated. Please contact an administrator.',
      ERROR_CODES.ACCOUNT_INACTIVE,
    );
  }

  return context;
}

/**
 * Builds the shared DB-backed `AccessContextResolver` for `createRoleGuard` / `requireRole`.
 */
export function createAccessContextResolver(): AccessContextResolver {
  return async ({ user, supabase }) =>
    resolveVerifiedAccessContext({
      userId: user.id,
      supabase,
    });
}
