import type { SupabaseClient, User } from '@supabase/supabase-js';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';

const { requestScopedClientRef, factoryCalls } = vi.hoisted(() => ({
  requestScopedClientRef: { current: null as SupabaseClient | null },
  factoryCalls: vi.fn<(token: string) => void>(),
}));

vi.mock('../../src/config/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/config/supabase')>();
  return {
    ...actual,
    createRequestScopedSupabaseClientFactory: () => {
      return (verifiedAccessToken: string) => {
        factoryCalls(verifiedAccessToken);
        return requestScopedClientRef.current;
      };
    },
  };
});

import { createApp } from '../../src/app';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_customer_test',
  });
}

function createFakeUser(): User {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'customer@example.com',
  };
}

const VALID_ADDRESS = {
  id: 'addr-1',
  label: 'Home',
  recipientName: 'Meera Nair',
  street: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
  phone: '+91 98450 00000',
  isDefault: true,
};

function withDefaultAccessTables(
  userId: string,
  tableHandler: (table: string) => unknown,
  overrides: {
    staff?: { user_id: string; active: boolean } | null;
    profile?: { id: string; active: boolean } | null;
    ambassador?: { user_id: string; active: boolean } | null;
    profileSelect?: unknown;
    profileUpdate?: unknown;
  } = {},
) {
  return vi.fn((table: string) => {
    if (table === 'photo_v2_staff') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      };
    }
    if (table === 'photo_staff') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: overrides.staff ?? null, error: null }),
          }),
        }),
      };
    }
    if (table === 'photo_ambassadors') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: overrides.ambassador ?? null, error: null }),
          }),
        }),
      };
    }
    if (table === 'photo_profiles') {
      if (overrides.profileSelect || overrides.profileUpdate) {
        return {
          ...(overrides.profileSelect ? { select: overrides.profileSelect } : {}),
          ...(overrides.profileUpdate ? { update: overrides.profileUpdate } : {}),
        };
      }
      const profileData =
        overrides.profile === undefined ? { id: userId, active: true } : overrides.profile;
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: profileData, error: null }),
          }),
        }),
      };
    }
    return tableHandler(table);
  });
}

describe('Customer API (/api/v1/customers)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('requires authentication for /me and /me/state', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    for (const reqPromise of [
      request(app).get('/api/v1/customers/me'),
      request(app).patch('/api/v1/customers/me').send({ name: 'Meera Nair' }),
      request(app).get('/api/v1/customers/me/state'),
      request(app).put('/api/v1/customers/me/state').send({ wishlist: ['mp-wa-01'] }),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('returns photo_profiles record on GET /api/v1/customers/me and rejects unsupported PUT /me', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const profileRow = {
      id: user.id,
      email: user.email,
      full_name: 'Meera Nair',
    };

    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const baseFrom = vi.fn();

    const maybeSingle = vi.fn().mockResolvedValue({ data: profileRow, error: null });
    const limit = vi.fn().mockReturnValue({ maybeSingle });
    const profileEq = vi.fn().mockReturnValue({
      limit,
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: user.id, active: true }, error: null }),
    });
    const select = vi.fn().mockReturnValue({
      eq: profileEq,
    });
    const scopedFrom = withDefaultAccessTables(user.id, () => ({}), { profileSelect: select });
    requestScopedClientRef.current = { from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser }, from: baseFrom } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.customer.jwt');

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toEqual(profileRow);
    expect(profileEq).toHaveBeenCalledWith('id', user.id);
    expect(factoryCalls).toHaveBeenCalledWith('verified.customer.jwt');
    expect(baseFrom).not.toHaveBeenCalled();
    expect(scopedFrom).toHaveBeenCalledWith('photo_profiles');

    const updateAttempt = await request(app)
      .put('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({ full_name: 'Updated Name' });
    expect(updateAttempt.status).toBe(404);
  });

  it('reads and updates customer state while preserving omitted sections and rejecting client user_id', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const existingRow = {
      user_id: user.id,
      addresses: [VALID_ADDRESS],
      wishlist: ['mp-wa-01'],
    };
    const updatedRow = {
      user_id: user.id,
      addresses: [VALID_ADDRESS],
      wishlist: ['mp-wa-01', 'mp-pf-01'],
    };

    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: existingRow, error: null })
      .mockResolvedValueOnce({ data: existingRow, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const selectGet = vi.fn().mockReturnValue({ eq });

    const single = vi.fn().mockResolvedValue({ data: updatedRow, error: null });
    const selectUpsert = vi.fn().mockReturnValue({ single });
    const upsert = vi.fn().mockReturnValue({ select: selectUpsert });

    const scopedFrom = withDefaultAccessTables(user.id, () => ({
      select: selectGet,
      upsert,
    }));
    requestScopedClientRef.current = { from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const getRes = await request(app)
      .get('/api/v1/customers/me/state')
      .set('Authorization', 'Bearer verified.customer.jwt');
    expect(getRes.status).toBe(200);
    expect(getRes.body.data).toEqual({
      addresses: [VALID_ADDRESS],
      wishlist: ['mp-wa-01'],
    });

    const spoofedRes = await request(app)
      .put('/api/v1/customers/me/state')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({ user_id: 'other-user-id', wishlist: ['mp-pf-01'] });
    expect(spoofedRes.status).toBe(422);
    expect(spoofedRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(upsert).not.toHaveBeenCalled();

    const putRes = await request(app)
      .put('/api/v1/customers/me/state')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({ wishlist: ['mp-wa-01', 'mp-pf-01', 'mp-wa-01'] });
    expect(putRes.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      {
        user_id: user.id,
        addresses: [VALID_ADDRESS],
        wishlist: ['mp-wa-01', 'mp-pf-01'],
      },
      { onConflict: 'user_id' },
    );
    expect(putRes.body.data).toEqual({
      addresses: [VALID_ADDRESS],
      wishlist: ['mp-wa-01', 'mp-pf-01'],
    });
  });

  it('maps RLS permission violations safely without exposing table details', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const maybeSingle = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied for table photo_customer_state' },
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    requestScopedClientRef.current = {
      from: withDefaultAccessTables(user.id, () => ({ select })),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get('/api/v1/customers/me/state')
      .set('Authorization', 'Bearer verified.customer.jwt');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(res.body)).not.toContain('photo_customer_state');
  });

  it('rejects inactive accounts, ambassadors, and staff without assumed roles from Customer APIs', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // Ambassador blocked from customer routes (403 INSUFFICIENT_PERMISSIONS)
    requestScopedClientRef.current = {
      from: withDefaultAccessTables(
        user.id,
        () => ({}),
        { ambassador: { user_id: user.id, active: true } },
      ),
    } as unknown as SupabaseClient;
    const ambRes = await request(app)
      .get('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(ambRes.status).toBe(403);
    expect(ambRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    // Inactive customer blocked (403 ACCOUNT_INACTIVE)
    requestScopedClientRef.current = {
      from: withDefaultAccessTables(
        user.id,
        () => ({}),
        { profile: { id: user.id, active: false } },
      ),
    } as unknown as SupabaseClient;
    const inactiveRes = await request(app)
      .get('/api/v1/customers/me/state')
      .set('Authorization', 'Bearer verified.inactive.jwt');
    expect(inactiveRes.status).toBe(403);
    expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');

    // Staff without role column rejected safely (403 FORBIDDEN)
    requestScopedClientRef.current = {
      from: withDefaultAccessTables(
        user.id,
        () => ({}),
        { staff: { user_id: user.id, active: true } },
      ),
    } as unknown as SupabaseClient;
    const staffRes = await request(app)
      .get('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.staff.jwt');
    expect(staffRes.status).toBe(403);
    expect(staffRes.body.error.code).toBe('FORBIDDEN');

    const staffPatchRes = await request(app)
      .patch('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.staff.jwt')
      .send({ name: 'Staff Name' });
    expect(staffPatchRes.status).toBe(403);
    expect(staffPatchRes.body.error.code).toBe('FORBIDDEN');

    requestScopedClientRef.current = {
      from: withDefaultAccessTables(
        user.id,
        () => ({}),
        { ambassador: { user_id: user.id, active: true } },
      ),
    } as unknown as SupabaseClient;
    const ambPatchRes = await request(app)
      .patch('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt')
      .send({ name: 'Amb Name' });
    expect(ambPatchRes.status).toBe(403);
    expect(ambPatchRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
  });

  it('updates name, phone, and city on PATCH /api/v1/customers/me for authenticated customer', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const updatedProfile = {
      id: user.id,
      email: user.email,
      name: 'Meera Nair',
      phone: '+91 98450 22222',
      city: 'Bengaluru, Karnataka',
      active: true,
    };

    const accessEq = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: user.id, active: true }, error: null }),
    });
    const accessSelect = vi.fn().mockReturnValue({ eq: accessEq });

    const updateMaybeSingle = vi.fn().mockResolvedValue({ data: updatedProfile, error: null });
    const updateSelect = vi.fn().mockReturnValue({ maybeSingle: updateMaybeSingle });
    const updateEq = vi.fn().mockReturnValue({ select: updateSelect });
    const update = vi.fn().mockReturnValue({ eq: updateEq });

    requestScopedClientRef.current = {
      from: withDefaultAccessTables(user.id, () => ({}), {
        profileSelect: accessSelect,
        profileUpdate: update,
      }),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .patch('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        name: '  Meera Nair  ',
        phone: ' +91 98450 22222 ',
        city: ' Bengaluru, Karnataka ',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.profile).toEqual(updatedProfile);
    expect(update).toHaveBeenCalledWith({
      name: 'Meera Nair',
      phone: '+91 98450 22222',
      city: 'Bengaluru, Karnataka',
    });
    expect(updateEq).toHaveBeenCalledWith('id', user.id);
    expect(factoryCalls).toHaveBeenCalledWith('verified.customer.jwt');
  });

  it('rejects invalid fields and protected attributes on PATCH /api/v1/customers/me with 422', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const accessSelect = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: user.id, active: true }, error: null }),
      }),
    });
    const update = vi.fn();

    requestScopedClientRef.current = {
      from: withDefaultAccessTables(user.id, () => ({}), {
        profileSelect: accessSelect,
        profileUpdate: update,
      }),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    for (const badPayload of [
      {},
      { name: 'A' },
      { phone: '123' },
      { phone: 'not-a-phone-abc!' },
      { city: 'x'.repeat(101) },
      { email: 'attacker@example.com', name: 'Meera Nair' },
      { id: '99999999-9999-4999-8999-999999999999', name: 'Meera Nair' },
      { user_id: '99999999-9999-4999-8999-999999999999', name: 'Meera Nair' },
      { active: false, name: 'Meera Nair' },
      { avatar_url: 'https://example.com/avatar.png', name: 'Meera Nair' },
    ]) {
      const res = await request(app)
        .patch('/api/v1/customers/me')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send(badPayload);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(update).not.toHaveBeenCalled();
  });

  it('rejects inactive customer on PATCH /me and masks database permission errors safely', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    requestScopedClientRef.current = {
      from: withDefaultAccessTables(user.id, () => ({}), {
        profile: { id: user.id, active: false },
      }),
    } as unknown as SupabaseClient;

    const inactiveRes = await request(app)
      .patch('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.inactive.jwt')
      .send({ name: 'Meera Nair' });
    expect(inactiveRes.status).toBe(403);
    expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');

    const accessSelect = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: user.id, active: true }, error: null }),
      }),
    });
    const updateMaybeSingle = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { code: '42501', message: 'permission denied for table photo_profiles' },
      })
      .mockResolvedValueOnce({ data: null, error: null });
    const updateEq = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({ maybeSingle: updateMaybeSingle }),
    });
    const update = vi.fn().mockReturnValue({ eq: updateEq });
    requestScopedClientRef.current = {
      from: withDefaultAccessTables(user.id, () => ({}), {
        profileSelect: accessSelect,
        profileUpdate: update,
      }),
    } as unknown as SupabaseClient;

    const permRes = await request(app)
      .patch('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({ name: 'Meera Nair' });
    expect(permRes.status).toBe(403);
    expect(permRes.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(permRes.body)).not.toContain('photo_profiles');

    const rlsEmptyRes = await request(app)
      .patch('/api/v1/customers/me')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({ name: 'Other Customer' });
    expect(rlsEmptyRes.status).toBe(404);
    expect(rlsEmptyRes.body.error.code).toBe('NOT_FOUND');
    expect(updateEq).toHaveBeenCalledWith('id', user.id);
  });
});
