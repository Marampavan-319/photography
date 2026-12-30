import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createChatbotPersistenceClient } from '../../src/config/chatbot-supabase';
import {
  SupabaseAssistantMessageWriter,
  SupabaseChatbotRepository,
} from '../../src/repositories/chatbot-supabase.repository';
import {
  buildGuestCookieOptions,
  generateGuestToken,
  hashGuestToken,
  verifyGuestTokenHash,
} from '../../src/services/chatbot/guest-session.util';
import {
  SupabaseChatbotSupportAdapter,
  SupabaseLlmQuotaManager,
} from '../../src/services/chatbot/supabase-adapters';
import { ConflictError, ForbiddenError, ServiceUnavailableError } from '../../src/utils/AppError';

const CUST_1 = '11111111-1111-4111-8111-111111111111';
const SESSION_1 = '22222222-2222-4222-8222-222222222222';
const MSG_1 = '33333333-3333-4333-8333-333333333333';
const VALID_HASH = 'a'.repeat(64);

function makeQueryChain(result: { data?: unknown; error?: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'insert', 'update', 'eq', 'order', 'range', 'limit']) {
    chain[method] = vi.fn(() => chain);
  }
  chain.single = vi.fn(async () => result);
  chain.maybeSingle = vi.fn(async () => result);
  chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return chain;
}

function makeMockClient(handler: (table: string) => unknown): SupabaseClient {
  return {
    from: vi.fn((table: string) => handler(table)),
    rpc: vi.fn(async () => ({ data: null, error: { message: 'not deployed' } })),
  } as unknown as SupabaseClient;
}

describe('Guest session token helpers', () => {
  it('generates opaque tokens, hashes via SHA-256, verifies timing-safe, and builds HttpOnly cookies', () => {
    const token = generateGuestToken();
    const hash = hashGuestToken(token);
    expect(token.length).toBeGreaterThanOrEqual(32);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyGuestTokenHash(token, hash)).toBe(true);
    expect(verifyGuestTokenHash('wrong-token-value-12345', hash)).toBe(false);

    const cookie = buildGuestCookieOptions(true);
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.secure).toBe(true);
    expect(cookie.sameSite).toBe('strict');
  });
});

describe('SupabaseChatbotRepository', () => {
  it('fails closed when contractVerified is false or client is missing', async () => {
    const unverified = new SupabaseChatbotRepository({ client: makeMockClient(() => makeQueryChain({})) });
    await expect(
      unverified.createSession({ owner: { customerId: CUST_1, guestTokenHash: null } }),
    ).rejects.toThrow(ServiceUnavailableError);

    const noClient = new SupabaseChatbotRepository({ client: null, contractVerified: true });
    await expect(
      noClient.listActiveFaqs({ pagination: { limit: 10, offset: 0 } }),
    ).rejects.toThrow(ServiceUnavailableError);
  });

  it('creates sessions, enforces single owner, verifies ownership, and retrieves paginated history', async () => {
    const sessionRow = {
      id: SESSION_1,
      customer_id: CUST_1,
      title: 'Help',
      status: 'active',
      created_at: '2026-12-29T00:00:00.000Z',
      updated_at: '2026-12-29T00:00:00.000Z',
    };
    const messageRow = {
      id: MSG_1,
      session_id: SESSION_1,
      sender: 'user',
      content: 'Hello',
      source: 'rule',
      intent: 'greeting',
      metadata: {},
      created_at: '2026-12-29T00:00:00.000Z',
    };

    const client = makeMockClient((table) => {
      if (table === 'photo_chat_sessions') return makeQueryChain({ data: sessionRow, error: null });
      if (table === 'photo_chat_messages') return makeQueryChain({ data: [messageRow], error: null });
      return makeQueryChain({ data: [], error: null });
    });

    const repo = new SupabaseChatbotRepository({ client, contractVerified: true });

    // Dual-owner rejected
    await expect(
      repo.createSession({ owner: { customerId: CUST_1, guestTokenHash: VALID_HASH } }),
    ).rejects.toThrow(ForbiddenError);

    const created = await repo.createSession({ owner: { customerId: CUST_1, guestTokenHash: null } });
    expect(created.id).toBe(SESSION_1);

    const verified = await repo.verifySessionOwnership(SESSION_1, {
      customerId: CUST_1,
      guestTokenHash: null,
    });
    expect(verified?.customerId).toBe(CUST_1);

    const history = await repo.getConversationHistory(SESSION_1, { limit: 10, offset: 0 });
    expect(history).toHaveLength(1);
    expect(history[0]?.content).toBe('Hello');
  });

  it('prevents customer-context callers from forging assistant/system messages and redacts user secrets', async () => {
    const inserted: Record<string, unknown>[] = [];
    const client = makeMockClient(() => {
      const chain = makeQueryChain({
        data: {
          id: MSG_1,
          session_id: SESSION_1,
          sender: 'user',
          content: 'redacted',
          source: 'rule',
          intent: null,
          metadata: {},
          created_at: '2026-12-29T00:00:00.000Z',
        },
        error: null,
      });
      chain.insert = vi.fn((payload: Record<string, unknown>) => {
        inserted.push(payload);
        return chain;
      });
      return chain;
    });

    const repo = new SupabaseChatbotRepository({
      client,
      contractVerified: true,
      allowPrivilegedWrites: false,
    });

    await expect(
      repo.saveMessage({
        sessionId: SESSION_1,
        sender: 'assistant',
        content: 'Forged reply',
        source: 'rule',
        intent: null,
      }),
    ).rejects.toThrow(ForbiddenError);

    await repo.saveMessage({
      sessionId: SESSION_1,
      sender: 'user',
      content: 'My email is test@example.com',
      source: 'rule',
      intent: null,
    });
    expect(String(inserted[0]?.content)).not.toContain('test@example.com');
  });

  it('rejects cross-session feedback when message does not belong to session', async () => {
    const client = makeMockClient((table) => {
      if (table === 'photo_chat_messages') return makeQueryChain({ data: null, error: null });
      return makeQueryChain({ data: null, error: null });
    });

    const repo = new SupabaseChatbotRepository({ client, contractVerified: true });
    await expect(
      repo.recordFeedback({
        sessionId: SESSION_1,
        messageId: MSG_1,
        customerId: CUST_1,
        rating: 1,
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('requires BOTH active=true and approved=true for FAQs and handles DB failures cleanly', async () => {
    const client = makeMockClient(() =>
      makeQueryChain({
        data: [
          {
            id: 'faq-1',
            category: 'payments',
            question: 'How to pay?',
            answer: 'Test mode.',
            keywords: ['pay'],
            priority: 1,
            active: true,
            approved: true,
          },
          {
            id: 'faq-2',
            category: 'payments',
            question: 'Inactive?',
            answer: 'No.',
            keywords: [],
            priority: 99,
            active: false,
            approved: true,
          },
          {
            id: 'faq-3',
            category: 'payments',
            question: 'Unapproved?',
            answer: 'Draft.',
            keywords: [],
            priority: 50,
            active: true,
            approved: false,
          },
          {
            id: 'faq-4',
            category: 'payments',
            question: 'Missing approval?',
            answer: 'Legacy.',
            keywords: [],
            priority: 50,
            active: true,
          },
          {
            id: 'faq-5',
            category: 'payments',
            question: 'Invalid approval type?',
            answer: 'Bad.',
            keywords: [],
            priority: 50,
            active: true,
            approved: 'yes',
          },
        ],
        error: null,
      }),
    );

    const repo = new SupabaseChatbotRepository({ client, contractVerified: true });
    const faqs = await repo.listActiveFaqs({ pagination: { limit: 10, offset: 0 } });
    expect(faqs.map((f) => f.id)).toEqual(['faq-1']);
    expect(faqs[0]?.approved).toBe(true);

    const failingClient = makeMockClient(() =>
      makeQueryChain({ data: null, error: { message: 'connection failed' } }),
    );
    const failingRepo = new SupabaseChatbotRepository({
      client: failingClient,
      contractVerified: true,
    });
    await expect(
      failingRepo.listActiveFaqs({ pagination: { limit: 10, offset: 0 } }),
    ).rejects.toThrow(ServiceUnavailableError);
  });
});

describe('SupabaseAssistantMessageWriter', () => {
  it('fails closed when unverified, rejects cross-session/closed writes, and persists authorized assistant replies', async () => {
    const unverified = new SupabaseAssistantMessageWriter({
      client: makeMockClient(() => makeQueryChain({})),
      contractVerified: false,
    });
    await expect(
      unverified.saveAssistantMessage({
        sessionId: SESSION_1,
        owner: { customerId: CUST_1, guestTokenHash: null },
        content: 'Hello',
        source: 'rule',
        intent: 'greeting',
      }),
    ).rejects.toThrow(ServiceUnavailableError);

    // Cross-session (not found) rejected
    const missingSessionClient = makeMockClient((table) => {
      if (table === 'photo_chat_sessions') return makeQueryChain({ data: null, error: null });
      return makeQueryChain({ data: null, error: null });
    });
    const crossSessionWriter = new SupabaseAssistantMessageWriter({
      client: missingSessionClient,
      contractVerified: true,
    });
    await expect(
      crossSessionWriter.saveAssistantMessage({
        sessionId: SESSION_1,
        owner: { customerId: CUST_1, guestTokenHash: null },
        content: 'Hello',
        source: 'rule',
        intent: 'greeting',
      }),
    ).rejects.toThrow(ForbiddenError);

    // Authorized active session persists strictly with sender='assistant' and returns ID
    const inserted: Record<string, unknown>[] = [];
    const okClient = makeMockClient((table) => {
      if (table === 'photo_chat_sessions') {
        return makeQueryChain({ data: { id: SESSION_1, status: 'active' }, error: null });
      }
      const chain = makeQueryChain({
        data: {
          id: MSG_1,
          session_id: SESSION_1,
          sender: 'assistant',
          content: 'Verified reply',
          source: 'rule',
          intent: 'greeting',
          metadata: {},
          created_at: '2026-12-29T00:00:00.000Z',
        },
        error: null,
      });
      chain.insert = vi.fn((payload: Record<string, unknown>) => {
        inserted.push(payload);
        return chain;
      });
      return chain;
    });

    const writer = new SupabaseAssistantMessageWriter({ client: okClient, contractVerified: true });
    const saved = await writer.saveAssistantMessage({
      sessionId: SESSION_1,
      owner: { customerId: CUST_1, guestTokenHash: null },
      content: 'Verified reply',
      source: 'rule',
      intent: 'greeting',
    });
    expect(saved.id).toBe(MSG_1);
    expect(saved.sender).toBe('assistant');
    expect(inserted[0]?.sender).toBe('assistant');

    // Persistence failure surfaces ServiceUnavailableError
    const failClient = makeMockClient((table) => {
      if (table === 'photo_chat_sessions') {
        return makeQueryChain({ data: { id: SESSION_1, status: 'active' }, error: null });
      }
      return makeQueryChain({ data: null, error: { message: 'insert failed' } });
    });
    const failWriter = new SupabaseAssistantMessageWriter({
      client: failClient,
      contractVerified: true,
    });
    await expect(
      failWriter.saveAssistantMessage({
        sessionId: SESSION_1,
        owner: { customerId: CUST_1, guestTokenHash: null },
        content: 'Reply',
        source: 'rule',
        intent: 'greeting',
      }),
    ).rejects.toThrow(ServiceUnavailableError);
  });
});

describe('createChatbotPersistenceClient & PG error mapping', () => {
  it('fails closed when key missing, placeholder, or URL is Ganesh', () => {
    expect(
      createChatbotPersistenceClient({
        SUPABASE_URL: 'https://tlojhceaanyuqezczjmu.supabase.co',
      }),
    ).toBeNull();
    expect(
      createChatbotPersistenceClient({
        SUPABASE_URL: 'https://mgdvudcaqrdccatienmn.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'valid_looking_key_value_123456',
      }),
    ).toBeNull();
    expect(
      createChatbotPersistenceClient({
        SUPABASE_URL: 'https://tlojhceaanyuqezczjmu.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'your_service_role_key',
      }),
    ).toBeNull();
  });

  it('maps PostgreSQL 23505 duplicate feedback to ConflictError (409) and 23503/42501 to ForbiddenError', async () => {
    for (const [pgCode, ExpectedErr] of [
      ['23505', ConflictError],
      ['23503', ForbiddenError],
      ['42501', ForbiddenError],
    ] as const) {
      const client = makeMockClient((table) => {
        if (table === 'photo_chat_messages') {
          return makeQueryChain({ data: { id: MSG_1, session_id: SESSION_1 }, error: null });
        }
        return makeQueryChain({ data: null, error: { code: pgCode, message: 'db error' } });
      });
      const repo = new SupabaseChatbotRepository({ client, contractVerified: true });
      await expect(
        repo.recordFeedback({
          sessionId: SESSION_1,
          messageId: MSG_1,
          customerId: CUST_1,
          rating: 1,
        }),
      ).rejects.toThrow(ExpectedErr);
    }
  });

  it('calls atomic photo_chat_save_turn_v1 with redacted user content and idempotency key', async () => {
    const rpcSpy = vi.fn(async () => ({
      data: { user_message_id: MSG_1, assistant_message_id: MSG_1, duplicate: true },
      error: null,
    }));
    const client = {
      from: vi.fn(),
      rpc: rpcSpy,
    } as unknown as SupabaseClient;

    const repo = new SupabaseChatbotRepository({ client, contractVerified: true });
    const res = await repo.saveTurn({
      sessionId: SESSION_1,
      owner: { customerId: CUST_1, guestTokenHash: null },
      idempotencyKey: 'idem-key-123456',
      userContent: 'Email me at leak@example.com',
      assistantContent: 'Safe reply',
      source: 'rule',
      intent: 'support_request',
    });

    expect(res).toEqual({
      userMessageId: MSG_1,
      assistantMessageId: MSG_1,
      duplicate: true,
    });
    const callArgs = (rpcSpy.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(String(callArgs.p_user_content)).not.toContain('leak@example.com');
    expect(callArgs.p_idempotency_key).toBe('idem-key-123456');
  });

  it('maps atomic photo_chat_save_turn_v1 errors (42501/23503/23505) and rejects dual owner', async () => {
    const repo = new SupabaseChatbotRepository({
      client: {
        from: vi.fn(),
        rpc: vi.fn(async () => ({ data: null, error: { code: '42501', message: 'closed' } })),
      } as unknown as SupabaseClient,
      contractVerified: true,
    });

    await expect(
      repo.saveTurn({
        sessionId: SESSION_1,
        owner: { customerId: CUST_1, guestTokenHash: VALID_HASH },
        idempotencyKey: 'idem-key-123456',
        userContent: 'Hi',
        assistantContent: 'Hello',
        source: 'rule',
        intent: 'greeting',
      }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      repo.saveTurn({
        sessionId: SESSION_1,
        owner: { customerId: CUST_1, guestTokenHash: null },
        idempotencyKey: 'idem-key-123456',
        userContent: 'Hi',
        assistantContent: 'Hello',
        source: 'rule',
        intent: 'greeting',
      }),
    ).rejects.toThrow(ForbiddenError);
  });

  it('reserves turns via photo_chat_reserve_turn_v1 and maps hash conflict 23505 to ConflictError', async () => {
    const hash = 'f'.repeat(64);
    const completedRepo = new SupabaseChatbotRepository({
      client: {
        from: vi.fn(),
        rpc: vi.fn(async () => ({
          data: {
            status: 'completed',
            user_message_id: MSG_1,
            assistant_message_id: MSG_1,
            assistant_content: 'Original reply',
          },
          error: null,
        })),
      } as unknown as SupabaseClient,
      contractVerified: true,
    });
    const replay = await completedRepo.reserveTurn({
      sessionId: SESSION_1,
      owner: { customerId: CUST_1, guestTokenHash: null },
      idempotencyKey: 'idem-key-replay',
      requestHash: hash,
    });
    expect(replay.status).toBe('completed');
    expect(replay.assistantContent).toBe('Original reply');

    const conflictRepo = new SupabaseChatbotRepository({
      client: {
        from: vi.fn(),
        rpc: vi.fn(async () => ({
          data: null,
          error: { code: '23505', message: 'different content' },
        })),
      } as unknown as SupabaseClient,
      contractVerified: true,
    });
    await expect(
      conflictRepo.reserveTurn({
        sessionId: SESSION_1,
        owner: { customerId: CUST_1, guestTokenHash: null },
        idempotencyKey: 'idem-key-replay',
        requestHash: hash,
      }),
    ).rejects.toThrow(ConflictError);
  });
});

describe('Supabase business, quota & confirmation adapters (fail-closed)', () => {
  it('keeps shared quota manager and support ticket creation disabled until DB RPCs are verified', async () => {
    const quota = new SupabaseLlmQuotaManager({ client: null, contractVerified: false });
    const res = await quota.checkAndReserve({
      provider: 'groq',
      model: 'openai/gpt-oss-20b',
      estimatedTokens: 350,
      actorKey: CUST_1,
    });
    expect(res).toEqual({ allowed: false, reason: 'quota_backend_unavailable' });

    const support = new SupabaseChatbotSupportAdapter({
      client: makeMockClient(() => makeQueryChain({})),
      contractVerified: true,
    });
    await expect(
      support.consumeConfirmationAndCreateTicket({
        confirmationId: MSG_1,
        customerId: CUST_1,
        sessionId: SESSION_1,
        payloadHash: VALID_HASH,
        idempotencyKey: CUST_1,
        ticket: {
          category: 'general',
          subject: 'Need help',
          description: 'Please assist with my account.',
        },
      }),
    ).rejects.toThrow(ServiceUnavailableError);
  });
});
