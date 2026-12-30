import { describe, expect, it } from 'vitest';
import { sanitizePublicProduct, type PublicChatbotProduct } from '../../src/services/chatbot/catalogue.adapter';
import { classifyIntent } from '../../src/services/chatbot/intent.service';
import {
  buildMultiProductBundles,
  buildProductComparison,
  buildSalesRecommendations,
} from '../../src/services/chatbot/sales-assistant.service';
import {
  extractSalesRequirements,
  mergeFollowUpRequirements,
} from '../../src/services/chatbot/sales-requirements.util';

// Clearly labeled TEST FIXTURES only — never inserted into any live database.
const TEST_FIXTURES: PublicChatbotProduct[] = [
  sanitizePublicProduct({
    id: 'mp-polaroids-test',
    name: 'Test Polaroid Set',
    category: 'Polaroids',
    description: 'Set of matte polaroid prints for birthdays and friends',
    published: true,
    isCombo: false,
    pagePath: '/products/mp-polaroids-test',
    tags: ['birthday', 'friendship', 'gift'],
    variants: [
      { sku: 'pol-10', label: '10 Photos', size: '10 Photos', price: 250, currency: 'INR', inStock: true, stockCount: 5, active: true, photoCapacity: 10 },
    ],
  })!,
  sanitizePublicProduct({
    id: 'mp-frames-test',
    name: 'Test Studio Frame',
    category: 'Frames',
    description: 'Solid frame suitable for gifts',
    published: true,
    isCombo: false,
    pagePath: '/products/mp-frames-test',
    tags: ['family', 'gift'],
    customizationOptions: ['Mat finish', 'Personal note'],
    variants: [
      { sku: 'frm-8x12', label: '8 × 12', size: '8×12', price: 240, currency: 'INR', inStock: true, stockCount: 3, active: true },
      { sku: 'frm-12x18', label: '12 × 18', size: '12×18', price: 650, currency: 'INR', inStock: true, stockCount: 2, active: true },
      { sku: 'frm-oos', label: 'OOS Size', size: '16×20', price: 150, currency: 'INR', inStock: false, stockCount: 0, active: true },
    ],
  })!,
  sanitizePublicProduct({
    id: 'mp-album-test',
    name: 'Test Wedding Album',
    category: 'Albums',
    description: 'Layflat archival wedding album',
    published: true,
    isCombo: false,
    pagePath: '/products/mp-album-test',
    tags: ['wedding'],
    customizationOptions: ['Gold-foil monogram'],
    supportedPhotoCounts: [80, 100, 150, 200],
    maxPhotoCapacity: 200,
    variants: [
      { sku: 'alb-80', label: '80 Photos', size: 'A4', price: 1200, currency: 'INR', inStock: true, stockCount: 4, active: true, photoCapacity: 80 },
      { sku: 'alb-150', label: '150 Photos', size: 'A3', price: 2400, currency: 'INR', inStock: true, stockCount: 2, active: true, photoCapacity: 150 },
    ],
  })!,
  sanitizePublicProduct({
    id: 'mp-combo-bday',
    name: 'Test Birthday Combo',
    category: 'Combo Collection',
    description: 'Curated birthday bundle',
    published: true,
    isCombo: true,
    pagePath: '/combos/mp-combo-bday',
    tags: ['birthday', 'gift'],
    comboContents: [
      { name: 'Mini Frame', qty: 1, inStock: true },
      { name: 'Polaroid Prints', qty: 5, inStock: true },
    ],
    variants: [
      { sku: 'cmb-bday', label: 'Budget Combo', size: 'Standard', price: 480, currency: 'INR', inStock: true, stockCount: 4, active: true },
    ],
  })!,
  sanitizePublicProduct({
    id: 'mp-combo-unknown',
    name: 'Test Unknown Stock Combo',
    category: 'Combo Collection',
    description: 'Combo with unverified component stock',
    published: true,
    isCombo: true,
    pagePath: '/combos/mp-combo-unknown',
    tags: ['family'],
    comboContents: [{ name: 'Wall Frame', qty: 1 }], // missing inStock => unknown
    variants: [
      { sku: 'cmb-unk', label: 'Standard', size: 'Standard', price: 450, currency: 'INR', inStock: true, active: true },
    ],
  })!,
];

describe('Sales requirement extraction (Indian currency & non-money guards)', () => {
  it('parses common Indian currency expressions and ranges', () => {
    expect(extractSalesRequirements('I have 250 rupees').maxBudget).toBe(250);
    expect(extractSalesRequirements('Suggest a gift ₹250').maxBudget).toBe(250);
    expect(extractSalesRequirements('Options Rs. 250').maxBudget).toBe(250);
    expect(extractSalesRequirements('Under 500').maxBudget).toBe(500);
    expect(extractSalesRequirements('Below 1000').maxBudget).toBe(1000);
    expect(extractSalesRequirements('Within 2k').maxBudget).toBe(2000);
    const range = extractSalesRequirements('Show combos between 300 and 800');
    expect(range.minBudget).toBe(300);
    expect(range.maxBudget).toBe(800);
    expect(range.comboPreference).toBe(true);
  });

  it('rejects negative and contradictory budgets', () => {
    expect(extractSalesRequirements('under -500').invalidBudgetReason).toBeDefined();
    expect(extractSalesRequirements('between 800 and 300').invalidBudgetReason).toBeDefined();
  });

  it('does not confuse photo count, frame dimensions, or quantity with budgets', () => {
    const photos = extractSalesRequirements('I have 150 photos');
    expect(photos.photoCount).toBe(150);
    expect(photos.maxBudget).toBeUndefined();

    const frame = extractSalesRequirements('I need a 12x18 frame');
    expect(frame.requiredSize).toBe('12×18');
    expect(frame.maxBudget).toBeUndefined();

    const qty = extractSalesRequirements('I need two frames within 1000');
    expect(qty.quantity).toBe(2);
    expect(qty.maxBudget).toBe(1000);
  });

  it('merges follow-up budget updates without losing previous category/combo context', () => {
    const turn1 = extractSalesRequirements('What combos are available?');
    const turn2 = mergeFollowUpRequirements(turn1, extractSalesRequirements('Show only those below 500'));
    expect(turn2.comboPreference).toBe(true);
    expect(turn2.maxBudget).toBe(500);
    const turn3 = mergeFollowUpRequirements(turn2, extractSalesRequirements('Which one is suitable for a birthday?'));
    expect(turn3.occasion).toBe('birthday');
    expect(turn3.maxBudget).toBe(500);
  });

  it('does not misclassify order tracking or support requests as product enquiries', () => {
    expect(classifyIntent('Track my order under 500').intent).toBe('order_tracking');
    expect(classifyIntent('Create support ticket for frame issue').intent).toBe('support_request');
  });
});

describe('Budget, combo, occasion, photo-capacity & comparison recommendations', () => {
  it('supports exact ₹250 boundary, excludes OOS variants, and rejects cheapest-variant baiting', () => {
    const exact250 = buildSalesRecommendations(
      TEST_FIXTURES,
      extractSalesRequirements('I have 250 rupees'),
    );
    expect(exact250.cards.map((c) => c.productId)).toEqual(
      expect.arrayContaining(['mp-polaroids-test', 'mp-frames-test']),
    );
    expect(exact250.cards.every((c) => (c.priceInr ?? Infinity) <= 250)).toBe(true);
    expect(exact250.reply.toLowerCase()).toContain('catalogue-price');

    // 12x18 costs 650, so budget 300 MUST NOT recommend mp-frames-test using its 240 variant.
    const variantTooHigh = buildSalesRecommendations(
      TEST_FIXTURES,
      extractSalesRequirements('I need a 12x18 frame under 300'),
    );
    expect(variantTooHigh.noMatch).toBe(true);
    expect(variantTooHigh.cards).toEqual([]);
  });

  it('handles combos, unknown component availability, and birthday suitability distinction', () => {
    const combos = buildSalesRecommendations(
      TEST_FIXTURES,
      extractSalesRequirements('Show combos below 500'),
    );
    expect(combos.cards.map((c) => c.productId)).toContain('mp-combo-bday');
    const unknownCombo = combos.cards.find((c) => c.productId === 'mp-combo-unknown');
    expect(unknownCombo?.stockStatus).toBe('unknown');

    const bday = buildSalesRecommendations(
      TEST_FIXTURES,
      extractSalesRequirements('Suggest a birthday gift below 500'),
    );
    const tagged = bday.cards.find((c) => c.productId === 'mp-polaroids-test');
    const untagged = bday.cards.find((c) => c.productId === 'mp-frames-test');
    expect(tagged?.recommendationReason).toContain('tagged for birthday');
    expect(untagged?.recommendationReason).toContain('no official birthday tag');
  });

  it('matches album photo capacity and compares 2-3 products accurately', () => {
    const cap150 = buildSalesRecommendations(
      TEST_FIXTURES,
      extractSalesRequirements('I have 150 photos'),
    );
    expect(cap150.cards.map((c) => c.productId)).toEqual(['mp-album-test']);
    expect(cap150.cards[0]?.selectedVariant).toBe('150 Photos');

    const cmp = buildProductComparison([TEST_FIXTURES[0]!, TEST_FIXTURES[2]!]);
    expect(cmp.cards).toHaveLength(2);
    expect(cmp.reply).toContain('Gold-foil monogram');
    expect(cmp.reply).toContain('up to 200 photos');

    const ambiguous = buildProductComparison([TEST_FIXTURES[0]!]);
    expect(ambiguous.ambiguous).toBe(true);
  });

  it('computes bounded multi-product budget combinations respecting stock and total budget', () => {
    const bundles = buildMultiProductBundles(TEST_FIXTURES, 2, 500);
    expect(bundles.length).toBeGreaterThanOrEqual(1);
    expect(bundles.length).toBeLessThanOrEqual(3);
    expect(bundles.every((b) => b.estimatedCatalogueTotal <= 500)).toBe(true);
    expect(bundles.every((b) => b.items.length === 2)).toBe(true);
  });
});
