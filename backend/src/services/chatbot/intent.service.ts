import type { ChatbotIntent, ChatbotIntentResult } from '../../types/chatbot.types';

interface IntentRule {
  intent: ChatbotIntent;
  requiresAuth: boolean;
  priority: number;
  phrases: readonly string[];
  keywords: readonly string[];
}

/**
 * Deterministic keyword & phrase rules for Customer Portal intent classification.
 * Contains NO hardcoded product prices, stock counts, delivery dates, refund policies or FAQs.
 */
const INTENT_RULES: readonly IntentRule[] = [
  {
    intent: 'cart_action',
    requiresAuth: true,
    priority: 97,
    phrases: [
      'add to my cart',
      'add this product to my cart',
      'add to cart',
      'remove from my cart',
      'remove this product from my cart',
      'change the quantity',
      'update quantity',
    ],
    keywords: [],
  },
  {
    intent: 'cart_enquiry',
    requiresAuth: true,
    priority: 96,
    phrases: [
      'in my cart',
      'show my cart',
      'my cart',
      'cart total',
      'how many items are in my cart',
      'is everything in my cart available',
    ],
    keywords: ['cart', 'basket'],
  },
  {
    intent: 'wishlist_action',
    requiresAuth: true,
    priority: 94,
    phrases: [
      'save this product to my wishlist',
      'add to my wishlist',
      'remove from my wishlist',
      'remove this product from my wishlist',
    ],
    keywords: [],
  },
  {
    intent: 'wishlist_enquiry',
    requiresAuth: true,
    priority: 93,
    phrases: [
      'show my wishlist',
      'my wishlist',
      'what products have i saved',
      'in my wishlist',
      'saved wishlist',
    ],
    keywords: ['wishlist', 'favourites', 'favorites'],
  },
  {
    intent: 'registration_help',
    requiresAuth: false,
    priority: 91,
    phrases: [
      'create an account',
      'how do i register',
      'how do i sign up',
      'how do i log in',
      'unable to log in',
      'forgot my password',
      'reset my password',
      'update my profile',
      'need an account to place an order',
    ],
    keywords: ['register', 'signup', 'login', 'password'],
  },
  {
    intent: 'referral_help',
    requiresAuth: false,
    priority: 89,
    phrases: [
      'referral code',
      'enter a referral code',
      'register using a referral',
      'add a referral code after',
      'referral discount',
    ],
    keywords: [],
  },
  {
    intent: 'checkout_help',
    requiresAuth: false,
    priority: 87,
    phrases: [
      'how do i place an order',
      'proceed to checkout',
      'complete checkout',
      'after i upload my photos',
      'how to checkout',
    ],
    keywords: ['checkout'],
  },
  {
    intent: 'order_tracking',
    requiresAuth: true,
    priority: 100,
    phrases: [
      'track my order',
      'where is my order',
      'where is my',
      'order status',
      'shipment status',
      'tracking number',
      'track order',
      'my order status',
    ],
    keywords: ['track', 'tracking', 'shipment', 'status', 'dispatched', 'dispatching'],
  },
  {
    intent: 'order_history',
    requiresAuth: true,
    priority: 95,
    phrases: [
      'order history',
      'past orders',
      'previous orders',
      'my orders',
      'recent orders',
      'all my orders',
    ],
    keywords: ['history', 'orders', 'receipt', 'invoice'],
  },
  {
    intent: 'refund_help',
    requiresAuth: false,
    priority: 92,
    phrases: [
      'refund policy',
      'want a refund',
      'cancel order',
      'damaged order',
      'return policy',
      'money back',
    ],
    keywords: ['refund', 'refunded', 'return', 'replacement', 'damaged', 'cancel', 'cancellation'],
  },
  {
    intent: 'payment_help',
    requiresAuth: false,
    priority: 90,
    phrases: [
      'payment method',
      'how to pay',
      'payment failed',
      'money deducted',
      'money was deducted',
      'payment deducted',
      'upi payment',
      'card payment',
      'net banking',
      'checkout payment',
    ],
    keywords: ['payment', 'pay', 'upi', 'gpay', 'phonepe', 'bhim', 'card', 'billing', 'transaction', 'deducted'],
  },
  {
    intent: 'photo_upload_help',
    requiresAuth: false,
    priority: 88,
    phrases: [
      'upload photo',
      'upload photos',
      'upload image',
      'google drive link',
      'drive link',
      'photo format',
      'image size',
      'file too large',
    ],
    keywords: ['upload', 'uploading', 'uplod', 'drive', 'jpeg', 'png', 'webp', 'resolution', 'dpi'],
  },
  {
    intent: 'delivery_help',
    requiresAuth: false,
    priority: 86,
    phrases: [
      'delivery time',
      'when will it arrive',
      'shipping time',
      'how long does delivery take',
      'delivery charge',
      'delivery fee',
      'turnaround time',
      'how do you deliver',
    ],
    keywords: ['delivery', 'deliver', 'delivers', 'delvery', 'shipping', 'arrive', 'courier', 'packaging', 'timeline'],
  },
  {
    intent: 'price_enquiry',
    requiresAuth: false,
    priority: 84,
    phrases: ['how much', 'what is the price', 'price list', 'cost of', 'total cost'],
    keywords: ['price', 'priec', 'pricing', 'cost', 'rate', 'gst', 'tax', 'budget', 'inr', 'rupee'],
  },
  {
    intent: 'product_availability',
    requiresAuth: false,
    priority: 82,
    phrases: ['in stock', 'out of stock', 'is it available', 'check availability', 'stock status'],
    keywords: ['stock', 'available', 'availability', 'availble', 'paused', 'soldout'],
  },
  {
    intent: 'ambassador_help',
    requiresAuth: false,
    priority: 80,
    phrases: [
      'become an ambassador',
      'ambassador program',
      'apply ambassador',
      'referral code',
      'campus ambassador',
    ],
    keywords: ['ambassador', 'ambasador', 'referral', 'refer', 'commission', 'campus', 'college'],
  },
  {
    intent: 'support_request',
    requiresAuth: false,
    priority: 78,
    phrases: [
      'contact support',
      'raise a ticket',
      'create support ticket',
      'need help from human',
      'talk to agent',
      'customer care',
    ],
    keywords: ['support', 'ticket', 'complaint', 'issue', 'agent', 'human', 'studio'],
  },
  {
    intent: 'product_recommendation',
    requiresAuth: false,
    priority: 76,
    phrases: [
      'recommend a product',
      'suggest a gift',
      'best gift',
      'what should i buy',
      'gift idea',
      'wedding gift',
      'birthday gift',
      'compare these',
      'show combos',
      'available combos',
      'cheapest combo',
    ],
    keywords: [
      'recommend',
      'recomend',
      'suggest',
      'suggestion',
      'gift',
      'best',
      'popular',
      'idea',
      'cheapest',
      'under',
      'below',
      'within',
      'compare',
      'customize',
      'customise',
      'monogram',
    ],
  },
  {
    intent: 'product_search',
    requiresAuth: false,
    priority: 72,
    phrases: ['show me products', 'browse catalogue', 'browse catalog', 'combo collection'],
    keywords: [
      'product',
      'products',
      'album',
      'albums',
      'frame',
      'frames',
      'calendar',
      'calendars',
      'polaroid',
      'polaroids',
      'journal',
      'combo',
      'combos',
      'catalogue',
      'catalog',
      'keepsake',
    ],
  },
  {
    intent: 'greeting',
    requiresAuth: false,
    priority: 60,
    phrases: ['good morning', 'good afternoon', 'good evening', 'how are you'],
    keywords: [
      'hi',
      'hello',
      'hey',
      'hii',
      'helo',
      'namaste',
      'namaskaram',
      'vanakkam',
      'greetings',
      'yo',
      'வணக்கம்',
      'నమస్కారం',
      'नमस्ते',
    ],
  },
  {
    intent: 'goodbye',
    requiresAuth: false,
    priority: 58,
    phrases: ['thank you', 'thanks a lot', 'see you', 'have a nice day', 'bye bye'],
    keywords: ['bye', 'goodbye', 'thanks', 'thx', 'cheers', 'done', 'exit'],
  },
];

const GENERAL_QUESTION_PATTERNS = [
  /^(?:what|how|why|when|where|can|could|do|does|is|are)\b/,
  /\?$/,
];

/**
 * Normalizes whitespace, punctuation and casing for deterministic rule matching.
 */
export function normalizeMessageText(rawText: string): string {
  return rawText
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s?]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classifies a customer message into a deterministic intent without querying any database
 * or invoking an LLM. Never fabricates business data.
 */
export function classifyIntent(rawText: string): ChatbotIntentResult {
  const normalizedText = normalizeMessageText(rawText);
  if (!normalizedText) {
    return {
      intent: 'unknown_intent',
      confidence: 0,
      requiresAuth: false,
      matchedKeywords: [],
      normalizedText: '',
    };
  }

  const tokens = new Set(normalizedText.replace(/\?/g, '').split(' ').filter(Boolean));

  let bestRule: IntentRule | null = null;
  let bestScore = 0;
  let bestMatches: string[] = [];

  for (const rule of INTENT_RULES) {
    const matched: string[] = [];
    let score = 0;

    for (const phrase of rule.phrases) {
      if (normalizedText.includes(phrase)) {
        matched.push(phrase);
        score += 3;
      }
    }

    for (const keyword of rule.keywords) {
      if (tokens.has(keyword)) {
        matched.push(keyword);
        score += 1;
      }
    }

    if (score === 0) {
      continue;
    }

    const weightedScore = score * 100 + rule.priority;
    if (weightedScore > bestScore) {
      bestScore = weightedScore;
      bestRule = rule;
      bestMatches = matched;
    }
  }

  if (bestRule) {
    const rawConfidence = Math.min(0.95, 0.55 + bestMatches.length * 0.12);
    return {
      intent: bestRule.intent,
      confidence: Number(rawConfidence.toFixed(2)),
      requiresAuth: bestRule.requiresAuth,
      matchedKeywords: bestMatches,
      normalizedText,
    };
  }

  if (GENERAL_QUESTION_PATTERNS.some((pattern) => pattern.test(normalizedText))) {
    return {
      intent: 'general_question',
      confidence: 0.4,
      requiresAuth: false,
      matchedKeywords: [],
      normalizedText,
    };
  }

  return {
    intent: 'unknown_intent',
    confidence: 0.1,
    requiresAuth: false,
    matchedKeywords: [],
    normalizedText,
  };
}
