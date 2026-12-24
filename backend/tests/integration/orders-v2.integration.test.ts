import type { SupabaseClient, User } from '@supabase/supabase-js';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { HTTP_STATUS } from '../../src/constants/http';

const { requestScopedClientRef } = vi.hoisted(() => ({
  requestScopedClientRef: { current: null as SupabaseClient | null },
}));

vi.mock('../../src/config/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/config/supabase')>();
  return {
    ...actual,
    createRequestScopedSupabaseClientFactory: () => () => requestScopedClientRef.current,
  };
});

import { createApp } from '../../src/app';

const CUST_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const OTHER_CUST_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const ORDER_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const REQ_ID = '11111111-1111-4111-8111-111111111111';

function makeUser(id: string): User {
  return {
    id,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-01T00:00:00.000Z',
    email: 'cust@example.com',
  };
}

function makeOrderRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    customer_id: CUST_ID,
    request_id: REQ_ID,
    created_at: '2026-12-24T06:00:00.000Z',
    customer_email: 'cust@example.com',
    customer_name: 'Test Customer',
    customer_phone: '9999999999',
    delivery_address: '123 Studio Street',
    delivery_notes: '',
    stage: 7,
    payment_status: 'Confirmed',
    subtotal: 1000,
    gst: 120,
    items: [
      {
        productId: 'mp-albums-01',
        sku: 'sku-album-1',
        name: 'Studio Album',
        qty: 1,
        price: 1000,
        photos: [`${CUST_ID}/p1.jpg`],
        googleDriveLink: null,
        monogram: 'MP',
      },
    ],
    stage_history: {
      '1': '2026-12-24T06:10:00.000Z',
      '0': '2026-12-24T06:00:00.000Z',
      '7': '2026-12-24T07:00:00.000Z',
    },
    ...overrides,
  };
}

function makeMockClient(options: {
  userId: string;
  staffV2?: { user_id: string; role: 'admin' | 'manufacturer'; active: boolean } | null;
  orders?: Record<string, unknown>[];
  rpc?: ReturnType<typeof vi.fn>;
}) {
  const rpc = options.rpc ?? vi.fn().mockResolvedValue({ data: ORDER_ID, error: null });

  const from = vi.fn((table: string) => {
    const filters: Record<string, unknown> = {};
    const chain: Record<string, unknown> = {};
    const resolveRows = () => {
      if (table !== 'photo_v2_orders') return [];
      let rows = options.orders ?? [];
      if (typeof filters.id === 'string') rows = rows.filter((r) => r.id === filters.id);
      if (typeof filters.customer_id === 'string') {
        rows = rows.filter((r) => r.customer_id === filters.customer_id);
      }
      return rows;
    };
    chain.select = vi.fn().mockReturnValue(chain);
    chain.order = vi.fn().mockReturnValue(chain);
    chain.eq = vi.fn((col: string, val: unknown) => {
      filters[col] = val;
      return chain;
    });
    chain.range = vi.fn().mockImplementation(async () => {
      const rows = resolveRows();
      return { data: rows, count: rows.length, error: null };
    });
    chain.maybeSingle = vi.fn().mockImplementation(async () => {
      if (table === 'photo_v2_staff') return { data: options.staffV2 ?? null, error: null };
      if (table === 'photo_staff' || table === 'photo_ambassadors') {
        return { data: null, error: null };
      }
      if (table === 'photo_profiles') {
        return { data: { id: options.userId, active: true }, error: null };
      }
      return { data: resolveRows()[0] ?? null, error: null };
    });
    return chain;
  });

  return {
    client: {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: makeUser(options.userId) }, error: null }) },
      from,
      rpc,
    } as unknown as SupabaseClient,
    rpc,
  };
}

function makeApp(client: SupabaseClient) {
  requestScopedClientRef.current = client;
  const config = parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_v2_orders_test',
  });
  return createApp({ config, supabaseClient: client });
}

const VALID_V2_BODY = {
  requestId: REQ_ID,
  customerName: 'Test Customer',
  customerPhone: '9999999999',
  deliveryAddress: '123 Studio Street',
  deliveryNotes: 'Leave at reception',
  lines: [
    {
      sku: 'sku-album-1',
      qty: 1,
      photos: [`${CUST_ID}/p1.jpg`],
      monogram: 'MP',
    },
  ],
};

describe('Customer v2 Orders & Checkout APIs (/api/v1/orders/v2*)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requestScopedClientRef.current = null;
  });

  it('requires authentication and customer role', async () => {
    const { client } = makeMockClient({ userId: CUST_ID });
    await request(makeApp(client)).get('/api/v1/orders/v2').expect(HTTP_STATUS.UNAUTHORIZED);
    await request(makeApp(client))
      .post('/api/v1/orders/v2/checkout')
      .send(VALID_V2_BODY)
      .expect(HTTP_STATUS.UNAUTHORIZED);

    const admin = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
    });
    await request(makeApp(admin.client))
      .get('/api/v1/orders/v2')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
  });

  it('creates a v2 order via photo_checkout_v2 RPC and rejects unsupported referralCode or foreign photos', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: ORDER_ID, error: null });
    const mock = makeMockClient({
      userId: CUST_ID,
      orders: [makeOrderRow()],
      rpc,
    });
    const app = makeApp(mock.client);

    // Reject referralCode explicitly (strict schema — never silently drop or fake attribution)
    await request(app)
      .post('/api/v1/orders/v2/checkout')
      .set('Authorization', 'Bearer t')
      .send({ ...VALID_V2_BODY, referralCode: 'MP-0123456789ABCDEF0123456789ABCDEF' })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    // Reject foreign photo path
    await request(app)
      .post('/api/v1/orders/v2/checkout')
      .set('Authorization', 'Bearer t')
      .send({
        ...VALID_V2_BODY,
        lines: [{ sku: 'sku-album-1', qty: 1, photos: [`${OTHER_CUST_ID}/other.jpg`] }],
      })
      .expect(HTTP_STATUS.FORBIDDEN);

    expect(rpc).not.toHaveBeenCalled();

    // Valid checkout calls existing 6-arg photo_checkout_v2 RPC
    const res = await request(app)
      .post('/api/v1/orders/v2/checkout')
      .set('Authorization', 'Bearer t')
      .send(VALID_V2_BODY)
      .expect(HTTP_STATUS.CREATED);

    expect(rpc).toHaveBeenCalledWith('photo_checkout_v2', {
      p_request: REQ_ID,
      p_name: 'Test Customer',
      p_phone: '9999999999',
      p_address: '123 Studio Street',
      p_notes: 'Leave at reception',
      p_lines: [{ sku: 'sku-album-1', qty: 1, photos: [`${CUST_ID}/p1.jpg`], monogram: 'MP' }],
    });
    expect(res.body.data.order.id).toBe(ORDER_ID);
    expect(res.body.data.order.stage).toBe('Delivery');
    expect(res.body.data.order.total).toBe(1120);
  });

  it('lists own v2 orders, protects cross-customer orders, and returns chronological 0..8 stage history', async () => {
    const mock = makeMockClient({
      userId: CUST_ID,
      orders: [
        makeOrderRow({ id: ORDER_ID, customer_id: CUST_ID }),
        makeOrderRow({ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', customer_id: OTHER_CUST_ID }),
      ],
    });
    const app = makeApp(mock.client);

    const listRes = await request(app)
      .get('/api/v1/orders/v2')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].id).toBe(ORDER_ID);

    // Other customer's order returns 404
    await request(app)
      .get('/api/v1/orders/v2/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.NOT_FOUND);

    // History sorted chronologically with 0..8 stage labels
    const histRes = await request(app)
      .get(`/api/v1/orders/v2/${ORDER_ID}/history`)
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);
    expect(histRes.body.data.history.map((e: { stage: string }) => e.stage)).toEqual([
      'Order Placed',
      'Order Confirmed',
      'Delivery',
    ]);
  });

  it('maps insufficient stock RPC errors to 409 Conflict', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'Product variant is not yet available or stock is insufficient' },
    });
    const mock = makeMockClient({ userId: CUST_ID, rpc });

    await request(makeApp(mock.client))
      .post('/api/v1/orders/v2/checkout')
      .set('Authorization', 'Bearer t')
      .send(VALID_V2_BODY)
      .expect(HTTP_STATUS.CONFLICT);
  });
});
