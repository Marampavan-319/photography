import { describe, expect, it, vi } from 'vitest';
import { parseChatbotConfig } from '../../src/config/chatbot.config';
import {
  CHATBOT_CATALOGUE_LIMITS,
  chatbotCatalogueSearchSchema,
  sanitizePublicProduct,
  type ChatbotCatalogueAdapter,
} from '../../src/services/chatbot/catalogue.adapter';
import {
  ChatbotCatalogueService,
  extractCatalogueQuery,
} from '../../src/services/chatbot/catalogue.service';
import { ChatbotService } from '../../src/services/chatbot/chatbot.service';
import { DEFAULT_GROQ_MODEL } from '../../src/types/chatbot.types';

const SAMPLE_PRODUCTS = [
  {
    id: 'mp-frames-01',
    name: 'Classic Walnut Frame',
    category: 'Frames',
    description: 'Hand-finished walnut frame for birthday and family gifts',
    published: true,
    isCombo: false,
    pagePath: '/products/mp-frames-01',
    tags: ['birthday', 'gift', 'frame'],
    variants: [
      { sku: 'frm-8x12', label: '12 × 8', size: '12 × 8', price: 399, currency: 'INR', inStock: true, active: true },
      { sku: 'frm-16x12', label: '16 × 12', size: '16 × 12', price: 699, currency: 'INR', inStock: false, active: true },
      { sku: 'frm-hidden', label: 'Secret', size: 'Hidden', price: 1, currency: 'INR', inStock: true, active: false },
    ],
  },
  {
    id: 'mp-albums-01',
    name: 'Royal Silk Wedding Album',
    category: 'Albums',
    description: 'Archival layflat wedding album',
    published: true,
    isCombo: false,
    pagePath: '/products/mp-albums-01',
    tags: ['wedding', 'album'],
    variants: [
      { sku: 'alb-sig', label: 'Signature', size: 'Signature', price: 3499, currency: 'INR', inStock: true, active: true },
    ],
  },
  {
    id: 'mp-combo-01',
    name: 'Birthday Keepsake Combo',
    category: 'Combo Collection',
    description: 'Curated combo package for birthday gifts',
    published: true,
    isCombo: true,
    pagePath: '/combos/mp-combo-01',
    tags: ['birthday', 'combo', 'gift'],
    variants: [
      { sku: 'cmb-1', label: 'Standard', size: 'Standard', price: 1999, currency: 'INR', inStock: true, active: true },
    ],
  },
  {
    id: 'mp-draft-99',
    name: 'Unpublished Draft Item',
    category: 'Frames',
    description: 'Internal draft only',
    published: false,
    isCombo: false,
    pagePath: '/products/mp-draft-99',
    tags: ['draft'],
    variants: [
      { sku: 'drf-1', label: 'Draft', size: 'Draft', price: 9999, currency: 'INR', inStock: true, active: true },
    ],
  },
];

function makeAdapter(overrides: Partial<ChatbotCatalogueAdapter> = {}): ChatbotCatalogueAdapter {
  return {
    listPublishedProducts: vi.fn(async (input) =>
      SAMPLE_PRODUCTS.filter((p) => {
        if (input.category && p.category !== input.category) return false;
        if (input.query) {
          const q = input.query.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            (p.description ?? '').toLowerCase().includes(q)
          );
        }
        return true;
      }),
    ),
    getPublishedProductById: vi.fn(async (id) => SAMPLE_PRODUCTS.find((p) => p.id === id) ?? null),
    getPricingSettings: vi.fn(async () => ({ gstRate: 0.12, estimatedDispatch: '4-5 business days', currency: 'INR' })),
    ...overrides,
  };
}

describe('ChatbotCatalogueAdapter & sanitization', () => {
  it('excludes unpublished products and inactive variants', () => {
    expect(sanitizePublicProduct(SAMPLE_PRODUCTS[3])).toBeNull();
    const frame = sanitizePublicProduct(SAMPLE_PRODUCTS[0]);
    expect(frame).not.toBeNull();
    expect(frame?.variants).toHaveLength(2);
    expect(frame?.variants.map((v) => v.sku)).not.toContain('frm-hidden');
  });

  it('rejects invalid search inputs and enforces max result limits', () => {
    expect(chatbotCatalogueSearchSchema.safeParse({ limit: 5 }).success).toBe(true);
    expect(chatbotCatalogueSearchSchema.safeParse({ limit: CHATBOT_CATALOGUE_LIMITS.maxResults + 1 }).success).toBe(false);
    expect(chatbotCatalogueSearchSchema.safeParse({ query: 'a'.repeat(81) }).success).toBe(false);
    expect(chatbotCatalogueSearchSchema.safeParse({ extra: 'nope' }).success).toBe(false);
  });

  it('extracts category, productId, combo flag and occasion from messages', () => {
    expect(extractCatalogueQuery('Show me photo frames')).toMatchObject({ category: 'Frames', isComboRequest: false });
    expect(extractCatalogueQuery('What photography combos are available?')).toMatchObject({
      category: 'Combo Collection',
      isComboRequest: true,
    });
    expect(extractCatalogueQuery('How much is mp-albums-01?')).toMatchObject({ productId: 'mp-albums-01' });
    expect(extractCatalogueQuery('Suggest a birthday gift')).toMatchObject({ occasion: 'birthday' });
  });
});

describe('ChatbotCatalogueService', () => {
  it('searches products, categories, details, variants, sizes, pricing, availability, recommendations and combos', async () => {
    const service = new ChatbotCatalogueService(makeAdapter());

    const search = await service.searchProducts('walnut');
    expect(search.map((p) => p.id)).toEqual(['mp-frames-01']);

    const byCat = await service.searchByCategory('Frames');
    expect(byCat.map((p) => p.id)).toEqual(['mp-frames-01']); // draft excluded

    const details = await service.getProductDetails('mp-frames-01');
    expect(details?.pagePath).toBe('/products/mp-frames-01');

    const variants = await service.getProductVariants('mp-frames-01');
    expect(variants).toHaveLength(2);

    const sizes = await service.getProductSizes('mp-frames-01');
    expect(sizes).toEqual(['12 × 8', '16 × 12']);

    const pricing = await service.getProductPricing('mp-albums-01');
    expect(pricing?.product.minPrice).toBe(3499);
    expect(pricing?.settings?.gstRate).toBe(0.12);

    const avail = await service.getProductAvailability('mp-frames-01');
    expect(avail?.inStock).toBe(true);
    expect(avail?.availableVariants).toEqual(['12 × 8']);

    const recs = await service.recommendProducts('birthday');
    expect(recs.every((p) => p.inStock)).toBe(true);
    expect(recs.map((p) => p.id)).toContain('mp-frames-01');

    const combos = await service.listCombos();
    expect(combos.map((p) => p.id)).toEqual(['mp-combo-01']);
  });

  it('returns empty results and null for invalid or unpublished product IDs', async () => {
    const service = new ChatbotCatalogueService(makeAdapter());
    expect(await service.searchProducts('nonexistent-xyz')).toEqual([]);
    expect(await service.getProductDetails('../secret')).toBeNull();
    expect(await service.getProductDetails('mp-draft-99')).toBeNull();
  });

  it('requests clarification for ambiguous "this product" price enquiry', async () => {
    const service = new ChatbotCatalogueService(makeAdapter());
    const result = await service.handleProductIntent('price_enquiry', 'How much does this product cost?');
    expect(result.ambiguous).toBe(true);
    expect(result.reply.toLowerCase()).toContain('which product');
  });

  it('returns honest unavailable fallback when adapter is missing, throws, or returns invalid rows', async () => {
    const noAdapter = new ChatbotCatalogueService(undefined);
    const missing = await noAdapter.handleProductIntent('price_enquiry', 'price of mp-frames-01');
    expect(missing.fallbackUsed).toBe(true);
    expect(missing.reply).not.toMatch(/INR\s*\d+/);

    const throwing = new ChatbotCatalogueService(
      makeAdapter({
        listPublishedProducts: vi.fn(async () => {
          throw new Error('DB down');
        }),
      }),
    );
    const errResult = await throwing.handleProductIntent('product_search', 'show frames');
    expect(errResult.fallbackUsed).toBe(true);
    expect(errResult.products).toEqual([]);

    const malformed = new ChatbotCatalogueService(
      makeAdapter({
        listPublishedProducts: vi.fn(async () => [{ bad: 'row' }, null, 42]),
      }),
    );
    const badResult = await malformed.handleProductIntent('product_search', 'show products');
    expect(badResult.products).toEqual([]);
  });

  it('distinguishes catalogue price from final checkout quote including GST', async () => {
    const service = new ChatbotCatalogueService(makeAdapter());
    const result = await service.handleProductIntent('price_enquiry', 'What is the price of mp-albums-01?');
    expect(result.reply).toContain('INR 3499');
    expect(result.reply.toLowerCase()).toContain('final checkout quote');
  });
});

describe('ChatbotService integration with ChatbotCatalogueService', () => {
  it('routes product intents deterministically to catalogue adapter without calling Groq', async () => {
    const generateReply = vi.fn();
    const chatbot = new ChatbotService({
      config: parseChatbotConfig({ CHATBOT_ENABLED: 'true', GROQ_MODEL: DEFAULT_GROQ_MODEL }),
      catalogueService: new ChatbotCatalogueService(makeAdapter()),
      llmProvider: {
        name: 'groq',
        model: DEFAULT_GROQ_MODEL,
        isAvailable: () => true,
        generateReply,
      },
    });

    const result = await chatbot.handleMessage('show me photo frames', {
      owner: { customerId: null, guestTokenHash: 'guest' },
      isAuthenticated: false,
    });

    expect(result.source).toBe('database');
    expect(result.reply).toContain('Classic Walnut Frame');
    expect(result.reply).not.toContain('Unpublished Draft Item');
    expect(generateReply).not.toHaveBeenCalled();
  });
});
