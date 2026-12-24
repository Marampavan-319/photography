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

const CUSTOMER_ID = '77777777-7777-4777-8777-777777777777';
const OTHER_USER_ID = '88888888-8888-4888-8888-888888888888';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_support_test',
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: CUSTOMER_ID,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'support-buyer@example.com',
    ...overrides,
  };
}

function withSupportAccessTables(
  userId: string,
  supportTableHandler: () => unknown,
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
    if (table === 'photo_v2_support') {
      return supportTableHandler();
    }
    return {};
  });
}

describe('Customer Support API (/api/v1/support)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('rejects unauthenticated GET and POST requests with 401 UNAUTHORIZED', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const getRes = await request(app).get('/api/v1/support');
    expect(getRes.status).toBe(401);
    expect(getRes.body.error.code).toBe('UNAUTHORIZED');

    const postRes = await request(app)
      .post('/api/v1/support')
      .send({ subject: 'Order delivery check', message: 'When will my print ship?' });
    expect(postRes.status).toBe(401);
    expect(postRes.body.error.code).toBe('UNAUTHORIZED');
    expect(factoryCalls).not.toHaveBeenCalled();
  });

  it('rejects ambassadors, staff without role separation, and inactive customers with 403', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const supportMock = vi.fn();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    requestScopedClientRef.current = {
      from: withSupportAccessTables(CUSTOMER_ID, supportMock, {
        ambassador: { user_id: CUSTOMER_ID, active: true },
      }),
    } as unknown as SupabaseClient;
    const ambGet = await request(app)
      .get('/api/v1/support')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    const ambPost = await request(app)
      .post('/api/v1/support')
      .set('Authorization', 'Bearer verified.ambassador.jwt')
      .send({ subject: 'Help', message: 'Ambassador inquiry message' });
    expect(ambGet.status).toBe(403);
    expect(ambGet.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    expect(ambPost.status).toBe(403);
    expect(ambPost.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    requestScopedClientRef.current = {
      from: withSupportAccessTables(CUSTOMER_ID, supportMock, {
        staff: { user_id: CUSTOMER_ID, active: true },
      }),
    } as unknown as SupabaseClient;
    const staffPost = await request(app)
      .post('/api/v1/support')
      .set('Authorization', 'Bearer verified.staff.jwt')
      .send({ subject: 'Help', message: 'Staff inquiry message' });
    expect(staffPost.status).toBe(403);
    expect(staffPost.body.error.code).toBe('FORBIDDEN');

    requestScopedClientRef.current = {
      from: withSupportAccessTables(CUSTOMER_ID, supportMock, {
        profile: { id: CUSTOMER_ID, active: false },
      }),
    } as unknown as SupabaseClient;
    const inactiveGet = await request(app)
      .get('/api/v1/support')
      .set('Authorization', 'Bearer verified.inactive.jwt');
    expect(inactiveGet.status).toBe(403);
    expect(inactiveGet.body.error.code).toBe('ACCOUNT_INACTIVE');
    expect(supportMock).not.toHaveBeenCalled();
  });

  it('creates support ticket on POST and retrieves own tickets newest-first on GET', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const createdTicketRow = {
      id: 'sup-new-1',
      user_id: CUSTOMER_ID,
      subject: 'Frame glass finish',
      message: 'Does the 12x18 frame ship with museum acrylic?',
      status: 'Received',
      created_at: '2026-12-13T10:00:00.000Z',
    };

    const rpc = vi.fn().mockResolvedValue({ data: 'sup-new-1', error: null });
    const single = vi.fn().mockResolvedValue({ data: createdTicketRow, error: null });
    const eqUser = vi.fn().mockReturnValue({ single });
    const eqId = vi.fn().mockReturnValue({ eq: eqUser });

    const range = vi.fn().mockResolvedValue({
      data: [
        createdTicketRow,
        {
          id: 'sup-leaked-other',
          user_id: OTHER_USER_ID,
          subject: 'Foreign customer ticket',
          message: 'Should be filtered out',
          status: 'Received',
          created_at: '2026-12-12T10:00:00.000Z',
        },
      ],
      error: null,
      count: 2,
    });
    const order = vi.fn().mockReturnValue({ range });
    const eq = vi.fn((col: string, val: unknown) => {
      if (col === 'id') {
        eqId(col, val);
        return { eq: eqUser };
      }
      return { order };
    });
    const selectList = vi.fn().mockReturnValue({ eq });

    const scopedFrom = withSupportAccessTables(CUSTOMER_ID, () => ({
      select: selectList,
    }));
    requestScopedClientRef.current = { rpc, from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const postRes = await request(app)
      .post('/api/v1/support')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        subject: '  Frame glass finish  ',
        message: '  Does the 12x18 frame ship with museum acrylic?  ',
      });

    expect(postRes.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith('photo_support_create_v2', {
      p_subject: 'Frame glass finish',
      p_message: 'Does the 12x18 frame ship with museum acrylic?',
      p_order: null,
    });
    expect(postRes.body.data).toEqual({
      ticket: {
        id: 'sup-new-1',
        subject: 'Frame glass finish',
        message: 'Does the 12x18 frame ship with museum acrylic?',
        status: 'Received',
        createdAt: '2026-12-13T10:00:00.000Z',
      },
    });

    const getRes = await request(app)
      .get('/api/v1/support?page=1&limit=10')
      .set('Authorization', 'Bearer verified.customer.jwt');

    expect(getRes.status).toBe(200);
    expect(eq).toHaveBeenCalledWith('user_id', CUSTOMER_ID);
    expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(getRes.body.data).toEqual({
      items: [
        {
          id: 'sup-new-1',
          subject: 'Frame glass finish',
          message: 'Does the 12x18 frame ship with museum acrylic?',
          status: 'Received',
          createdAt: '2026-12-13T10:00:00.000Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
    expect(JSON.stringify(getRes.body)).not.toContain('sup-leaked-other');
  });

  it('rejects invalid subject/message, unknown fields, and client userId with 422 VALIDATION_ERROR', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const insert = vi.fn();
    requestScopedClientRef.current = {
      from: withSupportAccessTables(CUSTOMER_ID, () => ({ insert })),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    for (const badBody of [
      { subject: 'A', message: 'Valid support message here.' },
      { subject: 'x'.repeat(151), message: 'Valid support message here.' },
      { subject: 'Valid subject', message: 'Hi' },
      { subject: 'Valid subject', message: 'x'.repeat(3001) },
      { subject: 'Valid subject', message: 'Valid message here', user_id: OTHER_USER_ID },
      { subject: 'Valid subject', message: 'Valid message here', status: 'In Review' },
      { subject: 'Valid subject', message: 'Valid message here', order_id: 'ord-123' },
    ]) {
      const res = await request(app)
        .post('/api/v1/support')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send(badBody);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const badQueryRes = await request(app)
      .get('/api/v1/support?userId=' + OTHER_USER_ID)
      .set('Authorization', 'Bearer verified.customer.jwt');
    expect(badQueryRes.status).toBe(422);
    expect(badQueryRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(insert).not.toHaveBeenCalled();
  });

  it('maps database permission and unexpected errors safely without leaking table details', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    requestScopedClientRef.current = {
      from: withSupportAccessTables(CUSTOMER_ID, () => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              range: vi.fn().mockResolvedValue({
                data: null,
                error: { code: '42501', message: 'permission denied for table photo_v2_support' },
                count: null,
              }),
            }),
          }),
        }),
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockRejectedValue(new Error('unexpected socket reset on photo_support')),
          }),
        }),
      })),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const permRes = await request(app)
      .get('/api/v1/support')
      .set('Authorization', 'Bearer verified.customer.jwt');
    expect(permRes.status).toBe(403);
    expect(permRes.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(permRes.body)).not.toContain('photo_support');

    const failRes = await request(app)
      .post('/api/v1/support')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({ subject: 'Need assistance', message: 'Please check my gallery question.' });
    expect(failRes.status).toBe(503);
    expect(failRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(JSON.stringify(failRes.body)).not.toContain('photo_support');
  });
});
