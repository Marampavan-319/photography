import type {
  ChatbotIntentResult,
  ChatbotRouteStrategy,
} from '../../types/chatbot.types';

export interface RuleEngineDecision {
  strategy: ChatbotRouteStrategy;
  reply?: string;
  fallbackUsed: boolean;
  requiresConfirmation?: boolean;
}

const DATABASE_BACKED_INTENTS = new Set([
  'product_search',
  'product_recommendation',
  'price_enquiry',
  'product_availability',
  'order_tracking',
  'order_history',
  'photo_upload_help',
  'payment_help',
  'refund_help',
  'delivery_help',
  'ambassador_help',
]);

/**
 * Deterministic routing engine separating control responses from database-owned business data.
 *
 * Strictly NO hardcoded product prices, stock counts, delivery dates, refund policies, or FAQs.
 * Static strings below are application control messages only.
 */
export function evaluateRuleEngine(
  classification: ChatbotIntentResult,
  options: {
    isAuthenticated: boolean;
    databaseReady: boolean;
    llmConfigured: boolean;
  },
): RuleEngineDecision {
  const { intent, requiresAuth } = classification;

  if (intent === 'greeting') {
    return {
      strategy: 'deterministic',
      reply:
        'Hello! Welcome to Mindful Photography. I can help guide you to catalogue details, order tracking, photo uploads, or customer support.',
      fallbackUsed: false,
    };
  }

  if (intent === 'goodbye') {
    return {
      strategy: 'deterministic',
      reply: 'Thank you for visiting Mindful Photography. Feel free to ask anytime if you need help.',
      fallbackUsed: false,
    };
  }

  if (requiresAuth && !options.isAuthenticated) {
    return {
      strategy: 'auth_required',
      reply:
        'Please sign in to your Customer account to view personal order tracking or order history.',
      fallbackUsed: false,
    };
  }

  // Never create support tickets automatically without explicit customer confirmation.
  if (intent === 'support_request') {
    return {
      strategy: 'deterministic',
      reply:
        'I can help you prepare a support request, but I will not submit a ticket without your explicit confirmation. Please visit the Support page or confirm that you want to create a ticket once signed in.',
      fallbackUsed: false,
      requiresConfirmation: true,
    };
  }

  if (DATABASE_BACKED_INTENTS.has(intent)) {
    if (!options.databaseReady) {
      return {
        strategy: 'fallback',
        reply:
          'Live catalogue, order, and policy data is temporarily unavailable. I cannot provide unverified prices, availability, or order status right now.',
        fallbackUsed: true,
      };
    }

    return {
      strategy: 'database',
      fallbackUsed: false,
    };
  }

  if (intent === 'general_question') {
    if (options.llmConfigured && options.databaseReady) {
      return {
        strategy: 'llm',
        fallbackUsed: false,
      };
    }

    return {
      strategy: 'fallback',
      reply:
        'I cannot answer that reliably right now because the knowledge base or AI assistant is unavailable. Please try asking about products, orders, uploads, or support.',
      fallbackUsed: true,
    };
  }

  return {
    strategy: 'fallback',
    reply:
      'I did not quite understand your request. You can ask about products, pricing, availability, photo uploads, delivery, orders, or contacting support.',
    fallbackUsed: true,
  };
}
