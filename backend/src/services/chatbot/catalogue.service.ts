import type { ChatbotIntent } from '../../types/chatbot.types';
import {
  CHATBOT_CATALOGUE_LIMITS,
  chatbotCatalogueSearchSchema,
  chatbotPricingSettingsSchema,
  chatbotProductIdSchema,
  sanitizePublicProduct,
  type ChatbotCatalogueAdapter,
  type ChatbotPricingSettings,
  type PublicChatbotProduct,
  type StructuredChatbotProductCard,
} from './catalogue.adapter';
import {
  buildMultiProductBundles,
  buildProductComparison,
  buildSalesRecommendations,
} from './sales-assistant.service';
import {
  extractSalesRequirements,
  mergeFollowUpRequirements,
  type CustomerSalesRequirements,
} from './sales-requirements.util';

export interface CatalogueQueryExtraction {
  query?: string;
  category?: string;
  productId?: string;
  isComboRequest: boolean;
  occasion?: string;
}

export interface ChatbotCatalogueResponse {
  reply: string;
  groundedFacts: string[];
  products: PublicChatbotProduct[];
  cards?: StructuredChatbotProductCard[];
  followUpRequirements?: CustomerSalesRequirements;
  fallbackUsed: boolean;
  ambiguous?: boolean;
}

const CATEGORY_ALIASES: ReadonlyArray<{ keywords: readonly string[]; category: string }> = [
  { keywords: ['frame', 'frames', 'walnut'], category: 'Frames' },
  { keywords: ['album', 'albums', 'wedding album'], category: 'Albums' },
  { keywords: ['calendar', 'calendars', 'desk calendar'], category: 'Calendars' },
  { keywords: ['polaroid', 'polaroids'], category: 'Polaroids' },
  { keywords: ['mini album', 'mini albums'], category: 'Mini Albums' },
  { keywords: ['journal', 'journals', 'journal book'], category: 'Journal Books' },
  { keywords: ['combo', 'combos', 'package', 'packages', 'bundle'], category: 'Combo Collection' },
];

const OCCASION_KEYWORDS = ['birthday', 'wedding', 'anniversary', 'gift', 'family', 'teacher'] as const;

function formatPriceRange(product: PublicChatbotProduct): string {
  if (product.minPrice === null) {
    return 'Price unavailable';
  }
  if (product.maxPrice !== null && product.maxPrice > product.minPrice) {
    return `${product.currency} ${product.minPrice}–${product.maxPrice} (catalogue price; final checkout quote includes applicable GST)`;
  }
  return `${product.currency} ${product.minPrice} (catalogue price; final checkout quote includes applicable GST)`;
}

function summarizeProductLine(product: PublicChatbotProduct): string {
  const availability = product.inStock ? 'In stock' : 'Currently unavailable';
  const sizeText = product.sizes.length > 0 ? ` | Sizes: ${product.sizes.join(', ')}` : '';
  return `${product.name} (${product.id}) — ${product.category} | ${formatPriceRange(product)} | ${availability}${sizeText} | Link: ${product.pagePath}`;
}

export function extractCatalogueQuery(rawMessage: string): CatalogueQueryExtraction {
  const normalized = rawMessage.toLowerCase().replace(/\s+/g, ' ').trim();
  const idMatch = rawMessage.match(/\b(mp-[a-zA-Z0-9_-]+)\b/);
  const productId = idMatch?.[1];

  let category: string | undefined;
  let isComboRequest = false;
  for (const entry of CATEGORY_ALIASES) {
    if (entry.keywords.some((kw) => normalized.includes(kw))) {
      category = entry.category;
      isComboRequest = entry.category === 'Combo Collection';
      break;
    }
  }

  const occasion = OCCASION_KEYWORDS.find((kw) => normalized.includes(kw));

  const cleanedQuery = normalized
    .replace(/\b(?:show|me|what|are|the|is|available|products?|cost|price|much|how|does|this|in|stock|suggest|recommend|for|a|an|of|to|please|sizes?)\b/g, ' ')
    .replace(/[^\p{L}\p{N}\s_-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CHATBOT_CATALOGUE_LIMITS.maxQueryLength);

  return {
    query: cleanedQuery.length >= 2 ? cleanedQuery : undefined,
    category,
    productId,
    isComboRequest,
    occasion,
  };
}

/**
 * Grounded read-only catalogue service for the Customer Portal hybrid chatbot.
 * Never fabricates products, prices, stock counts, discounts, or checkout totals.
 */
export class ChatbotCatalogueService {
  private readonly adapter?: ChatbotCatalogueAdapter;

  constructor(adapter?: ChatbotCatalogueAdapter) {
    this.adapter = adapter;
  }

  public isAvailable(): boolean {
    return Boolean(this.adapter);
  }

  private async safeList(input: { query?: string; category?: string; limit?: number }): Promise<PublicChatbotProduct[]> {
    if (!this.adapter) {
      throw new Error('Catalogue adapter unavailable');
    }

    const validated = chatbotCatalogueSearchSchema.parse({
      query: input.query,
      category: input.category,
      limit: Math.min(input.limit ?? CHATBOT_CATALOGUE_LIMITS.maxResults, CHATBOT_CATALOGUE_LIMITS.maxResults),
    });

    const rows = await this.adapter.listPublishedProducts(validated);
    if (!Array.isArray(rows)) {
      throw new Error('Invalid catalogue response');
    }

    return rows
      .map(sanitizePublicProduct)
      .filter((product): product is PublicChatbotProduct => product !== null);
  }

  public async searchProducts(query: string, limit = CHATBOT_CATALOGUE_LIMITS.maxResults): Promise<PublicChatbotProduct[]> {
    return this.safeList({ query, limit });
  }

  public async searchByCategory(category: string, limit = CHATBOT_CATALOGUE_LIMITS.maxResults): Promise<PublicChatbotProduct[]> {
    return this.safeList({ category, limit });
  }

  public async getProductDetails(productId: string): Promise<PublicChatbotProduct | null> {
    if (!this.adapter) {
      throw new Error('Catalogue adapter unavailable');
    }
    const parsedId = chatbotProductIdSchema.safeParse(productId);
    if (!parsedId.success) {
      return null;
    }
    const raw = await this.adapter.getPublishedProductById(parsedId.data);
    return raw ? sanitizePublicProduct(raw) : null;
  }

  public async getProductVariants(productId: string) {
    const product = await this.getProductDetails(productId);
    return product ? product.variants : [];
  }

  public async getProductSizes(productId: string): Promise<string[]> {
    const product = await this.getProductDetails(productId);
    return product ? product.sizes : [];
  }

  public async getProductPricing(productId: string): Promise<{
    product: PublicChatbotProduct;
    settings: ChatbotPricingSettings | null;
  } | null> {
    const product = await this.getProductDetails(productId);
    if (!product) {
      return null;
    }
    let settings: ChatbotPricingSettings | null = null;
    if (this.adapter?.getPricingSettings) {
      const rawSettings = await this.adapter.getPricingSettings();
      const parsed = chatbotPricingSettingsSchema.safeParse(rawSettings);
      settings = parsed.success ? parsed.data : null;
    }
    return { product, settings };
  }

  public async getProductAvailability(productId: string): Promise<{
    productId: string;
    name: string;
    inStock: boolean;
    availableVariants: string[];
  } | null> {
    const product = await this.getProductDetails(productId);
    if (!product) {
      return null;
    }
    return {
      productId: product.id,
      name: product.name,
      inStock: product.inStock,
      availableVariants: product.variants.filter((v) => v.inStock).map((v) => v.label),
    };
  }

  public async listCombos(limit = CHATBOT_CATALOGUE_LIMITS.maxResults): Promise<PublicChatbotProduct[]> {
    const products = await this.safeList({ category: 'Combo Collection', limit });
    return products.filter((product) => product.isCombo || product.category === 'Combo Collection');
  }

  public async recommendProducts(occasion?: string, limit = CHATBOT_CATALOGUE_LIMITS.maxResults): Promise<PublicChatbotProduct[]> {
    const products = await this.safeList({ limit: CHATBOT_CATALOGUE_LIMITS.maxResults });
    const inStockProducts = products.filter((product) => product.inStock);
    if (!occasion) {
      return inStockProducts.slice(0, limit);
    }
    const lowerOccasion = occasion.toLowerCase();
    const matched = inStockProducts.filter(
      (product) =>
        product.tags.some((tag) => tag.toLowerCase().includes(lowerOccasion)) ||
        (product.description ?? '').toLowerCase().includes(lowerOccasion) ||
        product.name.toLowerCase().includes(lowerOccasion),
    );
    return (matched.length > 0 ? matched : inStockProducts).slice(0, limit);
  }

  public async handleProductIntent(
    intent: ChatbotIntent,
    rawMessage: string,
    previousRequirements?: CustomerSalesRequirements,
  ): Promise<ChatbotCatalogueResponse> {
    if (!this.adapter) {
      return {
        reply:
          'Live catalogue data is temporarily unavailable. I cannot provide unverified product prices, sizes, or stock right now.',
        groundedFacts: [],
        products: [],
        cards: [],
        fallbackUsed: true,
      };
    }

    const extracted = extractCatalogueQuery(rawMessage);
    const salesReq = mergeFollowUpRequirements(
      previousRequirements,
      extractSalesRequirements(rawMessage),
    );

    try {
      // Advanced sales flows: compare, multi-product bundles, budget, photo capacity, occasion
      if (salesReq.invalidBudgetReason) {
        return {
          reply: `Invalid budget: ${salesReq.invalidBudgetReason} Please provide a valid non-negative INR budget.`,
          groundedFacts: [],
          products: [],
          cards: [],
          followUpRequirements: salesReq,
          fallbackUsed: false,
        };
      }

      // If the customer asks for products within their budget without giving an amount, ask for it.
      if (
        !salesReq.hasBudgetConstraint &&
        !salesReq.category &&
        !salesReq.occasion &&
        !salesReq.comboPreference &&
        /\bbudget\b/i.test(rawMessage)
      ) {
        return {
          reply:
            'Sure! What is your budget in INR? For example, you can say "under 1000", "my budget is 2000", or "between 500 and 1500".',
          groundedFacts: [],
          products: [],
          cards: [],
          followUpRequirements: salesReq,
          fallbackUsed: false,
        };
      }

      if (salesReq.compareMode) {
        const pool = await this.safeList({ limit: CHATBOT_CATALOGUE_LIMITS.maxResults });
        const targets =
          salesReq.productIds.length >= 2
            ? pool.filter((p) => salesReq.productIds.includes(p.id))
            : pool;
        const comparison = buildProductComparison(targets);
        return {
          reply: comparison.reply,
          groundedFacts: [comparison.reply],
          products: targets.slice(0, 3),
          cards: comparison.cards,
          followUpRequirements: salesReq,
          fallbackUsed: false,
          ambiguous: comparison.ambiguous,
        };
      }

      if (salesReq.quantity && salesReq.quantity >= 2 && salesReq.maxBudget !== undefined) {
        const pool = await this.safeList({ limit: CHATBOT_CATALOGUE_LIMITS.maxResults });
        const bundles = buildMultiProductBundles(pool, salesReq.quantity, salesReq.maxBudget);
        if (bundles.length === 0) {
          return {
            reply: `No verified in-stock ${salesReq.quantity}-item combinations fit within INR ${salesReq.maxBudget} (catalogue price).`,
            groundedFacts: [],
            products: [],
            cards: [],
            followUpRequirements: salesReq,
            fallbackUsed: false,
          };
        }
        const lines = bundles.map(
          (b, i) =>
            `Option ${i + 1}: ${b.items.map((item) => `${item.name} (${item.variant}, INR ${item.unitPrice})`).join(' + ')} = estimated catalogue total INR ${b.estimatedCatalogueTotal}`,
        );
        return {
          reply: `Multi-product catalogue-price combinations (final checkout quote includes applicable GST):\n${lines.join('\n')}`,
          groundedFacts: lines,
          products: pool,
          followUpRequirements: salesReq,
          fallbackUsed: false,
        };
      }

      if (
        salesReq.hasBudgetConstraint ||
        salesReq.photoCount !== undefined ||
        salesReq.requiredSize !== undefined ||
        salesReq.customizationRequested ||
        (intent === 'product_recommendation' && (salesReq.occasion || salesReq.comboPreference))
      ) {
        const pool = await this.safeList({
          category: salesReq.comboPreference ? 'Combo Collection' : salesReq.category,
          limit: CHATBOT_CATALOGUE_LIMITS.maxResults,
        });
        const rec = buildSalesRecommendations(pool, salesReq);
        return {
          reply: rec.reply,
          groundedFacts: [rec.reply],
          products: pool,
          cards: rec.cards,
          followUpRequirements: salesReq,
          fallbackUsed: false,
          ambiguous: rec.ambiguous,
        };
      }
      if (intent === 'price_enquiry' || intent === 'product_availability') {
        if (extracted.productId) {
          const product = await this.getProductDetails(extracted.productId);
          if (!product) {
            return {
              reply: 'I could not find a published product matching that identifier.',
              groundedFacts: [],
              products: [],
              fallbackUsed: false,
            };
          }
          const line = summarizeProductLine(product);
          return {
            reply: line,
            groundedFacts: [line],
            products: [product],
            fallbackUsed: false,
          };
        }

        const matches = extracted.category
          ? await this.searchByCategory(extracted.category)
          : extracted.query
            ? await this.searchProducts(extracted.query)
            : await this.safeList({ limit: CHATBOT_CATALOGUE_LIMITS.maxResults });

        if (matches.length === 0) {
          return {
            reply: 'I could not find matching published products. Please share a product name or category.',
            groundedFacts: [],
            products: [],
            fallbackUsed: false,
          };
        }

        if (matches.length > 1 && /\bthis product\b/i.test(rawMessage)) {
          const options = matches.map((p) => `${p.name} (${p.id})`).join(', ');
          return {
            reply: `Which product do you mean? Available matches: ${options}.`,
            groundedFacts: matches.map((p) => `${p.name} (${p.id})`),
            products: matches,
            fallbackUsed: false,
            ambiguous: true,
          };
        }

        const lines = matches.map(summarizeProductLine);
        return {
          reply: lines.join('\n'),
          groundedFacts: lines,
          products: matches,
          fallbackUsed: false,
        };
      }

      if (intent === 'product_recommendation') {
        const recs = await this.recommendProducts(extracted.occasion);
        if (recs.length === 0) {
          return {
            reply: 'No published in-stock recommendations are currently available in the catalogue.',
            groundedFacts: [],
            products: [],
            fallbackUsed: false,
          };
        }
        const lines = recs.map(summarizeProductLine);
        return {
          reply: `Here are verified options from our catalogue:\n${lines.join('\n')}`,
          groundedFacts: lines,
          products: recs,
          fallbackUsed: false,
        };
      }

      // product_search
      const results = extracted.isComboRequest
        ? await this.listCombos()
        : extracted.category
          ? await this.searchByCategory(extracted.category)
          : extracted.query
            ? await this.searchProducts(extracted.query)
            : await this.safeList({ limit: CHATBOT_CATALOGUE_LIMITS.maxResults });

      if (results.length === 0) {
        return {
          reply: 'No published products matched your search. Try browsing another category.',
          groundedFacts: [],
          products: [],
          fallbackUsed: false,
        };
      }

      const lines = results.map(summarizeProductLine);
      return {
        reply: lines.join('\n'),
        groundedFacts: lines,
        products: results,
        fallbackUsed: false,
      };
    } catch {
      return {
        reply:
          'Live catalogue data is temporarily unavailable. I cannot provide unverified product details right now.',
        groundedFacts: [],
        products: [],
        fallbackUsed: true,
      };
    }
  }
}

export function createChatbotCatalogueService(
  adapter?: ChatbotCatalogueAdapter,
): ChatbotCatalogueService {
  return new ChatbotCatalogueService(adapter);
}
