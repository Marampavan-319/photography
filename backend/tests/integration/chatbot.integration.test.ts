import type { SupabaseClient } from '@supabase/supabase-js';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import { parseEnv } from '../../src/config/env';
import { createErrorHandler } from '../../src/middleware/errorHandler';
import type { ChatbotRepository } from '../../src/repositories/chatbot.repository';
import { createChatbotRouter } from '../../src/routes/chatbot.routes';
import { createApiV1Router } from '../../src/routes';
import { createRateLimiters } from '../../src/config/rateLimit';
import { createLogger } from '../../src/config/logger';
import { ChatbotCatalogueService } from '../../src/services/chatbot/catalogue.service';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import {
  GUEST_CHAT_COOKIE_NAME,
  generateGuestToken,
  hashGuestToken,
} from '../../src/services/chatbot/guest-session.util';
import { ChatbotOrderService } from '../../src/services/chatbot/order.service';
import { DEFAULT_GROQ_MODEL } from '../../src/types/chatbot.types';

const TEST_GATEWAY_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef';
const PAVAN_URL = 'https://tlojhceaanyuqezczjmu.supabase.co';
const GANESH_URL = 'https://mgdvudcaqrdccatienmn.supabase.co';
const CUST_1 = '11111111-1111-4111-8111-111111111111';
const SESSION_1 = '22222222-2222-4222-8222-222222222222';
const MSG_1 = '33333333-3333-4333-8333-333333333333';

function makeTestApp(options: {
  enabled?: boolean;
  supabaseUrl?: string;
  repository?: ChatbotRepository;
  supabaseClient?: SupabaseClient | null;
  messageRateLimitMax?: number;
  sessionStatus?: 'active' | 'closed';
} = {}) {
  const envConfig = parseEnv({
    NODE_ENV: 'test',
    SUPABASE_URL: options.supabaseUrl ?? PAVAN_URL,
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_only',
  });
  const logger = createLogger(envConfig);
  const config = parseChatbotConfig({
    CHATBOT_ENABLED: options.enabled === false ? 'false' : 'true',
    GROQ_MODEL: DEFAULT_GROQ_MODEL,
  });

  const repo: ChatbotRepository =
    options.repository ?? {
      createSession: vi.fn(async (input) => ({
        id: SESSION_1,
        customerId: input.owner.customerId,
        title: input.title ?? null,
        status: 'active' as const,
        createdAt: '2026-12-29T00:00:00.000Z',
        updatedAt: '2026-12-29T00:00:00.000Z',
      })),
      listSessions: vi.fn(async () => []),
      verifySessionOwnership: vi.fn(async (sid, owner) => {
        if (sid !== SESSION_1) return null;
        if (owner.customerId === CUST_1 || owner.guestTokenHash) {
          return {
            id: SESSION_1,
            customerId: owner.customerId,
            title: 'Test',
            status: options.sessionStatus ?? 'active',
            createdAt: '2026-12-29T00:00:00.000Z',
            updatedAt: '2026-12-29T00:00:00.000Z',
          };
        }
        return null;
      }),
      getConversationHistory: vi.fn(async () => []),
      saveMessage: vi.fn(async (input) => ({
        id: MSG_1,
        sessionId: input.sessionId,
        sender: input.sender,
        content: input.content,
        source: input.source,
        intent: input.intent,
        metadata: input.metadata ?? {},
        createdAt: '2026-12-29T00:00:00.000Z',
      })),
      listActiveFaqs: vi.fn(async () => []),
      recordFeedback: vi.fn(async (input) => ({
        id: '44444444-4444-4444-8444-444444444444',
        messageId: input.messageId,
        sessionId: input.sessionId,
        customerId: input.customerId,
        rating: input.rating,
        comment: input.comment ?? null,
        createdAt: '2026-12-29T00:00:00.000Z',
      })),
    };

  const service = new ChatbotService({
    config,
    repository: repo,
    catalogueService: new ChatbotCatalogueService({
      listPublishedProducts: vi.fn(async () => [
        {
          id: 'mp-combo-1',
          name: 'Test Combo',
          category: 'Combo Collection',
          published: true,
          isCombo: true,
          pagePath: '/combos/mp-combo-1',
          tags: ['gift'],
          comboContents: [{ name: 'Frame', qty: 1, inStock: true }],
          variants: [{ sku: 'c1', label: 'Standard', price: 450, currency: 'INR', inStock: true, active: true }],
        },
      ]),
      getPublishedProductById: vi.fn(async () => null),
    }),
    orderService: new ChatbotOrderService({
      listCustomerOrders: vi.fn(async (cid) =>
        cid === CUST_1
          ? [
              {
                id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
                orderNumber: 'MP-AAAAAAAA',
                customerId: CUST_1,
                createdAt: '2026-12-20T00:00:00.000Z',
                status: 'Production',
                items: [{ name: 'Test Combo', qty: 1 }],
                stageHistory: [],
              },
            ]
          : [],
      ),
      getCustomerOrderByRef: vi.fn(async () => null),
    }),
  });

  const app = express();
  app.use(express.json());
  app.use(
    '/api/v1/chatbot',
    createChatbotRouter({
      config,
      envConfig,
      supabaseClient: options.supabaseClient ?? null,
      repository: repo,
      service,
      messageRateLimitMax: options.messageRateLimitMax ?? 20,
    }),
  );
  app.use(createErrorHandler(logger));
  return { app, repo };
}

describe('HTTP /api/v1/chatbot integration security & contracts', () => {
  const originalGatewayKey = process.env.PORTAL_GATEWAY_KEY;
  const originalGatewayOnly = process.env.PAVAN_GATEWAY_ONLY;

  beforeEach(() => {
    process.env.PORTAL_GATEWAY_KEY = TEST_GATEWAY_KEY;
    process.env.PAVAN_GATEWAY_ONLY = 'true';
  });

  afterEach(() => {
    process.env.PORTAL_GATEWAY_KEY = originalGatewayKey;
    process.env.PAVAN_GATEWAY_ONLY = originalGatewayOnly;
  });

  it('rejects missing, wrong, and query-param gateway keys with 403', async () => {
    const { app } = makeTestApp();
    expect((await request(app).get('/api/v1/chatbot/health')).status).toBe(403);
    expect(
      (await request(app).get('/api/v1/chatbot/health').set('X-MP-Gateway-Key', 'wrong-key')).status,
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/chatbot/health?key=${TEST_GATEWAY_KEY}`)).status,
    ).toBe(403);
    expect(
      (await request(app).get('/api/v1/chatbot/health').set('X-MP-Gateway-Key', TEST_GATEWAY_KEY))
        .status,
    ).toBe(200);
  });

  it('returns 503 when CHATBOT_ENABLED=false or when configured URL is Ganesh', async () => {
    const disabled = makeTestApp({ enabled: false }).app;
    expect(
      (
        await request(disabled)
          .get('/api/v1/chatbot/health')
          .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      ).status,
    ).toBe(503);

    const ganesh = makeTestApp({ supabaseUrl: GANESH_URL }).app;
    expect(
      (
        await request(ganesh)
          .get('/api/v1/chatbot/health')
          .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      ).status,
    ).toBe(503);
  });

  it('never downgrades invalid or expired Bearer tokens to guest access', async () => {
    const supabaseMock = {
      auth: {
        getUser: vi.fn(async () => ({ data: { user: null }, error: { message: 'expired' } })),
      },
    } as unknown as SupabaseClient;

    const { app } = makeTestApp({ supabaseClient: supabaseMock });
    const res = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Authorization', 'Bearer invalid-expired-token')
      .send({ sessionId: SESSION_1, content: 'Show combos' });

    expect(res.status).toBe(401);
  });

  it('validates strict Zod inputs, rejects forged identity fields, invalid UUIDs, and oversized messages', async () => {
    const { app } = makeTestApp();
    const guestToken = generateGuestToken();

    const badUuid = await request(app)
      .get('/api/v1/chatbot/sessions/not-a-uuid/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`);
    expect(badUuid.status).toBe(422);

    const forged = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'Hi', customerId: CUST_1 });
    expect(forged.status).toBe(422);

    const oversized = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'a'.repeat(1001) });
    expect(oversized.status).toBe(422);

    const badFeedback = await request(app)
      .post('/api/v1/chatbot/feedback')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, messageId: MSG_1, rating: 5 });
    expect(badFeedback.status).toBe(422);
  });

  it('blocks closed sessions and guest listing of customer sessions', async () => {
    const { app } = makeTestApp({ sessionStatus: 'closed' });
    const guestToken = generateGuestToken();

    const listGuest = await request(app)
      .get('/api/v1/chatbot/sessions')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`);
    expect(listGuest.status).toBe(401);

    const closed = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'Hello' });
    expect(closed.status).toBe(403);
  });

  it('enforces independent auth on guest mixed public+private multi-intent messages and rate limits at 429', async () => {
    const { app } = makeTestApp({ messageRateLimitMax: 2 });
    const guestToken = generateGuestToken();
    expect(hashGuestToken(guestToken)).toMatch(/^[0-9a-f]{64}$/);

    const r1 = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'Show combos below 500 and track my order' });
    expect(r1.status).toBe(200);
    expect(r1.body.data.messageId).toBe(MSG_1);
    expect(r1.body.data.partialFailure).toBe(true);
    expect(r1.body.data.reply).toContain('Test Combo');
    expect(r1.body.data.orderSummaries).toBeUndefined();

    const r2 = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'Hello' });
    expect(r2.status).toBe(200);

    const r3 = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'Hello again' });
    expect(r3.status).toBe(429);
    expect(r3.headers['retry-after']).toBeDefined();
  });

  it('applies explicit preferredLanguage across multilingual responses and rejects invalid codes', async () => {
    const { app } = makeTestApp();
    const guestToken = generateGuestToken();

    const taRes = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'Hello', preferredLanguage: 'ta' });
    expect(taRes.status).toBe(200);
    expect(taRes.body.data.detectedLanguage).toBe('ta');
    expect(taRes.body.data.messageId).toBe(MSG_1);

    const invalidLang = await request(app)
      .post('/api/v1/chatbot/messages')
      .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY)
      .set('Cookie', `${GUEST_CHAT_COOKIE_NAME}=${guestToken}`)
      .send({ sessionId: SESSION_1, content: 'Hello', preferredLanguage: 'fr' });
    expect(invalidLang.status).toBe(422);
  });

  it('remains compatible with PAVAN_GATEWAY_ONLY=true without exposing legacy Karthi routes', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const envConfig = parseEnv({
        NODE_ENV: 'development',
        SUPABASE_URL: PAVAN_URL,
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_only',
      });
      const app = express();
      app.use(express.json());
      app.use(
        '/api/v1',
        createApiV1Router({
          config: envConfig,
          rateLimiters: createRateLimiters(envConfig),
          supabaseClient: null,
        }),
      );
      app.use(createErrorHandler(createLogger(envConfig)));

      // Chatbot is gated behind gateway key + CHATBOT_ENABLED=false (503, never 404).
      const chatRes = await request(app)
        .get('/api/v1/chatbot/health')
        .set('X-MP-Gateway-Key', TEST_GATEWAY_KEY);
      expect(chatRes.status).toBe(503);

      // Legacy Karthi route remains disabled (404).
      const legacyRes = await request(app).get('/api/v1/catalogue');
      expect(legacyRes.status).toBe(404);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });
});
