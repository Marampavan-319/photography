export const APPROVED_GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';

export type ChatbotAiProvider = 'groq';

export type ChatbotSender = 'user' | 'assistant' | 'system';

export type ChatbotReplySource = 'rule' | 'faq' | 'database' | 'llm' | 'fallback';

export type ChatbotSessionStatus = 'active' | 'closed';

export type ChatbotFeedbackRating = -1 | 1;

export type ChatbotIntent =
  | 'greeting'
  | 'goodbye'
  | 'product_search'
  | 'product_recommendation'
  | 'price_enquiry'
  | 'product_availability'
  | 'order_tracking'
  | 'order_history'
  | 'photo_upload_help'
  | 'payment_help'
  | 'refund_help'
  | 'delivery_help'
  | 'ambassador_help'
  | 'support_request'
  | 'cart_enquiry'
  | 'cart_action'
  | 'wishlist_enquiry'
  | 'wishlist_action'
  | 'registration_help'
  | 'referral_help'
  | 'checkout_help'
  | 'general_question'
  | 'unknown_intent';

export type ChatbotRouteStrategy =
  | 'deterministic'
  | 'faq'
  | 'database'
  | 'llm'
  | 'auth_required'
  | 'fallback';

export interface ChatbotConfig {
  enabled: boolean;
  contractsVerified?: boolean;
  aiProvider: ChatbotAiProvider;
  groqApiKey?: string;
  groqModel: string;
  groqApiUrl: string;
  llmTimeoutMs: number;
  llmMaxTokens: number;
  llmMaxConcurrency: number;
  llmRequestBudget: number;
  llmTokenBudget: number;
  isLlmConfigured: boolean;
}

export interface ChatbotFaqRecord {
  id: string;
  category: string;
  question: string;
  answer: string;
  keywords: string[];
  priority: number;
  active: boolean;
  approved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatbotSessionRecord {
  id: string;
  customerId: string | null;
  title: string | null;
  status: ChatbotSessionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ChatbotMessageRecord {
  id: string;
  sessionId: string;
  sender: ChatbotSender;
  content: string;
  source: ChatbotReplySource;
  intent: ChatbotIntent | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ChatbotFeedbackRecord {
  id: string;
  messageId: string;
  sessionId: string;
  customerId: string | null;
  rating: ChatbotFeedbackRating;
  comment: string | null;
  createdAt: string;
}

export interface ChatbotSessionOwner {
  customerId: string | null;
  guestTokenHash: string | null;
}

export interface ChatbotPagination {
  limit: number;
  offset: number;
}

export interface ChatbotIntentResult {
  intent: ChatbotIntent;
  confidence: number;
  requiresAuth: boolean;
  matchedKeywords: string[];
  normalizedText: string;
}

export interface ChatbotRedactionSummary {
  sanitizedText: string;
  redactedCategories: string[];
  wasRedacted: boolean;
}

export interface ChatbotMessageContext {
  sessionId?: string;
  owner: ChatbotSessionOwner;
  isAuthenticated: boolean;
  portalRole?: 'customer' | 'admin' | 'manufacturer' | 'ambassador';
  preferredLanguage?: 'en' | 'ta' | 'te' | 'hi';
  sanitizedHistory?: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
  groundedFacts?: string[];
  faqAnswer?: string;
  previousRequirements?: unknown;
}

export interface AllowlistedLlmTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AllowlistedLlmContext {
  intent: ChatbotIntent;
  userMessage: string;
  history: AllowlistedLlmTurn[];
  groundedFacts: string[];
}

export interface LlmGenerateRequest {
  systemPrompt: string;
  userMessage: string;
  history: AllowlistedLlmTurn[];
  maxTokens: number;
  timeoutMs: number;
}

export interface LlmGenerateResult {
  text: string;
  provider: ChatbotAiProvider;
  model: string;
  tokensUsed?: number;
}

export interface ChatbotReplyResult {
  messageId?: string;
  reply: string;
  source: ChatbotReplySource;
  intent: ChatbotIntent;
  strategy: ChatbotRouteStrategy;
  requiresAuth: boolean;
  fallbackUsed: boolean;
  redactedCategories: string[];
  model?: string;
  requiresConfirmation?: boolean;
  productCards?: unknown[];
  orderSummaries?: unknown[];
  supportTicketPreview?: unknown;
  followUpRequirements?: unknown;
  cartSummary?: unknown;
  wishlistItems?: unknown[];
  actionPreview?: unknown;
  navigationActions?: Array<{ label: string; path: string }>;
  detectedLanguage?: 'en' | 'ta' | 'te' | 'hi';
  languageHint?: 'en' | 'ta' | 'te' | 'hi' | 'tanglish' | 'hinglish' | 'telugish' | 'mixed';
  intentResults?: Array<{
    intent: ChatbotIntent;
    reply: string;
    source: ChatbotReplySource;
    requiresAuth: boolean;
    fallbackUsed: boolean;
  }>;
  partialFailure?: boolean;
  truncatedIntents?: boolean;
  metrics?: {
    source: ChatbotReplySource;
    detectedLanguage: 'en' | 'ta' | 'te' | 'hi';
    languageHint: 'en' | 'ta' | 'te' | 'hi' | 'tanglish' | 'hinglish' | 'telugish' | 'mixed';
    intentCount: number;
    isMultiIntent: boolean;
    requiresAuth: boolean;
    fallbackUsed: boolean;
    latencyMs: number;
  };
}
