import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import { ChatbotCatalogueService } from '../../src/services/chatbot/catalogue.service';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import { splitMultiIntentMessage } from '../../src/services/chatbot/multi-intent.service';
import {
  detectLanguage,
  extractMultilingualMaxBudget,
  getLocalizedTemplate,
  normalizeNativeNumerals,
} from '../../src/services/chatbot/multilingual.util';
import { ChatbotOrderService } from '../../src/services/chatbot/order.service';
import { ChatbotShoppingJourneyService } from '../../src/services/chatbot/shopping-journey.service';
import {
  SupabaseChatbotCartAdapter,
  SupabaseChatbotWishlistAdapter,
} from '../../src/services/chatbot/supabase-adapters';
import { DEFAULT_GROQ_MODEL } from '../../src/types/chatbot.types';
import { ServiceUnavailableError } from '../../src/utils/AppError';

const CUST_1 = '11111111-1111-4111-8111-111111111111';

describe('Multilingual detection, native numerals & budget extraction', () => {
  it('detects en, ta, te, hi, tanglish, hinglish, telugish, mixed, and explicit language requests', () => {
    expect(detectLanguage('Show me frames under 500').language).toBe('en');
    expect(detectLanguage('250 ரூபாய்க்குள் என்ன பொருட்கள் கிடைக்கும்?').language).toBe('ta');
    expect(detectLanguage('250 రూపాయలలో ఏ ఉత్పత్తులు అందుబాటులో ఉన్నాయి?').language).toBe('te');
    expect(detectLanguage('250 रुपये में कौन से प्रोडक्ट मिलेंगे?').language).toBe('hi');
    expect(detectLanguage('Enkitta 250 rupees irukku, enna product vangalam?').hint).toBe('tanglish');
    expect(detectLanguage('Mujhe ek album chahiye').hint).toBe('hinglish');
    expect(detectLanguage('Naaku frame kavali').hint).toBe('telugish');
    expect(detectLanguage('தமிழ் and తెలుగు').hint).toBe('mixed');
    expect(detectLanguage('Reply in Tamil please').language).toBe('ta');
    expect(detectLanguage('Reply in Hindi').explicitlyRequested).toBe(true);
  });

  it('normalizes Tamil/Telugu/Devanagari digits and extracts multilingual INR budgets', () => {
    expect(normalizeNativeNumerals('௨௫௦')).toBe('250');
    expect(normalizeNativeNumerals('౨౫౦')).toBe('250');
    expect(normalizeNativeNumerals('२५०')).toBe('250');

    expect(extractMultilingualMaxBudget('I have 250 rupees. What can I buy?')).toBe(250);
    expect(extractMultilingualMaxBudget('250 ரூபாய்க்குள் என்ன பொருட்கள் கிடைக்கும்?')).toBe(250);
    expect(extractMultilingualMaxBudget('250 రూపాయలలో ఏ ఉత్పత్తులు అందుబాటులో ఉన్నాయి?')).toBe(250);
    expect(extractMultilingualMaxBudget('250 रुपये में कौन से प्रोडक्ट मिलेंगे?')).toBe(250);
    expect(extractMultilingualMaxBudget('Enkitta 250 rupees irukku')).toBe(250);
    expect(extractMultilingualMaxBudget('I have 150 photos')).toBeUndefined();
  });

  it('provides localized deterministic templates without losing product names', () => {
    expect(getLocalizedTemplate('ta', 'greeting')).toContain('Mindful Photography');
    expect(getLocalizedTemplate('te', 'auth_required')).toContain('Customer');
    expect(getLocalizedTemplate('hi', 'quota_exhausted')).toContain('AI');
  });
});

describe('Multiple-intent splitting & limits', () => {
  it('splits distinct independent intents and preserves single-intent multi-parameter messages', () => {
    const compound = splitMultiIntentMessage('Show combos below 500 and track my order');
    expect(compound.isMultiIntent).toBe(true);
    expect(compound.segments).toHaveLength(2);

    const singleMultiParam = splitMultiIntentMessage(
      'I have 150 photos and a budget of 1000. Which album is suitable?',
    );
    expect(singleMultiParam.isMultiIntent).toBe(false);
    expect(singleMultiParam.segments).toHaveLength(1);

    const overLimit = splitMultiIntentMessage(
      'hello and show combos below 500 and track my order and show my wishlist',
    );
    expect(overLimit.segments.length).toBeLessThanOrEqual(3);
    expect(overLimit.truncated).toBe(true);
  });
});

describe('Independent authorization & unified multi-intent responses', () => {
  const testProducts = [
    {
      id: 'mp-combo-1',
      name: 'Test Combo',
      category: 'Combo Collection',
      published: true,
      isCombo: true,
      pagePath: '/combos/mp-combo-1',
      tags: ['gift'],
      comboContents: [{ name: 'Frame', qty: 1, inStock: true }],
      variants: [{ sku: 'cmb-1', label: 'Standard', size: 'Standard', price: 450, currency: 'INR', inStock: true, active: true }],
    },
  ];
  const testOrders = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      orderNumber: 'MP-AAAAAAAA',
      customerId: CUST_1,
      createdAt: '2026-12-20T00:00:00.000Z',
      status: 'Production',
      items: [{ name: 'Test Combo', qty: 1 }],
      stageHistory: [],
    },
  ];

  const chatbot = new ChatbotService({
    config: parseChatbotConfig({ CHATBOT_ENABLED: 'true', GROQ_MODEL: DEFAULT_GROQ_MODEL }),
    catalogueService: new ChatbotCatalogueService({
      listPublishedProducts: vi.fn(async () => testProducts),
      getPublishedProductById: vi.fn(async () => testProducts[0]!),
    }),
    orderService: new ChatbotOrderService({
      listCustomerOrders: vi.fn(async (cid) => testOrders.filter((o) => o.customerId === cid)),
      getCustomerOrderByRef: vi.fn(async () => null),
    }),
    shoppingJourneyService: new ChatbotShoppingJourneyService({
      wishlistAdapter: {
        getCustomerWishlist: vi.fn(async () => [
          { productId: 'mp-combo-1', name: 'Test Combo', priceInr: 450, inStock: true, pagePath: '/combos/mp-combo-1' },
        ]),
      },
    }),
  });

  it('authorizes public combos and blocks private order tracking in the same guest message', async () => {
    const res = await chatbot.handleMessage('Show combos below 500 and track my order', {
      owner: { customerId: null, guestTokenHash: 'guest' },
      isAuthenticated: false,
    });
    expect(res.partialFailure).toBe(true);
    expect(res.intentResults).toHaveLength(2);
    expect(res.reply).toContain('Test Combo');
    expect(res.orderSummaries).toBeUndefined();
    expect(res.requiresAuth).toBe(true);
    expect(res.metrics?.isMultiIntent).toBe(true);
  });

  it('returns both public combos and private order for authenticated customer', async () => {
    const res = await chatbot.handleMessage('Show combos below 500 and track my order', {
      owner: { customerId: CUST_1, guestTokenHash: null },
      isAuthenticated: true,
      portalRole: 'customer',
    });
    expect(res.partialFailure).toBe(false);
    expect(res.reply).toContain('Test Combo');
    expect(res.reply).toContain('Production');
  });

  it('returns localized Tamil greeting and metrics without logging raw text', async () => {
    const res = await chatbot.handleMessage('வணக்கம்', {
      owner: { customerId: null, guestTokenHash: 'guest' },
      isAuthenticated: false,
    });
    expect(res.detectedLanguage).toBe('ta');
    expect(res.reply).toContain('வணக்கம்');
    expect(res.metrics?.source).toBe('rule');
  });

  it('keeps concrete Supabase cart & wishlist adapters fail-closed when unverified', async () => {
    const cart = new SupabaseChatbotCartAdapter({ client: null, contractVerified: false });
    const wish = new SupabaseChatbotWishlistAdapter({ client: null, contractVerified: false });
    await expect(cart.getCustomerCart(CUST_1)).rejects.toThrow(ServiceUnavailableError);
    await expect(wish.getCustomerWishlist(CUST_1)).rejects.toThrow(ServiceUnavailableError);
  });
});
