import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import {
  sanitizeCustomerOrder,
  type ChatbotOrderAdapter,
} from '../../src/services/chatbot/order.adapter';
import {
  ChatbotOrderService,
  extractOrderReference,
} from '../../src/services/chatbot/order.service';
import { DEFAULT_GROQ_MODEL } from '../../src/types/chatbot.types';

const CUST_1 = '11111111-1111-4111-8111-111111111111';
const CUST_2 = '22222222-2222-4222-8222-222222222222';
const ORDER_1_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORDER_2_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER_ORDER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const SAMPLE_ORDERS = [
  {
    id: ORDER_1_ID,
    orderNumber: 'MP-AAAAAAAA',
    customerId: CUST_1,
    createdAt: '2026-12-20T10:00:00.000Z',
    status: 'Production',
    items: [{ name: 'Royal Silk Wedding Album', qty: 1 }],
    stageHistory: [
      { stage: 'Order Placed', changedAt: '2026-12-20T10:00:00.000Z' },
      { stage: 'Production', changedAt: '2026-12-22T09:00:00.000Z' },
    ],
    manufacturerId: 'mfg-secret-id',
    deliveryAddress: '42 Secret Street, Bengaluru 560001',
    deliveryNotes: 'Internal note: ring bell',
    customerEmail: 'private@example.com',
    customerPhone: '9876543210',
    photos: ['photo-order-images/secret.jpg'],
  },
  {
    id: ORDER_2_ID,
    orderNumber: 'MP-BBBBBBBB',
    customerId: CUST_1,
    createdAt: '2026-12-10T10:00:00.000Z',
    status: 'Dispatch',
    items: [{ name: 'Classic Walnut Frame', qty: 2 }],
    stageHistory: [{ stage: 'Dispatch', changedAt: '2026-12-15T12:00:00.000Z' }],
    trackingInfo: 'BLUEDART-123456',
    estimatedDispatch: '4-5 business days',
  },
  {
    id: OTHER_ORDER_ID,
    orderNumber: 'MP-CCCCCCCC',
    customerId: CUST_2,
    createdAt: '2026-12-21T10:00:00.000Z',
    status: 'Delivered',
    items: [{ name: 'Other Customer Album', qty: 1 }],
    stageHistory: [],
  },
];

function makeAdapter(overrides: Partial<ChatbotOrderAdapter> = {}): ChatbotOrderAdapter {
  return {
    listCustomerOrders: vi.fn(async (customerId) =>
      SAMPLE_ORDERS.filter((o) => o.customerId === customerId),
    ),
    getCustomerOrderByRef: vi.fn(async (customerId, ref) => {
      const upper = ref.toUpperCase();
      return (
        SAMPLE_ORDERS.find(
          (o) =>
            o.customerId === customerId &&
            (o.orderNumber.toUpperCase() === upper || o.id.toUpperCase() === upper),
        ) ?? null
      );
    }),
    ...overrides,
  };
}

const custAuth = { isAuthenticated: true, portalRole: 'customer' as const, customerId: CUST_1 };

describe('ChatbotOrderAdapter sanitization & ownership', () => {
  it('strips sensitive fields and enforces strict owner verification', () => {
    expect(sanitizeCustomerOrder(SAMPLE_ORDERS[2], CUST_1)).toBeNull();
    const clean = sanitizeCustomerOrder(SAMPLE_ORDERS[0], CUST_1);
    expect(clean).not.toBeNull();
    expect(clean?.orderNumber).toBe('MP-AAAAAAAA');
    expect(JSON.stringify(clean)).not.toContain('mfg-secret-id');
    expect(JSON.stringify(clean)).not.toContain('42 Secret Street');
    expect(JSON.stringify(clean)).not.toContain('private@example.com');
    expect(JSON.stringify(clean)).not.toContain('9876543210');
    expect(JSON.stringify(clean)).not.toContain('photo-order-images');
  });

  it('extracts order numbers and UUIDs', () => {
    expect(extractOrderReference('Track my order MP-aaaaaaaa please')).toBe('MP-AAAAAAAA');
    expect(extractOrderReference(`status of ${ORDER_1_ID}`)).toBe(ORDER_1_ID);
    expect(extractOrderReference('where is my order')).toBeNull();
  });
});

describe('ChatbotOrderService', () => {
  it('returns latest order details for authenticated customer', async () => {
    const service = new ChatbotOrderService(makeAdapter());
    const result = await service.handleOrderIntent(
      'order_tracking',
      'What is my latest order status?',
      custAuth,
    );
    expect(result.orders).toHaveLength(1);
    expect(result.orders[0]?.orderNumber).toBe('MP-AAAAAAAA');
    expect(result.reply).toContain('Production');
    expect(result.reply).toContain('Tracking information is not yet available.');
    expect(result.reply).toContain('Delivery estimate is not currently available.');
  });

  it('returns order history list for authenticated customer', async () => {
    const service = new ChatbotOrderService(makeAdapter());
    const result = await service.handleOrderIntent(
      'order_history',
      'Show my previous orders',
      custAuth,
    );
    expect(result.orders).toHaveLength(2);
    expect(result.reply).toContain('MP-AAAAAAAA');
    expect(result.reply).toContain('MP-BBBBBBBB');
    expect(result.reply).not.toContain('MP-CCCCCCCC');
  });

  it('looks up specific order by order number and includes tracking/estimate when present', async () => {
    const service = new ChatbotOrderService(makeAdapter());
    const result = await service.handleOrderIntent(
      'order_tracking',
      'Track my order MP-BBBBBBBB',
      custAuth,
    );
    expect(result.orders).toHaveLength(1);
    expect(result.reply).toContain('BLUEDART-123456');
    expect(result.reply).toContain('4-5 business days');
  });

  it('asks for clarification when multiple orders exist without a specific reference', async () => {
    const service = new ChatbotOrderService(makeAdapter());
    const result = await service.handleOrderIntent(
      'order_tracking',
      'Where is my order?',
      custAuth,
    );
    expect(result.ambiguous).toBe(true);
    expect(result.reply.toLowerCase()).toContain('which order');
  });

  it('returns identical safe response for nonexistent and cross-customer order references', async () => {
    const service = new ChatbotOrderService(makeAdapter());
    const missing = await service.handleOrderIntent(
      'order_tracking',
      'Track MP-99999999',
      custAuth,
    );
    const otherCustomer = await service.handleOrderIntent(
      'order_tracking',
      'Track MP-CCCCCCCC',
      custAuth,
    );
    expect(missing.reply).toBe(otherCustomer.reply);
    expect(otherCustomer.orders).toEqual([]);
  });

  it('blocks guest, manufacturer, and ambassador roles from private order access', async () => {
    const service = new ChatbotOrderService(makeAdapter());

    const guest = await service.handleOrderIntent('order_tracking', 'Where is my order?', {
      isAuthenticated: false,
      portalRole: null,
      customerId: null,
    });
    expect(guest.requiresAuth).toBe(true);
    expect(guest.orders).toEqual([]);

    const mfg = await service.handleOrderIntent('order_tracking', 'Track MP-AAAAAAAA', {
      isAuthenticated: true,
      portalRole: 'manufacturer',
      customerId: CUST_1,
    });
    expect(mfg.orders).toEqual([]);

    const amb = await service.handleOrderIntent('order_history', 'Show my orders', {
      isAuthenticated: true,
      portalRole: 'ambassador',
      customerId: CUST_1,
    });
    expect(amb.orders).toEqual([]);
  });

  it('enforces read-only mode and refuses order cancellation/modification/refund', async () => {
    const service = new ChatbotOrderService(makeAdapter());
    const result = await service.handleOrderIntent(
      'order_tracking',
      'Please cancel my order MP-AAAAAAAA',
      custAuth,
    );
    expect(result.readOnlyBlocked).toBe(true);
    expect(result.reply.toLowerCase()).toContain('read-only');
  });

  it('falls back honestly when database is unavailable or returns invalid data', async () => {
    const missingDb = new ChatbotOrderService(undefined);
    const r1 = await missingDb.handleOrderIntent('order_tracking', 'Where is my order?', custAuth);
    expect(r1.fallbackUsed).toBe(true);
    expect(r1.orders).toEqual([]);

    const throwing = new ChatbotOrderService(
      makeAdapter({
        listCustomerOrders: vi.fn(async () => {
          throw new Error('DB unavailable');
        }),
      }),
    );
    const r2 = await throwing.handleOrderIntent('order_history', 'Show my orders', custAuth);
    expect(r2.fallbackUsed).toBe(true);

    const malformed = new ChatbotOrderService(
      makeAdapter({
        listCustomerOrders: vi.fn(async () => [{ invalid: true }, null]),
      }),
    );
    const r3 = await malformed.handleOrderIntent('order_history', 'Show my orders', custAuth);
    expect(r3.orders).toEqual([]);
  });
});

describe('ChatbotService integration with ChatbotOrderService', () => {
  it('never calls Groq for private order tracking or customer-specific delivery questions', async () => {
    const generateReply = vi.fn();
    const chatbot = new ChatbotService({
      config: parseChatbotConfig({ CHATBOT_ENABLED: 'true', GROQ_MODEL: DEFAULT_GROQ_MODEL }),
      orderService: new ChatbotOrderService(makeAdapter()),
      llmProvider: {
        name: 'groq',
        model: DEFAULT_GROQ_MODEL,
        isAvailable: () => true,
        generateReply,
      },
    });

    const tracking = await chatbot.handleMessage('Track my order MP-AAAAAAAA', {
      owner: { customerId: CUST_1, guestTokenHash: null },
      isAuthenticated: true,
      portalRole: 'customer',
    });
    expect(tracking.source).toBe('database');
    expect(tracking.reply).toContain('Production');

    const delivery = await chatbot.handleMessage('When will my order arrive?', {
      owner: { customerId: CUST_1, guestTokenHash: null },
      isAuthenticated: true,
      portalRole: 'customer',
    });
    expect(delivery.requiresAuth).toBe(true);
    expect(generateReply).not.toHaveBeenCalled();
  });
});
