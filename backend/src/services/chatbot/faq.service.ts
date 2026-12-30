import type { ChatbotRepository } from '../../repositories/chatbot.repository';
import type { ChatbotFaqRecord } from '../../types/chatbot.types';
import { normalizeMessageText } from './intent.service';
import { redactSensitiveData } from './privacy.util';

export const CHATBOT_FAQ_LIMITS = {
  maxResults: 5,
  maxFetchPool: 50,
  minConfidence: 0.45,
} as const;

const SAFE_CUSTOMER_PATH_PATTERN =
  /^\/(?:$|products(?:\/[a-zA-Z0-9_-]+(?:\/reviews)?)?$|combos\/[a-zA-Z0-9_-]+$|cart$|checkout$|wishlist$|profile(?:\?[a-zA-Z0-9_=&-]+)?$|support(?:#[a-zA-Z0-9_-]+)?$|apply-ambassador$|customer\/auth$)/;

/**
 * Validates that a FAQ navigation link points strictly to an allowlisted Customer Portal route.
 * Rejects external URLs, javascript: URIs, and privileged Admin/Manufacturer/Ambassador routes.
 */
export function isSafeCustomerNavigationPath(rawPath: string | undefined | null): boolean {
  if (!rawPath || typeof rawPath !== 'string') {
    return false;
  }
  const trimmed = rawPath.trim();
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('//')) {
    return false;
  }
  return SAFE_CUSTOMER_PATH_PATTERN.test(trimmed);
}

/**
 * Formats bounded, redacted FAQ snippets suitable as grounded context for lightweight
 * Groq retrieval without a vector database or paid embedding service.
 */
export function buildSanitizedFaqContext(matches: RankedFaqMatch[]): string[] {
  return matches.slice(0, 3).map((match) => {
    const cleanedQ = redactSensitiveData(match.faq.question).sanitizedText.slice(0, 140);
    const cleanedA = redactSensitiveData(match.faq.answer).sanitizedText.slice(0, 260);
    return `FAQ [${match.faq.category}]: ${cleanedQ} -> ${cleanedA}`;
  });
}

export interface RankedFaqMatch {
  faq: ChatbotFaqRecord;
  score: number;
  confidence: number;
  matchType: 'exact' | 'keyword';
}

export interface FaqLookupResult {
  matched: boolean;
  best: RankedFaqMatch | null;
  matches: RankedFaqMatch[];
}

function tokenize(text: string): Set<string> {
  return new Set(
    normalizeMessageText(text)
      .replace(/\?/g, '')
      .split(' ')
      .filter((token) => token.length >= 2),
  );
}

/**
 * Database-driven FAQ matching service.
 *
 * Only active FAQs from `ChatbotRepository.listActiveFaqs` (Supabase `photo_chat_faqs`)
 * are considered. No business FAQs are hardcoded or stored in local JSON files.
 * Treat FAQ content as untrusted data before passing to any LLM prompt.
 */
export class ChatbotFaqService {
  private readonly repository?: ChatbotRepository;

  constructor(repository?: ChatbotRepository) {
    this.repository = repository;
  }

  public isAvailable(): boolean {
    return Boolean(this.repository);
  }

  public async findMatchingFaqs(
    rawQuestion: string,
    options: { category?: string; limit?: number } = {},
  ): Promise<FaqLookupResult> {
    if (!this.repository) {
      return { matched: false, best: null, matches: [] };
    }

    const normalizedQuery = normalizeMessageText(rawQuestion).replace(/\?/g, '').trim();
    if (!normalizedQuery) {
      return { matched: false, best: null, matches: [] };
    }

    const limit = Math.min(
      Math.max(1, options.limit ?? CHATBOT_FAQ_LIMITS.maxResults),
      CHATBOT_FAQ_LIMITS.maxResults,
    );

    const rows = await this.repository.listActiveFaqs({
      category: options.category,
      pagination: { limit: CHATBOT_FAQ_LIMITS.maxFetchPool, offset: 0 },
    });

    const queryTokens = tokenize(normalizedQuery);
    const ranked: RankedFaqMatch[] = [];

    for (const faq of rows) {
      // Fail closed: customer-facing FAQs require BOTH active === true AND approved === true.
      if (faq.active !== true || faq.approved !== true) {
        continue;
      }

      if (options.category && faq.category.toLowerCase() !== options.category.toLowerCase()) {
        continue;
      }

      const normalizedFaqQuestion = normalizeMessageText(faq.question).replace(/\?/g, '').trim();
      if (normalizedFaqQuestion === normalizedQuery) {
        ranked.push({
          faq,
          score: 1000 + faq.priority,
          confidence: 1,
          matchType: 'exact',
        });
        continue;
      }

      const keywordHits = faq.keywords.filter((keyword) => {
        const normKw = normalizeMessageText(keyword).replace(/\?/g, '').trim();
        return normKw.length > 0 && normalizedQuery.includes(normKw);
      }).length;

      const questionTokens = tokenize(normalizedFaqQuestion);
      let tokenOverlap = 0;
      for (const token of queryTokens) {
        if (questionTokens.has(token)) {
          tokenOverlap += 1;
        }
      }

      const denom = Math.max(1, Math.min(queryTokens.size, questionTokens.size));
      const overlapRatio = tokenOverlap / denom;
      const confidence = Number(
        Math.min(0.95, keywordHits * 0.25 + overlapRatio * 0.6).toFixed(2),
      );

      if (confidence >= CHATBOT_FAQ_LIMITS.minConfidence) {
        ranked.push({
          faq,
          score: Math.round(confidence * 100) + keywordHits * 10 + Math.min(faq.priority, 50),
          confidence,
          matchType: 'keyword',
        });
      }
    }

    ranked.sort((a, b) => b.score - a.score);
    const bounded = ranked.slice(0, limit);

    return {
      matched: bounded.length > 0,
      best: bounded[0] ?? null,
      matches: bounded,
    };
  }
}

export function createChatbotFaqService(repository?: ChatbotRepository): ChatbotFaqService {
  return new ChatbotFaqService(repository);
}
