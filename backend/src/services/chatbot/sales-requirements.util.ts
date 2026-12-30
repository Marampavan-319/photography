/**
 * Structured customer requirement extractor for the Mindful Photography Sales Assistant.
 *
 * Strictly distinguishes:
 * - Monetary budgets (₹250, Rs. 250, 250 rupees, under 500, within 2k, between 300 and 800)
 * - Photo counts (80 photos, 150 photos)
 * - Product quantities (two frames, 3 gifts)
 * - Frame/album dimensions (12x18 frame)
 */

export type SalesSortPreference = 'relevance' | 'price_asc' | 'price_desc';

export type SalesOccasion =
  | 'birthday'
  | 'wedding'
  | 'anniversary'
  | 'friendship'
  | 'graduation'
  | 'family'
  | 'gift';

export interface CustomerSalesRequirements {
  minBudget?: number;
  maxBudget?: number;
  currency: 'INR';
  category?: string;
  productQuery?: string;
  productIds: string[];
  quantity?: number;
  comboPreference: boolean;
  occasion?: SalesOccasion;
  photoCount?: number;
  requiredSize?: string;
  customizationRequested: boolean;
  inStockOnly: boolean;
  sortBy: SalesSortPreference;
  compareMode: boolean;
  invalidBudgetReason?: string;
  hasBudgetConstraint: boolean;
  referenceOrdinal?: number;
}

const MAX_REASONABLE_BUDGET = 1_000_000;

const WORD_QUANTITIES: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
};

const CATEGORY_MAP: ReadonlyArray<{ keywords: readonly string[]; category: string }> = [
  { keywords: ['combo', 'combos', 'package', 'packages', 'bundle'], category: 'Combo Collection' },
  { keywords: ['mini album', 'mini albums'], category: 'Mini Albums' },
  { keywords: ['journal book', 'journal books', 'journey book', 'journal', 'journals'], category: 'Journal Books' },
  { keywords: ['polaroid', 'polaroids'], category: 'Polaroids' },
  { keywords: ['calendar', 'calendars'], category: 'Calendars' },
  { keywords: ['album', 'albums'], category: 'Albums' },
  { keywords: ['frame', 'frames'], category: 'Frames' },
];

const OCCASION_MAP: ReadonlyArray<{ keywords: readonly string[]; occasion: SalesOccasion }> = [
  { keywords: ['birthday', 'bday'], occasion: 'birthday' },
  { keywords: ['wedding', 'bridal', 'marriage'], occasion: 'wedding' },
  { keywords: ['anniversary'], occasion: 'anniversary' },
  { keywords: ['friend', 'friends', 'friendship', 'gang'], occasion: 'friendship' },
  { keywords: ['graduation', 'graduate', 'college', 'department', 'farewell'], occasion: 'graduation' },
  { keywords: ['family', 'parents', 'mom', 'dad'], occasion: 'family' },
  { keywords: ['gift', 'gifts', 'present'], occasion: 'gift' },
];

function parseAmountToken(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim().toLowerCase();
  if (cleaned.endsWith('k')) {
    return Math.round(Number(cleaned.slice(0, -1)) * 1000);
  }
  return Math.round(Number(cleaned));
}

function validateBudgetRange(minBudget?: number, maxBudget?: number): string | undefined {
  if (minBudget !== undefined && (!Number.isFinite(minBudget) || minBudget < 0)) {
    return 'Budget cannot be negative.';
  }
  if (maxBudget !== undefined && (!Number.isFinite(maxBudget) || maxBudget < 0)) {
    return 'Budget cannot be negative.';
  }
  if (maxBudget !== undefined && maxBudget > MAX_REASONABLE_BUDGET) {
    return 'Budget exceeds the supported search range.';
  }
  if (minBudget !== undefined && minBudget > MAX_REASONABLE_BUDGET) {
    return 'Budget exceeds the supported search range.';
  }
  if (minBudget !== undefined && maxBudget !== undefined && minBudget > maxBudget) {
    return 'Minimum budget cannot be greater than maximum budget.';
  }
  return undefined;
}

export function extractSalesRequirements(rawMessage: string): CustomerSalesRequirements {
  const normalized = rawMessage.toLowerCase().replace(/\s+/g, ' ').trim();

  // Extract explicit product IDs (e.g. mp-frames-01)
  const productIds = [...new Set((rawMessage.match(/\bmp-[a-zA-Z0-9_-]+\b/g) ?? []))];

  // Extract frame/album dimensions BEFORE budget parsing so "12x18" is never parsed as money.
  const dimMatch = normalized.match(/\b(\d{1,2}\s*[x×]\s*\d{1,2})\b/);
  const requiredSize = dimMatch?.[1]?.replace(/\s+/g, '').replace('x', '×');

  // Extract photo count BEFORE budget parsing so "150 photos" is never parsed as money.
  const photoMatch = normalized.match(/\b(\d{1,4})\s+photos?\b/);
  const photoCount = photoMatch ? Number(photoMatch[1]) : undefined;

  // Mask out dimensions and photo counts so budget regexes cannot misread them.
  const maskedForBudget = normalized
    .replace(/\b\d{1,2}\s*[x×]\s*\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,4}\s+photos?\b/g, ' ');

  let minBudget: number | undefined;
  let maxBudget: number | undefined;
  let invalidBudgetReason: string | undefined;

  // Check explicit negative currency/budget first.
  const negMatch = maskedForBudget.match(
    /(?:under|below|within|budget|₹|rs\.?)\s*(-[\d,]+(?:\.\d+)?k?)\b|\b(-[\d,]+)\s*(?:rupees?|inr)\b/i,
  );
  if (negMatch) {
    invalidBudgetReason = 'Budget cannot be negative.';
  }

  // Range: "between 300 and 800"
  const betweenMatch = maskedForBudget.match(
    /\bbetween\s+(?:₹|rs\.?\s*)?(\d[\d,]*(?:\.\d+)?k?)\s+(?:and|to|-)\s+(?:₹|rs\.?\s*)?(\d[\d,]*(?:\.\d+)?k?)\b/i,
  );
  if (!invalidBudgetReason && betweenMatch?.[1] && betweenMatch?.[2]) {
    minBudget = parseAmountToken(betweenMatch[1]);
    maxBudget = parseAmountToken(betweenMatch[2]);
  }

  // Upper bound: "under 500", "below 1000", "within 2k", "less than 500", "i have 250 rupees", "₹250", "Rs. 250"
  if (!invalidBudgetReason && maxBudget === undefined) {
    const upperMatch = maskedForBudget.match(
      /(?:under|below|within|upto|up\s+to|less\s+than|max(?:imum)?|budget(?:\s+of|\s+is)?|i\s+have)\s+(?:₹|rs\.?\s*)?(\d[\d,]*(?:\.\d+)?k?)\b|(?:₹|rs\.?\s*)(\d[\d,]*(?:\.\d+)?k?)\b|\b(\d[\d,]*(?:\.\d+)?k?)\s*(?:rupees?|inr)\b/i,
    );
    const amountToken = upperMatch?.[1] ?? upperMatch?.[2] ?? upperMatch?.[3];
    if (amountToken) {
      maxBudget = parseAmountToken(amountToken);
    }
  }

  if (!invalidBudgetReason) {
    invalidBudgetReason = validateBudgetRange(minBudget, maxBudget);
  }

  // Product quantity (e.g., "two frames", "3 gifts")
  let quantity: number | undefined;
  const wordQtyMatch = normalized.match(
    /\b(one|two|three|four|five)\s+(?:products?|items?|gifts?|frames?|albums?|combos?|calendars?|polaroids?|books?)\b/,
  );
  const numQtyMatch = normalized.match(
    /\b([1-9])\s+(?:products?|items?|gifts?|frames?|albums?|combos?|calendars?|polaroids?|books?)\b/,
  );
  if (wordQtyMatch?.[1]) {
    quantity = WORD_QUANTITIES[wordQtyMatch[1]];
  } else if (numQtyMatch?.[1]) {
    quantity = Number(numQtyMatch[1]);
  }

  let category: string | undefined;
  let comboPreference = false;
  for (const entry of CATEGORY_MAP) {
    if (entry.keywords.some((kw) => normalized.includes(kw))) {
      category = entry.category;
      if (entry.category === 'Combo Collection') {
        comboPreference = true;
      }
      break;
    }
  }

  const occasion = OCCASION_MAP.find((entry) =>
    entry.keywords.some((kw) => normalized.includes(kw)),
  )?.occasion;

  const sortBy: SalesSortPreference = /\b(?:cheapest|lowest\s+price|most\s+affordable|budget\s+friendly)\b/.test(
    normalized,
  )
    ? 'price_asc'
    : /\b(?:premium|most\s+expensive|highest\s+price)\b/.test(normalized)
      ? 'price_desc'
      : 'relevance';

  const compareMode = /\b(?:compare|comparison|difference\s+between|\bvs\b|versus)\b/.test(normalized);
  const customizationRequested = /\b(?:customiz|customis|monogram|foil|personaliz|personalis|custom\s+text)\b/.test(
    normalized,
  );
  const inStockOnly = /\b(?:in\s+stock|available\s+now|ready\s+to\s+buy)\b/.test(normalized);

  // Ordinal reference for follow-ups ("the second one", "first one")
  let referenceOrdinal: number | undefined;
  if (/\b(?:first|1st)\s+(?:one|option|combo|product)\b/.test(normalized)) referenceOrdinal = 1;
  else if (/\b(?:second|2nd)\s+(?:one|option|combo|product)\b/.test(normalized)) referenceOrdinal = 2;
  else if (/\b(?:third|3rd)\s+(?:one|option|combo|product)\b/.test(normalized)) referenceOrdinal = 3;

  return {
    minBudget,
    maxBudget,
    currency: 'INR',
    category,
    productIds,
    quantity,
    comboPreference,
    occasion,
    photoCount,
    requiredSize,
    customizationRequested,
    inStockOnly,
    sortBy,
    compareMode,
    invalidBudgetReason,
    hasBudgetConstraint: minBudget !== undefined || maxBudget !== undefined || Boolean(invalidBudgetReason),
    referenceOrdinal,
  };
}

/**
 * Merges a follow-up customer turn with previously verified requirements
 * without relying on local files, browser storage, or global in-memory maps.
 */
export function mergeFollowUpRequirements(
  previous: CustomerSalesRequirements | undefined,
  current: CustomerSalesRequirements,
): CustomerSalesRequirements {
  if (!previous) {
    return current;
  }
  return {
    ...previous,
    ...current,
    minBudget: current.hasBudgetConstraint ? current.minBudget : previous.minBudget,
    maxBudget: current.hasBudgetConstraint ? current.maxBudget : previous.maxBudget,
    category: current.category ?? previous.category,
    comboPreference: current.comboPreference || previous.comboPreference,
    occasion: current.occasion ?? previous.occasion,
    photoCount: current.photoCount ?? previous.photoCount,
    requiredSize: current.requiredSize ?? previous.requiredSize,
    productIds: current.productIds.length > 0 ? current.productIds : previous.productIds,
    hasBudgetConstraint: current.hasBudgetConstraint || previous.hasBudgetConstraint,
  };
}
