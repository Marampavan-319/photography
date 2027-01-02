import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import {
  buildTimestampedOperationKey,
  getSavedCart,
  mutateCartItemAtomic,
} from '../../repositories/cart.repository';
import { mutateWishlistAtomic } from '../../repositories/customer.repository';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../utils/AppError';
import {
  type ActionConfirmationStore,
  type ChatbotConfirmedActionType,
  hashCanonicalActionPayload,
} from './action-confirmation.service';

const productIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9_:-]+$/, 'Invalid product identifier');

const skuSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9_:-]+$/, 'Invalid SKU');

const cartAddPayloadSchema = z
  .object({
    productId: productIdSchema,
    sku: skuSchema.optional(),
    qty: z.number().int().min(1).max(20),
    variantLabel: z.string().trim().max(120).optional(),
  })
  .strict();

const cartUpdateQtyPayloadSchema = z
  .object({
    productId: productIdSchema,
    sku: skuSchema.optional(),
    qty: z.number().int().min(0).max(20),
  })
  .strict();

const wishlistPayloadSchema = z
  .object({
    productId: productIdSchema,
  })
  .strict();

export type ActionExecutionOutcome =
  | {
      executed: true;
      actionType: ChatbotConfirmedActionType;
      status: 'executed';
      resultRef: string;
      summary: string;
    }
  | {
      executed: false;
      actionType?: ChatbotConfirmedActionType;
      status: 'disabled' | 'rejected' | 'failed' | 'uncertain';
      reason: string;
    };

export interface ChatbotActionExecutorOptions {
  store: ActionConfirmationStore;
  /**
   * Must remain `false` until live Pavan action confirmation & business RPC
   * end-to-end verification is explicitly approved.
   */
  executionEnabled?: boolean;
}

interface VerifiedInventoryRow {
  sku: string;
  product_id: string;
  stock: number;
  active: boolean;
  price: number;
  details: Record<string, unknown> | null;
}

async function verifyActiveInventory(
  client: SupabaseClient,
  productId: string,
  sku: string | undefined,
  requiredQty: number,
): Promise<VerifiedInventoryRow> {
  let query = client
    .from('photo_v2_inventory')
    .select('sku, product_id, stock, active, price, details')
    .eq('product_id', productId)
    .eq('active', true);

  if (sku) {
    query = query.eq('sku', sku);
  }

  const { data, error } = await query.limit(1);
  if (error) {
    throw new ServiceUnavailableError('Inventory availability could not be verified.');
  }

  const row = Array.isArray(data) ? (data[0] as VerifiedInventoryRow | undefined) : undefined;
  if (!row) {
    throw new NotFoundError('Requested product is not currently available.');
  }
  if (typeof row.stock !== 'number' || !Number.isFinite(row.stock) || row.stock < requiredQty) {
    throw new ConflictError('Insufficient stock available for the requested quantity.');
  }
  return row;
}

function isDeterministicRejection(err: unknown): boolean {
  return (
    err instanceof ValidationError ||
    err instanceof NotFoundError ||
    err instanceof ConflictError ||
    err instanceof ForbiddenError
  );
}

/**
 * Confirmation-gated executor for the 4 allowlisted chatbot business actions:
 * - cart_add / cart_update_qty  -> existing `photo_saved_cart` repository (RLS)
 * - wishlist_add / wishlist_remove -> existing `photo_customer_state` repository (RLS)
 *
 * Explicitly excludes support tickets, checkout, payment, refunds, account deletion, and admin operations.
 * Defaults to `executionEnabled: false` so live mutations stay blocked until approved.
 */
export class ChatbotActionExecutor {
  private readonly store: ActionConfirmationStore;
  private readonly executionEnabled: boolean;

  constructor(options: ChatbotActionExecutorOptions) {
    this.store = options.store;
    this.executionEnabled = options.executionEnabled ?? false;
  }

  public async executeConfirmedAction(input: {
    confirmationId: string;
    sessionId: string;
    actionType: ChatbotConfirmedActionType;
    payload: Record<string, unknown>;
    idempotencyKey: string;
    explicitlyConfirmed: true;
    auth: {
      isAuthenticated: boolean;
      portalRole: string | null;
      customerId: string | null;
    };
    customerScopedClient: SupabaseClient | null;
  }): Promise<ActionExecutionOutcome> {
    if (
      !input.auth.isAuthenticated ||
      input.auth.portalRole !== 'customer' ||
      !input.auth.customerId ||
      !input.customerScopedClient
    ) {
      throw new ForbiddenError('Authenticated Customer session required to execute actions.');
    }

    if (input.explicitlyConfirmed !== true) {
      return {
        executed: false,
        actionType: input.actionType,
        status: 'rejected',
        reason: 'Explicit customer confirmation is required.',
      };
    }

    if (!this.executionEnabled) {
      return {
        executed: false,
        actionType: input.actionType,
        status: 'disabled',
        reason: 'Chatbot business action execution is currently disabled.',
      };
    }

    const payloadHash = hashCanonicalActionPayload(input.actionType, input.payload);

    // Atomically consume confirmation ONCE before executing any business write.
    const consumed = await this.store.consume({
      confirmationId: input.confirmationId,
      customerId: input.auth.customerId,
      sessionId: input.sessionId,
      payloadHash,
      idempotencyKey: input.idempotencyKey,
    });

    if (!consumed.authorized || !consumed.actionType || !consumed.payload) {
      return {
        executed: false,
        actionType: input.actionType,
        status: 'rejected',
        reason: consumed.reason ?? 'confirmation_rejected',
      };
    }

    // Execute strictly using the STORED, revalidated actionType & payload.
    const storedAction = consumed.actionType;
    const storedPayload = consumed.payload;
    const customerId = input.auth.customerId;
    const client = input.customerScopedClient;
    const operationKey = buildTimestampedOperationKey('chatbot', input.idempotencyKey);

    try {
      const outcome = await this.dispatchStoredAction(
        client,
        customerId,
        storedAction,
        storedPayload,
        operationKey,
      );

      await this.store.finalize({
        confirmationId: input.confirmationId,
        status: 'executed',
        resultRef: outcome.resultRef,
      });

      return {
        executed: true,
        actionType: storedAction,
        status: 'executed',
        resultRef: outcome.resultRef,
        summary: outcome.summary,
      };
    } catch (err) {
      // Never blindly retry. Mark deterministic rejections as `failed`;
      // mark network/unknown failures as `uncertain` for safe reconciliation.
      const finalStatus = isDeterministicRejection(err) ? 'failed' : 'uncertain';
      const safeReason =
        err instanceof Error && isDeterministicRejection(err)
          ? err.message
          : finalStatus === 'uncertain'
            ? 'Action outcome could not be confirmed. Please check your account before retrying.'
            : 'Action could not be completed.';

      await this.store.finalize({
        confirmationId: input.confirmationId,
        status: finalStatus,
        resultRef: finalStatus,
      });

      return {
        executed: false,
        actionType: storedAction,
        status: finalStatus,
        reason: safeReason,
      };
    }
  }

  private async dispatchStoredAction(
    client: SupabaseClient,
    customerId: string,
    actionType: ChatbotConfirmedActionType,
    payload: Record<string, unknown>,
    operationKey: string,
  ): Promise<{ resultRef: string; summary: string }> {
    switch (actionType) {
      case 'cart_add': {
        const parsed = cartAddPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new ValidationError('Invalid cart_add payload.');
        }
        const inv = await verifyActiveInventory(
          client,
          parsed.data.productId,
          parsed.data.sku,
          parsed.data.qty,
        );
        // Atomic RPC enforces mandatory personalization (redirects if upload/drive required),
        // aggregate stock, 20-line / 110KB limits, and durable idempotency.
        const result = await mutateCartItemAtomic(client, {
          action: 'add',
          productId: inv.product_id,
          sku: inv.sku,
          qty: parsed.data.qty,
          operationKey,
        });
        const cartItemId =
          typeof result.resultMeta.cartItemId === 'string'
            ? result.resultMeta.cartItemId
            : inv.sku;
        return {
          resultRef: `cart:${cartItemId}`,
          summary: `Added ${parsed.data.qty} × ${inv.product_id} to your cart.`,
        };
      }

      case 'cart_update_qty': {
        const parsed = cartUpdateQtyPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new ValidationError('Invalid cart_update_qty payload.');
        }
        const existing = await getSavedCart(client, customerId);
        const items = [...(existing?.items ?? [])] as Array<Record<string, unknown>>;
        const matches = items.filter(
          (item) =>
            item.productId === parsed.data.productId &&
            (parsed.data.sku ? item.sku === parsed.data.sku : true),
        );
        if (matches.length === 0) {
          throw new NotFoundError('Item was not found in your cart.');
        }
        if (matches.length > 1) {
          throw new ValidationError('Multiple matching cart lines found; specify the exact line.');
        }
        const cartItemId =
          typeof matches[0]?.cartItemId === 'string' ? matches[0].cartItemId : undefined;

        if (parsed.data.qty === 0) {
          await mutateCartItemAtomic(client, {
            action: 'remove',
            productId: parsed.data.productId,
            sku: parsed.data.sku,
            qty: 0,
            cartItemId,
            operationKey,
          });
          return {
            resultRef: `cart:${parsed.data.productId}:removed`,
            summary: `Removed ${parsed.data.productId} from your cart.`,
          };
        }
        await verifyActiveInventory(
          client,
          parsed.data.productId,
          parsed.data.sku,
          parsed.data.qty,
        );
        await mutateCartItemAtomic(client, {
          action: 'update_qty',
          productId: parsed.data.productId,
          sku: parsed.data.sku,
          qty: parsed.data.qty,
          cartItemId,
          operationKey,
        });
        return {
          resultRef: `cart:${parsed.data.productId}:${parsed.data.qty}`,
          summary: `Updated ${parsed.data.productId} quantity to ${parsed.data.qty}.`,
        };
      }

      case 'wishlist_add': {
        const parsed = wishlistPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new ValidationError('Invalid wishlist_add payload.');
        }
        await mutateWishlistAtomic(client, {
          action: 'add',
          productId: parsed.data.productId,
          operationKey,
        });
        return {
          resultRef: `wishlist:add:${parsed.data.productId}`,
          summary: `Added ${parsed.data.productId} to your wishlist.`,
        };
      }

      case 'wishlist_remove': {
        const parsed = wishlistPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new ValidationError('Invalid wishlist_remove payload.');
        }
        await mutateWishlistAtomic(client, {
          action: 'remove',
          productId: parsed.data.productId,
          operationKey,
        });
        return {
          resultRef: `wishlist:remove:${parsed.data.productId}`,
          summary: `Removed ${parsed.data.productId} from your wishlist.`,
        };
      }
    }
  }
}
