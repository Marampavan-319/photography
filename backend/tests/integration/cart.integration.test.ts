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
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_cart_test',
  });
}

function createFakeUser(): User {
  return {
    id: '55555555-5555-4555-8555-555555555555',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'shopper@example.com',
  };
}

function buildCartItem(index: number, qty = 1) {
  return {
    cartItemId: `ci-${index}`,
    productId: 'mp-wa-01',
    name: 'Royal Ivory Silk Wedding Album',
    category: 'Wedding Albums',
    price: 4899,
    qty,
    img: '/images/cat_wedding_albums.jpg',
    meta: '10 × 10 in (40 Spreads)',
    options: { 'Album Dimensions': '10 × 10 in (40 Spreads)' },
  };
}

describe('Saved Cart API (/api/v1/cart)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('requires authentication for GET and PUT /api/v1/cart', async () => {
    const config = createConfiguredEnv();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser: vi.fn() } } as unknown as SupabaseClient,
    });

    const getRes = await request(app).get('/api/v1/cart');
    expect(getRes.status).toBe(401);

    const putRes = await request(app).put('/api/v1/cart').send({ items: [] });
    expect(putRes.status).toBe(401);
  });

  it('reads and updates photo_saved_cart through the request-scoped RLS client', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const item = buildCartItem(1, 2);
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const selectGet = vi.fn().mockReturnValue({ eq });

    const single = vi.fn().mockResolvedValue({
      data: { user_id: user.id, items: [item] },
      error: null,
    });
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
      .get('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt');
    expect(getRes.status).toBe(200);
    expect(getRes.body.data).toEqual({ items: [], itemCount: 0 });
    expect(factoryCalls).toHaveBeenCalledWith('verified.cart.jwt');

    const putRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({ items: [item] });
    expect(putRes.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      { user_id: user.id, items: [item] },
      { onConflict: 'user_id' },
    );
    expect(putRes.body.data).toEqual({ items: [item], itemCount: 2 });
  });

  it('rejects client-supplied user_id, excessive item counts, and oversized payloads', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const upsert = vi.fn();
    requestScopedClientRef.current = {
      from: vi.fn().mockReturnValue({ upsert }),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const spoofedRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({ user_id: 'other-user', items: [] });
    expect(spoofedRes.status).toBe(422);
    expect(spoofedRes.body.error.code).toBe('VALIDATION_ERROR');

    const tooManyDistinctRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({ items: Array.from({ length: 51 }, (_, i) => buildCartItem(i)) });
    expect(tooManyDistinctRes.status).toBe(422);

    const tooManyUnitsRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({ items: [buildCartItem(1, 100), buildCartItem(2, 100), buildCartItem(3, 1)] });
    expect(tooManyUnitsRes.status).toBe(422);

    const oversizedPayloadRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({
        items: Array.from({ length: 10 }, (_, i) => ({
          ...buildCartItem(i),
          uploadedPhoto: {
            fileName: 'photo.jpg',
            fileSize: 1024,
            mimeType: 'image/jpeg',
            dataUrl: `data:image/jpeg;base64,${'a'.repeat(12_000)}`,
          },
        })),
      });
    expect(oversizedPayloadRes.status).toBe(413);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('enforces the 64KB saved-cart schema payload size limit when Express body limit allows larger bodies', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
      REQUEST_BODY_LIMIT: '200kb',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_cart_test',
    });
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const upsert = vi.fn();
    requestScopedClientRef.current = {
      from: vi.fn().mockReturnValue({ upsert }),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const largeCartRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({
        items: Array.from({ length: 4 }, (_, i) => ({
          ...buildCartItem(i),
          uploadedPhoto: {
            fileName: 'photo.jpg',
            fileSize: 1024,
            mimeType: 'image/jpeg',
            dataUrl: `data:image/jpeg;base64,${'a'.repeat(20_000)}`,
          },
        })),
      });

    expect(largeCartRes.status).toBe(422);
    expect(largeCartRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(upsert).not.toHaveBeenCalled();
  });
});
