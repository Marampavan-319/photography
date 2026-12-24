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

const CUSTOMER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_CUSTOMER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_applications_test',
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: CUSTOMER_ID,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'applicant@example.com',
    ...overrides,
  };
}

function withApplicationsAccessTables(
  userId: string,
  applicationTableHandler: () => unknown,
  overrides: {
    staff?: { user_id: string; active: boolean } | null;
    profile?: { id: string; active: boolean } | null;
    ambassador?: { user_id: string; active: boolean } | null;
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
    if (table === 'photo_applications') {
      return applicationTableHandler();
    }
    return {};
  });
}

describe('Ambassador Applications & Notifications API (/api/v1/ambassador-applications & /api/v1/notifications)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('rejects unauthenticated requests across application and notification endpoints with 401', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    for (const reqPromise of [
      request(app).get('/api/v1/ambassador-applications/me'),
      request(app).post('/api/v1/ambassador-applications').send({
        full_name: 'Meera Nair',
        phone: '+91 98450 11111',
        social: '@meeranair',
        reason: 'Campus outreach partner',
      }),
      request(app).get('/api/v1/notifications'),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(factoryCalls).not.toHaveBeenCalled();
  });

  it('enforces role boundaries for customers, approved ambassadors, staff, and inactive users', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const approvedRow = {
      id: 'app-approved-1',
      customer_id: CUSTOMER_ID,
      full_name: 'Meera Nair',
      phone: '+91 98450 11111',
      social: '@meeranair',
      reason: 'Photography lead',
      experience: '',
      status: 'Approved',
      created_at: '2026-12-10T10:00:00.000Z',
      reviewed_at: '2026-12-11T10:00:00.000Z',
      review_notes: null,
    };

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // Approved ambassador can read own /me application & /notifications, but cannot submit another application via POST
    requestScopedClientRef.current = {
      from: withApplicationsAccessTables(
        CUSTOMER_ID,
        () => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [approvedRow], error: null }),
              }),
            }),
          }),
        }),
        { ambassador: { user_id: CUSTOMER_ID, active: true } },
      ),
    } as unknown as SupabaseClient;

    const ambPost = await request(app)
      .post('/api/v1/ambassador-applications')
      .set('Authorization', 'Bearer verified.ambassador.jwt')
      .send({
        full_name: 'Meera Nair',
        phone: '+91 98450 11111',
        social: '@meeranair',
        reason: 'Trying to apply while already ambassador',
      });
    expect(ambPost.status).toBe(403);
    expect(ambPost.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    const ambMe = await request(app)
      .get('/api/v1/ambassador-applications/me')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(ambMe.status).toBe(200);
    expect(ambMe.body.data.status).toBe('Approved');

    const ambNotif = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(ambNotif.status).toBe(200);
    expect(ambNotif.body.data.synthesized).toBe(true);
    expect(ambNotif.body.data.items).toHaveLength(1);
    expect(ambNotif.body.data.items[0].type).toBe('approved');

    // Staff blocked from all customer/ambassador application & notification endpoints
    requestScopedClientRef.current = {
      from: withApplicationsAccessTables(CUSTOMER_ID, () => ({}), {
        staff: { user_id: CUSTOMER_ID, active: true },
      }),
    } as unknown as SupabaseClient;

    for (const staffReq of [
      request(app)
        .get('/api/v1/ambassador-applications/me')
        .set('Authorization', 'Bearer verified.staff.jwt'),
      request(app)
        .post('/api/v1/ambassador-applications')
        .set('Authorization', 'Bearer verified.staff.jwt')
        .send({
          full_name: 'Staff Name',
          phone: '+91 98450 11111',
          social: '@staff',
          reason: 'Should not apply',
        }),
      request(app)
        .get('/api/v1/notifications')
        .set('Authorization', 'Bearer verified.staff.jwt'),
    ]) {
      const res = await staffReq;
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    // Inactive customer blocked (403 ACCOUNT_INACTIVE)
    requestScopedClientRef.current = {
      from: withApplicationsAccessTables(CUSTOMER_ID, () => ({}), {
        profile: { id: CUSTOMER_ID, active: false },
      }),
    } as unknown as SupabaseClient;
    const inactiveRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', 'Bearer verified.inactive.jwt');
    expect(inactiveRes.status).toBe(403);
    expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('submits application for authenticated customer, enforces strict validation, and handles duplicate 409 conflicts', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const createdAppRow = {
      id: 'app-new-1',
      customer_id: CUSTOMER_ID,
      full_name: 'Meera Nair',
      phone: '+91 98450 11111',
      social: 'https://instagram.com/meeranair',
      reason: 'Love sharing curated studio albums at university events.',
      experience: 'Photography society coordinator',
      status: 'Pending',
      created_at: '2026-12-13T10:00:00.000Z',
      reviewed_at: null,
      review_notes: null,
    };

    const single = vi
      .fn()
      .mockResolvedValueOnce({ data: createdAppRow, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { code: '23505', message: 'duplicate key photo_one_open_application' },
      });
    const insert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({ single }),
    });

    requestScopedClientRef.current = {
      from: withApplicationsAccessTables(CUSTOMER_ID, () => ({ insert })),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // Reject unsupported / invalid fields with 422
    for (const badBody of [
      { full_name: 'M', phone: '+91 98450 11111', social: '@m', reason: 'Valid reason' },
      { full_name: 'Meera', phone: '123', social: '@m', reason: 'Valid reason' },
      { full_name: 'Meera', phone: '+91 98450 11111', social: '', reason: 'Valid reason' },
      { full_name: 'Meera', phone: '+91 98450 11111', social: '@m', reason: 'No' },
      {
        full_name: 'Meera',
        phone: '+91 98450 11111',
        social: '@m',
        reason: 'Valid reason',
        pincode: 'bad!@#',
      },
      {
        full_name: 'Meera',
        phone: '+91 98450 11111',
        social: '@m',
        reason: 'Valid reason',
        is_custom_college: true,
      },
      {
        full_name: 'Meera',
        phone: '+91 98450 11111',
        social: '@m',
        reason: 'Valid reason',
        avatar_url: 'https://example.com/a.jpg',
      },
      {
        full_name: 'Meera',
        phone: '+91 98450 11111',
        social: '@m',
        reason: 'Valid reason',
        customer_id: OTHER_CUSTOMER_ID,
      },
      {
        full_name: 'Meera',
        phone: '+91 98450 11111',
        social: '@m',
        reason: 'Valid reason',
        status: 'Approved',
      },
    ]) {
      const res = await request(app)
        .post('/api/v1/ambassador-applications')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send(badBody);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(insert).not.toHaveBeenCalled();

    // Valid submission derives customer_id from session only
    const okRes = await request(app)
      .post('/api/v1/ambassador-applications')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        full_name: '  Meera Nair ',
        phone: ' +91 98450 11111 ',
        social: ' https://instagram.com/meeranair ',
        reason: '  Love sharing curated studio albums at university events.  ',
        experience: ' Photography society coordinator ',
      });

    expect(okRes.status).toBe(201);
    expect(insert).toHaveBeenCalledWith({
      customer_id: CUSTOMER_ID,
      full_name: 'Meera Nair',
      phone: '+91 98450 11111',
      social: 'https://instagram.com/meeranair',
      reason: 'Love sharing curated studio albums at university events.',
      experience: 'Photography society coordinator',
    });
    expect(okRes.body.data.application.status).toBe('Pending');

    // Duplicate open application conflict -> 409 CONFLICT
    const dupRes = await request(app)
      .post('/api/v1/ambassador-applications')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        full_name: 'Meera Nair',
        phone: '+91 98450 11111',
        social: 'https://instagram.com/meeranair',
        reason: 'Second attempt while pending',
      });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');
    expect(JSON.stringify(dupRes.body)).not.toContain('photo_one_open_application');
  });

  it('prevents cross-user leakage on GET /me and GET /notifications and masks DB errors safely', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const foreignRow = {
      id: 'app-foreign-secret',
      customer_id: OTHER_CUSTOMER_ID,
      full_name: 'Other Customer',
      phone: '+91 99999 00000',
      social: '@other_private_handle',
      reason: 'Secret reason of other user',
      experience: '',
      status: 'Approved',
      created_at: '2026-12-10T10:00:00.000Z',
      reviewed_at: '2026-12-11T10:00:00.000Z',
      review_notes: null,
    };
    const ownRejectedRow = {
      id: 'app-own-rejected',
      customer_id: CUSTOMER_ID,
      full_name: 'Meera Nair',
      phone: '+91 98450 11111',
      social: '@meera_secret_handle',
      reason: 'Own secret reason',
      experience: '',
      status: 'Rejected',
      created_at: '2026-12-08T10:00:00.000Z',
      reviewed_at: '2026-12-09T10:00:00.000Z',
      review_notes: 'Try again next semester',
    };

    const limit = vi
      .fn()
      .mockResolvedValueOnce({ data: [foreignRow, ownRejectedRow], error: null })
      .mockResolvedValueOnce({ data: [foreignRow, ownRejectedRow], error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { code: '42501', message: 'permission denied for table photo_applications' },
      });
    const eq = vi.fn().mockReturnValue({
      order: vi.fn().mockReturnValue({ limit }),
    });

    requestScopedClientRef.current = {
      from: withApplicationsAccessTables(CUSTOMER_ID, () => ({
        select: vi.fn().mockReturnValue({ eq }),
      })),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const meRes = await request(app)
      .get('/api/v1/ambassador-applications/me')
      .set('Authorization', 'Bearer verified.customer.jwt');
    expect(meRes.status).toBe(200);
    expect(eq).toHaveBeenCalledWith('customer_id', CUSTOMER_ID);
    expect(meRes.body.data.history).toHaveLength(1);
    expect(JSON.stringify(meRes.body)).not.toContain('app-foreign-secret');

    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', 'Bearer verified.customer.jwt');
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.items).toHaveLength(1);
    expect(notifRes.body.data.items[0].type).toBe('rejected');
    expect(JSON.stringify(notifRes.body)).not.toContain('app-foreign-secret');
    expect(JSON.stringify(notifRes.body)).not.toContain('@meera_secret_handle');
    expect(JSON.stringify(notifRes.body)).not.toContain('Own secret reason');

    const errRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', 'Bearer verified.customer.jwt');
    expect(errRes.status).toBe(403);
    expect(errRes.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(errRes.body)).not.toContain('photo_applications');
  });

  it('supports pagination and rejects invalid query params on GET /api/v1/notifications with 422', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const limit = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'app-1',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meera',
          reason: 'Reason 1',
          experience: '',
          status: 'Approved',
          created_at: '2026-12-10T10:00:00.000Z',
          reviewed_at: '2026-12-11T10:00:00.000Z',
          review_notes: null,
        },
        {
          id: 'app-2',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meera',
          reason: 'Reason 2',
          experience: '',
          status: 'Rejected',
          created_at: '2026-12-08T10:00:00.000Z',
          reviewed_at: '2026-12-09T10:00:00.000Z',
          review_notes: null,
        },
      ],
      error: null,
    });

    requestScopedClientRef.current = {
      from: withApplicationsAccessTables(CUSTOMER_ID, () => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({ limit }),
          }),
        }),
      })),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const pageRes = await request(app)
      .get('/api/v1/notifications?page=2&limit=1')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(pageRes.status).toBe(200);
    expect(pageRes.body.data).toMatchObject({
      total: 2,
      page: 2,
      limit: 1,
      totalPages: 2,
      synthesized: true,
      persistentReadStateSupported: false,
    });
    expect(pageRes.body.data.items).toHaveLength(1);
    expect(pageRes.body.data.items[0].applicationId).toBe('app-2');

    for (const badQuery of ['page=0', 'limit=101', 'userId=' + OTHER_CUSTOMER_ID]) {
      const badRes = await request(app)
        .get(`/api/v1/notifications?${badQuery}`)
        .set('Authorization', 'Bearer verified.ambassador.jwt');
      expect(badRes.status).toBe(422);
      expect(badRes.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});
