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

const AMBASSADOR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_AMBASSADOR_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const APPLICATION_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ambassadors_test',
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: AMBASSADOR_ID,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-01T10:00:00.000Z',
    email: 'ambassador@example.com',
    ...overrides,
  };
}

interface MockTableState {
  staff?: { user_id: string; active: boolean } | null;
  profileAccess?: { id: string; active: boolean } | null;
  ambassadorAccess?: { user_id: string; active: boolean } | null;
  profileDetail?: { data: unknown; error?: unknown };
  profileUpdate?: { data: unknown; error?: unknown };
  ambassadorDetail?: { data: unknown; error?: unknown };
  applicationDetail?: { data: unknown; error?: unknown };
  referralsSelect?: { data: unknown[] | null; count?: number | null; error?: unknown };
  recordedQueries?: Array<{ table: string; op: string; col?: string; val?: unknown; extra?: unknown }>;
}

function createScopedAmbassadorClient(userId: string, state: MockTableState) {
  const from = vi.fn((table: string) => {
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
          eq: vi.fn((col: string, val: unknown) => {
            state.recordedQueries?.push({ table, op: 'select', col, val });
            return {
              maybeSingle: vi.fn().mockResolvedValue({ data: state.staff ?? null, error: null }),
            };
          }),
        }),
      };
    }

    if (table === 'photo_ambassadors') {
      return {
        select: vi.fn((cols?: string) => ({
          eq: vi.fn((col: string, val: unknown) => {
            state.recordedQueries?.push({ table, op: 'select', col, val });
            if (cols === 'user_id, active') {
              const accessData =
                state.ambassadorAccess === undefined
                  ? { user_id: userId, active: true }
                  : state.ambassadorAccess;
              return {
                maybeSingle: vi.fn().mockResolvedValue({ data: accessData, error: null }),
              };
            }
            return {
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: state.ambassadorDetail?.data ?? null,
                  error: state.ambassadorDetail?.error ?? null,
                }),
              }),
            };
          }),
        })),
      };
    }

    if (table === 'photo_profiles') {
      return {
        select: vi.fn((cols?: string) => ({
          eq: vi.fn((col: string, val: unknown) => {
            state.recordedQueries?.push({ table, op: 'select', col, val });
            if (cols === 'id, active') {
              const accessData =
                state.profileAccess === undefined
                  ? { id: userId, active: true }
                  : state.profileAccess;
              return {
                maybeSingle: vi.fn().mockResolvedValue({ data: accessData, error: null }),
              };
            }
            return {
              limit: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: state.profileDetail?.data ?? null,
                  error: state.profileDetail?.error ?? null,
                }),
              }),
            };
          }),
        })),
        update: vi.fn((_payload: unknown) => ({
          eq: vi.fn((col: string, val: unknown) => {
            state.recordedQueries?.push({ table, op: 'update', col, val });
            return {
              select: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: state.profileUpdate?.data ?? null,
                  error: state.profileUpdate?.error ?? null,
                }),
              }),
            };
          }),
        })),
      };
    }

    if (table === 'photo_applications') {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn((col1: string, val1: unknown) => {
            state.recordedQueries?.push({ table, op: 'select', col: col1, val: val1 });
            return {
              eq: vi.fn((col2: string, val2: unknown) => {
                state.recordedQueries?.push({ table, op: 'select', col: col2, val: val2 });
                return {
                  limit: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: state.applicationDetail?.data ?? null,
                      error: state.applicationDetail?.error ?? null,
                    }),
                  }),
                };
              }),
            };
          }),
        }),
      };
    }

    if (table === 'photo_referral_orders') {
      const orderFn = vi.fn((orderCol: string, orderOpts: unknown) => {
        state.recordedQueries?.push({
          table,
          op: 'order',
          col: orderCol,
          extra: orderOpts,
        });
        return {
          range: vi.fn((fromIdx: number, toIdx: number) => {
            state.recordedQueries?.push({
              table,
              op: 'range',
              extra: { from: fromIdx, to: toIdx },
            });
            return Promise.resolve({
              data: state.referralsSelect?.data ?? [],
              count: state.referralsSelect?.count ?? 0,
              error: state.referralsSelect?.error ?? null,
            });
          }),
        };
      });
      const referralChain = {
        gte: vi.fn((col: string, val: unknown) => {
          state.recordedQueries?.push({ table, op: 'gte', col, val });
          return referralChain;
        }),
        lte: vi.fn((col: string, val: unknown) => {
          state.recordedQueries?.push({ table, op: 'lte', col, val });
          return referralChain;
        }),
        order: orderFn,
      };
      return {
        select: vi.fn((cols: string, opts: unknown) => {
          state.recordedQueries?.push({ table, op: 'select', extra: { cols, opts } });
          return {
            eq: vi.fn((col: string, val: unknown) => {
              state.recordedQueries?.push({ table, op: 'eq', col, val });
              return referralChain;
            }),
          };
        }),
      };
    }

    return {};
  });

  return { client: { from } as unknown as SupabaseClient, from };
}

describe('Ambassador Profile API (/api/v1/ambassadors/me)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('rejects missing authentication with 401 before creating a scoped client', async () => {
    const config = createConfiguredEnv();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser: vi.fn() } } as unknown as SupabaseClient,
    });

    for (const reqPromise of [
      request(app).get('/api/v1/ambassadors/me'),
      request(app).patch('/api/v1/ambassadors/me').send({ name: 'Ananya Rao' }),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(factoryCalls).not.toHaveBeenCalled();
  });

  it('returns the full merged profile on GET /api/v1/ambassadors/me and scopes all queries to userId', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const recordedQueries: Array<{ table: string; op: string; col?: string; val?: unknown }> = [];

    const scoped = createScopedAmbassadorClient(user.id, {
      recordedQueries,
      profileDetail: {
        data: {
          id: user.id,
          email: user.email,
          name: 'Ananya Rao',
          phone: '+91 98450 12345',
          city: 'Bengaluru',
          active: true,
          created_at: '2026-12-01T10:00:00.000Z',
        },
      },
      ambassadorDetail: {
        data: {
          user_id: user.id,
          application_id: APPLICATION_ID,
          referral_code: 'MP-0123456789ABCDEF0123456789ABCDEF',
          active: true,
          created_at: '2026-12-10T10:00:00.000Z',
        },
      },
      applicationDetail: {
        data: {
          id: APPLICATION_ID,
          customer_id: user.id,
          social: '@ananyarao',
          experience: 'Organized 3 campus photo walks',
        },
      },
    });
    requestScopedClientRef.current = scoped.client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt');

    expect(res.status).toBe(200);
    expect(res.body.data.profile).toEqual({
      userId: AMBASSADOR_ID,
      email: 'ambassador@example.com',
      name: 'Ananya Rao',
      phone: '+91 98450 12345',
      city: 'Bengaluru',
      profileActive: true,
      ambassadorActive: true,
      referralCode: 'MP-0123456789ABCDEF0123456789ABCDEF',
      applicationId: APPLICATION_ID,
      createdAt: '2026-12-10T10:00:00.000Z',
      social: '@ananyarao',
      experience: 'Organized 3 campus photo walks',
      socialLinks: null,
      bio: null,
      college: null,
      pincode: null,
    });

    expect(factoryCalls).toHaveBeenCalledWith('verified.ambassador.jwt');
    expect(recordedQueries).toContainEqual({
      table: 'photo_profiles',
      op: 'select',
      col: 'id',
      val: AMBASSADOR_ID,
    });
    expect(recordedQueries).toContainEqual({
      table: 'photo_ambassadors',
      op: 'select',
      col: 'user_id',
      val: AMBASSADOR_ID,
    });
    expect(recordedQueries).toContainEqual({
      table: 'photo_applications',
      op: 'select',
      col: 'customer_id',
      val: AMBASSADOR_ID,
    });
  });

  it('updates name, phone, and city on PATCH /api/v1/ambassadors/me and returns refreshed profile', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const recordedQueries: Array<{ table: string; op: string; col?: string; val?: unknown }> = [];

    const scoped = createScopedAmbassadorClient(user.id, {
      recordedQueries,
      profileUpdate: {
        data: {
          id: user.id,
          email: user.email,
          name: 'Ananya Updated',
          phone: '+91 99000 11111',
          city: 'Mysuru',
          active: true,
          created_at: '2026-12-01T10:00:00.000Z',
        },
      },
      ambassadorDetail: {
        data: {
          user_id: user.id,
          application_id: APPLICATION_ID,
          referral_code: 'MP-0123456789ABCDEF0123456789ABCDEF',
          active: true,
          created_at: '2026-12-10T10:00:00.000Z',
        },
      },
      applicationDetail: {
        data: {
          id: APPLICATION_ID,
          customer_id: user.id,
          social: '@ananyarao',
          experience: 'Organized 3 campus photo walks',
        },
      },
    });
    requestScopedClientRef.current = scoped.client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .patch('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt')
      .send({
        name: '  Ananya Updated  ',
        phone: ' +91 99000 11111 ',
        city: ' Mysuru ',
      });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Ambassador profile updated successfully');
    expect(res.body.data.profile).toEqual({
      userId: AMBASSADOR_ID,
      email: 'ambassador@example.com',
      name: 'Ananya Updated',
      phone: '+91 99000 11111',
      city: 'Mysuru',
      profileActive: true,
      ambassadorActive: true,
      referralCode: 'MP-0123456789ABCDEF0123456789ABCDEF',
      applicationId: APPLICATION_ID,
      createdAt: '2026-12-10T10:00:00.000Z',
      social: '@ananyarao',
      experience: 'Organized 3 campus photo walks',
      socialLinks: null,
      bio: null,
      college: null,
      pincode: null,
    });
    expect(recordedQueries).toContainEqual({
      table: 'photo_profiles',
      op: 'update',
      col: 'id',
      val: AMBASSADOR_ID,
    });
  });

  it('normalizes whitespace-only optional city to empty string on PATCH /api/v1/ambassadors/me', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();

    const scoped = createScopedAmbassadorClient(user.id, {
      profileUpdate: {
        data: {
          id: user.id,
          email: user.email,
          name: 'Ananya Rao',
          phone: '+91 98450 12345',
          city: '',
          active: true,
          created_at: '2026-12-01T10:00:00.000Z',
        },
      },
      ambassadorDetail: {
        data: {
          user_id: user.id,
          application_id: APPLICATION_ID,
          referral_code: 'MP-0123456789ABCDEF0123456789ABCDEF',
          active: true,
          created_at: '2026-12-10T10:00:00.000Z',
        },
      },
    });
    requestScopedClientRef.current = scoped.client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .patch('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt')
      .send({ city: '   ' });

    expect(res.status).toBe(200);
    expect(res.body.data.profile.city).toBe('');
  });

  it('rejects customer, staff, and inactive ambassador accounts with 403', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // Customer (no ambassador row) -> 403 INSUFFICIENT_PERMISSIONS
    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      ambassadorAccess: null,
    }).client;
    for (const method of ['get', 'patch'] as const) {
      const res = await request(app)
        [method]('/api/v1/ambassadors/me')
        .set('Authorization', 'Bearer customer.jwt')
        .send(method === 'patch' ? { name: 'Customer Try' } : undefined);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    }

    // Staff -> 403 FORBIDDEN (unseparated staff context)
    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      staff: { user_id: user.id, active: true },
      ambassadorAccess: null,
    }).client;
    const staffRes = await request(app)
      .get('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer staff.jwt');
    expect(staffRes.status).toBe(403);
    expect(staffRes.body.error.code).toBe('FORBIDDEN');

    // Inactive ambassador (ambassador.active = false) -> 403 ACCOUNT_INACTIVE
    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      ambassadorAccess: { user_id: user.id, active: false },
    }).client;
    const inactiveAmbRes = await request(app)
      .get('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer inactive.amb.jwt');
    expect(inactiveAmbRes.status).toBe(403);
    expect(inactiveAmbRes.body.error.code).toBe('ACCOUNT_INACTIVE');

    // Inactive profile (profile.active = false) -> 403 ACCOUNT_INACTIVE
    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      profileAccess: { id: user.id, active: false },
    }).client;
    const inactiveProfileRes = await request(app)
      .patch('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer inactive.profile.jwt')
      .send({ name: 'Should Block' });
    expect(inactiveProfileRes.status).toBe(403);
    expect(inactiveProfileRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('rejects empty PATCH bodies, invalid name/phone/city values, and protected/unsupported fields with 422', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const recordedQueries: Array<{ table: string; op: string; col?: string; val?: unknown }> = [];

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      recordedQueries,
    }).client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const invalidPayloads: unknown[] = [
      {},
      { name: 'A' },
      { name: 'N'.repeat(151) },
      { phone: '12345' },
      { phone: 'not-a-phone!' },
      { city: 'C'.repeat(101) },
      { city: 12345 },
      { referralCode: 'MP-HACKED', name: 'Ananya Rao' },
      { email: 'spoof@example.com', name: 'Ananya Rao' },
      { userId: OTHER_AMBASSADOR_ID, name: 'Ananya Rao' },
      { id: OTHER_AMBASSADOR_ID, name: 'Ananya Rao' },
      { role: 'admin', name: 'Ananya Rao' },
      { active: false, name: 'Ananya Rao' },
      { profileActive: false, name: 'Ananya Rao' },
      { ambassadorActive: false, name: 'Ananya Rao' },
      { applicationId: APPLICATION_ID, name: 'Ananya Rao' },
      { social: '@newhandle', name: 'Ananya Rao' },
      { pincode: 'bad!@#', name: 'Ananya Rao' },
    ];

    for (const payload of invalidPayloads) {
      const res = await request(app)
        .patch('/api/v1/ambassadors/me')
        .set('Authorization', 'Bearer verified.ambassador.jwt')
        .send(payload as Record<string, unknown>);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(recordedQueries.some((q) => q.op === 'update')).toBe(false);
  });

  it('prevents cross-ambassador data access and hides internal DB errors', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();

    // Cross-ambassador mismatched row returns 404 rather than leaking another user's profile
    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      profileDetail: {
        data: {
          id: OTHER_AMBASSADOR_ID,
          email: 'other@example.com',
          name: 'Other Ambassador',
          phone: '+91 99999 00000',
          city: 'Delhi',
          active: true,
        },
      },
      ambassadorDetail: {
        data: {
          user_id: OTHER_AMBASSADOR_ID,
          application_id: APPLICATION_ID,
          referral_code: 'MP-OTHER',
          active: true,
          created_at: '2026-12-10T10:00:00.000Z',
        },
      },
    }).client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const crossRes = await request(app)
      .get('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(crossRes.status).toBe(404);
    expect(crossRes.body.error.code).toBe('NOT_FOUND');

    // Internal DB error must not expose table/SQL details
    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      profileUpdate: {
        data: null,
        error: { code: '42501', message: 'RLS policy violation on public.photo_profiles' },
      },
    }).client;

    const dbErrRes = await request(app)
      .patch('/api/v1/ambassadors/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt')
      .send({ name: 'Ananya Rao' });

    expect(dbErrRes.status).toBe(403);
    expect(dbErrRes.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(dbErrRes.body)).not.toContain('photo_profiles');
    expect(JSON.stringify(dbErrRes.body)).not.toContain('RLS');
  });
});

describe('Ambassador Referral Attribution API (/api/v1/ambassadors/me/referrals)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('rejects missing authentication with 401 before creating a scoped client', async () => {
    const config = createConfiguredEnv();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser: vi.fn() } } as unknown as SupabaseClient,
    });

    const res = await request(app).get('/api/v1/ambassadors/me/referrals');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(factoryCalls).not.toHaveBeenCalled();
  });

  it('rejects customer, staff, and inactive ambassador accounts with 403', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      ambassadorAccess: null,
    }).client;
    const customerRes = await request(app)
      .get('/api/v1/ambassadors/me/referrals')
      .set('Authorization', 'Bearer customer.jwt');
    expect(customerRes.status).toBe(403);
    expect(customerRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      staff: { user_id: user.id, active: true },
      ambassadorAccess: null,
    }).client;
    const staffRes = await request(app)
      .get('/api/v1/ambassadors/me/referrals')
      .set('Authorization', 'Bearer staff.jwt');
    expect(staffRes.status).toBe(403);
    expect(staffRes.body.error.code).toBe('FORBIDDEN');

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      ambassadorAccess: { user_id: user.id, active: false },
    }).client;
    const inactiveRes = await request(app)
      .get('/api/v1/ambassadors/me/referrals')
      .set('Authorization', 'Bearer inactive.amb.jwt');
    expect(inactiveRes.status).toBe(403);
    expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('lists paginated newest-first referral attributions filtered by ambassador_id with zero joined customer/order fields', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const recordedQueries: Array<{
      table: string;
      op: string;
      col?: string;
      val?: unknown;
      extra?: unknown;
    }> = [];

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      recordedQueries,
      referralsSelect: {
        count: 5,
        data: [
          {
            order_id: '11111111-1111-4111-8111-111111111111',
            ambassador_id: user.id,
            created_at: '2026-12-16T12:00:00.000Z',
            customer_email: 'leak@example.com',
            subtotal: 1999,
          },
          {
            order_id: '22222222-2222-4222-8222-222222222222',
            ambassador_id: user.id,
            created_at: '2026-12-15T12:00:00.000Z',
          },
        ],
      },
    }).client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get('/api/v1/ambassadors/me/referrals?page=2&limit=2')
      .set('Authorization', 'Bearer verified.ambassador.jwt');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      items: [
        {
          orderId: '11111111-1111-4111-8111-111111111111',
          createdAt: '2026-12-16T12:00:00.000Z',
        },
        {
          orderId: '22222222-2222-4222-8222-222222222222',
          createdAt: '2026-12-15T12:00:00.000Z',
        },
      ],
      total: 5,
      page: 2,
      limit: 2,
      totalPages: 3,
    });
    expect(Object.keys(res.body.data.items[0])).toEqual(['orderId', 'createdAt']);

    // Defensive rejection of rows belonging to another ambassador
    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      referralsSelect: {
        count: 1,
        data: [
          {
            order_id: '99999999-9999-4999-8999-999999999999',
            ambassador_id: OTHER_AMBASSADOR_ID,
            created_at: '2026-12-16T12:00:00.000Z',
          },
        ],
      },
    }).client;
    const unownedRes = await request(app)
      .get('/api/v1/ambassadors/me/referrals')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(unownedRes.status).toBe(200);
    expect(unownedRes.body.data).toEqual({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    });

    expect(recordedQueries).toContainEqual({
      table: 'photo_referral_orders',
      op: 'select',
      extra: { cols: 'order_id, ambassador_id, created_at', opts: { count: 'exact' } },
    });
    expect(recordedQueries).toContainEqual({
      table: 'photo_referral_orders',
      op: 'eq',
      col: 'ambassador_id',
      val: AMBASSADOR_ID,
    });
    expect(recordedQueries).toContainEqual({
      table: 'photo_referral_orders',
      op: 'order',
      col: 'created_at',
      extra: { ascending: false },
    });
    expect(recordedQueries).toContainEqual({
      table: 'photo_referral_orders',
      op: 'range',
      extra: { from: 2, to: 3 },
    });
  });

  it('returns empty list and zero total when ambassador has no referrals', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      referralsSelect: { count: 0, data: [] },
    }).client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get('/api/v1/ambassadors/me/referrals')
      .set('Authorization', 'Bearer verified.ambassador.jwt');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    });
  });

  it('rejects invalid page, limit, or unknown query params with 422', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const recordedQueries: Array<{ table: string; op: string }> = [];

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      recordedQueries,
    }).client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    for (const query of [
      'page=0',
      'page=-1',
      'page=abc',
      'limit=0',
      'limit=101',
      'limit=invalid',
      'ambassadorId=' + OTHER_AMBASSADOR_ID,
    ]) {
      const res = await request(app)
        .get(`/api/v1/ambassadors/me/referrals?${query}`)
        .set('Authorization', 'Bearer verified.ambassador.jwt');
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(recordedQueries.some((q) => q.table === 'photo_referral_orders')).toBe(false);
  });

  it('maps database failures safely on GET /api/v1/ambassadors/me/referrals without exposing SQL details', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      referralsSelect: {
        data: null,
        error: {
          code: '42501',
          message: 'permission denied for relation public.photo_referral_orders',
        },
      },
    }).client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get('/api/v1/ambassadors/me/referrals')
      .set('Authorization', 'Bearer verified.ambassador.jwt');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(res.body)).not.toContain('photo_referral_orders');
  });

  it('supports validated from/to date-range filtering and rejects invalid date bounds with 422', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const recordedQueries: Array<{ table: string; op: string; col?: string; val?: unknown }> = [];

    requestScopedClientRef.current = createScopedAmbassadorClient(user.id, {
      recordedQueries,
      referralsSelect: {
        count: 1,
        data: [
          {
            order_id: '33333333-3333-4333-8333-333333333333',
            ambassador_id: AMBASSADOR_ID,
            created_at: '2026-12-10T10:00:00.000Z',
          },
        ],
      },
    }).client;

    const app = createApp({
      config,
      supabaseClient: {
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
      } as unknown as SupabaseClient,
    });

    const validRes = await request(app)
      .get('/api/v1/ambassadors/me/referrals?from=2026-12-01&to=2026-12-31')
      .set('Authorization', 'Bearer verified.ambassador.jwt');

    expect(validRes.status).toBe(200);
    expect(validRes.body.data.total).toBe(1);
    expect(recordedQueries).toContainEqual({
      table: 'photo_referral_orders',
      op: 'gte',
      col: 'created_at',
      val: '2026-12-01T00:00:00.000Z',
    });
    expect(recordedQueries).toContainEqual({
      table: 'photo_referral_orders',
      op: 'lte',
      col: 'created_at',
      val: '2026-12-31T23:59:59.999Z',
    });

    for (const invalidQuery of [
      'from=not-a-date',
      'to=2026-02-31',
      'from=2026-12-20&to=2026-12-10',
    ]) {
      const invalidRes = await request(app)
        .get(`/api/v1/ambassadors/me/referrals?${invalidQuery}`)
        .set('Authorization', 'Bearer verified.ambassador.jwt');
      expect(invalidRes.status).toBe(422);
      expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});
