import { z } from 'zod';

/**
 * Read-only catalogue contracts for the Customer Portal hybrid chatbot.
 *
 * Grounded on existing Pavan / Karthi repository contracts:
 * - `photo_catalogue_entities` (product, combo_collection, category metadata)
 * - `photo_v2_inventory` (active SKU price & availability)
 * - `photo_catalogue` (legacy published catalogue items)
 * - `photo_pricing_settings_v2` (public GST / dispatch settings)
 *
 * Do NOT expose unpublished products, internal supplier fields, or private identifiers.
 * Final checkout quotations belong strictly to `photo_quote_v2`, not chatbot logic.
 */

export const CHATBOT_CATALOGUE_LIMITS = {
  maxQueryLength: 80,
  maxCategoryLength: 60,
  maxResults: 5,
  maxVariantsPerProduct: 8,
} as const;

export const chatbotProductIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid product identifier');

export const chatbotCatalogueSearchSchema = z
  .object({
    query: z.string().trim().min(1).max(CHATBOT_CATALOGUE_LIMITS.maxQueryLength).optional(),
    category: z.string().trim().min(1).max(CHATBOT_CATALOGUE_LIMITS.maxCategoryLength).optional(),
    limit: z
      .number()
      .int()
      .min(1)
      .max(CHATBOT_CATALOGUE_LIMITS.maxResults)
      .default(CHATBOT_CATALOGUE_LIMITS.maxResults),
  })
  .strict();

export const chatbotVariantSchema = z.object({
  sku: z.string().min(1).max(160),
  label: z.string().min(1).max(120),
  size: z.string().min(1).max(80).optional(),
  price: z.number().nonnegative().finite(),
  currency: z.literal('INR').default('INR'),
  inStock: z.boolean(),
  stockCount: z.number().int().nonnegative().optional(),
  active: z.boolean(),
  photoCapacity: z.number().int().positive().optional(),
});

export const chatbotComboItemSchema = z.object({
  name: z.string().min(1).max(120),
  qty: z.number().int().min(1).max(99),
  inStock: z.boolean().optional(),
});

export const chatbotProductSchema = z.object({
  id: chatbotProductIdSchema,
  name: z.string().min(1).max(160),
  category: z.string().min(1).max(80),
  description: z.string().max(400).optional(),
  published: z.boolean(),
  isCombo: z.boolean().default(false),
  pagePath: z.string().regex(/^\/(?:products|combos)\/[a-zA-Z0-9_-]+$/),
  tags: z.array(z.string().max(40)).max(12).default([]),
  customizationOptions: z.array(z.string().max(120)).max(12).optional(),
  supportedPhotoCounts: z.array(z.number().int().positive()).max(12).optional(),
  minPhotoRequired: z.number().int().positive().optional(),
  maxPhotoCapacity: z.number().int().positive().optional(),
  imageUrl: z.string().max(300).nullable().optional(),
  comboContents: z.array(chatbotComboItemSchema).max(20).optional(),
  variants: z.array(chatbotVariantSchema).max(50).default([]),
});

export const chatbotPricingSettingsSchema = z.object({
  gstRate: z.number().min(0).max(1).finite().optional(),
  estimatedDispatch: z.string().max(120).optional(),
  currency: z.literal('INR').default('INR'),
});

export type ChatbotProductVariant = z.infer<typeof chatbotVariantSchema>;
export type ChatbotComboItem = z.infer<typeof chatbotComboItemSchema>;
export type ChatbotProductRecord = z.infer<typeof chatbotProductSchema>;
export type ChatbotPricingSettings = z.infer<typeof chatbotPricingSettingsSchema>;
export type ChatbotCatalogueSearchInput = z.infer<typeof chatbotCatalogueSearchSchema>;

export interface PublicChatbotProductVariant {
  sku: string;
  label: string;
  size?: string;
  price: number;
  currency: 'INR';
  inStock: boolean;
  stockCount?: number;
  photoCapacity?: number;
}

export interface PublicChatbotProduct {
  id: string;
  name: string;
  category: string;
  description?: string;
  isCombo: boolean;
  pagePath: string;
  tags: string[];
  customizationOptions?: string[];
  supportedPhotoCounts?: number[];
  minPhotoRequired?: number;
  maxPhotoCapacity?: number;
  imageUrl?: string | null;
  comboContents?: ChatbotComboItem[];
  variants: PublicChatbotProductVariant[];
  sizes: string[];
  minPrice: number | null;
  maxPrice: number | null;
  currency: 'INR';
  inStock: boolean;
  componentAvailabilityStatus: 'verified' | 'unknown';
}

export interface StructuredChatbotProductCard {
  productId: string;
  productName: string;
  category: string;
  description?: string;
  selectedVariant: string | null;
  size?: string;
  priceInr: number | null;
  priceType: 'catalogue_price' | 'unavailable';
  stockStatus: 'in_stock' | 'out_of_stock' | 'unknown';
  photoCapacity?: number;
  comboContents?: ChatbotComboItem[];
  imageUrl?: string | null;
  pagePath: string;
  recommendationReason: string;
  dataAvailabilityStatus: 'verified' | 'partial' | 'unavailable';
}

/**
 * Dependency-injected read-only catalogue data adapter.
 */
export interface ChatbotCatalogueAdapter {
  listPublishedProducts(input: ChatbotCatalogueSearchInput): Promise<unknown[]>;
  getPublishedProductById(productId: string): Promise<unknown | null>;
  getPricingSettings?(): Promise<unknown | null>;
}

/**
 * Validates and strips untrusted repository rows down to public, customer-safe fields.
 * Excludes unpublished products and inactive variants unconditionally.
 */
export function sanitizePublicProduct(raw: unknown): PublicChatbotProduct | null {
  const parsed = chatbotProductSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.published) {
    return null;
  }

  const activeVariants: PublicChatbotProductVariant[] = parsed.data.variants
    .filter((variant) => variant.active)
    .slice(0, CHATBOT_CATALOGUE_LIMITS.maxVariantsPerProduct)
    .map((variant) => ({
      sku: variant.sku,
      label: variant.label,
      size: variant.size,
      price: variant.price,
      currency: variant.currency,
      inStock: variant.inStock,
      stockCount: variant.stockCount,
      photoCapacity: variant.photoCapacity,
    }));

  const prices = activeVariants.map((variant) => variant.price);
  const sizes = [
    ...new Set(activeVariants.map((variant) => variant.size).filter((s): s is string => Boolean(s))),
  ];

  const comboContents = parsed.data.comboContents;
  const hasVerifiedSkuStock = activeVariants.some((variant) => typeof variant.stockCount === 'number');
  const componentAvailabilityStatus: 'verified' | 'unknown' =
    parsed.data.isCombo && comboContents && comboContents.length > 0
      ? comboContents.every((item) => typeof item.inStock === 'boolean') || hasVerifiedSkuStock
        ? 'verified'
        : 'unknown'
      : 'verified';

  const variantCapacities = activeVariants
    .map((v) => v.photoCapacity)
    .filter((c): c is number => typeof c === 'number');
  const maxPhotoCapacity =
    parsed.data.maxPhotoCapacity ??
    (variantCapacities.length > 0 ? Math.max(...variantCapacities) : undefined);

  return {
    id: parsed.data.id,
    name: parsed.data.name,
    category: parsed.data.category,
    description: parsed.data.description,
    isCombo: parsed.data.isCombo,
    pagePath: parsed.data.pagePath,
    tags: parsed.data.tags,
    customizationOptions: parsed.data.customizationOptions,
    supportedPhotoCounts: parsed.data.supportedPhotoCounts,
    minPhotoRequired: parsed.data.minPhotoRequired,
    maxPhotoCapacity,
    imageUrl: parsed.data.imageUrl ?? null,
    comboContents,
    variants: activeVariants,
    sizes,
    minPrice: prices.length > 0 ? Math.min(...prices) : null,
    maxPrice: prices.length > 0 ? Math.max(...prices) : null,
    currency: 'INR',
    inStock:
      parsed.data.isCombo && componentAvailabilityStatus === 'unknown'
        ? false
        : activeVariants.some((variant) => variant.inStock),
    componentAvailabilityStatus,
  };
}
