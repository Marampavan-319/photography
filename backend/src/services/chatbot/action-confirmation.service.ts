import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { ForbiddenError, ServiceUnavailableError, ValidationError } from '../../utils/AppError';

/**
 * Strictly allowlisted chatbot action types.
 * Checkout, payment, refunds, account deletion, and admin operations are FORBIDDEN.
 */
export const ALLOWED_CHATBOT_ACTION_TYPES = [
  'cart_add',
  'cart_update_qty',
  'wishlist_add',
  'wishlist_remove',
  'support_create',
] as const;

export type ChatbotConfirmedActionType = (typeof ALLOWED_CHATBOT_ACTION_TYPES)[number];

export const CONFIRMATION_TTL_MS = 5 * 60 * 1000;

export const createActionConfirmationSchema = z
  .object({
    actionType: z.enum(ALLOWED_CHATBOT_ACTION_TYPES),
    payload: z.record(z.string(), z.unknown()),
    idempotencyKey: z.string().trim().min(8).max(128),
  })
  .strict();

export interface ActionConfirmationRecord {
  id: string;
  actionType: ChatbotConfirmedActionType;
  status: 'pending' | 'consumed' | 'executed' | 'failed' | 'uncertain' | 'cancelled' | 'expired';
  payloadHash: string;
  idempotencyKey: string;
  createdAt: string;
  expiresAt: string;
}

export interface ConsumeConfirmationResult {
  authorized: boolean;
  reason?: 'not_found' | 'ownership_mismatch' | 'payload_tampered' | 'already_processed' | 'expired';
  id?: string;
  actionType?: ChatbotConfirmedActionType;
  payload?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface ActionConfirmationStore {
  create(input: {
    customerId: string;
    sessionId: string;
    actionType: ChatbotConfirmedActionType;
    payload: Record<string, unknown>;
    payloadHash: string;
    idempotencyKey: string;
  }): Promise<ActionConfirmationRecord>;
  cancel(input: { confirmationId: string; customerId: string; sessionId: string }): Promise<boolean>;
  consume(input: {
    confirmationId: string;
    customerId: string;
    sessionId: string;
    payloadHash: string;
    idempotencyKey: string;
  }): Promise<ConsumeConfirmationResult>;
  finalize(input: {
    confirmationId: string;
    status: 'executed' | 'failed' | 'uncertain';
    resultRef?: string;
  }): Promise<boolean>;
}

function stableSortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableSortValue);
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = stableSortValue((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function hashCanonicalActionPayload(
  actionType: ChatbotConfirmedActionType,
  payload: Record<string, unknown>,
): string {
  const canonical = JSON.stringify({ actionType, payload: stableSortValue(payload) });
  return createHash('sha256').update(canonical).digest('hex');
}

/**
 * Contract-gated Supabase store for photo_chat_action_confirmations RPCs.
 * Defaults to contractVerified=false so live writes stay disabled until deployed & verified.
 */
export class SupabaseActionConfirmationStore implements ActionConfirmationStore {
  constructor(
    private readonly options: { client: SupabaseClient | null; contractVerified?: boolean },
  ) {}

  private requireClient(): SupabaseClient {
    if (!this.options.contractVerified || !this.options.client) {
      throw new ServiceUnavailableError(
        'Action confirmation storage is not yet verified on the Pavan database.',
      );
    }
    return this.options.client;
  }

  public async create(input: Parameters<ActionConfirmationStore['create']>[0]): Promise<ActionConfirmationRecord> {
    const client = this.requireClient();
    const { data, error } = await client.rpc('photo_chat_create_action_confirmation_v1', {
      p_customer_id: input.customerId,
      p_session_id: input.sessionId,
      p_action_type: input.actionType,
      p_payload: input.payload,
      p_payload_hash: input.payloadHash,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error || !data || typeof data !== 'object') {
      const code = (error as { code?: unknown } | null)?.code;
      if (code === '42501') throw new ForbiddenError('Active customer session required.');
      throw new ServiceUnavailableError('Confirmation could not be created.');
    }
    return data as ActionConfirmationRecord;
  }

  public async cancel(input: Parameters<ActionConfirmationStore['cancel']>[0]): Promise<boolean> {
    const client = this.requireClient();
    const { data, error } = await client.rpc('photo_chat_cancel_action_confirmation_v1', {
      p_confirmation_id: input.confirmationId,
      p_customer_id: input.customerId,
      p_session_id: input.sessionId,
    });
    if (error) return false;
    return data === true;
  }

  public async consume(input: Parameters<ActionConfirmationStore['consume']>[0]): Promise<ConsumeConfirmationResult> {
    const client = this.requireClient();
    const { data, error } = await client.rpc('photo_chat_consume_action_confirmation_v1', {
      p_confirmation_id: input.confirmationId,
      p_customer_id: input.customerId,
      p_session_id: input.sessionId,
      p_payload_hash: input.payloadHash,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error || !data || typeof data !== 'object') {
      throw new ServiceUnavailableError('Confirmation authorization check failed.');
    }
    return data as ConsumeConfirmationResult;
  }

  public async finalize(input: Parameters<ActionConfirmationStore['finalize']>[0]): Promise<boolean> {
    const client = this.requireClient();
    const { data, error } = await client.rpc('photo_chat_finalize_action_confirmation_v1', {
      p_confirmation_id: input.confirmationId,
      p_status: input.status,
      p_result_ref: input.resultRef ?? null,
    });
    if (error) return false;
    return data === true;
  }
}

export class ChatbotActionConfirmationService {
  constructor(private readonly store: ActionConfirmationStore) {}

  public async prepareConfirmation(
    rawInput: unknown,
    auth: { isAuthenticated: boolean; portalRole: string | null; customerId: string | null; sessionId: string | null },
  ): Promise<ActionConfirmationRecord & { executionEnabled: false }> {
    if (!auth.isAuthenticated || auth.portalRole !== 'customer' || !auth.customerId || !auth.sessionId) {
      throw new ForbiddenError('Authenticated Customer session required to confirm actions.');
    }
    const parsed = createActionConfirmationSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new ValidationError('Invalid or disallowed chatbot action.');
    }
    const payloadHash = hashCanonicalActionPayload(parsed.data.actionType, parsed.data.payload);
    const created = await this.store.create({
      customerId: auth.customerId,
      sessionId: auth.sessionId,
      actionType: parsed.data.actionType,
      payload: parsed.data.payload,
      payloadHash,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    return { ...created, executionEnabled: false };
  }

  public async authorizeExecution(input: {
    confirmationId: string;
    customerId: string;
    sessionId: string;
    actionType: ChatbotConfirmedActionType;
    payload: Record<string, unknown>;
    idempotencyKey: string;
  }): Promise<ConsumeConfirmationResult> {
    const payloadHash = hashCanonicalActionPayload(input.actionType, input.payload);
    return this.store.consume({
      confirmationId: input.confirmationId,
      customerId: input.customerId,
      sessionId: input.sessionId,
      payloadHash,
      idempotencyKey: input.idempotencyKey,
    });
  }
}
