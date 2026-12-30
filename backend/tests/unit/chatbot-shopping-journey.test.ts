import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import { ChatbotFaqService } from '../../src/services/chatbot/faq.service';
import { sanitizeCustomerOrder } from '../../src/services/chatbot/order.adapter';
import { ChatbotShoppingJourneyService } from '../../src/services/chatbot/shopping-journey.service';
import { DEFAULT_GROQ_MODEL } from '../../src/types/chatbot.types';

const CUST_1 = '11111111-1111-4111-8111-111111111111';
const CUST_2 = '22222222-2222-4222-8222-222222222222';
const SESSION_1 = '33333333-3333-4333-8333-333333333333';
const ORDER_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('Task 08C gap closure (strict FAQ approval + versioned order stages)', () => {
  it('fails closed when FAQ approved flag is missing or false', async () => {
    const faqService = new ChatbotFaqService({
      createSession: vi.fn(),
      listSessions: vi.fn(async () => []),
      verifySessionOwnership: vi.fn(async () => null),
      getConversationHistory: vi.fn(async () => []),
      saveMessage: vi.fn(),
      listActiveFaqs: vi.fn(async () => [
        {
          id: 'missing-approval',
          category: 'delivery',
          question: 'How long is delivery?',
          answer: 'Unverified missing approval flag',
          keywords: ['delivery'],
          priority: 10,
          active: true,
          createdAt: '',
          updatedAt: '',
        } as unknown as import('../../src/types/chatbot.types').ChatbotFaqRecord,
      ]),
      recordFeedback: vi.fn(),
    });

    const result = await faqService.findMatchingFaqs('How long is delivery?');
    expect(result.matched).toBe(false);
    expect(result.matches).toEqual([]);
  });

  it('resolves stageIndex via schemaVersion inside sanitizeCustomerOrder', () => {
    const base = {
      id: ORDER_1,
      orderNumber: 'MP-AAAAAAAA',
      customerId: CUST_1,
      createdAt: '2026-12-20T00:00:00.000Z',
      status: 'Placeholder',
    };
    expect(sanitizeCustomerOrder({ ...base, stageIndex: 7, schemaVersion: 'v2_0_8' }, CUST_1)?.status).toBe('Delivery');
    expect(sanitizeCustomerOrder({ ...base, stageIndex: 8, schemaVersion: 'v2_0_8' }, CUST_1)?.status).toBe('Delivered');
    expect(sanitizeCustomerOrder({ ...base, stageIndex: 7, schemaVersion: 'v1_0_7' }, CUST_1)?.status).toBe('Delivered');
    expect(sanitizeCustomerOrder({ ...base, stageIndex: 7, schemaVersion: 'unknown' }, CUST_1)).toBeNull();
  });
});

describe('Task 08D Cart, Wishlist, Registration, Referral & Checkout assistance', () => {
  const journey = new ChatbotShoppingJourneyService({
    cartAdapter: {
      getCustomerCart: vi.fn(async (cid) =>
        cid === CUST_1
          ? [{ productId: 'mp-frames-01', name: 'Test Frame', qty: 2, unitPriceInr: 399, inStock: true }]
          : [],
      ),
    },
    wishlistAdapter: {
      getCustomerWishlist: vi.fn(async (cid) =>
        cid === CUST_1
          ? [
              { productId: 'mp-frames-01', name: 'Test Frame', priceInr: 399, inStock: true, pagePath: '/products/mp-frames-01' },
              { productId: 'mp-albums-01', name: 'Test Album', priceInr: 2500, inStock: true, pagePath: '/products/mp-albums-01' },
            ]
          : [],
      ),
    },
  });

  it('isolates cart & wishlist, blocks guests, and enforces required customization/photos on add', async () => {
    const guest = { isAuthenticated: false, portalRole: null, customerId: null, sessionId: null };
    const c1 = { isAuthenticated: true, portalRole: 'customer' as const, customerId: CUST_1, sessionId: SESSION_1 };
    const c2 = { isAuthenticated: true, portalRole: 'customer' as const, customerId: CUST_2, sessionId: SESSION_1 };

    expect((await journey.handleCartEnquiry(guest)).requiresAuth).toBe(true);
    const ownCart = await journey.handleCartEnquiry(c1);
    expect(ownCart.cartSummary?.catalogueSubtotalInr).toBe(798);
    expect(ownCart.cartSummary?.finalCheckoutTotalAvailable).toBe(false);
    expect((await journey.handleCartEnquiry(c2)).cartSummary?.itemCount).toBe(0);

    const missingOpts = journey.prepareCartAction(
      { action: 'add', productId: 'mp-albums-01', qty: 1, hasRequiredCustomization: false, hasRequiredPhotoSubmission: false },
      c1,
    );
    expect(missingOpts.actionPreview).toBeUndefined();

    const preview = journey.prepareCartAction(
      { action: 'add', productId: 'mp-albums-01', qty: 1, hasRequiredCustomization: true, hasRequiredPhotoSubmission: true },
      c1,
    );
    expect(preview.actionPreview?.requiresExplicitConfirmation).toBe(true);
    expect(preview.actionPreview?.executionEnabled).toBe(false);

    const wishBudget = await journey.handleWishlistEnquiry(c1, 500);
    expect(wishBudget.wishlistItems).toHaveLength(1);
    expect((await journey.handleWishlistEnquiry(c2)).wishlistItems).toEqual([]);
  });

  it('routes registration, password recovery, referral, checkout, cart and wishlist through main ChatbotService without Groq', async () => {
    const generateReply = vi.fn();
    const chatbot = new ChatbotService({
      config: parseChatbotConfig({ CHATBOT_ENABLED: 'true', GROQ_MODEL: DEFAULT_GROQ_MODEL }),
      shoppingJourneyService: journey,
      llmProvider: { name: 'groq', model: DEFAULT_GROQ_MODEL, isAvailable: () => true, generateReply },
    });

    const ctx = {
      owner: { customerId: CUST_1, guestTokenHash: null },
      isAuthenticated: true,
      portalRole: 'customer' as const,
      sessionId: SESSION_1,
    };

    expect((await chatbot.handleMessage('What is in my cart?', ctx)).source).toBe('database');
    expect((await chatbot.handleMessage('Show my wishlist', ctx)).source).toBe('database');
    expect((await chatbot.handleMessage('I forgot my password', ctx)).reply.toLowerCase()).toContain('not currently enabled');
    expect((await chatbot.handleMessage('Can I add a referral code after registration?', ctx)).reply.toLowerCase()).toContain('cannot be added retroactively');
    expect((await chatbot.handleMessage('How do I proceed to checkout?', ctx)).reply.toLowerCase()).toContain('test payment mode');
    expect(generateReply).not.toHaveBeenCalled();
  });
});
