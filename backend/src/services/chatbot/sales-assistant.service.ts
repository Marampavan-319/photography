import type {
  PublicChatbotProduct,
  PublicChatbotProductVariant,
  StructuredChatbotProductCard,
} from './catalogue.adapter';
import type { CustomerSalesRequirements } from './sales-requirements.util';

export const SALES_LIMITS = {
  maxRecommendations: 5,
  maxBundles: 3,
  maxBundleCandidatePool: 12,
  maxComparisonProducts: 3,
} as const;

export interface SalesRecommendationResult {
  reply: string;
  cards: StructuredChatbotProductCard[];
  fallbackUsed: boolean;
  ambiguous?: boolean;
  noMatch?: boolean;
}

export interface ProductBundleOption {
  items: Array<{ productId: string; name: string; variant: string; unitPrice: number }>;
  estimatedCatalogueTotal: number;
}

function toCard(
  product: PublicChatbotProduct,
  variant: PublicChatbotProductVariant | null,
  reason: string,
): StructuredChatbotProductCard {
  const stockStatus: StructuredChatbotProductCard['stockStatus'] =
    product.isCombo && product.componentAvailabilityStatus === 'unknown'
      ? 'unknown'
      : variant
        ? variant.inStock
          ? 'in_stock'
          : 'out_of_stock'
        : product.inStock
          ? 'in_stock'
          : 'out_of_stock';

  return {
    productId: product.id,
    productName: product.name,
    category: product.category,
    description: product.description,
    selectedVariant: variant?.label ?? null,
    ...(variant?.size ? { size: variant.size } : {}),
    priceInr: variant?.price ?? null,
    priceType: variant ? 'catalogue_price' : 'unavailable',
    stockStatus,
    photoCapacity: variant?.photoCapacity ?? product.maxPhotoCapacity,
    comboContents: product.comboContents,
    imageUrl: product.imageUrl ?? null,
    pagePath: product.pagePath,
    recommendationReason: reason,
    dataAvailabilityStatus:
      variant && stockStatus !== 'unknown'
        ? 'verified'
        : variant
          ? 'partial'
          : 'unavailable',
  };
}

function normalizeSize(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, '').replace('x', '×');
}

function findQualifyingVariant(
  product: PublicChatbotProduct,
  req: CustomerSalesRequirements,
): PublicChatbotProductVariant | null {
  let candidates = product.variants.filter((v) => v.inStock);

  if (product.isCombo && product.componentAvailabilityStatus === 'unknown') {
    candidates = product.variants;
  }

  if (req.requiredSize) {
    const target = normalizeSize(req.requiredSize);
    candidates = candidates.filter(
      (v) => v.size && normalizeSize(v.size) === target,
    );
  }

  if (req.photoCount !== undefined) {
    const photoTarget = req.photoCount;
    const supportedProduct =
      product.supportedPhotoCounts?.includes(photoTarget) ||
      (product.maxPhotoCapacity !== undefined && photoTarget <= product.maxPhotoCapacity);
    candidates = candidates.filter(
      (v) =>
        (v.photoCapacity !== undefined && v.photoCapacity >= photoTarget) ||
        (v.photoCapacity === undefined && supportedProduct),
    );
  }

  if (req.minBudget !== undefined) {
    candidates = candidates.filter((v) => v.price >= req.minBudget!);
  }
  if (req.maxBudget !== undefined) {
    candidates = candidates.filter((v) => v.price <= req.maxBudget!);
  }

  if (candidates.length === 0) {
    return null;
  }

  return [...candidates].sort((a, b) => a.price - b.price || a.sku.localeCompare(b.sku))[0]!;
}

/**
 * Budget, combo, occasion, photo-capacity, and comparison engine operating strictly
 * on sanitized public catalogue records. Never invents products, prices, or stock.
 */
export function buildSalesRecommendations(
  products: PublicChatbotProduct[],
  req: CustomerSalesRequirements,
): SalesRecommendationResult {
  if (req.invalidBudgetReason) {
    return {
      reply: `Invalid budget: ${req.invalidBudgetReason} Please provide a valid non-negative INR budget.`,
      cards: [],
      fallbackUsed: false,
    };
  }

  let pool = products;
  if (req.comboPreference) {
    pool = pool.filter((p) => p.isCombo || p.category === 'Combo Collection');
  } else if (req.category) {
    pool = pool.filter((p) => p.category.toLowerCase() === req.category!.toLowerCase());
  }

  // Track official tag match vs general suitability for occasion queries.
  const ranked: Array<{ product: PublicChatbotProduct; variant: PublicChatbotProductVariant; reason: string; score: number }> = [];

  for (const product of pool) {
    const variant = findQualifyingVariant(product, req);
    if (!variant) {
      continue;
    }

    if (req.inStockOnly && (!variant.inStock || product.componentAvailabilityStatus === 'unknown')) {
      continue;
    }

    if (req.customizationRequested && (!product.customizationOptions || product.customizationOptions.length === 0)) {
      continue;
    }

    let score = 10;
    const reasons: string[] = [];

    if (req.maxBudget !== undefined) {
      reasons.push(`catalogue price INR ${variant.price} fits within INR ${req.maxBudget}`);
      score += 10;
    }
    if (req.occasion) {
      const hasOfficialTag = product.tags.some((t) => t.toLowerCase().includes(req.occasion!));
      if (hasOfficialTag) {
        reasons.push(`tagged for ${req.occasion}`);
        score += 20;
      } else {
        reasons.push(`general suitability option (no official ${req.occasion} tag)`);
      }
    }
    if (req.photoCount !== undefined) {
      reasons.push(`supports ${req.photoCount} photos`);
      score += 15;
    }
    if (req.requiredSize) {
      reasons.push(`matches size ${req.requiredSize}`);
      score += 15;
    }
    if (product.isCombo && product.componentAvailabilityStatus === 'unknown') {
      reasons.push('component availability unknown');
    }

    ranked.push({
      product,
      variant,
      reason: reasons.length > 0 ? reasons.join('; ') : 'verified catalogue match',
      score,
    });
  }

  if (ranked.length === 0) {
    return {
      reply:
        'No published in-stock products matched all of your criteria. You can adjust your budget, size, photo count, or category to explore other options.',
      cards: [],
      fallbackUsed: false,
      noMatch: true,
    };
  }

  if (req.sortBy === 'price_asc') {
    ranked.sort((a, b) => a.variant.price - b.variant.price || a.product.id.localeCompare(b.product.id));
  } else if (req.sortBy === 'price_desc') {
    ranked.sort((a, b) => b.variant.price - a.variant.price || a.product.id.localeCompare(b.product.id));
  } else {
    ranked.sort((a, b) => b.score - a.score || a.variant.price - b.variant.price);
  }

  const top = ranked.slice(0, SALES_LIMITS.maxRecommendations);
  const cards = top.map((entry) => toCard(entry.product, entry.variant, entry.reason));
  const lines = cards.map(
    (card) =>
      `- ${card.productName} (${card.selectedVariant ?? 'Variant'}) — INR ${card.priceInr} [catalogue price; ${card.stockStatus}] | ${card.recommendationReason} | ${card.pagePath}`,
  );

  return {
    reply: `Matching catalogue-price options (final checkout quote includes applicable GST):\n${lines.join('\n')}`,
    cards,
    fallbackUsed: false,
  };
}

/**
 * Compares 2 to 3 verified products across published attributes only.
 */
export function buildProductComparison(products: PublicChatbotProduct[]): SalesRecommendationResult {
  const targets = products.slice(0, SALES_LIMITS.maxComparisonProducts);
  if (targets.length < 2) {
    return {
      reply: 'Please specify two or three products to compare.',
      cards: [],
      fallbackUsed: false,
      ambiguous: true,
    };
  }

  const cards = targets.map((product) =>
    toCard(
      product,
      product.variants.find((v) => v.inStock) ?? product.variants[0] ?? null,
      'selected for comparison',
    ),
  );

  const lines = targets.map((p) => {
    const priceText =
      p.minPrice !== null ? `INR ${p.minPrice}${p.maxPrice && p.maxPrice > p.minPrice ? `–${p.maxPrice}` : ''}` : 'Unavailable';
    const sizes = p.sizes.length > 0 ? p.sizes.join(', ') : 'Not specified';
    const capacity = p.maxPhotoCapacity ? `up to ${p.maxPhotoCapacity} photos` : 'Not specified';
    const custom = p.customizationOptions?.length ? p.customizationOptions.join(', ') : 'Not specified';
    const combo = p.comboContents?.length
      ? p.comboContents.map((i) => `${i.qty}× ${i.name}`).join(', ')
      : 'N/A';
    const stock =
      p.isCombo && p.componentAvailabilityStatus === 'unknown'
        ? 'unknown'
        : p.inStock
          ? 'in_stock'
          : 'out_of_stock';
    return `- ${p.name}: Price ${priceText} | Sizes: ${sizes} | Photo capacity: ${capacity} | Customization: ${custom} | Combo contents: ${combo} | Availability: ${stock}`;
  });

  return {
    reply: `Product comparison (catalogue prices; final checkout quote includes applicable GST):\n${lines.join('\n')}`,
    cards,
    fallbackUsed: false,
  };
}

/**
 * Bounded deterministic multi-product bundle selector respecting quantity, stock,
 * and total budget. Returns at most 3 estimated catalogue-total combinations.
 */
export function buildMultiProductBundles(
  products: PublicChatbotProduct[],
  quantity: number,
  maxBudget: number,
): ProductBundleOption[] {
  const safeQty = Math.max(2, Math.min(quantity, 3));
  const pool = products
    .filter((p) => p.inStock && !(p.isCombo && p.componentAvailabilityStatus === 'unknown'))
    .flatMap((p) => {
      const cheapest = [...p.variants]
        .filter((v) => v.inStock && v.price <= maxBudget)
        .sort((a, b) => a.price - b.price)[0];
      return cheapest ? [{ product: p, variant: cheapest }] : [];
    })
    .slice(0, SALES_LIMITS.maxBundleCandidatePool);

  const bundles: ProductBundleOption[] = [];

  function search(startIdx: number, chosen: typeof pool, sum: number): void {
    if (bundles.length >= SALES_LIMITS.maxBundles) {
      return;
    }
    if (chosen.length === safeQty) {
      bundles.push({
        items: chosen.map((c) => ({
          productId: c.product.id,
          name: c.product.name,
          variant: c.variant.label,
          unitPrice: c.variant.price,
        })),
        estimatedCatalogueTotal: sum,
      });
      return;
    }

    for (let i = startIdx; i < pool.length; i += 1) {
      const candidate = pool[i]!;
      const usedCount = chosen.filter((c) => c.variant.sku === candidate.variant.sku).length;
      if (
        candidate.variant.stockCount !== undefined &&
        usedCount + 1 > candidate.variant.stockCount
      ) {
        continue;
      }
      if (sum + candidate.variant.price <= maxBudget) {
        search(i + 1, [...chosen, candidate], sum + candidate.variant.price);
      }
    }
  }

  search(0, [], 0);
  return bundles;
}
