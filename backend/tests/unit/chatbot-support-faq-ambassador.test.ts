import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import type { ChatbotRepository } from '../../src/repositories/chatbot.repository';
import {
  sanitizeAmbassadorApplication,
  type ChatbotAmbassadorAdapter,
} from '../../src/services/chatbot/ambassador.adapter';
import { ChatbotAmbassadorService } from '../../src/services/chatbot/ambassador.service';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import { ChatbotFaqService } from '../../src/services/chatbot/faq.service';
import {
  hashSupportTicketPayload,
  sanitizeSupportTicket,
  type ChatbotSupportAdapter,
  type PrepareSupportTicketInput,
  type SupportTicketConfirmationRecord,
} from '../../src/services/chatbot/support.adapter';
import { ChatbotSupportService } from '../../src/services/chatbot/support.service';
import { DEFAULT_GROQ_MODEL, type ChatbotFaqRecord } from '../../src/types/chatbot.types';

const CUST_1 = '11111111-1111-4111-8111-111111111111';
const CUST_2 = '22222222-2222-4222-8222-222222222222';
const SESSION_1 = '33333333-3333-4333-8333-333333333333';
const SESSION_2 = '44444444-4444-4444-8444-444444444444';
const CONFIRM_1 = '55555555-5555-4555-8555-555555555555';
const IDEMP_1 = '66666666-6666-4666-8666-666666666666';

const SAMPLE_FAQS: Array<ChatbotFaqRecord & { approved?: boolean }> = [
  {
    id: 'faq-1',
    category: 'ambassador',
    question: 'How do I become a campus ambassador?',
    answer: 'Submit your application on the Apply Ambassador page for Admin review.',
    keywords: ['ambassador', 'campus', 'apply'],
    priority: 10,
    active: true,
    approved: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    id: 'faq-2',
    category: 'payments',
    question: 'What payment methods are accepted?',
    answer: 'Online checkout currently uses test payment mode only.',
    keywords: ['payment', 'upi', 'card'],
    priority: 5,
    active: true,
    approved: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    id: 'faq-inactive',
    category: 'payments',
    question: 'Secret inactive FAQ',
    answer: 'Should never be returned',
    keywords: ['secret', 'payment'],
    priority: 100,
    active: false,
    approved: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
];

function makeFaqRepo(rows = SAMPLE_FAQS): ChatbotRepository {
  return {
    createSession: vi.fn(),
    listSessions: vi.fn(async () => []),
    verifySessionOwnership: vi.fn(async () => null),
    getConversationHistory: vi.fn(async () => []),
    saveMessage: vi.fn(),
    listActiveFaqs: vi.fn(async () => rows),
    recordFeedback: vi.fn(),
  };
}

const sampleTicket: PrepareSupportTicketInput = {
  category: 'photo_upload',
  subject: 'Upload failing on frame',
  description: 'My JPEG image fails to upload on the walnut frame page.',
};

const custAuth = {
  isAuthenticated: true,
  portalRole: 'customer' as const,
  customerId: CUST_1,
  sessionId: SESSION_1,
};

function makeSupportAdapter(
  confirmation: SupportTicketConfirmationRecord | null,
  overrides: Partial<ChatbotSupportAdapter> = {},
): ChatbotSupportAdapter {
  return {
    listCustomerTickets: vi.fn(async (customerId) =>
      [
        { id: 'tkt-1', customerId: CUST_1, subject: 'Album query', status: 'Open', createdAt: '2026-12-20T00:00:00.000Z', internalNotes: 'hidden' },
        { id: 'tkt-2', customerId: CUST_2, subject: 'Other ticket', status: 'Open', createdAt: '2026-12-20T00:00:00.000Z' },
      ].filter((t) => t.customerId === customerId),
    ),
    getCustomerTicketById: vi.fn(async (customerId, id) =>
      id === 'tkt-1' && customerId === CUST_1
        ? { id: 'tkt-1', customerId: CUST_1, subject: 'Album query', status: 'Open', createdAt: '2026-12-20T00:00:00.000Z' }
        : null,
    ),
    getConfirmation: vi.fn(async () => confirmation),
    consumeConfirmationAndCreateTicket: vi.fn(async () => ({
      createdTicketId: 'tkt-new',
      status: 'Open',
    })),
    cancelConfirmation: vi.fn(async () => true),
    ...overrides,
  };
}

describe('ChatbotFaqService', () => {
  it('matches exact questions, ranks keywords, excludes inactive FAQs, and handles low confidence', async () => {
    const service = new ChatbotFaqService(makeFaqRepo());

    const exact = await service.findMatchingFaqs('How do I become a campus ambassador?');
    expect(exact.matched).toBe(true);
    expect(exact.best?.matchType).toBe('exact');
    expect(exact.best?.faq.id).toBe('faq-1');

    const keyword = await service.findMatchingFaqs('upi payment options');
    expect(keyword.matched).toBe(true);
    expect(keyword.best?.faq.id).toBe('faq-2');

    const inactive = await service.findMatchingFaqs('Secret inactive FAQ');
    expect(inactive.matches.map((m) => m.faq.id)).not.toContain('faq-inactive');

    const low = await service.findMatchingFaqs('completely unrelated astronomy question');
    expect(low.matched).toBe(false);
    expect(low.best).toBeNull();
  });

  it('returns empty safely when repository is missing', async () => {
    const service = new ChatbotFaqService(undefined);
    expect(await service.findMatchingFaqs('payment methods')).toEqual({
      matched: false,
      best: null,
      matches: [],
    });
  });
});

describe('ChatbotSupportService confirmation & ownership', () => {
  const validConfirmation: SupportTicketConfirmationRecord = {
    id: CONFIRM_1,
    customerId: CUST_1,
    sessionId: SESSION_1,
    payloadHash: hashSupportTicketPayload(sampleTicket),
    ticket: sampleTicket,
    expiresAt: '2027-01-01T00:00:00.000Z',
    usedAt: null,
    cancelledAt: null,
  };

  it('prepares a preview requiring explicit confirmation and blocks guests', () => {
    const service = new ChatbotSupportService(makeSupportAdapter(validConfirmation));

    const guest = service.prepareTicket(sampleTicket, {
      isAuthenticated: false,
      portalRole: null,
      customerId: null,
      sessionId: SESSION_1,
    });
    expect(guest.ok).toBe(false);
    expect(guest.errorCode).toBe('unauthenticated');

    const prepared = service.prepareTicket(sampleTicket, custAuth);
    expect(prepared.ok).toBe(true);
    expect(prepared.data?.requiresExplicitConfirmation).toBe(true);
  });

  it('creates ticket only with valid, unexpired, single-use, session- and payload-bound confirmation', async () => {
    const adapter = makeSupportAdapter(validConfirmation);
    const service = new ChatbotSupportService(adapter);
    const now = Date.parse('2026-12-29T00:00:00.000Z');

    const ok = await service.confirmTicketCreation(
      { confirmationId: CONFIRM_1, sessionId: SESSION_1, idempotencyKey: IDEMP_1, explicitlyConfirmed: true },
      sampleTicket,
      custAuth,
      now,
    );
    expect(ok.ok).toBe(true);
    expect(ok.data?.ticketId).toBe('tkt-new');

    // Cross-session rejection
    const crossSession = await service.confirmTicketCreation(
      { confirmationId: CONFIRM_1, sessionId: SESSION_2, idempotencyKey: IDEMP_1, explicitlyConfirmed: true },
      sampleTicket,
      custAuth,
      now,
    );
    expect(crossSession.ok).toBe(false);
    expect(crossSession.errorCode).toBe('forbidden');

    // Changed payload rejection
    const changed = await service.confirmTicketCreation(
      { confirmationId: CONFIRM_1, sessionId: SESSION_1, idempotencyKey: IDEMP_1, explicitlyConfirmed: true },
      { ...sampleTicket, subject: 'Tampered subject!' },
      custAuth,
      now,
    );
    expect(changed.ok).toBe(false);
    expect(changed.errorCode).toBe('payload_mismatch');

    // Expired confirmation rejection
    const expired = await new ChatbotSupportService(
      makeSupportAdapter({ ...validConfirmation, expiresAt: '2026-01-01T00:00:00.000Z' }),
    ).confirmTicketCreation(
      { confirmationId: CONFIRM_1, sessionId: SESSION_1, idempotencyKey: IDEMP_1, explicitlyConfirmed: true },
      sampleTicket,
      custAuth,
      now,
    );
    expect(expired.errorCode).toBe('confirmation_expired');

    // Already-used confirmation rejection
    const used = await new ChatbotSupportService(
      makeSupportAdapter({ ...validConfirmation, usedAt: '2026-12-28T00:00:00.000Z' }),
    ).confirmTicketCreation(
      { confirmationId: CONFIRM_1, sessionId: SESSION_1, idempotencyKey: IDEMP_1, explicitlyConfirmed: true },
      sampleTicket,
      custAuth,
      now,
    );
    expect(used.errorCode).toBe('confirmation_used');

    // Duplicate idempotency rejection
    const dup = await new ChatbotSupportService(
      makeSupportAdapter(validConfirmation, {
        consumeConfirmationAndCreateTicket: vi.fn(async () => ({
          duplicate: true as const,
          createdTicketId: 'tkt-existing',
        })),
      }),
    ).confirmTicketCreation(
      { confirmationId: CONFIRM_1, sessionId: SESSION_1, idempotencyKey: IDEMP_1, explicitlyConfirmed: true },
      sampleTicket,
      custAuth,
      now,
    );
    expect(dup.errorCode).toBe('duplicate_submission');
  });

  it('keeps live ticket creation disabled when adapter is missing and isolates customer tickets', async () => {
    const missing = new ChatbotSupportService(undefined);
    const res = await missing.confirmTicketCreation(
      { confirmationId: CONFIRM_1, sessionId: SESSION_1, idempotencyKey: IDEMP_1, explicitlyConfirmed: true },
      sampleTicket,
      custAuth,
    );
    expect(res.errorCode).toBe('service_unavailable');

    expect(
      sanitizeSupportTicket(
        { id: 'tkt-2', customerId: CUST_2, subject: 'Secret', status: 'Open', createdAt: '2026-12-20T00:00:00.000Z' },
        CUST_1,
      ),
    ).toBeNull();

    const service = new ChatbotSupportService(makeSupportAdapter(validConfirmation));
    const list = await service.listCustomerTickets(custAuth);
    expect(list.data).toHaveLength(1);
    expect(JSON.stringify(list.data)).not.toContain('internalNotes');
  });
});

describe('ChatbotAmbassadorService', () => {
  const adapter: ChatbotAmbassadorAdapter = {
    getCustomerApplicationStatus: vi.fn(async (customerId) =>
      customerId === CUST_1
        ? {
            id: 'app-1',
            customerId: CUST_1,
            status: 'Pending',
            submittedAt: '2026-12-20',
            reviewNotes: 'internal admin note',
            password: 'never-expose',
          }
        : null,
    ),
  };

  it('serves programme guidance from approved FAQs and enforces ownership on application status', async () => {
    const service = new ChatbotAmbassadorService(adapter);

    const programme = await service.handleAmbassadorIntent(
      'How do I become a campus ambassador?',
      { isAuthenticated: false, portalRole: null, customerId: null },
      'Apply on the Apply Ambassador page.',
    );
    expect(programme.requiresAuth).toBe(false);
    expect(programme.reply).toContain('Apply Ambassador');

    const guestStatus = await service.handleAmbassadorIntent(
      'What is my application status?',
      { isAuthenticated: false, portalRole: null, customerId: null },
    );
    expect(guestStatus.requiresAuth).toBe(true);
    expect(guestStatus.application).toBeNull();

    const ownStatus = await service.handleAmbassadorIntent('What is my application status?', {
      isAuthenticated: true,
      portalRole: 'customer',
      customerId: CUST_1,
    });
    expect(ownStatus.application?.status).toBe('Pending');
    expect(ownStatus.reply).not.toContain('internal admin note');
    expect(JSON.stringify(ownStatus)).not.toContain('never-expose');

    expect(
      sanitizeAmbassadorApplication(
        { id: 'app-2', customerId: CUST_2, status: 'Approved', submittedAt: '2026-12-10' },
        CUST_1,
      ),
    ).toBeNull();
  });
});

describe('ChatbotService integration (FAQ, uploads, ambassador)', () => {
  it('serves photo upload rules from verified contract and skips Groq', async () => {
    const generateReply = vi.fn();
    const service = new ChatbotService({
      config: parseChatbotConfig({ CHATBOT_ENABLED: 'true', GROQ_MODEL: DEFAULT_GROQ_MODEL }),
      faqService: new ChatbotFaqService(makeFaqRepo()),
      ambassadorService: new ChatbotAmbassadorService(),
      llmProvider: {
        name: 'groq',
        model: DEFAULT_GROQ_MODEL,
        isAvailable: () => true,
        generateReply,
      },
    });

    const upload = await service.handleMessage('Which image formats are supported for upload?', {
      owner: { customerId: null, guestTokenHash: 'guest' },
      isAuthenticated: false,
    });
    expect(upload.source).toBe('rule');
    expect(upload.reply).toContain('JPEG, PNG, or WebP');
    expect(upload.reply).toContain('5 MB');

    const faq = await service.handleMessage('What payment methods are accepted?', {
      owner: { customerId: null, guestTokenHash: 'guest' },
      isAuthenticated: false,
    });
    expect(faq.source).toBe('faq');
    expect(generateReply).not.toHaveBeenCalled();
  });
});
