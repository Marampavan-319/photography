import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import { ChatbotCatalogueService } from '../../src/services/chatbot/catalogue.service';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import { ChatbotOrderService } from '../../src/services/chatbot/order.service';
import { DEFAULT_GROQ_MODEL } from '../../src/types/chatbot.types';

const CUST_1 = '11111111-1111-4111-8111-111111111111';
const CUST_2 = '22222222-2222-4222-8222-222222222222';
const ORDER_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

// Isolated TEST FIXTURES only — never persisted to any database.
const TEST_PRODUCTS = [
  {
    id: 'mp-albums-test',
    name: 'Test Studio Album',
    category: 'Albums',
    description: 'Archival album for wedding memories',
    published: true,
    isCombo: false,
    pagePath: '/products/mp-albums-test',
    tags: ['wedding'],
    customizationOptions: ['Gold-foil monogram'],
    supportedPhotoCounts: [80, 100, 150, 200],
    maxPhotoCapacity: 200,
    variants: [
      { sku: 'alb-80', label: 'A4 · 80 Photos', size: 'A4', price: 499, currency: 'INR', inStock: true, stockCount: 3, active: true, photoCapacity: 80 },
      { sku: 'alb-150', label: 'A3 · 150 Photos', size: 'A3', price: 1499, currency: 'INR', inStock: true, stockCount: 2, active: true, photoCapacity: 150 },
    ],
  },
  {
    id: 'mp-frames-test',
    name: 'Test Walnut Frame',
    category: 'Frames',
    description: 'Handcrafted frame for gifts',
    published: true,
    isCombo: false,
    pagePath: '/products/mp-frames-test',
    tags: ['gift', 'family'],
    variants: [
      { sku: 'frm-8x12', label: '8 × 12', size: '8×12', price: 240, currency: 'INR', inStock: true, stockCount: 4, active: true },
    ],
  },
  {
    id: 'mp-combo-friends',
    name: 'Test Friends Combo',
    category: 'Combo Collection',
    description: 'Gift bundle for friends',
    published: true,
    isCombo: true,
    pagePath: '/combos/mp-combo-friends',
    tags: ['friendship', 'gift'],
    comboContents: [
      { name: 'Mini Frame', qty: 1, inStock: true },
      { name: 'Polaroids', qty: 5, inStock: true },
    ],
    variants: [
      { sku: 'cmb-fr', label: 'Combo 1', size: 'Standard', price: 450, currency: 'INR', inStock: true, stockCount: 3, active: true },
    ],
  },
];

const TEST_ORDERS = [
  {
    id: ORDER_1,
    orderNumber: 'MP-AAAAAAAA',
    customerId: CUST_1,
    createdAt: '2026-12-20T10:00:00.000Z',
    status: 'Production',
    items: [{ name: 'Test Studio Album', qty: 1 }],
    stageHistory: [{ stage: 'Order Placed', changedAt: '2026-12-20T10:00:00.000Z' }],
  },
];

function makeMainChatbot() {
  const generateReply = vi.fn();
  const service = new ChatbotService({
    config: parseChatbotConfig({ CHATBOT_ENABLED: 'true', GROQ_MODEL: DEFAULT_GROQ_MODEL }),
    catalogueService: new ChatbotCatalogueService({
      listPublishedProducts: vi.fn(async (input) =>
        TEST_PRODUCTS.filter((p) => !input.category || p.category === input.category),
      ),
      getPublishedProductById: vi.fn(async (id) => TEST_PRODUCTS.find((p) => p.id === id) ?? null),
    }),
    orderService: new ChatbotOrderService({
      listCustomerOrders: vi.fn(async (cid) => TEST_ORDERS.filter((o) => o.customerId === cid)),
      getCustomerOrderByRef: vi.fn(
        async (cid, ref) =>
          TEST_ORDERS.find(
            (o) =>
              o.customerId === cid &&
              (o.orderNumber.toUpperCase() === ref.toUpperCase() || o.id === ref),
          ) ?? null,
      ),
    }),
    llmProvider: {
      name: 'groq',
      model: DEFAULT_GROQ_MODEL,
      isAvailable: () => true,
      generateReply,
    },
  });
  return { service, generateReply };
}

describe('Main ChatbotService end-to-end integration flow (mocked adapters)', () => {
  it('routes budget, combo, photo capacity, comparison and multi-product requests with structured cards', async () => {
    const { service, generateReply } = makeMainChatbot();
    const guestCtx = { owner: { customerId: null, guestTokenHash: 'guest-hash' }, isAuthenticated: false };

    const budget = await service.handleMessage('Show albums below 500', guestCtx);
    expect(budget.source).toBe('database');
    expect(Array.isArray(budget.productCards)).toBe(true);
    expect((budget.productCards as Array<{ productId: string }>).map((c) => c.productId)).toContain(
      'mp-albums-test',
    );

    const combos = await service.handleMessage('What combos are available?', guestCtx);
    expect(combos.source).toBe('database');
    expect(combos.reply).toContain('Test Friends Combo');

    // Follow-up context narrows previous combo search to budget <= 500
    const followUp = await service.handleMessage('Show only those below 500 rupees', {
      ...guestCtx,
      previousRequirements: combos.followUpRequirements,
    });
    expect(followUp.source).toBe('database');
    expect(followUp.reply).toContain('Test Friends Combo');

    const capacity = await service.handleMessage('I need an album for 150 photos', guestCtx);
    expect(capacity.source).toBe('database');
    expect(capacity.reply).toContain('A3 · 150 Photos');

    const compare = await service.handleMessage(
      'Compare mp-albums-test and mp-frames-test',
      guestCtx,
    );
    expect(compare.reply).toContain('Product comparison');
    expect((compare.productCards ?? []).length).toBe(2);

    const bundle = await service.handleMessage('Can I buy two products within 800 rupees?', guestCtx);
    expect(bundle.reply).toContain('Option 1:');
    expect(bundle.reply).toContain('estimated catalogue total');

    expect(generateReply).not.toHaveBeenCalled();
  });

  it('enforces auth/isolation for private orders and never sends order data to Groq', async () => {
    const { service, generateReply } = makeMainChatbot();

    const guestOrder = await service.handleMessage('Where is my album order?', {
      owner: { customerId: null, guestTokenHash: 'guest-hash' },
      isAuthenticated: false,
    });
    expect(guestOrder.requiresAuth).toBe(true);
    expect(guestOrder.orderSummaries).toEqual([]);

    const ownOrder = await service.handleMessage('Track my order MP-AAAAAAAA', {
      owner: { customerId: CUST_1, guestTokenHash: null },
      isAuthenticated: true,
      portalRole: 'customer',
    });
    expect(ownOrder.source).toBe('database');
    expect((ownOrder.orderSummaries ?? []).length).toBe(1);
    expect(ownOrder.reply).toContain('Production');
    expect(ownOrder.reply).toContain('Tracking information is not yet available.');

    const crossCust = await service.handleMessage('Track my order MP-AAAAAAAA', {
      owner: { customerId: CUST_2, guestTokenHash: null },
      isAuthenticated: true,
      portalRole: 'customer',
    });
    expect(crossCust.orderSummaries).toEqual([]);

    expect(generateReply).not.toHaveBeenCalled();
  });

  it('routes general delivery, payment, refund, and damaged-item complaints safely without fabricating policies', async () => {
    const { service, generateReply } = makeMainChatbot();
    const guestCtx = { owner: { customerId: null, guestTokenHash: 'guest-hash' }, isAuthenticated: false };

    const delivery = await service.handleMessage('How do you deliver albums?', guestCtx);
    expect(delivery.fallbackUsed).toBe(true);
    expect(delivery.reply.toLowerCase()).toContain('without live gps courier tracking');

    const paymentGuest = await service.handleMessage(
      'My money was deducted but my order is not confirmed',
      guestCtx,
    );
    expect(paymentGuest.requiresAuth).toBe(true);
    expect(paymentGuest.reply.toLowerCase()).toContain('never share card numbers');

    const paymentAuth = await service.handleMessage(
      'My money was deducted but my order is not confirmed',
      { owner: { customerId: CUST_1, guestTokenHash: null }, isAuthenticated: true, portalRole: 'customer' },
    );
    expect(paymentAuth.requiresConfirmation).toBe(true);

    const damaged = await service.handleMessage('My album arrived damaged', guestCtx);
    expect(damaged.requiresConfirmation).toBe(true);
    expect(damaged.reply.toLowerCase()).toContain('cannot automatically cancel orders or issue refunds');

    const refundPolicy = await service.handleMessage('Can I get a refund?', guestCtx);
    expect(refundPolicy.fallbackUsed).toBe(true);

    expect(generateReply).not.toHaveBeenCalled();
  });
});
