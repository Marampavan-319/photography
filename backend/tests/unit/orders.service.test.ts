import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchCustomerOrderDetail,
  fetchCustomerOrderHistory,
  fetchCustomerOrders,
  placeCustomerOrder,
} from '../../src/services/orders.service';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';

const CUSTOMER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_CUSTOMER_ID = '99999999-9999-4999-8999-999999999999';
const ORDER_ID = '22222222-2222-4222-8222-222222222222';

describe('Orders service', () => {
  describe('fetchCustomerOrders', () => {
    it('filters by customer_id, orders newest-first, calculates total as subtotal + gst, maps numeric smallint stages, and includes item summaries', async () => {
      const orderRow = {
        id: ORDER_ID,
        customer_id: CUSTOMER_ID,
        request_id: 'req-abc-123',
        created_at: '2026-12-16T08:00:00.000Z',
        stage: 0,
        subtotal: 4899,
        gst: 588,
        payment_method: 'UPI / QR (GPay, PhonePe, BHIM)',
        total: 999999, // Should be ignored; total must be subtotal + gst
      };
      const staffVisibleForeignRow = {
        ...orderRow,
        id: '33333333-3333-4333-8333-333333333333',
        customer_id: OTHER_CUSTOMER_ID,
      };
      const orderItemRow = {
        id: '55555555-5555-4555-8555-555555555555',
        order_id: ORDER_ID,
        product_id: 'mp-wa-01',
        snapshot: {
          name: 'Royal Ivory Silk Wedding Album',
          category: 'Wedding Albums',
          img: '/images/cat_wedding_albums.jpg',
        },
        qty: 2,
        price: 4899,
        options: { Size: '10 x 10 in' },
        photo_path: 'orders/user-1/photo-1.jpg',
      };

      const range = vi.fn().mockResolvedValue({
        data: [orderRow, staffVisibleForeignRow],
        error: null,
        count: 12,
      });
      const order = vi.fn().mockReturnValue({ range });
      const eqCustomer = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq: eqCustomer });

      const itemsOrder = vi.fn().mockResolvedValue({ data: [orderItemRow], error: null });
      const itemsIn = vi.fn().mockReturnValue({ order: itemsOrder });
      const itemsSelect = vi.fn().mockReturnValue({ in: itemsIn });

      const from = vi.fn((table: string) => {
        if (table === 'photo_orders') return { select };
        if (table === 'photo_order_items') return { select: itemsSelect };
        throw new Error(`Unexpected table: ${table}`);
      });
      const client = { from } as unknown as SupabaseClient;

      const result = await fetchCustomerOrders(client, CUSTOMER_ID, { page: 2, limit: 5 });

      expect(from).toHaveBeenCalledWith('photo_orders');
      expect(select).toHaveBeenCalledWith(
        'id, customer_id, request_id, created_at, stage, subtotal, gst, payment_method',
        { count: 'exact' },
      );
      expect(eqCustomer).toHaveBeenCalledWith('customer_id', CUSTOMER_ID);
      expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(range).toHaveBeenCalledWith(5, 9);
      expect(itemsIn).toHaveBeenCalledWith('order_id', [ORDER_ID]);
      expect(result).toEqual({
        items: [
          {
            id: ORDER_ID,
            requestId: 'req-abc-123',
            stage: 'Order Placed',
            subtotal: 4899,
            gst: 588,
            total: 5487,
            paymentMethod: 'UPI / QR (GPay, PhonePe, BHIM)',
            createdAt: '2026-12-16T08:00:00.000Z',
            items: [
              {
                id: orderItemRow.id,
                orderId: ORDER_ID,
                productId: 'mp-wa-01',
                name: 'Royal Ivory Silk Wedding Album',
                category: 'Wedding Albums',
                img: '/images/cat_wedding_albums.jpg',
                qty: 2,
                price: 4899,
                options: { Size: '10 x 10 in' },
                photoPath: 'orders/user-1/photo-1.jpg',
              },
            ],
          },
        ],
        total: 12,
        page: 2,
        limit: 5,
        totalPages: 3,
      });
      expect(result.items[0]).not.toHaveProperty('orderNumber');
      expect(result.items[0]).not.toHaveProperty('paymentStatus');
      expect(result.items[0]).not.toHaveProperty('stageIndex');
      expect(result.items[0]).not.toHaveProperty('updatedAt');
    });

    it('masks internal database errors safely', async () => {
      const range = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '42501', message: 'permission denied for table photo_orders' },
        count: null,
      });
      const order = vi.fn().mockReturnValue({ range });
      const eqCustomer = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq: eqCustomer });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      let caught: unknown;
      try {
        await fetchCustomerOrders(client, CUSTOMER_ID, { page: 1, limit: 20 });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ForbiddenError);
      expect((caught as Error).message).not.toContain('photo_orders');
    });
  });

  describe('fetchCustomerOrderDetail', () => {
    it('returns order detail filtered by customer_id with confirmed item columns and computed total', async () => {
      const orderRow = {
        id: ORDER_ID,
        customer_id: CUSTOMER_ID,
        request_id: 'req-detail-1',
        created_at: '2026-12-16T08:00:00.000Z',
        customer_name: 'Meera Nair',
        customer_email: 'meera@example.com',
        customer_phone: '+91 98450 00000',
        delivery_address: 'Home — 100 Feet Road, Bengaluru 560038',
        delivery_notes: 'Call on arrival',
        stage: 'Order Confirmed',
        subtotal: 9798,
        gst: 1176,
        payment_method: 'Credit or Debit Card',
      };
      const itemRow = {
        id: '44444444-4444-4444-8444-444444444444',
        order_id: ORDER_ID,
        product_id: 'mp-wa-01',
        snapshot: {
          id: 'mp-wa-01',
          name: 'Royal Ivory Silk Wedding Album',
          category: 'Wedding Albums',
        },
        qty: 2,
        price: 4899,
        options: { Size: '10 x 10 in', Cover: 'Ivory Mulberry Silk' },
        photo_path: 'orders/user-1/photo-1.jpg',
      };

      const orderMaybeSingle = vi.fn().mockResolvedValue({ data: orderRow, error: null });
      const orderEqCustomer = vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle });
      const orderEqId = vi.fn().mockReturnValue({ eq: orderEqCustomer });
      const orderSelect = vi.fn().mockReturnValue({ eq: orderEqId });

      const itemsOrder = vi.fn().mockResolvedValue({ data: [itemRow], error: null });
      const itemsEq = vi.fn().mockReturnValue({ order: itemsOrder });
      const itemsSelect = vi.fn().mockReturnValue({ eq: itemsEq });

      const from = vi.fn((table: string) => {
        if (table === 'photo_orders') return { select: orderSelect };
        if (table === 'photo_order_items') return { select: itemsSelect };
        throw new Error(`Unexpected table: ${table}`);
      });
      const client = { from } as unknown as SupabaseClient;

      const result = await fetchCustomerOrderDetail(client, CUSTOMER_ID, ORDER_ID);

      expect(orderEqId).toHaveBeenCalledWith('id', ORDER_ID);
      expect(orderEqCustomer).toHaveBeenCalledWith('customer_id', CUSTOMER_ID);
      expect(itemsSelect).toHaveBeenCalledWith(
        'id, order_id, product_id, snapshot, qty, price, options, photo_path',
      );
      expect(result.order).toEqual({
        id: ORDER_ID,
        requestId: 'req-detail-1',
        stage: 'Order Confirmed',
        subtotal: 9798,
        gst: 1176,
        total: 10974,
        paymentMethod: 'Credit or Debit Card',
        createdAt: '2026-12-16T08:00:00.000Z',
        customerName: 'Meera Nair',
        customerEmail: 'meera@example.com',
        customerPhone: '+91 98450 00000',
        deliveryAddress: 'Home — 100 Feet Road, Bengaluru 560038',
        deliveryNotes: 'Call on arrival',
        items: [
          {
            id: itemRow.id,
            orderId: ORDER_ID,
            productId: 'mp-wa-01',
            snapshot: itemRow.snapshot,
            qty: 2,
            price: 4899,
            options: { Size: '10 x 10 in', Cover: 'Ivory Mulberry Silk' },
            photoPath: 'orders/user-1/photo-1.jpg',
          },
        ],
      });
    });

    it('throws NotFoundError when order is missing or belongs to another customer (even if visible to staff RLS)', async () => {
      const maybeSingle = vi
        .fn()
        .mockResolvedValueOnce({ data: null, error: null })
        .mockResolvedValueOnce({
          data: { id: ORDER_ID, customer_id: OTHER_CUSTOMER_ID },
          error: null,
        });
      const eqCustomer = vi.fn().mockReturnValue({ maybeSingle });
      const eqId = vi.fn().mockReturnValue({ eq: eqCustomer });
      const select = vi.fn().mockReturnValue({ eq: eqId });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      await expect(
        fetchCustomerOrderDetail(client, CUSTOMER_ID, ORDER_ID),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        fetchCustomerOrderDetail(client, CUSTOMER_ID, ORDER_ID),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('fetchCustomerOrderHistory', () => {
    it('queries changed_at ascending and returns stage history in chronological order', async () => {
      const orderMaybeSingle = vi.fn().mockResolvedValue({
        data: { id: ORDER_ID, customer_id: CUSTOMER_ID },
        error: null,
      });
      const orderEqCustomer = vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle });
      const orderEqId = vi.fn().mockReturnValue({ eq: orderEqCustomer });
      const orderSelect = vi.fn().mockReturnValue({ eq: orderEqId });

      const historyRows = [
        {
          id: 'hist-3',
          order_id: ORDER_ID,
          stage: 7,
          changed_at: '2026-12-16T11:00:00.000Z',
        },
        {
          id: 'hist-2',
          order_id: ORDER_ID,
          stage: '3',
          changed_at: '2026-12-16T10:00:00.000Z',
        },
        {
          id: 'hist-1',
          order_id: ORDER_ID,
          stage: 0,
          changed_at: '2026-12-16T08:00:00.000Z',
        },
      ];
      const historyOrder = vi.fn().mockResolvedValue({ data: historyRows, error: null });
      const historyEq = vi.fn().mockReturnValue({ order: historyOrder });
      const historySelect = vi.fn().mockReturnValue({ eq: historyEq });

      const from = vi.fn((table: string) => {
        if (table === 'photo_orders') return { select: orderSelect };
        if (table === 'photo_order_history') return { select: historySelect };
        throw new Error(`Unexpected table: ${table}`);
      });
      const client = { from } as unknown as SupabaseClient;

      const result = await fetchCustomerOrderHistory(client, CUSTOMER_ID, ORDER_ID);

      expect(orderEqCustomer).toHaveBeenCalledWith('customer_id', CUSTOMER_ID);
      expect(historySelect).toHaveBeenCalledWith('id, order_id, stage, changed_at');
      expect(historyOrder).toHaveBeenCalledWith('changed_at', { ascending: true });
      expect(result).toEqual({
        orderId: ORDER_ID,
        history: [
          {
            id: 'hist-1',
            orderId: ORDER_ID,
            stage: 'Order Placed',
            changedAt: '2026-12-16T08:00:00.000Z',
          },
          {
            id: 'hist-2',
            orderId: ORDER_ID,
            stage: 'Production',
            changedAt: '2026-12-16T10:00:00.000Z',
          },
          {
            id: 'hist-3',
            orderId: ORDER_ID,
            stage: 'Delivered',
            changedAt: '2026-12-16T11:00:00.000Z',
          },
        ],
      });
    });

    it('blocks staff from viewing another customer order history and handles errors safely', async () => {
      const maybeSingle = vi
        .fn()
        .mockResolvedValueOnce({ data: { id: ORDER_ID, customer_id: OTHER_CUSTOMER_ID }, error: null })
        .mockResolvedValueOnce({ data: null, error: null })
        .mockRejectedValueOnce(new Error('network timeout'));
      const eqCustomer = vi.fn().mockReturnValue({ maybeSingle });
      const eqId = vi.fn().mockReturnValue({ eq: eqCustomer });
      const select = vi.fn().mockReturnValue({ eq: eqId });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      await expect(
        fetchCustomerOrderHistory(client, CUSTOMER_ID, ORDER_ID),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        fetchCustomerOrderHistory(client, CUSTOMER_ID, ORDER_ID),
      ).rejects.toBeInstanceOf(NotFoundError);

      await expect(
        fetchCustomerOrderHistory(client, CUSTOMER_ID, ORDER_ID),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });
  });

  describe('placeCustomerOrder', () => {
    it('executes photo_checkout RPC with customer-owned photoPath and returns created order', async () => {
      const rpc = vi.fn().mockResolvedValue({ data: ORDER_ID, error: null });
      const maybeSingle = vi.fn().mockResolvedValue({
        data: {
          id: ORDER_ID,
          customer_id: CUSTOMER_ID,
          request_id: '33333333-3333-4333-8333-333333333333',
          created_at: '2026-12-22T08:00:00.000Z',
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
            id: 'item-1',
            order_id: ORDER_ID,
            product_id: 'mp-pf-01',
            snapshot: { name: 'Heritage Brass Frame' },
            qty: 1,
            price: 1499,
            options: { Size: '8x10' },
            photo_path: `${CUSTOMER_ID}/photo-1.jpg`,
          },
        ],
        error: null,
      });
      const from = vi.fn((table: string) => {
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
      });

      const client = { rpc, from } as unknown as SupabaseClient;
      const result = await placeCustomerOrder(client, CUSTOMER_ID, {
        requestId: '33333333-3333-4333-8333-333333333333',
        customerName: 'Asha Menon',
        customerPhone: '+91 98450 11111',
        deliveryAddress: '12 MG Road, Bengaluru',
        deliveryNotes: '',
        referralCode: 'MP-ABC123',
        items: [
          {
            productId: 'mp-pf-01',
            qty: 1,
            photoPath: `${CUSTOMER_ID}/photo-1.jpg`,
            options: { Size: '8x10' },
          },
        ],
      });

      expect(rpc).toHaveBeenCalledWith('photo_checkout', {
        p_request: '33333333-3333-4333-8333-333333333333',
        p_name: 'Asha Menon',
        p_phone: '+91 98450 11111',
        p_address: '12 MG Road, Bengaluru',
        p_notes: '',
        p_items: [
          {
            product_id: 'mp-pf-01',
            qty: 1,
            photo_path: `${CUSTOMER_ID}/photo-1.jpg`,
            options: { Size: '8x10' },
          },
        ],
        p_ref: 'MP-ABC123',
      });
      expect(result.order.total).toBe(1679);
      expect(result.order.stage).toBe('Order Placed');
    });

    it('rejects foreign photoPath and maps insufficient stock RPC error to ConflictError', async () => {
      const rpc = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'One of your items has insufficient stock' },
      });
      const client = { rpc } as unknown as SupabaseClient;

      await expect(
        placeCustomerOrder(client, CUSTOMER_ID, {
          requestId: '33333333-3333-4333-8333-333333333333',
          customerName: 'Asha Menon',
          customerPhone: '+91 98450 11111',
          deliveryAddress: '12 MG Road, Bengaluru',
          deliveryNotes: '',
          items: [
            {
              productId: 'mp-pf-01',
              qty: 1,
              photoPath: `${OTHER_CUSTOMER_ID}/photo-1.jpg`,
              options: {},
            },
          ],
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        placeCustomerOrder(client, CUSTOMER_ID, {
          requestId: '33333333-3333-4333-8333-333333333333',
          customerName: 'Asha Menon',
          customerPhone: '+91 98450 11111',
          deliveryAddress: '12 MG Road, Bengaluru',
          deliveryNotes: '',
          items: [
            {
              productId: 'mp-pf-01',
              qty: 1,
              photoPath: `${CUSTOMER_ID}/photo-1.jpg`,
              options: {},
            },
          ],
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });
});
