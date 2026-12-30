import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatbotAiProvider } from '../../types/chatbot.types';
import { ServiceUnavailableError } from '../../utils/AppError';
import type { ChatbotAmbassadorAdapter } from './ambassador.adapter';
import type { ChatbotCatalogueAdapter, ChatbotCatalogueSearchInput } from './catalogue.adapter';
import type { ChatbotOrderAdapter } from './order.adapter';
import type { LlmQuotaManager, QuotaReservationResult } from './quota.interface';
import type {
  ChatbotSupportAdapter,
  PrepareSupportTicketInput,
  SupportTicketConfirmationRecord,
} from './support.adapter';
import type {
  CartItemSummary,
  ChatbotCartAdapter,
  ChatbotWishlistAdapter,
  WishlistItemSummary,
} from './shopping-journey.service';

/**
 * Contract-gated Supabase adapters targeting Pavan V2 contracts only:
 * - photo_catalogue_entities, photo_v2_inventory, photo_pricing_settings_v2
 * - photo_v2_orders (request-scoped RLS)
 * - photo_v2_support (read-only; live ticket writes remain disabled)
 * - photo_applications (read-only)
 * - Atomic shared LLM quota RPC (proposed — NOT yet deployed)
 *
 * Every adapter defaults to `contractVerified: false` and fails closed.
 */

export interface ContractGatedClientOptions {
  client: SupabaseClient | null;
  contractVerified?: boolean;
}

function getVerifiedClient(options: ContractGatedClientOptions): SupabaseClient {
  if (!options.contractVerified) {
    throw new ServiceUnavailableError(
      'Pavan database contract is not verified for live chatbot execution.',
    );
  }
  if (!options.client) {
    throw new ServiceUnavailableError('Supabase client is not configured.');
  }
  return options.client;
}

export class SupabaseChatbotCatalogueAdapter implements ChatbotCatalogueAdapter {
  constructor(private readonly options: ContractGatedClientOptions) {}

  public async listPublishedProducts(input: ChatbotCatalogueSearchInput): Promise<unknown[]> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_v2_inventory')
      .select('sku, product_id, stock, active, price, details')
      .eq('active', true)
      .limit(Math.max(1, Math.min(input.limit, 25)));

    if (error || !Array.isArray(data)) {
      throw new ServiceUnavailableError('Catalogue inventory could not be loaded.');
    }
    return data;
  }

  public async getPublishedProductById(productId: string): Promise<unknown | null> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_catalogue_entities')
      .select('id, kind, metadata')
      .eq('id', productId)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableError('Catalogue entity could not be loaded.');
    }
    return data ?? null;
  }

  public async getPricingSettings(): Promise<unknown | null> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client.rpc('photo_pricing_settings_v2', {});
    if (error) {
      throw new ServiceUnavailableError('Pricing settings could not be loaded.');
    }
    return data ?? null;
  }
}

export class SupabaseChatbotOrderAdapter implements ChatbotOrderAdapter {
  constructor(private readonly options: ContractGatedClientOptions) {}

  public async listCustomerOrders(customerId: string, limit: number): Promise<unknown[]> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_v2_orders')
      .select('id, customer_id, created_at, stage, stage_history, items, estimated_dispatch')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(limit, 5)));

    if (error || !Array.isArray(data)) {
      throw new ServiceUnavailableError('Orders could not be loaded.');
    }
    return data;
  }

  public async getCustomerOrderByRef(customerId: string, orderRef: string): Promise<unknown | null> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_v2_orders')
      .select('id, customer_id, created_at, stage, stage_history, items, estimated_dispatch')
      .eq('customer_id', customerId)
      .eq('id', orderRef)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableError('Order could not be loaded.');
    }
    return data ?? null;
  }
}

export class SupabaseChatbotSupportAdapter implements ChatbotSupportAdapter {
  constructor(private readonly options: ContractGatedClientOptions) {}

  private static mapSupportRow(row: unknown): Record<string, unknown> | null {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      return null;
    }
    const r = row as Record<string, unknown>;
    if (
      typeof r.id !== 'string' ||
      typeof r.user_id !== 'string' ||
      typeof r.subject !== 'string' ||
      typeof r.status !== 'string' ||
      typeof r.created_at !== 'string'
    ) {
      return null;
    }
    return {
      id: r.id,
      customerId: r.user_id,
      subject: r.subject,
      status: r.status,
      orderId: typeof r.order_id === 'string' ? r.order_id : null,
      createdAt: r.created_at,
    };
  }

  public async listCustomerTickets(customerId: string, limit: number): Promise<unknown[]> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_v2_support')
      .select('id, user_id, subject, status, order_id, created_at')
      .eq('user_id', customerId)
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(limit, 5)));

    if (error || !Array.isArray(data)) {
      throw new ServiceUnavailableError('Support tickets could not be loaded.');
    }
    return data
      .map((row) => SupabaseChatbotSupportAdapter.mapSupportRow(row))
      .filter((row): row is Record<string, unknown> => row !== null);
  }

  public async getCustomerTicketById(customerId: string, ticketId: string): Promise<unknown | null> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_v2_support')
      .select('id, user_id, subject, status, order_id, created_at')
      .eq('user_id', customerId)
      .eq('id', ticketId)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableError('Support ticket could not be loaded.');
    }
    return data ? SupabaseChatbotSupportAdapter.mapSupportRow(data) : null;
  }

  public async getConfirmation(
    _confirmationId: string,
  ): Promise<SupportTicketConfirmationRecord | null> {
    throw new ServiceUnavailableError(
      'Support confirmation storage is not yet approved on the Pavan database.',
    );
  }

  public async consumeConfirmationAndCreateTicket(_input: {
    confirmationId: string;
    customerId: string;
    sessionId: string;
    payloadHash: string;
    idempotencyKey: string;
    ticket: PrepareSupportTicketInput;
  }): Promise<{ createdTicketId: string; status: string } | { duplicate: true; createdTicketId: string }> {
    throw new ServiceUnavailableError(
      'Live support ticket creation via chatbot is disabled pending DB confirmation RPC approval.',
    );
  }

  public async cancelConfirmation(
    _confirmationId: string,
    _customerId: string,
    _sessionId: string,
  ): Promise<boolean> {
    throw new ServiceUnavailableError(
      'Support confirmation storage is not yet approved on the Pavan database.',
    );
  }
}

export class SupabaseChatbotAmbassadorAdapter implements ChatbotAmbassadorAdapter {
  constructor(private readonly options: ContractGatedClientOptions) {}

  public async getCustomerApplicationStatus(customerId: string): Promise<unknown | null> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_applications')
      .select('id, customer_id, status, created_at, reviewed_at')
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableError('Ambassador application status could not be loaded.');
    }
    return data ?? null;
  }
}

/**
 * Atomic shared LLM quota manager adapter (no read-then-write local counters).
 * Stays disabled (`quota_backend_unavailable`) until the DB team deploys the approved RPCs.
 */
export class SupabaseLlmQuotaManager implements LlmQuotaManager {
  constructor(private readonly options: ContractGatedClientOptions) {}

  public async checkAndReserve(input: {
    provider: ChatbotAiProvider;
    model: string;
    estimatedTokens: number;
    actorKey: string;
  }): Promise<QuotaReservationResult> {
    if (!this.options.contractVerified || !this.options.client) {
      return { allowed: false, reason: 'quota_backend_unavailable' };
    }

    const { data, error } = await this.options.client.rpc('photo_chat_reserve_llm_quota_v1', {
      p_provider: input.provider,
      p_model: input.model,
      p_estimated_tokens: input.estimatedTokens,
      p_actor_key: input.actorKey,
    });

    if (error || !data || typeof data !== 'object') {
      return { allowed: false, reason: 'quota_backend_unavailable' };
    }

    const reply = data as {
      allowed?: boolean;
      reservationId?: string;
      reason?: QuotaReservationResult['reason'];
      retryAfterSeconds?: number;
    };
    return {
      allowed: reply.allowed === true,
      reservationId: typeof reply.reservationId === 'string' ? reply.reservationId : undefined,
      reason: reply.reason,
      retryAfterSeconds: reply.retryAfterSeconds,
    };
  }

  public async recordUsage(input: {
    reservationId?: string;
    provider: ChatbotAiProvider;
    model: string;
    tokensUsed: number;
    actorKey: string;
  }): Promise<void> {
    if (!this.options.contractVerified || !this.options.client || !input.reservationId) {
      return;
    }

    await this.options.client.rpc('photo_chat_record_llm_usage_v1', {
      p_reservation_id: input.reservationId,
      p_tokens_used: Math.max(0, Math.floor(input.tokensUsed)),
    });
  }

  public async markDispatched(input: { reservationId: string }): Promise<boolean> {
    if (!this.options.contractVerified || !this.options.client || !input.reservationId) {
      return false;
    }

    const { data, error } = await this.options.client.rpc('photo_chat_mark_llm_dispatched_v1', {
      p_reservation_id: input.reservationId,
    });
    if (error) return false;
    return data === true;
  }

  public async releaseReservation(input: { reservationId: string }): Promise<void> {
    if (!this.options.contractVerified || !this.options.client || !input.reservationId) {
      return;
    }

    await this.options.client.rpc('photo_chat_release_llm_quota_v1', {
      p_reservation_id: input.reservationId,
    });
  }
}

/**
 * Contract-gated read-only saved cart adapter (`public.photo_saved_cart`, request-scoped RLS).
 */
export class SupabaseChatbotCartAdapter implements ChatbotCartAdapter {
  constructor(private readonly options: ContractGatedClientOptions) {}

  public async getCustomerCart(customerId: string): Promise<CartItemSummary[]> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_saved_cart')
      .select('user_id, lines')
      .eq('user_id', customerId)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableError('Saved cart could not be loaded.');
    }
    const rawLines =
      data && Array.isArray((data as { lines?: unknown }).lines)
        ? ((data as { lines: unknown[] }).lines)
        : [];

    return rawLines.flatMap((line): CartItemSummary[] => {
      if (!line || typeof line !== 'object' || Array.isArray(line)) return [];
      const row = line as Record<string, unknown>;
      if (typeof row.productId !== 'string' || typeof row.name !== 'string') return [];
      const qty = typeof row.qty === 'number' && Number.isInteger(row.qty) && row.qty > 0 ? row.qty : 1;
      const unitPriceInr =
        typeof row.price === 'number' && Number.isFinite(row.price) && row.price >= 0
          ? row.price
          : null;
      return [{ productId: row.productId, name: row.name, qty, unitPriceInr, inStock: null }];
    });
  }
}

/**
 * Contract-gated read-only wishlist adapter (`public.photo_customer_state`, request-scoped RLS).
 */
export class SupabaseChatbotWishlistAdapter implements ChatbotWishlistAdapter {
  constructor(private readonly options: ContractGatedClientOptions) {}

  public async getCustomerWishlist(customerId: string): Promise<WishlistItemSummary[]> {
    const client = getVerifiedClient(this.options);
    const { data, error } = await client
      .from('photo_customer_state')
      .select('user_id, wishlist')
      .eq('user_id', customerId)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableError('Wishlist could not be loaded.');
    }
    const rawIds =
      data && Array.isArray((data as { wishlist?: unknown }).wishlist)
        ? ((data as { wishlist: unknown[] }).wishlist)
        : [];

    return rawIds
      .filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_:-]+$/.test(id))
      .slice(0, 20)
      .map((productId) => ({
        productId,
        name: productId,
        priceInr: null,
        inStock: null,
        pagePath: productId.startsWith('combo:')
          ? `/combos/${productId.slice('combo:'.length)}`
          : `/products/${productId}`,
      }));
  }
}
