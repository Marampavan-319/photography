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

const CUSTOMER_ID = '66666666-6666-4666-8666-666666666666';
const OTHER_CUSTOMER_ID = '99999999-9999-4999-8999-999999999999';
const ORDER_ID = '77777777-7777-4777-8777-777777777777';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_orders_test',
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: CUSTOMER_ID,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'buyer@example.com',
    ...overrides,
  };
}

function withCustomerAccessTables(
  userId: string,
  orderTableHandler: (table: string) => unknown,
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
    return orderTableHandler(table);
  });
}

describe('Customer Orders Read APIs (/api/v1/orders)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    for (const reqPromise of [
      request(app).get('/api/v1/orders'),
      request(app).get(`/api/v1/orders/${ORDER_ID}`),
      request(app).get(`/api/v1/orders/${ORDER_ID}/history`),
    ]) {
      const res = await reqPromise;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }

    expect(factoryCalls).not.toHaveBeenCalled();
  });

  it('returns paginated customer orders filtered by customer_id, newest-first, with computed total', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const baseFrom = vi.fn();

    const orderRows = [
      {
        id: ORDER_ID,
        customer_id: CUSTOMER_ID,
        request_id: 'req-123',
        created_at: '2026-12-16T09:00:00.000Z',
        stage: 4,
        subtotal: 2899,
        gst: 348,
        payment_method: 'UPI / QR (GPay, PhonePe, BHIM)',
      },
    ];
    const orderItemId = '99999999-1111-4111-8111-111111111111';
    const orderItemRows = [
      {
        id: orderItemId,
        order_id: ORDER_ID,
        product_id: 'mp-pa-01',
        snapshot: {
          name: 'Heirloom Linen Layflat Album',
          category: 'Photo Albums',
          img: '/images/cat_photo_albums.jpg',
        },
        qty: 1,
        price: 2899,
        options: { Format: '10 x 10 in' },
        photo_path: 'orders/user-6/album.jpg',
      },
    ];
    const range = vi.fn().mockResolvedValue({ data: orderRows, error: null, count: 6 });
    const order = vi.fn().mockReturnValue({ range });
    const eqCustomer = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq: eqCustomer });

    const itemsIn = vi.fn().mockReturnValue({
      order: vi.fn().mockResolvedValue({ data: orderItemRows, error: null }),
    });
    const scopedFrom = withCustomerAccessTables(user.id, (table: string) => {
      if (table === 'photo_orders') return { select };
      if (table === 'photo_order_items') {
        return { select: vi.fn().mockReturnValue({ in: itemsIn }) };
      }
      throw new Error(`Unexpected table: ${table}`);
    });
    requestScopedClientRef.current = { from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser }, from: baseFrom } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get('/api/v1/orders?page=2&limit=5')
      .set('Authorization', 'Bearer verified.orders.jwt');

    expect(res.status).toBe(200);
    expect(factoryCalls).toHaveBeenCalledWith('verified.orders.jwt');
    expect(baseFrom).not.toHaveBeenCalled();
    expect(scopedFrom).toHaveBeenCalledWith('photo_orders');
    expect(eqCustomer).toHaveBeenCalledWith('customer_id', CUSTOMER_ID);
    expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(range).toHaveBeenCalledWith(5, 9);
    expect(itemsIn).toHaveBeenCalledWith('order_id', [ORDER_ID]);
    expect(res.body.data).toEqual({
      total: 6,
      page: 2,
      limit: 5,
      totalPages: 2,
      items: [
        {
          id: ORDER_ID,
          requestId: 'req-123',
          stage: 'Quality Check',
          subtotal: 2899,
          gst: 348,
          total: 3247,
          paymentMethod: 'UPI / QR (GPay, PhonePe, BHIM)',
          createdAt: '2026-12-16T09:00:00.000Z',
          items: [
            {
              id: orderItemId,
              orderId: ORDER_ID,
              productId: 'mp-pa-01',
              name: 'Heirloom Linen Layflat Album',
              category: 'Photo Albums',
              img: '/images/cat_photo_albums.jpg',
              qty: 1,
              price: 2899,
              options: { Format: '10 x 10 in' },
              photoPath: 'orders/user-6/album.jpg',
            },
          ],
        },
      ],
    });
  });

  it('prevents staff users from accessing another customer orders through customer endpoints', async () => {
    const config = createConfiguredEnv();
    const staffUser = createFakeUser({
      app_metadata: { role: 'manufacturer' },
      user_metadata: { role: 'admin' },
    });
    const getUser = vi.fn().mockResolvedValue({ data: { user: staffUser }, error: null });

    const foreignOrder = {
      id: ORDER_ID,
      customer_id: OTHER_CUSTOMER_ID,
      request_id: 'req-other',
      created_at: '2026-12-16T09:00:00.000Z',
      stage: 'Production',
      subtotal: 4899,
      gst: 588,
      payment_method: 'Net Banking',
    };

    const scopedFrom = withCustomerAccessTables(staffUser.id, () => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: foreignOrder, error: null }),
          }),
          order: vi.fn().mockReturnValue({
            range: vi.fn().mockResolvedValue({ data: [foreignOrder], error: null, count: 0 }),
          }),
        }),
      }),
    }));
    requestScopedClientRef.current = { from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const listRes = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', 'Bearer staff.jwt.token');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toEqual([]);

    const detailRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}`)
      .set('Authorization', 'Bearer staff.jwt.token');
    expect(detailRes.status).toBe(404);
    expect(detailRes.body.error.code).toBe('NOT_FOUND');

    const historyRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}/history`)
      .set('Authorization', 'Bearer staff.jwt.token');
    expect(historyRes.status).toBe(404);
    expect(historyRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 422 VALIDATION_ERROR for invalid pagination query or non-UUID order IDs', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    requestScopedClientRef.current = {
      from: withCustomerAccessTables(user.id, () => ({})),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const badPageRes = await request(app)
      .get('/api/v1/orders?page=0&extra=1')
      .set('Authorization', 'Bearer verified.orders.jwt');
    expect(badPageRes.status).toBe(422);
    expect(badPageRes.body.error.code).toBe('VALIDATION_ERROR');

    const badIdRes = await request(app)
      .get('/api/v1/orders/not-a-uuid')
      .set('Authorization', 'Bearer verified.orders.jwt');
    expect(badIdRes.status).toBe(422);
    expect(badIdRes.body.error.code).toBe('VALIDATION_ERROR');

    const badHistIdRes = await request(app)
      .get('/api/v1/orders/not-a-uuid/history')
      .set('Authorization', 'Bearer verified.orders.jwt');
    expect(badHistIdRes.status).toBe(422);
    expect(badHistIdRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns order detail with confirmed columns, items, snapshots, and calculated total', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const orderRow = {
      id: ORDER_ID,
      customer_id: CUSTOMER_ID,
      request_id: 'req-detail-99',
      created_at: '2026-12-16T09:00:00.000Z',
      customer_name: 'Aarav Sharma',
      customer_email: 'aarav@example.in',
      customer_phone: '+91 98450 00000',
      delivery_address: 'Bengaluru 560038',
      delivery_notes: 'Ring bell',
      stage: 7,
      subtotal: 4899,
      gst: 588,
      payment_method: 'Credit or Debit Card',
    };
    const itemRow = {
      id: '88888888-8888-4888-8888-888888888888',
      order_id: ORDER_ID,
      product_id: 'mp-wa-01',
      snapshot: { id: 'mp-wa-01', name: 'Royal Ivory Silk Wedding Album', category: 'Wedding Albums' },
      qty: 1,
      price: 4899,
      options: { 'Cover Material': 'Ivory Mulberry Silk' },
      photo_path: 'orders/user-6/item-1.jpg',
    };

    const scopedFrom = withCustomerAccessTables(user.id, (table: string) => {
      if (table === 'photo_orders') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: orderRow, error: null }),
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [itemRow], error: null }),
          }),
        }),
      };
    });
    requestScopedClientRef.current = { from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}`)
      .set('Authorization', 'Bearer verified.orders.jwt');

    expect(res.status).toBe(200);
    expect(res.body.data.order).toEqual({
      id: ORDER_ID,
      requestId: 'req-detail-99',
      stage: 'Delivered',
      subtotal: 4899,
      gst: 588,
      total: 5487,
      paymentMethod: 'Credit or Debit Card',
      createdAt: '2026-12-16T09:00:00.000Z',
      customerName: 'Aarav Sharma',
      customerEmail: 'aarav@example.in',
      customerPhone: '+91 98450 00000',
      deliveryAddress: 'Bengaluru 560038',
      deliveryNotes: 'Ring bell',
      items: [
        {
          id: itemRow.id,
          orderId: ORDER_ID,
          productId: 'mp-wa-01',
          snapshot: itemRow.snapshot,
          qty: 1,
          price: 4899,
          options: { 'Cover Material': 'Ivory Mulberry Silk' },
          photoPath: 'orders/user-6/item-1.jpg',
        },
      ],
    });
  });

  it('returns 404 NOT_FOUND when order does not exist or RLS hides another customer order', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const scopedFrom = withCustomerAccessTables(user.id, () => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
    }));
    requestScopedClientRef.current = { from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const detailRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}`)
      .set('Authorization', 'Bearer verified.orders.jwt');
    expect(detailRes.status).toBe(404);
    expect(detailRes.body.error.code).toBe('NOT_FOUND');

    const historyRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}/history`)
      .set('Authorization', 'Bearer verified.orders.jwt');
    expect(historyRes.status).toBe(404);
    expect(historyRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns chronological order history ordered by changed_at and masks DB errors', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const historyRows = [
      {
        id: 'h-2',
        order_id: ORDER_ID,
        stage: 'Production',
        changed_at: '2026-12-16T10:00:00.000Z',
      },
      {
        id: 'h-1',
        order_id: ORDER_ID,
        stage: 'Order Confirmed',
        changed_at: '2026-12-16T08:00:00.000Z',
      },
    ];
    const historyOrderMock = vi.fn().mockResolvedValue({ data: historyRows, error: null });

    const scopedFrom = withCustomerAccessTables(user.id, (table: string) => {
      if (table === 'photo_orders') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { id: ORDER_ID, customer_id: CUSTOMER_ID },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: historyOrderMock,
          }),
        }),
      };
    });
    requestScopedClientRef.current = { from: scopedFrom } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}/history`)
      .set('Authorization', 'Bearer verified.orders.jwt');

    expect(res.status).toBe(200);
    expect(historyOrderMock).toHaveBeenCalledWith('changed_at', { ascending: true });
    expect(res.body.data).toEqual({
      orderId: ORDER_ID,
      history: [
        {
          id: 'h-1',
          orderId: ORDER_ID,
          stage: 'Order Confirmed',
          changedAt: '2026-12-16T08:00:00.000Z',
        },
        {
          id: 'h-2',
          orderId: ORDER_ID,
          stage: 'Production',
          changedAt: '2026-12-16T10:00:00.000Z',
        },
      ],
    });

    // Verify DB error masking
    requestScopedClientRef.current = {
      from: withCustomerAccessTables(user.id, () => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: null,
                error: { code: '42501', message: 'permission denied for table photo_orders' },
              }),
            }),
          }),
        }),
      })),
    } as unknown as SupabaseClient;

    const errRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}/history`)
      .set('Authorization', 'Bearer verified.orders.jwt');
    expect(errRes.status).toBe(403);
    expect(errRes.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(errRes.body)).not.toContain('photo_orders');

    // Confirm checkout / write endpoints are not implemented
    const postRes = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', 'Bearer verified.orders.jwt')
      .send({});
    expect(postRes.status).toBe(404);
  });

  it('rejects ambassadors, inactive accounts, and staff accounts on Customer order routes', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    requestScopedClientRef.current = {
      from: withCustomerAccessTables(
        user.id,
        () => ({}),
        { ambassador: { user_id: user.id, active: true } },
      ),
    } as unknown as SupabaseClient;
    const ambRes = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', 'Bearer verified.ambassador.jwt');
    expect(ambRes.status).toBe(403);
    expect(ambRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    requestScopedClientRef.current = {
      from: withCustomerAccessTables(
        user.id,
        () => ({}),
        { staff: { user_id: user.id, active: false } },
      ),
    } as unknown as SupabaseClient;
    const inactiveStaffRes = await request(app)
      .get(`/api/v1/orders/${ORDER_ID}`)
      .set('Authorization', 'Bearer verified.staff.jwt');
    expect(inactiveStaffRes.status).toBe(403);
    expect(inactiveStaffRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('POST /api/v1/orders/checkout enforces validation, ownership, and returns 201 on valid checkout', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const rpc = vi.fn().mockResolvedValue({ data: ORDER_ID, error: null });
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: ORDER_ID,
        customer_id: user.id,
        request_id: '33333333-3333-4333-8333-333333333333',
        created_at: '2026-12-22T09:00:00.000Z',
        customer_name: 'Asha Menon',
        customer_email: 'asha@example.com',
        customer_phone: '+91 98450 11111',
        delivery_address: '12 MG Road, Bengaluru',
        delivery_notes: '',
        stage: 0,
        subtotal: 1499,
        gst: 180,
        payment_method: 'Demo (no payment collected)',
      },
      error: null,
    });
    const itemsOrder = vi.fn().mockResolvedValue({
      data: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          order_id: ORDER_ID,
          product_id: 'mp-pf-01',
          snapshot: { name: 'Heritage Brass Frame' },
          qty: 1,
          price: 1499,
          options: { Size: '8x10' },
          photo_path: `${user.id}/photo-1.jpg`,
        },
      ],
      error: null,
    });

    requestScopedClientRef.current = {
      rpc,
      from: withCustomerAccessTables(user.id, (table: string) => {
        if (table === 'photo_orders') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({ maybeSingle }),
              }),
            }),
          };
        }
        if (table === 'photo_order_items') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({ order: itemsOrder }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // Tampered price field rejected by .strict() -> 422
    const tamperedRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        requestId: '33333333-3333-4333-8333-333333333333',
        customerName: 'Asha Menon',
        customerPhone: '+91 98450 11111',
        deliveryAddress: '12 MG Road, Bengaluru',
        subtotal: 1,
        items: [
          {
            productId: 'mp-pf-01',
            qty: 1,
            photoPath: `${user.id}/photo-1.jpg`,
            options: {},
          },
        ],
      });
    expect(tamperedRes.status).toBe(422);

    // Valid checkout -> 201 Created
    const validRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        requestId: '33333333-3333-4333-8333-333333333333',
        customerName: 'Asha Menon',
        customerPhone: '+91 98450 11111',
        deliveryAddress: '12 MG Road, Bengaluru',
        items: [
          {
            productId: 'mp-pf-01',
            qty: 1,
            photoPath: `${user.id}/photo-1.jpg`,
            options: { Size: '8x10' },
          },
        ],
      });
    expect(validRes.status).toBe(201);
    expect(validRes.body.data.order.id).toBe(ORDER_ID);
    expect(validRes.body.data.order.total).toBe(1679);
  });

  it('POST /api/v1/orders/checkout rejects client ambassadorId, normalizes referralCode to p_ref, and forwards idempotent requestId', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const rpc = vi.fn().mockResolvedValue({ data: ORDER_ID, error: null });
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: ORDER_ID,
        customer_id: user.id,
        request_id: '33333333-3333-4333-8333-333333333333',
        created_at: '2026-12-22T09:00:00.000Z',
        customer_name: 'Asha Menon',
        customer_email: 'asha@example.com',
        customer_phone: '+91 98450 11111',
        delivery_address: '12 MG Road, Bengaluru',
        delivery_notes: '',
        stage: 0,
        subtotal: 1499,
        gst: 180,
        payment_method: 'Demo (no payment collected)',
      },
      error: null,
    });
    const itemsOrder = vi.fn().mockResolvedValue({
      data: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          order_id: ORDER_ID,
          product_id: 'mp-pf-01',
          snapshot: { name: 'Heritage Brass Frame' },
          qty: 1,
          price: 1499,
          options: {},
          photo_path: `${user.id}/photo-1.jpg`,
        },
      ],
      error: null,
    });

    requestScopedClientRef.current = {
      rpc,
      from: withCustomerAccessTables(user.id, (table: string) => {
        if (table === 'photo_orders') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({ maybeSingle }),
              }),
            }),
          };
        }
        if (table === 'photo_order_items') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({ order: itemsOrder }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      }),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // 1. Client-supplied ambassadorId must be rejected by .strict()
    const spoofedRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        requestId: '33333333-3333-4333-8333-333333333333',
        customerName: 'Asha Menon',
        customerPhone: '+91 98450 11111',
        deliveryAddress: '12 MG Road, Bengaluru',
        ambassadorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        items: [{ productId: 'mp-pf-01', qty: 1, photoPath: `${user.id}/photo-1.jpg`, options: {} }],
      });
    expect(spoofedRes.status).toBe(422);
    expect(spoofedRes.body.error.code).toBe('VALIDATION_ERROR');

    // 2. Invalid referralCode format rejected with 422
    const badRefRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send({
        requestId: '33333333-3333-4333-8333-333333333333',
        customerName: 'Asha Menon',
        customerPhone: '+91 98450 11111',
        deliveryAddress: '12 MG Road, Bengaluru',
        referralCode: 'x',
        items: [{ productId: 'mp-pf-01', qty: 1, photoPath: `${user.id}/photo-1.jpg`, options: {} }],
      });
    expect(badRefRes.status).toBe(422);
    expect(rpc).not.toHaveBeenCalled();

    // 3. Lowercase referralCode is normalized to uppercase p_ref and retried with same requestId
    const payload = {
      requestId: '33333333-3333-4333-8333-333333333333',
      customerName: 'Asha Menon',
      customerPhone: '+91 98450 11111',
      deliveryAddress: '12 MG Road, Bengaluru',
      referralCode: 'mp-0123456789abcdef0123456789abcdef',
      items: [{ productId: 'mp-pf-01', qty: 1, photoPath: `${user.id}/photo-1.jpg`, options: {} }],
    };

    const firstRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send(payload);
    expect(firstRes.status).toBe(201);

    const retryRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('Authorization', 'Bearer verified.customer.jwt')
      .send(payload);
    expect(retryRes.status).toBe(201);
    expect(retryRes.body.data.order.id).toBe(ORDER_ID);

    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenNthCalledWith(
      1,
      'photo_checkout',
      expect.objectContaining({
        p_request: '33333333-3333-4333-8333-333333333333',
        p_ref: 'MP-0123456789ABCDEF0123456789ABCDEF',
      }),
    );
    expect(rpc).toHaveBeenNthCalledWith(
      2,
      'photo_checkout',
      expect.objectContaining({
        p_request: '33333333-3333-4333-8333-333333333333',
        p_ref: 'MP-0123456789ABCDEF0123456789ABCDEF',
      }),
    );
  });

  it('handles concurrent idempotent POST /api/v1/orders/checkout requests with identical requestId safely', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const rpc = vi.fn().mockResolvedValue({ data: ORDER_ID, error: null });

    requestScopedClientRef.current = {
      rpc,
      from: vi.fn((table: string) => {
        if (table === 'photo_v2_staff') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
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
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        if (table === 'photo_ambassadors') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
              }),
            }),
          };
        }
        if (table === 'photo_profiles') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { id: user.id, active: true }, error: null }),
              }),
            }),
          };
        }
        if (table === 'photo_orders') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: ORDER_ID,
                      customer_id: user.id,
                      request_id: '44444444-4444-4444-8444-444444444444',
                      stage: 0,
                      subtotal: 1499,
                      gst: 180,
                      payment_method: 'UPI',
                      delivery_address: '12 MG Road, Bengaluru',
                      delivery_notes: '',
                      created_at: '2026-12-16T10:00:00.000Z',
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'photo_order_items') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          };
        }
        return {};
      }),
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const payload = {
      requestId: '44444444-4444-4444-8444-444444444444',
      customerName: 'Asha Menon',
      customerPhone: '+91 98450 11111',
      deliveryAddress: '12 MG Road, Bengaluru',
      items: [{ productId: 'mp-pf-01', qty: 1, photoPath: `${user.id}/photo-1.jpg`, options: {} }],
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/v1/orders/checkout')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send(payload),
      request(app)
        .post('/api/v1/orders/checkout')
        .set('Authorization', 'Bearer verified.customer.jwt')
        .send(payload),
    ]);

    expect(res1.status).toBe(201);
    expect(res2.status).toBe(201);
    expect(res1.body.data.order.id).toBe(ORDER_ID);
    expect(res2.body.data.order.id).toBe(ORDER_ID);
  });
});
