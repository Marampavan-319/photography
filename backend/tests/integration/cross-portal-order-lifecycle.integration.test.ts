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

const CUST_A = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const CUST_B = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const MFG_A = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const MFG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const ORDER_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const REQ_ID = '11111111-1111-4111-8111-111111111111';
const PHOTO_PATH = `${CUST_A}/album-cover.jpg`;
const FOREIGN_PHOTO_PATH = `${CUST_B}/private.jpg`;

interface InMemoryOrder {
  id: string;
  customer_id: string;
  request_id: string;
  manufacturer_id: string | null;
  created_at: string;
  customer_email: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_notes: string;
  stage: number;
  payment_status: string;
  subtotal: number;
  gst: number;
  items: Array<Record<string, unknown>>;
  stage_history: Record<string, string>;
}

const USERS: Record<string, { role: 'customer' | 'admin' | 'manufacturer'; active: boolean }> = {
  [CUST_A]: { role: 'customer', active: true },
  [CUST_B]: { role: 'customer', active: true },
  [ADMIN_ID]: { role: 'admin', active: true },
  [MFG_A]: { role: 'manufacturer', active: true },
  [MFG_B]: { role: 'manufacturer', active: true },
};

function makeUser(id: string): User {
  return {
    id,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-01T00:00:00.000Z',
    email: `${id.slice(0, 6)}@example.com`,
  };
}

function createStatefulSupabase(orders: InMemoryOrder[]) {
  let activeUserId = CUST_A;
  let tick = 0;
  const nextTs = () => new Date(Date.UTC(2026, 11, 24, 6, tick++, 0)).toISOString();

  const client = {
    auth: {
      getUser: vi.fn().mockImplementation(async (token?: string) => {
        const id = token && USERS[token] ? token : activeUserId;
        activeUserId = id;
        return { data: { user: makeUser(id) }, error: null };
      }),
    },
    storage: {
      from: vi.fn().mockReturnValue({
        createSignedUrls: vi.fn().mockImplementation(async (paths: string[]) => ({
          data: paths.map((p) => ({
            path: p,
            signedUrl: `https://signed.example/${p}`,
            error: null,
          })),
          error: null,
        })),
      }),
    },
    rpc: vi.fn().mockImplementation(async (fn: string, args: Record<string, unknown>) => {
      const caller = USERS[activeUserId];
      if (fn === 'photo_checkout_v2') {
        if (!caller || caller.role !== 'customer' || !caller.active) {
          return { data: null, error: { code: 'P0001', message: 'Active customer account required' } };
        }
        const existing = orders.find(
          (o) => o.customer_id === activeUserId && o.request_id === args.p_request,
        );
        if (existing) return { data: existing.id, error: null };
        const ts = nextTs();
        orders.push({
          id: ORDER_ID,
          customer_id: activeUserId,
          request_id: String(args.p_request),
          manufacturer_id: null,
          created_at: ts,
          customer_email: 'cust-a@example.com',
          customer_name: String(args.p_name),
          customer_phone: String(args.p_phone),
          delivery_address: String(args.p_address),
          delivery_notes: String(args.p_notes ?? ''),
          stage: 0,
          payment_status: 'Pending',
          subtotal: 1000,
          gst: 120,
          items: [
            {
              productId: 'mp-albums-01',
              sku: 'product-mp-albums-01-Photo%20Capacity=100%20Photos&Size=A3',
              name: 'Studio Album',
              qty: 1,
              price: 1000,
              photos: [PHOTO_PATH],
              googleDriveLink: null,
              monogram: 'AK',
            },
          ],
          stage_history: { '0': ts },
        });
        return { data: ORDER_ID, error: null };
      }

      if (fn === 'photo_order_assign_v2') {
        if (!caller || caller.role !== 'admin' || !caller.active) {
          return { data: null, error: { code: 'P0001', message: 'Admin access required' } };
        }
        const target = orders.find((o) => o.id === args.p_id);
        if (!target) return { data: null, error: { code: 'P0001', message: 'Order not found' } };
        target.manufacturer_id = (args.p_manufacturer_id as string | null) ?? null;
        return { data: null, error: null };
      }

      if (fn === 'photo_order_update_v2') {
        if (!caller || !caller.active || (caller.role !== 'admin' && caller.role !== 'manufacturer')) {
          return { data: null, error: { code: 'P0001', message: 'Staff access required' } };
        }
        const target = orders.find((o) => o.id === args.p_id);
        if (!target) {
          return { data: null, error: { code: 'P0001', message: 'Order changed or unavailable; refresh and retry' } };
        }
        if (args.p_payment !== null && args.p_payment !== undefined) {
          if (caller.role !== 'admin') {
            return { data: null, error: { code: 'P0001', message: 'Admin payment access required' } };
          }
          target.payment_status = String(args.p_payment);
          return { data: null, error: null };
        }
        if (caller.role === 'manufacturer' && target.manufacturer_id !== activeUserId) {
          return { data: null, error: { code: 'P0001', message: 'Order changed or unavailable; refresh and retry' } };
        }
        if (target.stage !== args.p_expected) {
          return { data: null, error: { code: 'P0001', message: 'Order changed or unavailable; refresh and retry' } };
        }
        const nextStage = Number(args.p_target);
        target.stage = nextStage;
        target.stage_history[String(nextStage)] = nextTs();
        return { data: null, error: null };
      }

      return { data: null, error: null };
    }),
    from: vi.fn((table: string) => {
      const filters: Record<string, unknown> = {};
      const chain: Record<string, unknown> = {};
      const visibleOrders = () => {
        const caller = USERS[activeUserId];
        return orders.filter((o) => {
          if (caller?.role === 'admin' && caller.active) return true;
          if (caller?.role === 'manufacturer' && caller.active) {
            return o.manufacturer_id === activeUserId;
          }
          return o.customer_id === activeUserId;
        });
      };
      const applyFilters = (rows: InMemoryOrder[]) =>
        rows.filter((r) => {
          if (typeof filters.id === 'string' && r.id !== filters.id) return false;
          if (typeof filters.customer_id === 'string' && r.customer_id !== filters.customer_id) {
            return false;
          }
          if (
            typeof filters.manufacturer_id === 'string' &&
            r.manufacturer_id !== filters.manufacturer_id
          ) {
            return false;
          }
          if (filters.__is_null_manufacturer === true && r.manufacturer_id !== null) {
            return false;
          }
          if (filters.__not_null_manufacturer === true && r.manufacturer_id === null) {
            return false;
          }
          return true;
        });

      chain.select = vi.fn().mockReturnValue(chain);
      chain.order = vi.fn().mockReturnValue(chain);
      chain.is = vi.fn((col: string, val: unknown) => {
        if (col === 'manufacturer_id' && val === null) filters.__is_null_manufacturer = true;
        return chain;
      });
      chain.not = vi.fn((col: string, _op: string, val: unknown) => {
        if (col === 'manufacturer_id' && val === null) filters.__not_null_manufacturer = true;
        return chain;
      });
      chain.eq = vi.fn((col: string, val: unknown) => {
        filters[col] = val;
        return chain;
      });
      chain.range = vi.fn().mockImplementation(async () => {
        if (table !== 'photo_v2_orders') return { data: [], count: 0, error: null };
        const rows = applyFilters(visibleOrders());
        return { data: rows, count: rows.length, error: null };
      });
      chain.maybeSingle = vi.fn().mockImplementation(async () => {
        const caller = USERS[activeUserId];
        if (table === 'photo_v2_staff') {
          if (caller && (caller.role === 'admin' || caller.role === 'manufacturer')) {
            return { data: { user_id: activeUserId, role: caller.role, active: caller.active }, error: null };
          }
          return { data: null, error: null };
        }
        if (table === 'photo_staff' || table === 'photo_ambassadors') {
          return { data: null, error: null };
        }
        if (table === 'photo_profiles') {
          return { data: { id: activeUserId, active: caller?.active ?? false }, error: null };
        }
        if (table === 'photo_v2_orders') {
          const rows = applyFilters(visibleOrders());
          return { data: rows[0] ?? null, error: null };
        }
        return { data: null, error: null };
      });
      return chain;
    }),
  } as unknown as SupabaseClient;

  return client;
}

describe('Cross-portal v2 order lifecycle (Customer → Admin → Manufacturer → Customer)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requestScopedClientRef.current = null;
  });

  it('enforces full lifecycle visibility, assignment isolation, payment control, and stage tracking', async () => {
    const orders: InMemoryOrder[] = [];
    const client = createStatefulSupabase(orders);
    requestScopedClientRef.current = client;
    const config = parseEnv({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      CORS_ORIGINS: 'http://localhost:3000',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_lifecycle_test',
    });
    const app = createApp({ config, supabaseClient: client });

    // 1. Customer A places v2 order
    const checkoutRes = await request(app)
      .post('/api/v1/orders/v2/checkout')
      .set('Authorization', `Bearer ${CUST_A}`)
      .send({
        requestId: REQ_ID,
        customerName: 'Alice Customer',
        customerPhone: '9999999999',
        deliveryAddress: '123 Studio Street',
        deliveryNotes: 'Call on arrival',
        lines: [
          {
            sku: 'product-mp-albums-01-Photo%20Capacity=100%20Photos&Size=A3',
            qty: 1,
            photos: [PHOTO_PATH],
            monogram: 'AK',
          },
        ],
      })
      .expect(HTTP_STATUS.CREATED);
    expect(checkoutRes.body.data.order.id).toBe(ORDER_ID);
    expect(checkoutRes.body.data.order.stage).toBe('Order Placed');

    // 2. Customer B cannot see Customer A's order
    const custBList = await request(app)
      .get('/api/v1/orders/v2')
      .set('Authorization', `Bearer ${CUST_B}`)
      .expect(HTTP_STATUS.OK);
    expect(custBList.body.data.items).toHaveLength(0);
    await request(app)
      .get(`/api/v1/orders/v2/${ORDER_ID}`)
      .set('Authorization', `Bearer ${CUST_B}`)
      .expect(HTTP_STATUS.NOT_FOUND);

    // 3. Admin sees the new unassigned order
    const adminList = await request(app)
      .get('/api/v1/admin/orders?assigned=unassigned')
      .set('Authorization', `Bearer ${ADMIN_ID}`)
      .expect(HTTP_STATUS.OK);
    expect(adminList.body.data.items).toHaveLength(1);
    expect(adminList.body.data.items[0].manufacturerId).toBeNull();

    // 4. Manufacturers cannot see unassigned order
    const mfgABefore = await request(app)
      .get('/api/v1/manufacturer/orders')
      .set('Authorization', `Bearer ${MFG_A}`)
      .expect(HTTP_STATUS.OK);
    expect(mfgABefore.body.data.items).toHaveLength(0);

    // 5. Admin assigns order to Manufacturer A
    const assignRes = await request(app)
      .patch(`/api/v1/admin/orders/${ORDER_ID}/assign`)
      .set('Authorization', `Bearer ${ADMIN_ID}`)
      .send({ manufacturerId: MFG_A })
      .expect(HTTP_STATUS.OK);
    expect(assignRes.body.data.order.manufacturerId).toBe(MFG_A);

    // 6. Manufacturer B still cannot read or update Manufacturer A's order
    await request(app)
      .get(`/api/v1/manufacturer/orders/${ORDER_ID}`)
      .set('Authorization', `Bearer ${MFG_B}`)
      .expect(HTTP_STATUS.NOT_FOUND);
    await request(app)
      .patch(`/api/v1/manufacturer/orders/${ORDER_ID}/stage`)
      .set('Authorization', `Bearer ${MFG_B}`)
      .send({ expectedStage: 0, targetStage: 1 })
      .expect(HTTP_STATUS.NOT_FOUND);

    // 7. Manufacturer A advances stages 0 -> 1 -> 2 -> 3 and cannot alter paymentStatus
    await request(app)
      .patch(`/api/v1/manufacturer/orders/${ORDER_ID}/stage`)
      .set('Authorization', `Bearer ${MFG_A}`)
      .send({ expectedStage: 0, targetStage: 1, paymentStatus: 'Confirmed' })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    await request(app)
      .patch(`/api/v1/manufacturer/orders/${ORDER_ID}/stage`)
      .set('Authorization', `Bearer ${MFG_A}`)
      .send({ expectedStage: 0, targetStage: 1 })
      .expect(HTTP_STATUS.OK);
    await request(app)
      .patch(`/api/v1/manufacturer/orders/${ORDER_ID}/stage`)
      .set('Authorization', `Bearer ${MFG_A}`)
      .send({ expectedStage: 1, targetStage: 2 })
      .expect(HTTP_STATUS.OK);
    await request(app)
      .patch(`/api/v1/manufacturer/orders/${ORDER_ID}/stage`)
      .set('Authorization', `Bearer ${MFG_A}`)
      .send({ expectedStage: 2, targetStage: 3 })
      .expect(HTTP_STATUS.OK);

    // Manufacturer A photo isolation
    await request(app)
      .post(`/api/v1/manufacturer/orders/${ORDER_ID}/photos/signed-urls`)
      .set('Authorization', `Bearer ${MFG_A}`)
      .send({ paths: [FOREIGN_PHOTO_PATH] })
      .expect(HTTP_STATUS.FORBIDDEN);
    const signRes = await request(app)
      .post(`/api/v1/manufacturer/orders/${ORDER_ID}/photos/signed-urls`)
      .set('Authorization', `Bearer ${MFG_A}`)
      .send({ paths: [PHOTO_PATH] })
      .expect(HTTP_STATUS.OK);
    expect(signRes.body.data.items[0].signedUrl).toBe(`https://signed.example/${PHOTO_PATH}`);

    // 8. Admin confirms payment
    const payRes = await request(app)
      .patch(`/api/v1/admin/orders/${ORDER_ID}`)
      .set('Authorization', `Bearer ${ADMIN_ID}`)
      .send({ paymentStatus: 'Confirmed' })
      .expect(HTTP_STATUS.OK);
    expect(payRes.body.data.order.paymentStatus).toBe('Confirmed');

    // 9. Customer A sees updated stage, payment status, and chronological history
    const detailRes = await request(app)
      .get(`/api/v1/orders/v2/${ORDER_ID}`)
      .set('Authorization', `Bearer ${CUST_A}`)
      .expect(HTTP_STATUS.OK);
    expect(detailRes.body.data.order.stageIndex).toBe(3);
    expect(detailRes.body.data.order.stage).toBe('Production');
    expect(detailRes.body.data.order.paymentStatus).toBe('Confirmed');

    const histRes = await request(app)
      .get(`/api/v1/orders/v2/${ORDER_ID}/history`)
      .set('Authorization', `Bearer ${CUST_A}`)
      .expect(HTTP_STATUS.OK);
    expect(histRes.body.data.history.map((e: { stage: string }) => e.stage)).toEqual([
      'Order Placed',
      'Order Confirmed',
      'Manufacturer Processing',
      'Production',
    ]);
  });
});
