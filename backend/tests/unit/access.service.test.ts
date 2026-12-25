import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/http';
import {
  isStaffPortalRole,
  STAFF_ACTIVATION_BLOCKERS,
  STAFF_PORTAL_ROLES,
} from '../../src/types/staff';
import {
  assertAccountActiveAndResolveAccess,
  createAccessContextResolver,
  resolveVerifiedAccessContext,
} from '../../src/services/access.service';
import { ForbiddenError, ServiceUnavailableError } from '../../src/utils/AppError';

function createScopedClientMock(rows: {
  staff?: { data: unknown; error?: unknown };
  profile?: { data: unknown; error?: unknown };
  ambassador?: { data: unknown; error?: unknown };
}): SupabaseClient {
  const from = vi.fn((table: string) => {
    let result = { data: null as unknown, error: null as unknown };
    if (table === 'photo_v2_staff') {
      result = { data: rows.staff?.data ?? null, error: rows.staff?.error ?? null };
    } else if (table === 'photo_profiles') {
      result = { data: rows.profile?.data ?? null, error: rows.profile?.error ?? null };
    } else if (table === 'photo_ambassadors') {
      result = { data: rows.ambassador?.data ?? null, error: rows.ambassador?.error ?? null };
    }

    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue(result),
        }),
      }),
    };
  });

  return { from } as unknown as SupabaseClient;
}

describe('AccessContextResolver service', () => {
  const userId = '11111111-1111-4111-8111-111111111111';

  it('resolves active customer role when profile is active and user is neither ambassador nor staff', async () => {
    const supabase = createScopedClientMock({
      staff: { data: null },
      profile: { data: { id: userId, active: true } },
      ambassador: { data: null },
    });

    const context = await resolveVerifiedAccessContext({ userId, supabase });
    expect(context).toEqual({
      userId,
      role: 'customer',
      active: true,
      profileId: userId,
    });
  });

  it('returns inactive context when customer profile is deactivated and blocks on assertAccountActiveAndResolveAccess', async () => {
    const supabase = createScopedClientMock({
      staff: { data: null },
      profile: { data: { id: userId, active: false } },
      ambassador: { data: null },
    });

    const context = await resolveVerifiedAccessContext({ userId, supabase });
    expect(context).toEqual({
      userId,
      role: 'customer',
      active: false,
      profileId: userId,
    });

    await expect(assertAccountActiveAndResolveAccess({ userId, supabase })).rejects.toMatchObject({
      statusCode: 403,
      code: ERROR_CODES.ACCOUNT_INACTIVE,
    });
  });

  it('resolves user present in photo_ambassadors strictly as ambassador (not customer)', async () => {
    const supabase = createScopedClientMock({
      staff: { data: null },
      profile: { data: { id: userId, active: true } },
      ambassador: { data: { user_id: userId, active: true } },
    });

    const resolver = createAccessContextResolver();
    const context = await resolver({
      req: {} as never,
      user: { id: userId } as never,
      supabase,
    });

    expect(context).toEqual({
      userId,
      role: 'ambassador',
      active: true,
      profileId: userId,
    });
  });

  it('marks ambassador inactive when either photo_profiles.active or photo_ambassadors.active is false', async () => {
    const inactiveAmbassadorClient = createScopedClientMock({
      profile: { data: { id: userId, active: true } },
      ambassador: { data: { user_id: userId, active: false } },
    });

    const ctx1 = await resolveVerifiedAccessContext({
      userId,
      supabase: inactiveAmbassadorClient,
    });
    expect(ctx1?.role).toBe('ambassador');
    expect(ctx1?.active).toBe(false);

    const inactiveProfileClient = createScopedClientMock({
      profile: { data: { id: userId, active: false } },
      ambassador: { data: { user_id: userId, active: true } },
    });
    const ctx2 = await resolveVerifiedAccessContext({
      userId,
      supabase: inactiveProfileClient,
    });
    expect(ctx2?.role).toBe('ambassador');
    expect(ctx2?.active).toBe(false);
  });

  it('never assumes Admin or Manufacturer roles for a malformed V2 staff role and blocks inactive staff with ACCOUNT_INACTIVE', async () => {
    const activeStaffClient = createScopedClientMock({
      staff: { data: { user_id: userId, active: true } },
      profile: { data: { id: userId, active: true } },
    });

    const activeStaffContext = await resolveVerifiedAccessContext({
      userId,
      supabase: activeStaffClient,
    });
    expect(activeStaffContext).toBeNull();

    const inactiveStaffClient = createScopedClientMock({
      staff: { data: { user_id: userId, active: false } },
      profile: { data: { id: userId, active: true } },
    });

    await expect(
      resolveVerifiedAccessContext({ userId, supabase: inactiveStaffClient }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: ERROR_CODES.ACCOUNT_INACTIVE,
    });
  });

  it('returns null when photo_profiles record is missing and masks DB/transport errors', async () => {
    const missingProfileClient = createScopedClientMock({
      staff: { data: null },
      profile: { data: null },
      ambassador: { data: null },
    });

    expect(
      await resolveVerifiedAccessContext({ userId, supabase: missingProfileClient }),
    ).toBeNull();

    const rlsErrorClient = createScopedClientMock({
      profile: { data: null, error: { code: '42501', message: 'permission denied for photo_profiles' } },
    });
    let caught: unknown;
    try {
      await resolveVerifiedAccessContext({ userId, supabase: rlsErrorClient });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ForbiddenError);
    expect((caught as Error).message).not.toContain('photo_profiles');

    const throwingClient = {
      from: vi.fn().mockImplementation(() => {
        throw new Error('ECONNRESET internal host');
      }),
    } as unknown as SupabaseClient;
    await expect(
      resolveVerifiedAccessContext({ userId, supabase: throwingClient }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
  });

  it('defensively ignores mismatched user_id/id rows returned for staff, profile, or ambassador', async () => {
    const otherUserId = '99999999-9999-4999-8999-999999999999';
    const mismatchedClient = createScopedClientMock({
      staff: { data: { user_id: otherUserId, active: false } },
      profile: { data: { id: otherUserId, active: true } },
      ambassador: { data: { user_id: otherUserId, active: true } },
    });

    await expect(
      resolveVerifiedAccessContext({ userId, supabase: mismatchedClient }),
    ).resolves.toBeNull();
  });

  it('validates staff portal role guards and activation blockers strictly', () => {
    expect(STAFF_PORTAL_ROLES).toEqual(['manufacturer', 'admin']);
    expect(isStaffPortalRole('manufacturer')).toBe(true);
    expect(isStaffPortalRole('admin')).toBe(true);
    expect(isStaffPortalRole('customer')).toBe(false);
    expect(isStaffPortalRole('ambassador')).toBe(false);
    expect(isStaffPortalRole('staff')).toBe(false);
    expect(STAFF_ACTIVATION_BLOCKERS.manufacturer.readyWithoutDbChanges).toBe(false);
    expect(STAFF_ACTIVATION_BLOCKERS.admin.readyWithoutDbChanges).toBe(false);
  });
});
