import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import type { ChatbotRepository } from '../../src/repositories/chatbot.repository';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import {
  buildSanitizedFaqContext,
  ChatbotFaqService,
  isSafeCustomerNavigationPath,
} from '../../src/services/chatbot/faq.service';
import { mapVersionedChatbotOrderStage } from '../../src/services/chatbot/order.adapter';
import { DEFAULT_GROQ_MODEL, type ChatbotFaqRecord } from '../../src/types/chatbot.types';

const TEST_FAQS: Array<ChatbotFaqRecord & { approved?: boolean }> = [
  {
    id: 'faq-drive',
    category: 'uploads',
    question: 'How do I submit a Google Drive link?',
    answer: 'Paste a valid Google Drive link on supported album products.',
    keywords: ['google drive', 'drive link', 'album upload'],
    priority: 10,
    active: true,
    approved: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    id: 'faq-unapproved',
    category: 'delivery',
    question: 'What are your shipping charges?',
    answer: 'Unapproved draft policy should never leak.',
    keywords: ['shipping charges', 'delivery fee'],
    priority: 99,
    active: true,
    approved: false,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
  {
    id: 'faq-pii',
    category: 'support',
    question: 'How to contact care@mindfulphoto.in?',
    answer: 'Email care@mindfulphoto.in or call +91 98765 43210.',
    keywords: ['contact', 'support'],
    priority: 5,
    active: true,
    approved: true,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  },
];

function makeRepo(rows = TEST_FAQS): ChatbotRepository {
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

describe('Task 08C FAQ approval, navigation links & sanitized AI context', () => {
  it('excludes unapproved FAQ entries and sanitizes retrieved AI context', async () => {
    const service = new ChatbotFaqService(makeRepo());

    const unapproved = await service.findMatchingFaqs('What are your shipping charges?');
    expect(unapproved.matched).toBe(false);
    expect(unapproved.matches.map((m) => m.faq.id)).not.toContain('faq-unapproved');

    const contact = await service.findMatchingFaqs('How to contact care@mindfulphoto.in?');
    expect(contact.matched).toBe(true);
    const context = buildSanitizedFaqContext(contact.matches);
    expect(context[0]).not.toContain('care@mindfulphoto.in');
    expect(context[0]).not.toContain('98765 43210');
  });

  it('validates safe customer navigation paths and rejects unsafe/privileged paths', () => {
    expect(isSafeCustomerNavigationPath('/')).toBe(true);
    expect(isSafeCustomerNavigationPath('/products/mp-frames-01')).toBe(true);
    expect(isSafeCustomerNavigationPath('/combos/family-collection')).toBe(true);
    expect(isSafeCustomerNavigationPath('/profile?tab=orders')).toBe(true);
    expect(isSafeCustomerNavigationPath('/support#support')).toBe(true);
    expect(isSafeCustomerNavigationPath('/apply-ambassador')).toBe(true);

    expect(isSafeCustomerNavigationPath('https://evil.example/phish')).toBe(false);
    expect(isSafeCustomerNavigationPath('javascript:alert(1)')).toBe(false);
    expect(isSafeCustomerNavigationPath('/admin/dashboard')).toBe(false);
    expect(isSafeCustomerNavigationPath('/manufacturer/dashboard')).toBe(false);
    expect(isSafeCustomerNavigationPath('/ambassador/dashboard')).toBe(false);
    expect(isSafeCustomerNavigationPath('/products/../admin')).toBe(false);
  });

  it('serves known approved FAQ without calling Groq and falls back honestly on missing policies', async () => {
    const generateReply = vi.fn();
    const chatbot = new ChatbotService({
      config: parseChatbotConfig({ CHATBOT_ENABLED: 'true', GROQ_MODEL: DEFAULT_GROQ_MODEL }),
      faqService: new ChatbotFaqService(makeRepo()),
      llmProvider: {
        name: 'groq',
        model: DEFAULT_GROQ_MODEL,
        isAvailable: () => true,
        generateReply,
      },
    });

    const drive = await chatbot.handleMessage('How do I submit a Google Drive link?', {
      owner: { customerId: null, guestTokenHash: 'guest' },
      isAuthenticated: false,
    });
    expect(drive.source).toBe('faq');
    expect(drive.reply).toContain('Google Drive link');

    const missingDelivery = await chatbot.handleMessage('What are your shipping charges?', {
      owner: { customerId: null, guestTokenHash: 'guest' },
      isAuthenticated: false,
    });
    expect(missingDelivery.fallbackUsed).toBe(true);
    expect(missingDelivery.reply).not.toContain('Unapproved draft policy');
    expect(generateReply).not.toHaveBeenCalled();
  });
});

describe('Task 08C version-specific order stage mapping (0-7 vs 0-8)', () => {
  it('maps stage 7 correctly for v1 (Delivered) vs v2 (Delivery) and fails safely when unknown', () => {
    expect(mapVersionedChatbotOrderStage(7, 'v1_0_7')).toBe('Delivered');
    expect(mapVersionedChatbotOrderStage(8, 'v1_0_7')).toBeNull();

    expect(mapVersionedChatbotOrderStage(7, 'v2_0_8')).toBe('Delivery');
    expect(mapVersionedChatbotOrderStage(8, 'v2_0_8')).toBe('Delivered');
    expect(mapVersionedChatbotOrderStage(9, 'v2_0_8')).toBeNull();

    expect(mapVersionedChatbotOrderStage(7, 'unknown')).toBeNull();
    expect(mapVersionedChatbotOrderStage(-1, 'v2_0_8')).toBeNull();
  });
});
