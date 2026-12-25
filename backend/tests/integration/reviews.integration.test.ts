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

const CUSTOMER_ID = '55555555-5555-4555-8555-555555555555';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_reviews_test',
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: CUSTOMER_ID,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'reviewer@example.com',
    ...overrides,
  };
}

function withCustomerAccessTables(
  userId: string,
  overrides: {
    staff?: { user_id: string; active: boolean } | null;
    profile?: { id: string; active: boolean } | null;
    ambassador?: { user_id: string; active: boolean } | null;
  } = {},
) {
  return vi.fn((table: string) => {
    const data =
      table === 'photo_v2_staff'
        ? (overrides.staff ?? null)
        : table === 'photo_ambassadors'
          ? (overrides.ambassador ?? null)
          : table === 'photo_profiles'
            ? (overrides.profile === undefined ? { id: userId, active: true } : overrides.profile)
            : null;
    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
        }),
      }),
    };
  });
}

describe('Customer Reviews API (/api/v1/reviews)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  describe('GET /api/v1/reviews (public)', () => {
    it('returns published reviews without login, supports productId filtering and pagination, and omits private fields', async () => {
      const config = createConfiguredEnv();
      const rows = [
        {
          id: 'rev-1',
          product_id: 'mp-wa-01',
          author: 'Meera',
          rating: 5,
          comment: 'Craftsmanship exceeded expectations.',
          created_at: '2026-12-12T10:00:00.000Z',
        },
        {
          id: 'rev-2',
          product_id: 'mp-wa-01',
          author: 'HiddenDraft',
          rating: 1,
          comment: 'Unpublished draft row',
          created_at: '2026-12-11T10:00:00.000Z',
          published: false,
        },
      ];

      const range = vi.fn().mockResolvedValue({ data: rows, error: null, count: 2 });
      const order = vi.fn().mockReturnValue({ range });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });

      const app = createApp({
        config,
        supabaseClient: { from } as unknown as SupabaseClient,
      });

      const res = await request(app).get('/api/v1/reviews?productId=mp-wa-01&page=1&limit=5');

      expect(res.status).toBe(200);
      expect(from).toHaveBeenCalledWith('photo_reviews');
      expect(select).toHaveBeenCalledWith(
        'id, product_id, author, rating, comment, created_at',
        { count: 'exact' },
      );
      expect(eq).toHaveBeenCalledWith('product_id', 'mp-wa-01');
      expect(range).toHaveBeenCalledWith(0, 4);
      expect(res.body.data).toEqual({
        items: [
          {
            id: 'rev-1',
            productId: 'mp-wa-01',
            author: 'Meera',
            rating: 5,
            comment: 'Craftsmanship exceeded expectations.',
            createdAt: '2026-12-12T10:00:00.000Z',
          },
        ],
        total: 1,
        page: 1,
        limit: 5,
        totalPages: 1,
        averageRating: 5,
        reviewCount: 1,
      });
      expect(JSON.stringify(res.body)).not.toContain('HiddenDraft');
      expect(JSON.stringify(res.body)).not.toContain('user_id');
    });

    it('rejects invalid query parameters with 422 VALIDATION_ERROR', async () => {
      const config = createConfiguredEnv();
      const from = vi.fn();
      const app = createApp({
        config,
        supabaseClient: { from } as unknown as SupabaseClient,
      });

      const res = await request(app).get('/api/v1/reviews?productId=bad$id!&page=0');
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(from).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/v1/reviews (authenticated customer)', () => {
    it('rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
      const config = createConfiguredEnv();
      const getUser = vi.fn();
      const app = createApp({
        config,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      const res = await request(app)
        .post('/api/v1/reviews')
        .send({ productId: 'mp-wa-01', rating: 5, comment: 'Wonderful keepsake.' });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(factoryCalls).not.toHaveBeenCalled();
    });

    it('rejects ambassadors, staff without role separation, and inactive customers with 403', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const rpc = vi.fn();
      const app = createApp({
        config,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      requestScopedClientRef.current = {
        from: withCustomerAccessTables(CUSTOMER_ID, {
          ambassador: { user_id: CUSTOMER_ID, active: true },
        }),
        rpc,
      } as unknown as SupabaseClient;
      const ambRes = await request(app)
        .post('/api/v1/reviews')
        .set('Authorization', 'Bearer verified.ambassador.jwt')
        .send({ productId: 'mp-wa-01', rating: 5, comment: 'Great product.' });
      expect(ambRes.status).toBe(403);
      expect(ambRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      requestScopedClientRef.current = {
        from: withCustomerAccessTables(CUSTOMER_ID, {
          staff: { user_id: CUSTOMER_ID, active: true },
        }),
        rpc,
      } as unknown as SupabaseClient;
      const staffRes = await request(app)
        .post('/api/v1/reviews')
        .set('Authorization', 'Bearer verified.staff.jwt')
        .send({ productId: 'mp-wa-01', rating: 5, comment: 'Great product.' });
      expect(staffRes.status).toBe(403);
      expect(staffRes.body.error.code).toBe('FORBIDDEN');

      requestScopedClientRef.current = {
        from: withCustomerAccessTables(CUSTOMER_ID, {
          profile: { id: CUSTOMER_ID, active: false },
        }),
        rpc,
      } as unknown as SupabaseClient;
      const inactiveRes = await request(app)
        .post('/api/v1/reviews')
        .set('Authorization', 'Bearer verified.inactive.jwt')
        .send({ productId: 'mp-wa-01', rating: 5, comment: 'Great product.' });
      expect(inactiveRes.status).toBe(403);
      expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');
      expect(rpc).not.toHaveBeenCalled();
    });

    it('rejects invalid ratings, short comments, and client-supplied user/author spoofing with 422', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const rpc = vi.fn();
      requestScopedClientRef.current = {
        from: withCustomerAccessTables(CUSTOMER_ID),
        rpc,
      } as unknown as SupabaseClient;

      const app = createApp({
        config,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      for (const badBody of [
        { productId: 'mp-wa-01', rating: 0, comment: 'Too low' },
        { productId: 'mp-wa-01', rating: 6, comment: 'Too high' },
        { productId: 'mp-wa-01', rating: 4.5, comment: 'Fractional rating' },
        { productId: 'mp-wa-01', rating: 5, comment: 'Ok' },
        { productId: 'mp-wa-01', rating: 5, comment: 'x'.repeat(2001) },
        { productId: 'bad$id!', rating: 5, comment: 'Invalid ID' },
        {
          productId: 'mp-wa-01',
          rating: 5,
          comment: 'Trying to spoof author or user',
          user_id: 'other-user',
        },
        {
          productId: 'mp-wa-01',
          rating: 5,
          comment: 'Trying to self-publish review',
          published: true,
        },
      ]) {
        const res = await request(app)
          .post('/api/v1/reviews')
          .set('Authorization', 'Bearer verified.customer.jwt')
          .send(badBody);
        expect(res.status).toBe(422);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }

      expect(rpc).not.toHaveBeenCalled();
    });

    it('submits review via photo_submit_review RPC for eligible customer and maps duplicate/ineligible/DB errors safely', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const rpc = vi
        .fn()
        .mockResolvedValueOnce({ data: null, error: null })
        .mockResolvedValueOnce({
          data: null,
          error: { code: '23505', message: 'duplicate key value on photo_reviews' },
        })
        .mockResolvedValueOnce({
          data: null,
          error: { code: 'P0001', message: 'A delivered order is required' },
        })
        .mockResolvedValueOnce({
          data: null,
          error: { code: '42501', message: 'permission denied for function photography_private.review' },
        });
      const scopedFrom = withCustomerAccessTables(CUSTOMER_ID);
      requestScopedClientRef.current = {
        from: scopedFrom,
        rpc,
      } as unknown as SupabaseClient;

      const app = createApp({
        config,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      const okRes = await request(app)
        .post('/api/v1/reviews')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send({
          productId: 'mp-wa-01',
          rating: 5,
          comment: '  Loved the archival print tones!  ',
        });

      expect(okRes.status).toBe(201);
      expect(okRes.body.data).toEqual({
        submitted: true,
        published: false,
        productId: 'mp-wa-01',
        rating: 5,
      });
      expect(rpc).toHaveBeenCalledWith('photo_submit_review', {
        p_product: 'mp-wa-01',
        p_rating: 5,
        p_comment: 'Loved the archival print tones!',
      });
      expect(scopedFrom).not.toHaveBeenCalledWith('photo_reviews');
      expect(factoryCalls).toHaveBeenCalledWith('verified.customer.jwt');

      const dupRes = await request(app)
        .post('/api/v1/reviews')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send({ productId: 'mp-wa-01', rating: 5, comment: 'Duplicate review submission' });
      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('CONFLICT');
      expect(JSON.stringify(dupRes.body)).not.toContain('photo_reviews');

      const ineligibleRes = await request(app)
        .post('/api/v1/reviews')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send({ productId: 'mp-wa-01', rating: 5, comment: 'Order not delivered yet' });
      expect(ineligibleRes.status).toBe(403);
      expect(ineligibleRes.body.error.code).toBe('FORBIDDEN');

      const permRes = await request(app)
        .post('/api/v1/reviews')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send({ productId: 'mp-wa-01', rating: 5, comment: 'Permission denied test' });
      expect(permRes.status).toBe(403);
      expect(permRes.body.error.code).toBe('FORBIDDEN');
      expect(JSON.stringify(permRes.body)).not.toContain('photography_private');
    });
  });
});
