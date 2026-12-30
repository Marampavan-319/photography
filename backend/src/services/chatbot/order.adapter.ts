import { z } from 'zod';

/**
 * Read-only customer order contracts for the Customer Portal hybrid chatbot.
 *
 * Grounded on the Pavan V2 contract (`public.photo_v2_orders`):
 * - `id`, `customer_id`, `created_at`, `stage`, `stage_history`, `items` (JSONB),
 *   `estimated_dispatch` (optional), `tracking_info` (optional).
 *
 * Legacy tables (`photo_orders`, `photo_order_items`, `photo_order_history`) are NOT
 * assumed to be supported by Pavan.
 *
 * SECURITY:
 * - Always enforce `customerId === verifiedCustomerId` (fail-closed).
 * - Strip `manufacturerId`, private production notes, delivery addresses, phone/email,
 *   payment credentials, and private photo URLs unconditionally.
 */

export const CHATBOT_ORDER_LIMITS = {
  maxOrdersReturned: 5,
  maxItemsPerOrder: 5,
  maxHistoryEntries: 9,
} as const;

export const chatbotOrderRefSchema = z
  .string()
  .trim()
  .refine(
    (value) =>
      /^MP-[A-Z0-9]{8}$/i.test(value) ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
    'Invalid order reference',
  );

const rawOrderStageEventSchema = z.object({
  stage: z.string().min(1).max(80),
  changedAt: z.string().min(1).max(60),
});

const rawOrderItemSummarySchema = z.object({
  name: z.string().min(1).max(160),
  qty: z.number().int().min(1).max(99),
});

export const rawChatbotOrderSchema = z.object({
  id: z.string().uuid(),
  orderNumber: z.string().regex(/^MP-[A-Z0-9]{8}$/i),
  customerId: z.string().min(1).max(120),
  createdAt: z.string().min(1).max(60),
  status: z.string().min(1).max(80),
  items: z.array(rawOrderItemSummarySchema).max(50).default([]),
  stageHistory: z.array(rawOrderStageEventSchema).max(20).default([]),
  lastUpdatedAt: z.string().min(1).max(60).optional(),
  trackingInfo: z.string().min(1).max(160).optional(),
  estimatedDispatch: z.string().min(1).max(120).optional(),
  stageIndex: z.number().int().optional(),
  schemaVersion: z.enum(['v1_0_7', 'v2_0_8', 'unknown']).optional(),
  // Optional sensitive fields accepted only so sanitizer drops them cleanly:
  manufacturerId: z.unknown().optional(),
  deliveryAddress: z.unknown().optional(),
  deliveryNotes: z.unknown().optional(),
  customerEmail: z.unknown().optional(),
  customerPhone: z.unknown().optional(),
  photos: z.unknown().optional(),
});

export type RawChatbotOrder = z.infer<typeof rawChatbotOrderSchema>;

export interface PublicChatbotOrderSummary {
  orderNumber: string;
  createdAt: string;
  status: string;
  productSummary: string[];
  stageHistory: Array<{ stage: string; changedAt: string }>;
  lastUpdatedAt: string | null;
  trackingInfo: string | null;
  estimatedDispatch: string | null;
}

export interface ChatbotOrderAuthContext {
  isAuthenticated: boolean;
  portalRole: 'customer' | 'admin' | 'manufacturer' | 'ambassador' | null;
  customerId: string | null;
}

/**
 * Dependency-injected read-only order repository adapter.
 * Implementations MUST use request-scoped RLS (`auth.uid()`), never service-role bypass.
 */
export interface ChatbotOrderAdapter {
  listCustomerOrders(customerId: string, limit: number): Promise<unknown[]>;
  getCustomerOrderByRef(customerId: string, orderRef: string): Promise<unknown | null>;
}

/**
 * Strictly validates an order row, verifies ownership against the authenticated customer ID,
 * and returns ONLY customer-safe fields (never internal/PII/photo/manufacturer fields).
 */
export function sanitizeCustomerOrder(
  raw: unknown,
  verifiedCustomerId: string,
): PublicChatbotOrderSummary | null {
  const parsed = rawChatbotOrderSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }

  // Fail-closed ownership verification.
  if (parsed.data.customerId !== verifiedCustomerId) {
    return null;
  }

  const stageHistory = parsed.data.stageHistory.slice(-CHATBOT_ORDER_LIMITS.maxHistoryEntries);
  const lastUpdatedAt =
    parsed.data.lastUpdatedAt ??
    (stageHistory.length > 0 ? stageHistory[stageHistory.length - 1]!.changedAt : null);

  const resolvedStatus =
    parsed.data.stageIndex !== undefined && parsed.data.schemaVersion !== undefined
      ? mapVersionedChatbotOrderStage(parsed.data.stageIndex, parsed.data.schemaVersion)
      : parsed.data.status;

  if (!resolvedStatus) {
    return null;
  }

  return {
    orderNumber: parsed.data.orderNumber.toUpperCase(),
    createdAt: parsed.data.createdAt,
    status: resolvedStatus,
    productSummary: parsed.data.items
      .slice(0, CHATBOT_ORDER_LIMITS.maxItemsPerOrder)
      .map((item) => `${item.qty}× ${item.name}`),
    stageHistory,
    lastUpdatedAt,
    trackingInfo: parsed.data.trackingInfo ?? null,
    estimatedDispatch: parsed.data.estimatedDispatch ?? null,
  };
}

export type ChatbotOrderSchemaVersion = 'v1_0_7' | 'v2_0_8' | 'unknown';

const LEGACY_0_7_STAGES = [
  'Order Placed',
  'Order Confirmed',
  'Manufacturer Processing',
  'Production',
  'Quality Check',
  'Packaging',
  'Dispatch',
  'Delivered',
] as const;

const V2_0_8_STAGES = [
  'Order Placed',
  'Order Confirmed',
  'Manufacturer Processing',
  'Production',
  'Quality Check',
  'Packaging',
  'Dispatch',
  'Delivery',
  'Delivered',
] as const;

/**
 * Version-specific order stage mapper resolving the photo_orders (0..7) vs
 * photo_v2_orders (0..8) discrepancy:
 * - On `v1_0_7` (`photo_orders`): stage 7 = `Delivered`.
 * - On `v2_0_8` (`photo_v2_orders`): stage 7 = `Delivery`, stage 8 = `Delivered`.
 * - On `unknown` or out-of-range index: returns null (fail safely; never guesses).
 */
export function mapVersionedChatbotOrderStage(
  stageIndex: number,
  version: ChatbotOrderSchemaVersion,
): string | null {
  if (!Number.isInteger(stageIndex) || stageIndex < 0) {
    return null;
  }
  if (version === 'v1_0_7') {
    return LEGACY_0_7_STAGES[stageIndex] ?? null;
  }
  if (version === 'v2_0_8') {
    return V2_0_8_STAGES[stageIndex] ?? null;
  }
  return null;
}
