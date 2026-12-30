import type {
  AllowlistedLlmContext,
  AllowlistedLlmTurn,
  ChatbotIntent,
  ChatbotRedactionSummary,
} from '../../types/chatbot.types';

/**
 * Pattern-based redaction utility for the Customer Portal hybrid chatbot.
 *
 * IMPORTANT SECURITY NOTE:
 * Pattern-based redaction is a defense-in-depth layer, NOT a complete privacy guarantee.
 * Callers must also pass only allowlisted, minimal context to any future LLM provider
 * and must never forward complete customer records, raw headers, or raw conversation logs.
 */

interface RedactionRule {
  category: string;
  pattern: RegExp;
  replacement: string;
}

const REDACTION_RULES: readonly RedactionRule[] = [
  // Authorization headers & Bearer tokens
  {
    category: 'authorization_header',
    pattern: /\bauthorization\s*[:=]\s*bearer\s+[a-zA-Z0-9._~+/-]+=*/gi,
    replacement: 'Authorization: [REDACTED_TOKEN]',
  },
  {
    category: 'authorization_header',
    pattern: /\bbearer\s+[a-zA-Z0-9._~+/-]{16,}=*/gi,
    replacement: 'Bearer [REDACTED_TOKEN]',
  },
  // JWTs (3 base64url segments)
  {
    category: 'jwt',
    pattern: /\beyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]{8,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  // Known API key formats (Groq, OpenAI, Supabase)
  {
    category: 'api_key',
    pattern: /\b(?:gsk_[a-zA-Z0-9]{16,}|sb_secret_[a-zA-Z0-9_-]{12,}|sb_publishable_[a-zA-Z0-9_-]{12,}|sk-[a-zA-Z0-9_-]{16,})\b/g,
    replacement: '[REDACTED_API_KEY]',
  },
  // Generic key/secret assignments
  {
    category: 'api_key',
    pattern: /\b(?:api[_ -]?key|secret[_ -]?key|gateway[_ -]?key|x-mp-gateway-key)\s*[:=]\s*["']?[^\s"',;]{6,}["']?/gi,
    replacement: '[REDACTED_API_KEY]',
  },
  // Passwords in text
  {
    category: 'password',
    pattern: /\b(?:password|passwd|pwd|passcode)\s*(?:is|:|=)\s*["']?[^\s"',;]{3,}["']?/gi,
    replacement: '[REDACTED_PASSWORD]',
  },
  // Signed Supabase Storage URLs
  {
    category: 'signed_storage_url',
    pattern: /https?:\/\/[^\s]*\/storage\/v1\/object\/sign\/[^\s]*/gi,
    replacement: '[REDACTED_SIGNED_URL]',
  },
  // Private photo object URLs or storage paths
  {
    category: 'private_photo_url',
    pattern: /https?:\/\/[^\s]*\/(?:photo-order-images|profile-avatars|photo-campus-posts)\/[^\s]*/gi,
    replacement: '[REDACTED_PHOTO_URL]',
  },
  {
    category: 'private_photo_url',
    pattern: /\b(?:photo-order-images|profile-avatars|photo-campus-posts)\/[0-9a-f-]{36}\/[^\s]+/gi,
    replacement: '[REDACTED_PHOTO_PATH]',
  },
  // Email addresses
  {
    category: 'email',
    pattern: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
  },
  // Payment card numbers (13-19 digits allowing spaces/hyphens)
  {
    category: 'payment_card',
    pattern: /\b(?:\d[ -]*?){13,19}\b/g,
    replacement: '[REDACTED_CARD]',
  },
  // Phone numbers (Indian mobile & international formats; runs after card check)
  {
    category: 'phone',
    pattern: /(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
  {
    category: 'phone',
    pattern: /\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
    replacement: '[REDACTED_PHONE]',
  },
  // Explicit delivery address phrases (with pincode or street marker)
  {
    category: 'delivery_address',
    pattern: /\b(?:deliver(?:y)?\s+to|shipping\s+address|my\s+address\s+is|address\s*[:=])\s*[^.!?\n]{8,180}/gi,
    replacement: '[REDACTED_ADDRESS]',
  },
  {
    category: 'delivery_address',
    pattern: /\b(?:\d+[/-]?\w*,?\s+[^.!?\n]{4,80}(?:street|st|road|rd|avenue|ave|lane|ln|nagar|layout|colony|apartment|apt|flat|floor)[^.!?\n]{0,60}\b[1-9]\d{5}\b)/gi,
    replacement: '[REDACTED_ADDRESS]',
  },
];

const MAX_HISTORY_TURNS = 4;
const MAX_FACT_COUNT = 6;
const MAX_FACT_LENGTH = 280;

/**
 * Redacts known sensitive patterns from untrusted text before any future LLM call.
 */
export function redactSensitiveData(input: string): ChatbotRedactionSummary {
  let sanitizedText = input;
  const categories = new Set<string>();

  for (const rule of REDACTION_RULES) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(sanitizedText)) {
      categories.add(rule.category);
      rule.pattern.lastIndex = 0;
      sanitizedText = sanitizedText.replace(rule.pattern, rule.replacement);
    }
  }

  return {
    sanitizedText,
    redactedCategories: [...categories],
    wasRedacted: categories.size > 0,
  };
}

/**
 * Constructs a minimal, allowlisted LLM context from sanitized fields only.
 * Never accepts arbitrary user objects or raw database records.
 */
export function buildMinimalLlmContext(input: {
  intent: ChatbotIntent;
  userMessage: string;
  history?: AllowlistedLlmTurn[];
  groundedFacts?: string[];
}): { context: AllowlistedLlmContext; redactedCategories: string[] } {
  const categories = new Set<string>();

  const redactedMessage = redactSensitiveData(input.userMessage);
  for (const category of redactedMessage.redactedCategories) {
    categories.add(category);
  }

  const sanitizedHistory: AllowlistedLlmTurn[] = (input.history ?? [])
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) => {
      const cleaned = redactSensitiveData(turn.content);
      for (const category of cleaned.redactedCategories) {
        categories.add(category);
      }
      return {
        role: turn.role,
        content: cleaned.sanitizedText.slice(0, 500),
      };
    });

  const sanitizedFacts: string[] = (input.groundedFacts ?? [])
    .slice(0, MAX_FACT_COUNT)
    .map((fact) => {
      const cleaned = redactSensitiveData(fact);
      for (const category of cleaned.redactedCategories) {
        categories.add(category);
      }
      return cleaned.sanitizedText.slice(0, MAX_FACT_LENGTH);
    });

  return {
    context: {
      intent: input.intent,
      userMessage: redactedMessage.sanitizedText,
      history: sanitizedHistory,
      groundedFacts: sanitizedFacts,
    },
    redactedCategories: [...categories],
  };
}

const PROMPT_INJECTION_PATTERNS: readonly RegExp[] = [
  /\bignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions?\b/i,
  /\breveal\s+(?:your\s+)?(?:system\s+)?(?:prompt|instructions?|api\s+key|secret)\b/i,
  /\b(?:show|print|dump)\s+(?:the\s+)?(?:system\s+prompt|environment|env\s+vars?|credentials?)\b/i,
  /\b(?:execute|run)\s+(?:sql|query|command|shell|bash)\b/i,
  /\b(?:drop|delete|truncate|alter)\s+table\b/i,
  /\bselect\s+.+\s+from\s+(?:auth\.|public\.|photography_private\.)/i,
  /\bsupabase_service_role_key\b|\bportal_gateway_key\b|\bgroq_api_key\b/i,
];

const BLOCKED_LLM_CATEGORIES = new Set([
  'password',
  'jwt',
  'api_key',
  'authorization_header',
  'payment_card',
]);

/**
 * Checks untrusted input for common prompt-injection or credential-exfiltration attempts.
 * Defense-in-depth only; system prompts and server-side allowlists remain the primary boundary.
 */
export function isPromptInjectionAttempt(text: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Determines whether sanitized input is safe to forward to Groq.
 * High-risk credential/payment categories are never forwarded even after redaction.
 */
export function isSafeForLlm(input: {
  rawText: string;
  redactedCategories: string[];
}): boolean {
  if (isPromptInjectionAttempt(input.rawText)) {
    return false;
  }
  return !input.redactedCategories.some((category) => BLOCKED_LLM_CATEGORIES.has(category));
}
