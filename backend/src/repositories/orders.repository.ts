import type { SupabaseClient } from '@supabase/supabase-js';
import type { CheckoutOrderBody, OrdersQuery } from '../schemas/orders.schema';
import type {
  OrderDetail,
  OrderHistoryEntry,
  OrderItemDetail,
  OrderItemSummary,
  OrderSummary,
} from '../types/orders';
import {
  asNullableString,
  mapRawOrderStageLabel,
  type OrderStageMode,
} from '../utils/rowNormalization';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

const ORDER_SUMMARY_COLUMNS =
  'id, customer_id, request_id, created_at, stage, subtotal, gst, payment_method';
const ORDER_DETAIL_COLUMNS =
  'id, customer_id, request_id, created_at, customer_name, customer_email, customer_phone, delivery_address, delivery_notes, stage, subtotal, gst, payment_method';
const ORDER_ITEM_COLUMNS =
  'id, order_id, product_id, snapshot, qty, price, options, photo_path';
const ORDER_HISTORY_COLUMNS = 'id, order_id, stage, changed_at';

const CUSTOMER_ORDER_STAGE_MODE: OrderStageMode = '0-7';

type RawRow = Record<string, unknown>;

function asStringOrNull(value: unknown): string | null {
  return asNullableString(value);
}

function mapOrderStage(value: unknown): string | null {
  return mapRawOrderStageLabel(value, CUSTOMER_ORDER_STAGE_MODE);
}

function asNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function asRecordOrNull(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

/**
 * Defense-in-depth ownership check ensuring staff or broader RLS policies
 * never expose another customer's order through customer-facing endpoints.
 */
function isOwnedOrderRow(row: RawRow, customerId: string): boolean {
  return typeof row.customer_id === 'string' && row.customer_id === customerId;
}

function mapOrderSummaryFields(row: RawRow): Omit<OrderSummary, 'items'> {
  const subtotal = asNumber(row.subtotal, 0);
  const gst = asNumber(row.gst, 0);

  return {
    id: String(row.id ?? ''),
    requestId: asStringOrNull(row.request_id),
    stage: mapOrderStage(row.stage),
    subtotal,
    gst,
    total: subtotal + gst,
    paymentMethod: asStringOrNull(row.payment_method),
    createdAt: asStringOrNull(row.created_at),
  };
}

function mapOrderSummary(row: RawRow, items: OrderItemSummary[] = []): OrderSummary {
  return {
    ...mapOrderSummaryFields(row),
    items,
  };
}

function mapOrderItemSummary(row: RawRow, fallbackOrderId = ''): OrderItemSummary {
  const snapshot = asRecordOrNull(row.snapshot);
  return {
    id: String(row.id ?? ''),
    orderId: asStringOrNull(row.order_id) ?? fallbackOrderId,
    productId: asStringOrNull(row.product_id),
    name: snapshot ? asStringOrNull(snapshot.name) : null,
    category: snapshot ? asStringOrNull(snapshot.category) : null,
    img: snapshot ? asStringOrNull(snapshot.img) : null,
    qty: Math.max(1, asNumber(row.qty, 1)),
    price: asNumber(row.price, 0),
    options: asRecordOrNull(row.options) ?? {},
    photoPath: asStringOrNull(row.photo_path),
  };
}

function mapOrderItem(row: RawRow, fallbackOrderId: string): OrderItemDetail {
  return {
    id: String(row.id ?? ''),
    orderId: asStringOrNull(row.order_id) ?? fallbackOrderId,
    productId: asStringOrNull(row.product_id),
    snapshot: asRecordOrNull(row.snapshot),
    qty: Math.max(1, asNumber(row.qty, 1)),
    price: asNumber(row.price, 0),
    options: asRecordOrNull(row.options) ?? {},
    photoPath: asStringOrNull(row.photo_path),
  };
}

function mapOrderHistory(row: RawRow, fallbackOrderId: string): OrderHistoryEntry {
  return {
    id: String(row.id ?? ''),
    orderId: asStringOrNull(row.order_id) ?? fallbackOrderId,
    stage: mapOrderStage(row.stage),
    changedAt: asStringOrNull(row.changed_at),
  };
}

function sortChronologically(entries: OrderHistoryEntry[]): OrderHistoryEntry[] {
  return [...entries].sort((a, b) => {
    const timeA = a.changedAt ? Date.parse(a.changedAt) : Number.NaN;
    const timeB = b.changedAt ? Date.parse(b.changedAt) : Number.NaN;
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB)) {
      return timeA - timeB;
    }
    if (!Number.isNaN(timeA)) {
      return -1;
    }
    if (!Number.isNaN(timeB)) {
      return 1;
    }
    return 0;
  });
}

function rethrowSafeDatabaseError(err: unknown): never {
  if (err instanceof Error && 'statusCode' in err) {
    throw err;
  }
  throw new ServiceUnavailableError('Orders service is temporarily unavailable');
}

/**
 * Lists orders belonging to the authenticated customer (`customer_id` filter + RLS)
 * with pagination and newest-first ordering.
 */
export async function listCustomerOrders(
  client: SupabaseClient,
  customerId: string,
  params: OrdersQuery,
): Promise<PaginatedResult<OrderSummary>> {
  try {
    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;

    const { data, error, count } = await client
      .from('photo_orders')
      .select(ORDER_SUMMARY_COLUMNS, { count: 'exact' })
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const ownedRows = ((data ?? []) as RawRow[]).filter((row) =>
      isOwnedOrderRow(row, customerId),
    );
    const ownedOrderIds = ownedRows
      .map((row) => asStringOrNull(row.id))
      .filter((id): id is string => id !== null);

    const itemsByOrderId = new Map<string, OrderItemSummary[]>();
    if (ownedOrderIds.length > 0) {
      const { data: itemRows, error: itemsError } = await client
        .from('photo_order_items')
        .select(ORDER_ITEM_COLUMNS)
        .in('order_id', ownedOrderIds)
        .order('id', { ascending: true });

      if (itemsError) {
        throw mapSupabaseDatabaseError(itemsError);
      }

      for (const rawItem of (itemRows ?? []) as RawRow[]) {
        const mappedItem = mapOrderItemSummary(rawItem);
        if (!mappedItem.orderId) {
          continue;
        }
        const group = itemsByOrderId.get(mappedItem.orderId);
        if (group) {
          group.push(mappedItem);
        } else {
          itemsByOrderId.set(mappedItem.orderId, [mappedItem]);
        }
      }
    }

    const items = ownedRows.map((row) => {
      const orderId = String(row.id ?? '');
      return mapOrderSummary(row, itemsByOrderId.get(orderId) ?? []);
    });
    const total = count ?? items.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / params.limit);

    return {
      items,
      total,
      page: params.page,
      limit: params.limit,
      totalPages,
    };
  } catch (err) {
    rethrowSafeDatabaseError(err);
  }
}

/**
 * Fetches one order belonging to the authenticated customer (`customer_id` filter + RLS)
 * along with its items from `photo_order_items`.
 */
export async function getCustomerOrderById(
  client: SupabaseClient,
  customerId: string,
  orderId: string,
): Promise<OrderDetail | null> {
  try {
    const { data: orderData, error: orderError } = await client
      .from('photo_orders')
      .select(ORDER_DETAIL_COLUMNS)
      .eq('id', orderId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (orderError) {
      throw mapSupabaseDatabaseError(orderError);
    }

    if (!orderData || typeof orderData !== 'object' || Array.isArray(orderData)) {
      return null;
    }

    const orderRow = orderData as RawRow;
    if (!isOwnedOrderRow(orderRow, customerId)) {
      return null;
    }

    const { data: itemsData, error: itemsError } = await client
      .from('photo_order_items')
      .select(ORDER_ITEM_COLUMNS)
      .eq('order_id', orderId)
      .order('id', { ascending: true });

    if (itemsError) {
      throw mapSupabaseDatabaseError(itemsError);
    }

    const orderBase = mapOrderSummaryFields(orderRow);
    const items = ((itemsData ?? []) as RawRow[]).map((item) => mapOrderItem(item, orderId));

    return {
      ...orderBase,
      customerName: asStringOrNull(orderRow.customer_name),
      customerEmail: asStringOrNull(orderRow.customer_email),
      customerPhone: asStringOrNull(orderRow.customer_phone),
      deliveryAddress: orderRow.delivery_address ?? null,
      deliveryNotes: asStringOrNull(orderRow.delivery_notes),
      items,
    };
  } catch (err) {
    rethrowSafeDatabaseError(err);
  }
}

/**
 * Fetches chronological production/order history (`changed_at` ascending) from
 * `photo_order_history` for an order belonging to the authenticated customer.
 */
export async function getCustomerOrderHistory(
  client: SupabaseClient,
  customerId: string,
  orderId: string,
): Promise<OrderHistoryEntry[] | null> {
  try {
    const { data: orderData, error: orderError } = await client
      .from('photo_orders')
      .select('id, customer_id')
      .eq('id', orderId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (orderError) {
      throw mapSupabaseDatabaseError(orderError);
    }

    if (!orderData || typeof orderData !== 'object' || Array.isArray(orderData)) {
      return null;
    }

    if (!isOwnedOrderRow(orderData as RawRow, customerId)) {
      return null;
    }

    const { data: historyData, error: historyError } = await client
      .from('photo_order_history')
      .select(ORDER_HISTORY_COLUMNS)
      .eq('order_id', orderId)
      .order('changed_at', { ascending: true });

    if (historyError) {
      throw mapSupabaseDatabaseError(historyError);
    }

    const mapped = ((historyData ?? []) as RawRow[]).map((row) =>
      mapOrderHistory(row, orderId),
    );
    return sortChronologically(mapped);
  } catch (err) {
    rethrowSafeDatabaseError(err);
  }
}

function mapCheckoutRpcError(error: { code?: string; message?: string }) {
  const msg = (error.message ?? '').toLowerCase();

  if (msg.includes('sign in with an active account')) {
    return new ForbiddenError('Your account is inactive or unauthorized for checkout');
  }
  if (msg.includes('insufficient stock')) {
    return new ConflictError('One of your items has insufficient stock');
  }
  if (msg.includes('invalid quantity, photo, or options')) {
    return new BadRequestError('Invalid item quantity, uploaded photo path, or options');
  }
  if (msg.includes('check your checkout details')) {
    return new BadRequestError('Invalid checkout customer or delivery details');
  }
  return mapSupabaseDatabaseError(error);
}

/**
 * Executes the PostgreSQL `public.photo_checkout` RPC (`checkout` or `checkout_referred`)
 * under the authenticated customer's RLS client. All prices, GST, and referral attribution
 * are computed server-side inside PostgreSQL.
 */
export async function executeCustomerCheckout(
  client: SupabaseClient,
  customerId: string,
  input: CheckoutOrderBody,
): Promise<OrderDetail> {
  for (const item of input.items) {
    if (!item.photoPath.startsWith(`${customerId}/`)) {
      throw new ForbiddenError('Checkout photo paths must belong to your account');
    }
  }

  try {
    const payload = {
      p_request: input.requestId,
      p_name: input.customerName,
      p_phone: input.customerPhone,
      p_address: input.deliveryAddress,
      p_notes: input.deliveryNotes,
      p_items: input.items.map((item) => ({
        product_id: item.productId,
        qty: item.qty,
        photo_path: item.photoPath,
        options: item.options,
      })),
      ...(input.referralCode ? { p_ref: input.referralCode } : {}),
    };

    const { data, error } = await client.rpc('photo_checkout', payload);
    if (error) {
      throw mapCheckoutRpcError(error);
    }

    if (typeof data !== 'string' || data.trim().length === 0) {
      throw new ServiceUnavailableError('Checkout did not return a valid order identifier');
    }

    const created = await getCustomerOrderById(client, customerId, data);
    if (!created) {
      throw new ServiceUnavailableError('Created order could not be loaded');
    }

    return created;
  } catch (err) {
    rethrowSafeDatabaseError(err);
  }
}
