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
  /**
   * Must be `false` for customer/JWT-scoped clients so only the shared public
   * client may populate the process-level public catalogue cache.
   */
  allowSharedCache?: boolean;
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

interface RawPavanInventoryRow {
  sku?: unknown;
  product_id?: unknown;
  stock?: unknown;
  active?: unknown;
  price?: unknown;
  details?: unknown;
}

interface RawPavanEntityRow {
  id?: unknown;
  kind?: unknown;
  name?: unknown;
  metadata?: unknown;
}

function parsePhotoCapacityFromText(text: string | undefined): number | undefined {
  if (!text) return undefined;
  const m = text.match(/\b(\d{1,4})\s*photos?\b/i);
  if (!m?.[1]) return undefined;
  const n = Number(m[1]);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

function safeId(raw: string): string {
  return raw
    .replace(/^(?:product|collection|combo):/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

function buildGroupedCatalogueProducts(
  invRows: RawPavanInventoryRow[],
  entityRows: RawPavanEntityRow[],
): Record<string, unknown>[] {
  const productEntityMap = new Map<string, RawPavanEntityRow>();
  const comboOptionMap = new Map<
    string,
    { slug: string; title: string; img?: string; includedItems: Array<{ name: string; qty: number }> }
  >();

  for (const entity of entityRows) {
    const id = typeof entity.id === 'string' ? entity.id : '';
    const meta =
      entity.metadata && typeof entity.metadata === 'object' && !Array.isArray(entity.metadata)
        ? (entity.metadata as Record<string, unknown>)
        : {};
    if (entity.kind === 'product' && id) {
      productEntityMap.set(id, entity);
    } else if (entity.kind === 'combo_collection') {
      const slug = typeof meta.slug === 'string' ? meta.slug : safeId(id);
      const options = Array.isArray(meta.options) ? meta.options : [];
      for (const opt of options) {
        if (!opt || typeof opt !== 'object' || Array.isArray(opt)) continue;
        const o = opt as Record<string, unknown>;
        const optId = typeof o.id === 'string' ? o.id : '';
        if (!optId) continue;
        const rawItems = Array.isArray(o.includedItems) ? o.includedItems : [];
        const includedItems = rawItems
          .map((item) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
            const it = item as Record<string, unknown>;
            const name = typeof it.name === 'string' ? it.name.trim().slice(0, 120) : '';
            if (!name) return null;
            const qtyMatch = typeof it.qty === 'string' ? it.qty.match(/\d+/) : null;
            const qty = qtyMatch ? Math.max(1, Math.min(99, Number(qtyMatch[0]))) : 1;
            return { name, qty };
          })
          .filter((x): x is { name: string; qty: number } => x !== null)
          .slice(0, 20);

        comboOptionMap.set(optId, {
          slug: safeId(slug),
          title:
            (typeof o.comboTitle === 'string' && o.comboTitle.trim()) ||
            (typeof entity.name === 'string' && entity.name.trim()) ||
            optId,
          img: typeof o.img === 'string' ? o.img : typeof meta.coverImg === 'string' ? meta.coverImg : undefined,
          includedItems,
        });
      }
    }
  }

  const grouped = new Map<
    string,
    {
      id: string;
      name: string;
      category: string;
      description?: string;
      isCombo: boolean;
      pagePath: string;
      imageUrl: string | null;
      tags: string[];
      comboContents?: Array<{ name: string; qty: number }>;
      variants: Array<Record<string, unknown>>;
    }
  >();

  for (const row of invRows) {
    if (row.active !== true) continue;
    const rawProductId = typeof row.product_id === 'string' ? row.product_id.trim() : '';
    const sku = typeof row.sku === 'string' ? row.sku.trim() : '';
    const price = typeof row.price === 'number' && Number.isFinite(row.price) ? row.price : NaN;
    const stock = typeof row.stock === 'number' && Number.isFinite(row.stock) ? Math.max(0, Math.floor(row.stock)) : 0;
    if (!rawProductId || !sku || !Number.isFinite(price) || price < 0) continue;

    const details =
      row.details && typeof row.details === 'object' && !Array.isArray(row.details)
        ? (row.details as Record<string, unknown>)
        : {};
    const options =
      details.options && typeof details.options === 'object' && !Array.isArray(details.options)
        ? (details.options as Record<string, unknown>)
        : {};

    const entity = productEntityMap.get(rawProductId);
    const entityMeta =
      entity?.metadata && typeof entity.metadata === 'object' && !Array.isArray(entity.metadata)
        ? (entity.metadata as Record<string, unknown>)
        : {};
    const comboInfo = comboOptionMap.get(rawProductId);

    const category =
      (typeof details.category === 'string' && details.category.trim()) ||
      (typeof entityMeta.category === 'string' && entityMeta.category.trim()) ||
      (comboInfo ? 'Combo Collection' : 'Products');
    const isCombo = Boolean(comboInfo) || category.toLowerCase().includes('combo');
    const id = safeId(rawProductId);
    if (!id) continue;

    const rawName =
      (typeof details.name === 'string' && details.name.trim()) ||
      comboInfo?.title ||
      (typeof entity?.name === 'string' && entity.name.trim()) ||
      rawProductId;
    const rawImg =
      (typeof details.img === 'string' && details.img.trim()) ||
      comboInfo?.img ||
      (typeof entityMeta.img === 'string' && entityMeta.img.trim()) ||
      null;
    const size =
      (typeof options.Size === 'string' && options.Size.trim().slice(0, 80)) ||
      (typeof details.meta === 'string' && details.meta.trim().slice(0, 80)) ||
      undefined;
    const label =
      (typeof details.meta === 'string' && details.meta.trim().slice(0, 120)) ||
      size ||
      rawName.slice(0, 120);
    const photoCapacity =
      parsePhotoCapacityFromText(
        typeof options['Photo Capacity'] === 'string' ? options['Photo Capacity'] : undefined,
      ) ?? parsePhotoCapacityFromText(typeof details.meta === 'string' ? details.meta : undefined);

    const pagePath = isCombo
      ? `/combos/${comboInfo?.slug || id}`
      : `/products/${id}`;

    let product = grouped.get(id);
    if (!product) {
      const desc =
        typeof entityMeta.description === 'string' && entityMeta.description.trim()
          ? entityMeta.description.trim().slice(0, 400)
          : undefined;
      product = {
        id,
        name: rawName.slice(0, 160),
        category: category.slice(0, 80),
        description: desc,
        isCombo,
        pagePath: /^\/(?:products|combos)\/[a-zA-Z0-9_-]+$/.test(pagePath) ? pagePath : `/products/${id}`,
        imageUrl: rawImg && rawImg.length <= 300 ? rawImg : null,
        tags: [],
        comboContents: comboInfo?.includedItems,
        variants: [],
      };
      grouped.set(id, product);
    }

    if (product.variants.length < 50) {
      product.variants.push({
        sku: sku.slice(0, 160),
        label,
        ...(size ? { size } : {}),
        price,
        currency: 'INR',
        inStock: stock > 0,
        stockCount: stock,
        active: true,
        ...(photoCapacity ? { photoCapacity } : {}),
      });
    }
  }

  return [...grouped.values()].map((p) => ({
    ...p,
    published: true,
  }));
}

const PUBLIC_CATALOGUE_CACHE_TTL_MS = 60_000;
let cachedPublicCatalogue: { expiresAt: number; products: Record<string, unknown>[] } | null = null;
let pendingPublicCatalogue: Promise<Record<string, unknown>[]> | null = null;

export class SupabaseChatbotCatalogueAdapter implements ChatbotCatalogueAdapter {
  constructor(private readonly options: ContractGatedClientOptions) {}

  private async loadGroupedCatalogue(): Promise<Record<string, unknown>[]> {
    const useSharedCache = this.options.allowSharedCache === true;
    const now = Date.now();
    if (useSharedCache && cachedPublicCatalogue && now < cachedPublicCatalogue.expiresAt) {
      return cachedPublicCatalogue.products;
    }
    if (useSharedCache && pendingPublicCatalogue) {
      return pendingPublicCatalogue;
    }

    const client = getVerifiedClient(this.options);
    const flight = Promise.all([
      client
        .from('photo_v2_inventory')
        .select('sku, product_id, stock, active, price, details')
        .eq('active', true)
        .limit(200),
      client
        .from('photo_catalogue_entities')
        .select('id, kind, name, metadata')
        .in('kind', ['product', 'combo_collection'])
        .limit(200),
    ])
      .then(([invRes, entRes]) => {
        if (invRes.error || !Array.isArray(invRes.data)) {
          throw new ServiceUnavailableError('Catalogue inventory could not be loaded.');
        }
        const entities =
          !entRes.error && Array.isArray(entRes.data) ? (entRes.data as RawPavanEntityRow[]) : [];
        const products = buildGroupedCatalogueProducts(
          invRes.data as RawPavanInventoryRow[],
          entities,
        );
        if (useSharedCache) {
          cachedPublicCatalogue = {
            expiresAt: Date.now() + PUBLIC_CATALOGUE_CACHE_TTL_MS,
            products,
          };
        }
        return products;
      })
      .finally(() => {
        if (useSharedCache) {
          pendingPublicCatalogue = null;
        }
      });

    if (useSharedCache) {
      pendingPublicCatalogue = flight;
    }
    return flight;
  }

  public async listPublishedProducts(input: ChatbotCatalogueSearchInput): Promise<unknown[]> {
    let products = await this.loadGroupedCatalogue();

    if (input.category) {
      const targetCat = input.category.toLowerCase();
      products = products.filter((p) => {
        const cat = String(p.category ?? '').toLowerCase();
        if (targetCat === 'mini albums') {
          const hay = `${String(p.name ?? '')} ${String(p.description ?? '')} ${String(p.id ?? '')}`.toLowerCase();
          return cat === 'mini albums' || (cat.includes('album') && hay.includes('mini'));
        }
        return cat === targetCat || cat.includes(targetCat) || targetCat.includes(cat);
      });
    }

    if (input.query) {
      const tokens = input.query
        .toLowerCase()
        .split(/\s+/)
        .map((t) => t.replace(/s$/, ''))
        .filter((t) => t.length >= 2);
      if (tokens.length > 0) {
        const filtered = products.filter((p) => {
          const hay = `${String(p.name ?? '')} ${String(p.category ?? '')} ${String(p.description ?? '')} ${String(p.id ?? '')}`.toLowerCase();
          return tokens.some((tok) => hay.includes(tok));
        });
        if (filtered.length > 0) {
          products = filtered;
        }
      }
    }

    return products;
  }

  public async getPublishedProductById(productId: string): Promise<unknown | null> {
    const products = await this.loadGroupedCatalogue();
    const normalized = safeId(productId);
    return products.find((p) => p.id === productId || p.id === normalized) ?? null;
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
