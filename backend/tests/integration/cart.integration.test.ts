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

function withCustomerAccessMock(
  userId: string,
  cartHandler: () => unknown,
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
    return cartHandler();
  });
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
      data: { user_id: user.id, lines: [item] },
      error: null,
    });
    const selectUpsert = vi.fn().mockReturnValue({ single });
    const upsert = vi.fn().mockReturnValue({ select: selectUpsert });

    const scopedFrom = withCustomerAccessMock(user.id, () => ({
      select: selectGet,
      upsert,
    }));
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
      { user_id: user.id, lines: [item] },
      { onConflict: 'user_id' },
    );
    expect(putRes.body.data).toEqual({ items: [item], itemCount: 2 });
  });

  it('rejects client-supplied user_id, >20 distinct items, excessive quantities, and oversized payloads', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const upsert = vi.fn();
    requestScopedClientRef.current = {
      from: withCustomerAccessMock(user.id, () => ({ upsert })),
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
      .send({ items: Array.from({ length: 21 }, (_, i) => buildCartItem(i)) });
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
      from: withCustomerAccessMock(user.id, () => ({ upsert })),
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

  it('supports up to 20 items, Google Drive links, and upload/drive submission types while rejecting invalid Drive URLs', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const driveAndUploadComboItem = {
      ...buildCartItem(1, 1),
      isCombo: true,
      comboSlug: 'family-collection',
      comboOptionId: 'family-premium',
      googleDriveLink: 'https://drive.google.com/drive/folders/abc123XYZ',
      uploadedPhotos: [
        {
          groupId: 'frame-portrait',
          groupLabel: 'Framed Family Portrait (12 × 18)',
          requiredCount: 1,
          submissionType: 'upload' as const,
          photos: [
            {
              fileName: 'portrait.jpg',
              fileSize: 204800,
              mimeType: 'image/jpeg',
              storagePath: `${user.id}/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`,
            },
          ],
        },
        {
          groupId: 'photo-album',
          groupLabel: '100-Photo A4 Album',
          requiredCount: 100,
          minRequiredCount: 1,
          submissionType: 'drive' as const,
          googleDriveLink: 'https://www.drive.google.com/drive/folders/albumFolder999',
          photos: [],
        },
      ],
    };

    const single = vi.fn().mockResolvedValue({
      data: { user_id: user.id, lines: [driveAndUploadComboItem] },
      error: null,
    });
    const upsert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({ single }),
    });
    requestScopedClientRef.current = {
      from: withCustomerAccessMock(user.id, () => ({ upsert })),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const okComboRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({ items: [driveAndUploadComboItem] });
    expect(okComboRes.status).toBe(200);
    expect(upsert).toHaveBeenCalledWith(
      { user_id: user.id, lines: [driveAndUploadComboItem] },
      { onConflict: 'user_id' },
    );

    const twentyItems = Array.from({ length: 20 }, (_, i) => buildCartItem(i));
    single.mockResolvedValueOnce({
      data: { user_id: user.id, lines: twentyItems },
      error: null,
    });
    const twentyItemsRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({ items: twentyItems });
    expect(twentyItemsRes.status).toBe(200);
    expect(twentyItemsRes.body.data.items).toHaveLength(20);

    // Invalid Drive host
    const badHostRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({
        items: [
          {
            ...buildCartItem(2),
            googleDriveLink: 'https://evil.example.com/share/123',
          },
        ],
      });
    expect(badHostRes.status).toBe(422);

    // Missing googleDriveLink when submissionType is 'drive'
    const missingDriveRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({
        items: [
          {
            ...buildCartItem(3),
            uploadedPhotos: [
              {
                groupId: 'photo-album',
                groupLabel: 'Album',
                requiredCount: 100,
                submissionType: 'drive',
                photos: [],
              },
            ],
          },
        ],
      });
    expect(missingDriveRes.status).toBe(422);

    // Disallow googleDriveLink when submissionType is 'upload'
    const driveOnUploadRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.cart.jwt')
      .send({
        items: [
          {
            ...buildCartItem(4),
            uploadedPhotos: [
              {
                groupId: 'frame-portrait',
                groupLabel: 'Frame',
                requiredCount: 1,
                submissionType: 'upload',
                googleDriveLink: 'https://drive.google.com/drive/folders/abc',
                photos: [],
              },
            ],
          },
        ],
      });
    expect(driveOnUploadRes.status).toBe(422);
  });

  it('denies ambassadors and inactive accounts access to /api/v1/cart via requireRole', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    requestScopedClientRef.current = {
      from: withCustomerAccessMock(
        user.id,
        () => ({}),
        { ambassador: { user_id: user.id, active: true } },
      ),
    } as unknown as SupabaseClient;
    const ambRes = await request(app)
      .get('/api/v1/cart')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(ambRes.status).toBe(403);
    expect(ambRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    requestScopedClientRef.current = {
      from: withCustomerAccessMock(
        user.id,
        () => ({}),
        { profile: { id: user.id, active: false } },
      ),
    } as unknown as SupabaseClient;
    const inactiveRes = await request(app)
      .put('/api/v1/cart')
      .set('Authorization', 'Bearer verified.inactive.jwt')
      .send({ items: [] });
    expect(inactiveRes.status).toBe(403);
    expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });
});
