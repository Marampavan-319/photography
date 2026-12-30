import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import type { ChatbotRepository } from '../../src/repositories/chatbot.repository';
import {
  chatbotFaqsQuerySchema,
  chatbotFeedbackBodySchema,
  chatbotPaginationQuerySchema,
  chatbotSessionParamsSchema,
  sendChatbotMessageBodySchema,
} from '../../src/schemas/chatbot.schema';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import { classifyIntent, normalizeMessageText } from '../../src/services/chatbot/intent.service';
import { GroqLlmProvider, LlmUnavailableError } from '../../src/services/chatbot/llm-provider';
import {
  buildMinimalLlmContext,
  redactSensitiveData,
} from '../../src/services/chatbot/privacy.util';
import { ForbiddenError, ServiceUnavailableError } from '../../src/utils/AppError';

const VALID_SESSION_ID = '11111111-1111-4111-8111-111111111111';
const VALID_MESSAGE_ID = '22222222-2222-4222-8222-222222222222';

function makeConfig(overrides: Partial<NodeJS.ProcessEnv> = {}) {
  return parseChatbotConfig({
    CHATBOT_ENABLED: 'true',
    CHATBOT_AI_PROVIDER: 'groq',
    GROQ_MODEL: 'openai/gpt-oss-20b',
    GROQ_API_URL: 'https://api.groq.com/openai/v1/chat/completions',
    CHATBOT_LLM_TIMEOUT_MS: '8000',
    CHATBOT_LLM_MAX_TOKENS: '350',
    ...overrides,
  });
}

function makeMockRepository(overrides: Partial<ChatbotRepository> = {}): ChatbotRepository {
  return {
    createSession: vi.fn(),
    listSessions: vi.fn(async () => []),
    verifySessionOwnership: vi.fn(async () => ({
      id: VALID_SESSION_ID,
      customerId: 'cust-1',
      title: 'Help',
      status: 'active' as const,
      createdAt: '2026-12-29T00:00:00.000Z',
      updatedAt: '2026-12-29T00:00:00.000Z',
    })),
    getConversationHistory: vi.fn(async () => []),
    saveMessage: vi.fn(async (input) => ({
      id: VALID_MESSAGE_ID,
      sessionId: input.sessionId,
      sender: input.sender,
      content: input.content,
      source: input.source,
      intent: input.intent,
      metadata: input.metadata ?? {},
      createdAt: '2026-12-29T00:00:00.000Z',
    })),
    listActiveFaqs: vi.fn(async () => []),
    recordFeedback: vi.fn(),
    ...overrides,
  };
}

describe('Chatbot intent classification & normalization', () => {
  it('normalizes whitespace, punctuation and casing', () => {
    expect(normalizeMessageText('   HeLLo!!!   TRACK   my   Order??  ')).toBe(
      'hello track my order??',
    );
  });

  it.each([
    ['hello there', 'greeting'],
    ['good evening', 'greeting'],
    ['thanks bye', 'goodbye'],
    ['show me wedding albums', 'product_search'],
    ['can you recomend a gift idea', 'product_recommendation'],
    ['what is the priec of frames', 'price_enquiry'],
    ['is this frame availble in stock', 'product_availability'],
    ['track my order please', 'order_tracking'],
    ['show my past orders', 'order_history'],
    ['how to uplod photos with drive link', 'photo_upload_help'],
    ['what payment method via upi', 'payment_help'],
    ['what is your refund policy', 'refund_help'],
    ['delvery time for Bengaluru', 'delivery_help'],
    ['how to become a campus ambasador', 'ambassador_help'],
    ['create support ticket for my issue', 'support_request'],
    ['why do prints last long?', 'general_question'],
    ['zxqvwplm', 'unknown_intent'],
  ])('classifies "%s" as %s', (message, expectedIntent) => {
    expect(classifyIntent(message).intent).toBe(expectedIntent);
  });

  it('marks order_tracking and order_history as requiring authentication', () => {
    expect(classifyIntent('track my order').requiresAuth).toBe(true);
    expect(classifyIntent('show my order history').requiresAuth).toBe(true);
    expect(classifyIntent('browse catalogue').requiresAuth).toBe(false);
  });
});

describe('Chatbot Zod validation schemas', () => {
  it('accepts valid message payload and rejects empty, oversized or extra fields', () => {
    expect(
      sendChatbotMessageBodySchema.safeParse({
        sessionId: VALID_SESSION_ID,
        content: 'Hello studio',
      }).success,
    ).toBe(true);

    expect(
      sendChatbotMessageBodySchema.safeParse({
        sessionId: VALID_SESSION_ID,
        content: '   ',
      }).success,
    ).toBe(false);

    expect(
      sendChatbotMessageBodySchema.safeParse({
        sessionId: VALID_SESSION_ID,
        content: 'a'.repeat(1001),
      }).success,
    ).toBe(false);

    expect(
      sendChatbotMessageBodySchema.safeParse({
        sessionId: VALID_SESSION_ID,
        content: 'Hi',
        extraField: 'not-allowed',
      }).success,
    ).toBe(false);
  });

  it('rejects invalid non-UUID session identifiers', () => {
    expect(chatbotSessionParamsSchema.safeParse({ sessionId: 'not-a-uuid' }).success).toBe(false);
    expect(chatbotSessionParamsSchema.safeParse({ sessionId: VALID_SESSION_ID }).success).toBe(true);
  });

  it('enforces bounded pagination and feedback ratings', () => {
    expect(chatbotPaginationQuerySchema.safeParse({ limit: '50', offset: '0' }).success).toBe(true);
    expect(chatbotPaginationQuerySchema.safeParse({ limit: '51', offset: '0' }).success).toBe(false);
    expect(chatbotFaqsQuerySchema.safeParse({ category: 'delivery', limit: '10' }).success).toBe(true);
    expect(
      chatbotFeedbackBodySchema.safeParse({
        sessionId: VALID_SESSION_ID,
        messageId: VALID_MESSAGE_ID,
        rating: 1,
        comment: 'Helpful',
      }).success,
    ).toBe(true);
    expect(
      chatbotFeedbackBodySchema.safeParse({
        sessionId: VALID_SESSION_ID,
        messageId: VALID_MESSAGE_ID,
        rating: 5,
      }).success,
    ).toBe(false);
  });
});

describe('Chatbot privacy and redaction utilities', () => {
  it('redacts emails, phones, passwords, JWTs, API keys, auth headers, signed/private photo URLs, cards and addresses', () => {
    const sample = [
      'email: jane.doe@example.com',
      'phone: +91 98765 43210',
      'password is SuperSecret123!',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijk123456',
      'key: gsk_abcdefghijklmnopqrstuvwxyz123456',
      'signed: https://example.supabase.co/storage/v1/object/sign/photo-order-images/abc?token=xyz',
      'private: https://example.supabase.co/photo-order-images/11111111-1111-4111-8111-111111111111/photo.jpg',
      'card: 4111 1111 1111 1111',
      'delivery to 42 MG Road Indiranagar 560038',
    ].join(' | ');

    const result = redactSensitiveData(sample);
    expect(result.wasRedacted).toBe(true);
    expect(result.sanitizedText).not.toContain('jane.doe@example.com');
    expect(result.sanitizedText).not.toContain('98765 43210');
    expect(result.sanitizedText).not.toContain('SuperSecret123!');
    expect(result.sanitizedText).not.toContain('gsk_abcdefghijklmnopqrstuvwxyz123456');
    expect(result.sanitizedText).not.toContain('token=xyz');
    expect(result.sanitizedText).not.toContain('4111 1111 1111 1111');
    expect(result.sanitizedText).not.toContain('560038');
    expect(result.redactedCategories).toEqual(
      expect.arrayContaining([
        'email',
        'phone',
        'password',
        'authorization_header',
        'api_key',
        'signed_storage_url',
        'private_photo_url',
        'payment_card',
        'delivery_address',
      ]),
    );
  });

  it('builds a minimal allowlisted LLM context bounded in history and facts', () => {
    const { context, redactedCategories } = buildMinimalLlmContext({
      intent: 'general_question',
      userMessage: 'My email is user@test.com can you help?',
      history: Array.from({ length: 8 }, (_, idx) => ({
        role: idx % 2 === 0 ? 'user' : 'assistant',
        content: `Turn ${idx}`,
      })),
      groundedFacts: Array.from({ length: 10 }, (_, idx) => `Fact ${idx}`),
    });

    expect(context.history).toHaveLength(4);
    expect(context.groundedFacts).toHaveLength(6);
    expect(context.userMessage).not.toContain('user@test.com');
    expect(redactedCategories).toContain('email');
  });
});

describe('ChatbotService hybrid routing & safety', () => {
  it('throws ServiceUnavailableError when CHATBOT_ENABLED=false', async () => {
    const service = new ChatbotService({ config: makeConfig({ CHATBOT_ENABLED: 'false' }) });
    await expect(
      service.handleMessage('hello', {
        owner: { customerId: null, guestTokenHash: 'guest-hash' },
        isAuthenticated: false,
      }),
    ).rejects.toThrow(ServiceUnavailableError);
  });

  it('denies guest access to customer-specific order tracking and history', async () => {
    const service = new ChatbotService({ config: makeConfig() });
    const result = await service.handleMessage('track my order', {
      owner: { customerId: null, guestTokenHash: 'guest-hash' },
      isAuthenticated: false,
    });

    expect(result.strategy).toBe('auth_required');
    expect(result.requiresAuth).toBe(true);
    expect(result.reply.toLowerCase()).toContain('sign in');
  });

  it('returns honest fallback without fabricating prices, stock or orders when DB is unavailable', async () => {
    const service = new ChatbotService({ config: makeConfig() });
    const result = await service.handleMessage('what is the price of wedding albums', {
      owner: { customerId: null, guestTokenHash: 'guest-hash' },
      isAuthenticated: false,
    });

    expect(result.strategy).toBe('fallback');
    expect(result.source).toBe('fallback');
    expect(result.fallbackUsed).toBe(true);
    expect(result.reply).not.toMatch(/₹\s*\d+/);
  });

  it('never creates support tickets without explicit confirmation', async () => {
    const service = new ChatbotService({ config: makeConfig() });
    const result = await service.handleMessage('please raise a support ticket', {
      owner: { customerId: 'cust-1', guestTokenHash: null },
      isAuthenticated: true,
    });

    expect(result.strategy).toBe('deterministic');
    expect(result.requiresConfirmation).toBe(true);
    expect(result.reply.toLowerCase()).toContain('confirmation');
  });

  it('handles unknown intents with a safe fallback response', async () => {
    const service = new ChatbotService({ config: makeConfig() });
    const result = await service.handleMessage('blorgflarp zzz', {
      owner: { customerId: null, guestTokenHash: 'guest-hash' },
      isAuthenticated: false,
    });

    expect(result.intent).toBe('unknown_intent');
    expect(result.strategy).toBe('fallback');
    expect(result.fallbackUsed).toBe(true);
  });

  it('reports LLM unavailable safely when GROQ_API_KEY is missing', async () => {
    const config = makeConfig({ GROQ_API_KEY: '' });
    const provider = new GroqLlmProvider(config);
    expect(provider.isAvailable()).toBe(false);
    await expect(
      provider.generateReply({
        systemPrompt: 'sys',
        userMessage: 'hi',
        history: [],
        maxTokens: 100,
        timeoutMs: 1000,
      }),
    ).rejects.toThrow(LlmUnavailableError);

    const service = new ChatbotService({ config, llmProvider: provider });
    expect(service.getStatus().llmConfigured).toBe(false);
    const result = await service.handleMessage('why do prints fade?', {
      owner: { customerId: null, guestTokenHash: 'guest-hash' },
      isAuthenticated: false,
    });
    expect(result.fallbackUsed).toBe(true);
  });

  it('rejects message handling when session ownership verification fails', async () => {
    const repo = makeMockRepository({
      verifySessionOwnership: vi.fn(async () => null),
    });
    const service = new ChatbotService({ config: makeConfig(), repository: repo });

    await expect(
      service.handleMessage('hello', {
        sessionId: VALID_SESSION_ID,
        owner: { customerId: 'wrong-owner', guestTokenHash: null },
        isAuthenticated: true,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('falls back safely when mocked LLM provider throws quota/rate-limit error', async () => {
    const repo = makeMockRepository();
    const quotaManager = {
      checkAndReserve: vi.fn(async () => ({ allowed: true })),
      recordUsage: vi.fn(async () => { }),
    };
    const failingLlm = {
      name: 'groq' as const,
      model: 'openai/gpt-oss-20b',
      isAvailable: () => true,
      generateReply: vi.fn(async () => {
        throw new LlmUnavailableError('rate_limited', 'Quota exhausted');
      }),
    };
    const service = new ChatbotService({
      config: makeConfig(),
      repository: repo,
      llmProvider: failingLlm,
      quotaManager,
    });

    const result = await service.handleMessage('why choose archival paper?', {
      owner: { customerId: 'cust-1', guestTokenHash: null },
      isAuthenticated: true,
    });

    expect(result.source).toBe('fallback');
    expect(result.fallbackUsed).toBe(true);
    expect(result.reply.toLowerCase()).toContain('temporarily unavailable');
  });
});
