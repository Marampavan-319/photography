import type { ChatbotAiProvider } from '../../types/chatbot.types';

export interface QuotaReservationResult {
  allowed: boolean;
  reservationId?: string;
  reason?: 'request_budget_exhausted' | 'token_budget_exhausted' | 'quota_backend_unavailable';
  retryAfterSeconds?: number;
}

export interface QuotaUsageSnapshot {
  requestsUsed: number;
  requestsLimit: number;
  tokensUsed: number;
  tokensLimit: number;
  windowEndsAt: string;
}

/**
 * Shared quota-management contract for future Supabase-backed free-tier enforcement.
 *
 * No persistent local counters or in-memory budgets are implemented here.
 * When no shared LlmQuotaManager is supplied, live LLM calls stay disabled rather than
 * falsely claiming free-tier budgets are enforced across server instances.
 */
export interface LlmQuotaManager {
  checkAndReserve(input: {
    provider: ChatbotAiProvider;
    model: string;
    estimatedTokens: number;
    actorKey: string;
  }): Promise<QuotaReservationResult>;

  recordUsage(input: {
    reservationId?: string;
    provider: ChatbotAiProvider;
    model: string;
    tokensUsed: number;
    actorKey: string;
  }): Promise<void>;

  markDispatched?(input: {
    reservationId: string;
  }): Promise<boolean>;

  releaseReservation?(input: {
    reservationId: string;
  }): Promise<void>;

  getUsage?(input: {
    provider: ChatbotAiProvider;
    model: string;
  }): Promise<QuotaUsageSnapshot | null>;
}
