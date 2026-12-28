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

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const MFG_A_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const MFG_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const CUST_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const AMB_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const ORDER_A_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const ORDER_B_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2';

function makeUser(id: string): User {
  return {
    id,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-01T00:00:00.000Z',
    email: `${id.slice(0, 4)}@example.com`,
  };
}

function makeOrderRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_A_ID,
    customer_id: CUST_ID,
    request_id: '11111111-1111-4111-8111-111111111111',
    manufacturer_id: MFG_A_ID,
    created_at: '2026-12-20T00:00:00.000Z',
    customer_email: 'cust@example.com',
    customer_name: 'Test Customer',
    customer_phone: '9999999999',
    delivery_address: '123 Test Street',
    delivery_notes: '',
    stage: 0,
    payment_status: 'Pending',
    subtotal: 1000,
    gst: 120,
    items: [{ productId: 'mp-albums-01', sku: 'sku-1', name: 'Album', qty: 1, price: 1000, photos: [`${CUST_ID}/p1.jpg`] }],
    stage_history: { '0': '2026-12-20T00:00:00.000Z' },
    ...overrides,
  };
}

function makeMockClient(options: {
  userId: string;
  staffV2?: { user_id: string; role: 'admin' | 'manufacturer'; active: boolean } | null;
  profile?: { id: string; email?: string; name?: string; phone?: string; city?: string; active: boolean } | null;
  ambassador?: { user_id: string; active: boolean } | null;
  orders?: Record<string, unknown>[];
  rpc?: ReturnType<typeof vi.fn>;
  createSignedUrls?: ReturnType<typeof vi.fn>;
}) {
  const eqCalls: Array<{ table: string; col: string; val: unknown }> = [];
  const rpc = options.rpc ?? vi.fn().mockResolvedValue({ data: null, error: null });
  const createSignedUrls =
    options.createSignedUrls ??
    vi.fn().mockImplementation(async (paths: string[]) => ({
      data: paths.map((p) => ({ path: p, signedUrl: `https://signed.example/${p}`, error: null })),
      error: null,
    }));

  const from = vi.fn((table: string) => {
    const filters: Record<string, unknown> = {};
    const chain: Record<string, unknown> = {};

    const resolveRows = () => {
      if (table === 'photo_v2_orders') {
        let rows = options.orders ?? [];
        if (typeof filters.id === 'string') {
          rows = rows.filter((r) => r.id === filters.id);
        }
        if (typeof filters.manufacturer_id === 'string') {
          rows = rows.filter((r) => r.manufacturer_id === filters.manufacturer_id);
        }
        return rows;
      }
      if (table === 'photo_v2_inventory') return [];
      if (table === 'photo_v2_support') return [];
      if (table === 'photo_v2_stock_history') return [];
      return [];
    };

    const resolveSingle = () => {
      if (table === 'photo_v2_staff') return options.staffV2 ?? null;
      if (table === 'photo_staff') return null;
      if (table === 'photo_profiles') {
        return options.profile === undefined
          ? { id: options.userId, email: 'u@example.com', name: 'Test User', active: true }
          : options.profile;
      }
      if (table === 'photo_ambassadors') return options.ambassador ?? null;
      if (table === 'photo_v2_orders') {
        const rows = resolveRows();
        return rows[0] ?? null;
      }
      return null;
    };

    chain.select = vi.fn().mockReturnValue(chain);
    chain.order = vi.fn().mockReturnValue(chain);
    chain.is = vi.fn().mockReturnValue(chain);
    chain.not = vi.fn().mockReturnValue(chain);
    chain.eq = vi.fn((col: string, val: unknown) => {
      eqCalls.push({ table, col, val });
      filters[col] = val;
      return chain;
    });
    chain.range = vi.fn().mockImplementation(async () => {
      const rows = resolveRows();
      return { data: rows, count: rows.length, error: null };
    });
    chain.maybeSingle = vi.fn().mockImplementation(async () => ({
      data: resolveSingle(),
      error: null,
    }));
    chain.then = (resolve: (v: unknown) => unknown) => {
      const rows = resolveRows();
      return Promise.resolve({ data: rows, count: rows.length, error: null }).then(resolve);
    };

    return chain;
  });

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: makeUser(options.userId) }, error: null }),
    },
    from,
    rpc,
    storage: {
      from: vi.fn().mockReturnValue({ createSignedUrls }),
    },
  } as unknown as SupabaseClient;

  return { client, eqCalls, rpc, createSignedUrls };
}

function makeApp(client: SupabaseClient) {
  requestScopedClientRef.current = client;
  const config = parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_v2_test',
  });
  return createApp({ config, supabaseClient: client });
}

describe('v2 Admin & Manufacturer APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requestScopedClientRef.current = null;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { client } = makeMockClient({ userId: ADMIN_ID });
    const app = makeApp(client);

    await request(app).get('/api/v1/admin/orders').expect(HTTP_STATUS.UNAUTHORIZED);
    await request(app).get('/api/v1/manufacturer/orders').expect(HTTP_STATUS.UNAUTHORIZED);
  });

  it('enforces strict role separation across customer, ambassador, manufacturer, and admin', async () => {
    // Customer denied on both
    const cust = makeMockClient({ userId: CUST_ID, staffV2: null, ambassador: null });
    await request(makeApp(cust.client))
      .get('/api/v1/admin/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
    await request(makeApp(cust.client))
      .get('/api/v1/manufacturer/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);

    // Ambassador denied on both
    const amb = makeMockClient({
      userId: AMB_ID,
      staffV2: null,
      ambassador: { user_id: AMB_ID, active: true },
    });
    await request(makeApp(amb.client))
      .get('/api/v1/admin/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
    await request(makeApp(amb.client))
      .get('/api/v1/manufacturer/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);

    // Manufacturer denied on admin
    const mfg = makeMockClient({
      userId: MFG_A_ID,
      staffV2: { user_id: MFG_A_ID, role: 'manufacturer', active: true },
    });
    await request(makeApp(mfg.client))
      .get('/api/v1/admin/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);

    // Admin denied on manufacturer
    const admin = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
    });
    await request(makeApp(admin.client))
      .get('/api/v1/manufacturer/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);

    // Inactive staff denied with 403 ACCOUNT_INACTIVE
    const inactive = makeMockClient({
      userId: MFG_A_ID,
      staffV2: { user_id: MFG_A_ID, role: 'manufacturer', active: false },
    });
    const res = await request(makeApp(inactive.client))
      .get('/api/v1/manufacturer/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
    expect(res.body?.error?.code).toBe('ACCOUNT_INACTIVE');
  });

  it('allows Admin to assign an order and update payment status via RPCs', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const mock = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      orders: [makeOrderRow({ manufacturer_id: MFG_A_ID, payment_status: 'Confirmed' })],
      rpc,
    });
    const app = makeApp(mock.client);

    await request(app)
      .patch(`/api/v1/admin/orders/${ORDER_A_ID}/assign`)
      .set('Authorization', 'Bearer t')
      .send({ manufacturerId: MFG_A_ID })
      .expect(HTTP_STATUS.OK);

    expect(rpc).toHaveBeenCalledWith('photo_order_assign_v2', {
      p_id: ORDER_A_ID,
      p_manufacturer_id: MFG_A_ID,
    });

    await request(app)
      .patch(`/api/v1/admin/orders/${ORDER_A_ID}`)
      .set('Authorization', 'Bearer t')
      .send({ paymentStatus: 'Confirmed' })
      .expect(HTTP_STATUS.OK);

    expect(rpc).toHaveBeenCalledWith('photo_order_update_v2', {
      p_id: ORDER_A_ID,
      p_expected: null,
      p_target: null,
      p_reason: null,
      p_payment: 'Confirmed',
    });
  });

  it('restricts Manufacturer to assigned orders, strips paymentStatus, and validates photo paths', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const mock = makeMockClient({
      userId: MFG_A_ID,
      staffV2: { user_id: MFG_A_ID, role: 'manufacturer', active: true },
      orders: [
        makeOrderRow({ id: ORDER_A_ID, manufacturer_id: MFG_A_ID }),
        makeOrderRow({ id: ORDER_B_ID, manufacturer_id: MFG_B_ID }),
      ],
      rpc,
    });
    const app = makeApp(mock.client);

    const listRes = await request(app)
      .get('/api/v1/manufacturer/orders')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);

    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].id).toBe(ORDER_A_ID);
    expect(listRes.body.data.items[0].customerEmail).toBeUndefined();
    expect(listRes.body.data.items[0].customerPhone).toBeUndefined();

    // Order B (other manufacturer) returns 404
    await request(app)
      .get(`/api/v1/manufacturer/orders/${ORDER_B_ID}`)
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.NOT_FOUND);

    // Stage update calls RPC with p_payment: null
    await request(app)
      .patch(`/api/v1/manufacturer/orders/${ORDER_A_ID}/stage`)
      .set('Authorization', 'Bearer t')
      .send({ expectedStage: 0, targetStage: 1 })
      .expect(HTTP_STATUS.OK);

    expect(rpc).toHaveBeenCalledWith('photo_order_update_v2', {
      p_id: ORDER_A_ID,
      p_expected: 0,
      p_target: 1,
      p_reason: null,
      p_payment: null,
    });

    // Attempting to inject paymentStatus fails strict Zod validation
    await request(app)
      .patch(`/api/v1/manufacturer/orders/${ORDER_A_ID}/stage`)
      .set('Authorization', 'Bearer t')
      .send({ expectedStage: 0, targetStage: 1, paymentStatus: 'Confirmed' })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    // Photo not in assigned order is rejected with 403
    await request(app)
      .post(`/api/v1/manufacturer/orders/${ORDER_A_ID}/photos/signed-urls`)
      .set('Authorization', 'Bearer t')
      .send({ paths: [`${CUST_ID}/other-order-photo.jpg`] })
      .expect(HTTP_STATUS.FORBIDDEN);

    // Photo belonging to assigned order succeeds
    const signRes = await request(app)
      .post(`/api/v1/manufacturer/orders/${ORDER_A_ID}/photos/signed-urls`)
      .set('Authorization', 'Bearer t')
      .send({ paths: [`${CUST_ID}/p1.jpg`] })
      .expect(HTTP_STATUS.OK);

    expect(signRes.body.data.items[0].signedUrl).toBe(`https://signed.example/${CUST_ID}/p1.jpg`);
  });

  it('serves Admin customer and manufacturer directories via RPC with strict auth, pagination, and safe error handling', async () => {
    // Unauthenticated -> 401
    const unauth = makeMockClient({ userId: ADMIN_ID });
    await request(makeApp(unauth.client)).get('/api/v1/admin/customers').expect(HTTP_STATUS.UNAUTHORIZED);
    await request(makeApp(unauth.client)).get('/api/v1/admin/manufacturers').expect(HTTP_STATUS.UNAUTHORIZED);

    // Manufacturer & Customer -> 403
    const mfg = makeMockClient({
      userId: MFG_A_ID,
      staffV2: { user_id: MFG_A_ID, role: 'manufacturer', active: true },
    });
    await request(makeApp(mfg.client))
      .get('/api/v1/admin/customers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
    await request(makeApp(mfg.client))
      .get('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);

    const cust = makeMockClient({ userId: CUST_ID, staffV2: null });
    await request(makeApp(cust.client))
      .get('/api/v1/admin/customers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
    await request(makeApp(cust.client))
      .get('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);

    // Invalid pagination query params -> 422
    const adminRpc = vi.fn(async (fn: string, args?: Record<string, unknown>) => {
      if (fn === 'photo_admin_list_customers_v2') {
        if (args?.p_offset === 0 && args?.p_limit === 2) {
          return {
            data: [
              {
                id: CUST_ID,
                email: 'cust@example.com',
                name: 'Customer One',
                phone: '9999999999',
                city: 'Bengaluru',
                active: true,
                created_at: '2026-12-20T00:00:00.000Z',
                total_count: 5,
              },
            ],
            error: null,
          };
        }
        if (args?.p_offset === 50) {
          // Out-of-range page returns empty array; probe returns total_count
          return { data: [], error: null };
        }
        if (args?.p_offset === 0 && args?.p_limit === 1) {
          return { data: [{ total_count: 5 }], error: null };
        }
        return { data: [], error: null };
      }
      if (fn === 'photo_admin_list_manufacturers_v2') {
        return {
          data: [
            {
              user_id: MFG_A_ID,
              name: 'Factory A',
              email: 'fa@example.com',
              phone: '8888888888',
              active: true,
              created_at: '2026-12-10T00:00:00.000Z',
            },
            {
              user_id: MFG_B_ID,
              name: 'Factory B',
              email: 'fb@example.com',
              phone: '',
              active: false,
              created_at: null,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const admin = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      rpc: adminRpc,
    });
    const app = makeApp(admin.client);

    await request(app)
      .get('/api/v1/admin/customers?limit=0')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    await request(app)
      .get('/api/v1/admin/customers?offset=-1')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    await request(app)
      .get('/api/v1/admin/customers?extra=1')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    // Valid paginated customers
    const custRes = await request(app)
      .get('/api/v1/admin/customers?limit=2&offset=0')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);
    expect(custRes.body.data).toEqual({
      items: [
        {
          id: CUST_ID,
          email: 'cust@example.com',
          name: 'Customer One',
          phone: '9999999999',
          city: 'Bengaluru',
          active: true,
          createdAt: '2026-12-20T00:00:00.000Z',
        },
      ],
      total: 5,
      limit: 2,
      offset: 0,
    });

    // Out-of-range offset handles empty page safely and preserves total via probe
    const emptyPageRes = await request(app)
      .get('/api/v1/admin/customers?limit=20&offset=50')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);
    expect(emptyPageRes.body.data).toEqual({
      items: [],
      total: 5,
      limit: 20,
      offset: 50,
    });

    // Manufacturers directory includes active & inactive with no password field
    const mfgRes = await request(app)
      .get('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);
    expect(mfgRes.body.data.total).toBe(2);
    expect(mfgRes.body.data.items[0]).toEqual({
      id: MFG_A_ID,
      name: 'Factory A',
      email: 'fa@example.com',
      phone: '8888888888',
      active: true,
      createdAt: '2026-12-10T00:00:00.000Z',
    });
    expect(mfgRes.body.data.items[1]).toEqual({
      id: MFG_B_ID,
      name: 'Factory B',
      email: 'fb@example.com',
      phone: '',
      active: false,
      createdAt: '',
    });
    expect(mfgRes.body.data.items[0].password).toBeUndefined();

    // Malformed non-array RPC response -> 503
    const badRpc = vi.fn().mockResolvedValue({ data: { not: 'an array' }, error: null });
    const badAdmin = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      rpc: badRpc,
    });
    await request(makeApp(badAdmin.client))
      .get('/api/v1/admin/customers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.SERVICE_UNAVAILABLE);
    await request(makeApp(badAdmin.client))
      .get('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.SERVICE_UNAVAILABLE);

    // SQL/RPC error does not leak internal SQL details
    const errRpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied for table photo_profiles' },
    });
    const errAdmin = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      rpc: errRpc,
    });
    const errRes = await request(makeApp(errAdmin.client))
      .get('/api/v1/admin/customers')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
    expect(JSON.stringify(errRes.body)).not.toContain('photo_profiles');
  });

  it('resolves active admin role on GET /api/v1/auth/me and rejects inactive admin with 403 ACCOUNT_INACTIVE', async () => {
    const activeAdmin = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
    });
    const okRes = await request(makeApp(activeAdmin.client))
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);

    expect(okRes.body.data.access).toEqual({
      userId: ADMIN_ID,
      role: 'admin',
      active: true,
      profileId: ADMIN_ID,
    });

    const inactiveAdmin = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: false },
    });
    const inactiveRes = await request(makeApp(inactiveAdmin.client))
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);

    expect(inactiveRes.body?.error?.code).toBe('ACCOUNT_INACTIVE');
  });

  it('allows active Admin to sign order photos via Express, rejects foreign paths, and denies non-Admin callers', async () => {
    const adminMock = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      orders: [makeOrderRow({ id: ORDER_A_ID, manufacturer_id: MFG_A_ID })],
    });
    const adminApp = makeApp(adminMock.client);

    // Foreign path not attached to ORDER_A_ID -> 403
    await request(adminApp)
      .post(`/api/v1/admin/orders/${ORDER_A_ID}/photos/signed-urls`)
      .set('Authorization', 'Bearer t')
      .send({ paths: [`${CUST_ID}/foreign-photo.jpg`] })
      .expect(HTTP_STATUS.FORBIDDEN);

    // Valid order photo -> 200 signed URL
    const signRes = await request(adminApp)
      .post(`/api/v1/admin/orders/${ORDER_A_ID}/photos/signed-urls`)
      .set('Authorization', 'Bearer t')
      .send({ paths: [`${CUST_ID}/p1.jpg`] })
      .expect(HTTP_STATUS.OK);

    expect(signRes.body.data.orderId).toBe(ORDER_A_ID);
    expect(signRes.body.data.items[0].signedUrl).toBe(`https://signed.example/${CUST_ID}/p1.jpg`);

    // Missing order -> 404
    await request(adminApp)
      .post(`/api/v1/admin/orders/${ORDER_B_ID}/photos/signed-urls`)
      .set('Authorization', 'Bearer t')
      .send({ paths: [`${CUST_ID}/p1.jpg`] })
      .expect(HTTP_STATUS.NOT_FOUND);

    // Unauthenticated -> 401
    await request(adminApp)
      .post(`/api/v1/admin/orders/${ORDER_A_ID}/photos/signed-urls`)
      .send({ paths: [`${CUST_ID}/p1.jpg`] })
      .expect(HTTP_STATUS.UNAUTHORIZED);

    // Manufacturer & Customer -> 403
    const mfgMock = makeMockClient({
      userId: MFG_A_ID,
      staffV2: { user_id: MFG_A_ID, role: 'manufacturer', active: true },
    });
    await request(makeApp(mfgMock.client))
      .post(`/api/v1/admin/orders/${ORDER_A_ID}/photos/signed-urls`)
      .set('Authorization', 'Bearer t')
      .send({ paths: [`${CUST_ID}/p1.jpg`] })
      .expect(HTTP_STATUS.FORBIDDEN);
  });

  it('serves active Admin own profile on GET /api/v1/admin/profile and denies non-Admin callers', async () => {
    const adminMock = makeMockClient({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
    });
    const okRes = await request(makeApp(adminMock.client))
      .get('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.OK);

    expect(okRes.body.data.profile).toMatchObject({
      userId: ADMIN_ID,
      role: 'admin',
      active: true,
    });

    await request(makeApp(adminMock.client))
      .get('/api/v1/admin/profile')
      .expect(HTTP_STATUS.UNAUTHORIZED);

    const mfgMock = makeMockClient({
      userId: MFG_A_ID,
      staffV2: { user_id: MFG_A_ID, role: 'manufacturer', active: true },
    });
    await request(makeApp(mfgMock.client))
      .get('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .expect(HTTP_STATUS.FORBIDDEN);
  });

  it('updates only own Admin profile fields on PATCH /api/v1/admin/profile with strict auth, validation, and error masking', async () => {
    const updatedRow = {
      id: ADMIN_ID,
      email: 'admin@example.com',
      name: 'Updated Admin',
      phone: '9876543210',
      city: 'Bengaluru',
      active: true,
      created_at: '2026-01-01T00:00:00.000Z',
    };
    let capturedEqId: unknown = null;
    let capturedUpdatePayload: unknown = null;

    const makeProfileMock = (options: {
      userId: string;
      staffV2: { user_id: string; role: 'admin' | 'manufacturer'; active: boolean } | null;
      dbError?: { code: string; message: string };
    }) => {
      const profileSingle = vi.fn().mockResolvedValue(
        options.dbError
          ? { data: null, error: options.dbError }
          : { data: updatedRow, error: null },
      );
      const profileEq = vi.fn().mockImplementation((col: string, val: unknown) => {
        if (col === 'id') capturedEqId = val;
        return {
          select: () => ({ maybeSingle: profileSingle, single: profileSingle }),
          maybeSingle: profileSingle,
          single: profileSingle,
        };
      });
      const base = makeMockClient({ userId: options.userId, staffV2: options.staffV2 });
      const origFrom = base.client.from as unknown as (table: string) => unknown;
      return {
        auth: base.client.auth,
        from: (table: string) => {
          if (table === 'photo_profiles') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: updatedRow, error: null }),
                  single: async () => ({ data: updatedRow, error: null }),
                }),
              }),
              update: (payload: unknown) => {
                capturedUpdatePayload = payload;
                return { eq: profileEq };
              },
            };
          }
          return origFrom(table);
        },
        rpc: base.client.rpc,
        storage: base.client.storage,
      } as unknown as SupabaseClient;
    };

    const adminClient = makeProfileMock({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
    });
    const adminApp = makeApp(adminClient);

    // 1. Successful own Admin profile update
    const okRes = await request(adminApp)
      .patch('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .send({ name: 'Updated Admin', phone: '9876543210', city: 'Bengaluru' })
      .expect(HTTP_STATUS.OK);

    expect(okRes.body.data.profile).toMatchObject({
      userId: ADMIN_ID,
      name: 'Updated Admin',
      phone: '9876543210',
      city: 'Bengaluru',
      role: 'admin',
      active: true,
    });
    expect(capturedEqId).toBe(ADMIN_ID);
    expect(capturedUpdatePayload).toEqual({
      name: 'Updated Admin',
      phone: '9876543210',
      city: 'Bengaluru',
    });

    // 2. Unauthenticated -> 401
    await request(adminApp)
      .patch('/api/v1/admin/profile')
      .send({ name: 'Anon Edit' })
      .expect(HTTP_STATUS.UNAUTHORIZED);

    // 3. Manufacturer & Customer -> 403
    const mfgClient = makeProfileMock({
      userId: MFG_A_ID,
      staffV2: { user_id: MFG_A_ID, role: 'manufacturer', active: true },
    });
    await request(makeApp(mfgClient))
      .patch('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .send({ name: 'Mfg Attempt' })
      .expect(HTTP_STATUS.FORBIDDEN);

    const custClient = makeProfileMock({ userId: CUST_ID, staffV2: null });
    await request(makeApp(custClient))
      .patch('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .send({ name: 'Cust Attempt' })
      .expect(HTTP_STATUS.FORBIDDEN);

    // 4. Protected-field & cross-account ID injection -> 422 VALIDATION_ERROR
    const adminApp2 = makeApp(adminClient);
    await request(adminApp2)
      .patch('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .send({ name: 'Hack', id: MFG_A_ID })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    await request(adminApp2)
      .patch('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .send({ name: 'Hack', role: 'superadmin' })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    await request(adminApp2)
      .patch('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .send({ name: 'Hack', active: false, email: 'other@example.com' })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    // 5. Database failure -> 503 masked
    const failClient = makeProfileMock({
      userId: ADMIN_ID,
      staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      dbError: { code: 'XX000', message: 'internal postgres profile failure details' },
    });
    const failRes = await request(makeApp(failClient))
      .patch('/api/v1/admin/profile')
      .set('Authorization', 'Bearer t')
      .send({ name: 'Trigger Error' })
      .expect(HTTP_STATUS.SERVICE_UNAVAILABLE);

    expect(JSON.stringify(failRes.body)).not.toContain('internal postgres profile failure details');
  });
});
