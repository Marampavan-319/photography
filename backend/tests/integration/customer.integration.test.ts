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
      request(app).get('/api/v1/customers/me/state'),
      request(app).put('/api/v1/customers/me/state').send({ wishlist: ['mp-wa-01'] }),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('returns photo_profiles record on GET /api/v1/customers/me and keeps profile update blocked', async () => {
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
    const select = vi.fn().mockReturnValue({ limit });
    const scopedFrom = vi.fn().mockReturnValue({ select });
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

    const scopedFrom = vi.fn().mockReturnValue({
      select: selectGet,
      upsert,
    });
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
      from: vi.fn().mockReturnValue({ select }),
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
});
