import type { SupabaseClient } from '@supabase/supabase-js';
import type { CheckoutV2OrderBody, OrdersQuery } from '../schemas/orders.schema';
import type { OrderHistoryEntry } from '../types/orders';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../utils/AppError';
import {
  asNonNegativeInt,
  asNullableString,
  asString,
  mapOrderStageLabel,
  normalizePaymentStatus,
} from '../utils/rowNormalization';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

const CUSTOMER_V2_ORDER_COLUMNS =
  'id, customer_id, request_id, created_at, customer_email, customer_name, customer_phone, delivery_address, delivery_notes, stage, payment_status, subtotal, gst, items, stage_history';

type RawRow = Record<string, unknown>;

export interface CustomerV2OrderItemDto {
  productId: string | null;
  sku: string | null;
  name: string | null;
  qty: number;
  price: number;
  photos: string[];
  googleDriveLink: string | null;
  monogram: string | null;
  raw: Record<string, unknown>;
}

export interface CustomerV2OrderDto {
  id: string;
  orderNumber: string;
  requestId: string;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryNotes: string;
  stageIndex: number;
  stage: string;
  paymentStatus: 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
  subtotal: number;
  gst: number;
  total: number;
  items: CustomerV2OrderItemDto[];
  stageHistory: Record<string, string>;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function mapV2Item(raw: unknown): CustomerV2OrderItemDto {
  const item = asRecord(raw);
  const rawPhotos = Array.isArray(item.photos) ? item.photos : [];
  const photos = rawPhotos.filter((p): p is string => typeof p === 'string' && p.length > 0);
  return {
    productId: asNullableString(item.productId),
    sku: asNullableString(item.sku),
    name: asNullableString(item.name),
    qty: Math.max(1, asNonNegativeInt(item.qty, 1)),
    price: asNonNegativeInt(item.price, 0),
    photos,
    googleDriveLink: asNullableString(item.googleDriveLink),
    monogram: asNullableString(item.monogram),
    raw: item,
  };
}

function mapStageHistoryRecord(value: unknown): Record<string, string> {
  const rec = asRecord(value);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

function mapStageHistoryEntries(orderId: string, value: unknown): OrderHistoryEntry[] {
  const history = mapStageHistoryRecord(value);
  const entries = Object.entries(history).map(([stageKey, changedAt]) => {
    const idx = Number.parseInt(stageKey, 10);
    return {
      id: `${orderId}:${stageKey}`,
      orderId,
      stage: Number.isInteger(idx) ? mapOrderStageLabel(idx, '0-8') : null,
      changedAt,
    };
  });

  return entries.sort((a, b) => {
    const ta = a.changedAt ? Date.parse(a.changedAt) : Number.NaN;
    const tb = b.changedAt ? Date.parse(b.changedAt) : Number.NaN;
    if (!Number.isNaN(ta) && !Number.isNaN(tb)) return ta - tb;
    if (!Number.isNaN(ta)) return -1;
    if (!Number.isNaN(tb)) return 1;
    return 0;
  });
}

function mapCustomerV2Order(row: RawRow): CustomerV2OrderDto {
  const id = asString(row.id);
  const subtotal = asNonNegativeInt(row.subtotal, 0);
  const gst = asNonNegativeInt(row.gst, 0);
  const stageIndex = asNonNegativeInt(row.stage, 0);
  const rawItems = Array.isArray(row.items) ? row.items : [];

  return {
    id,
    orderNumber: `MP-${id.slice(0, 8).toUpperCase()}`,
    requestId: asString(row.request_id),
    createdAt: asString(row.created_at),
    customerName: asString(row.customer_name),
    customerEmail: asString(row.customer_email),
    customerPhone: asString(row.customer_phone),
    deliveryAddress: asString(row.delivery_address),
    deliveryNotes: asString(row.delivery_notes),
    stageIndex,
    stage: mapOrderStageLabel(stageIndex, '0-8') ?? 'Order Placed',
    paymentStatus: normalizePaymentStatus(row.payment_status) ?? 'Pending',
    subtotal,
    gst,
    total: subtotal + gst,
    items: rawItems.map(mapV2Item),
    stageHistory: mapStageHistoryRecord(row.stage_history),
  };
}

function isOwnedRow(row: RawRow, customerId: string): boolean {
  return typeof row.customer_id === 'string' && row.customer_id === customerId;
}

function rethrowSafe(err: unknown): never {
  if (err instanceof Error && 'statusCode' in err) {
    throw err;
  }
  throw new ServiceUnavailableError('Orders service is temporarily unavailable');
}

function mapCheckoutV2RpcError(error: { code?: string; message?: string }) {
  const msg = (error.message ?? '').toLowerCase();

  if (msg.includes('active customer account required')) {
    return new ForbiddenError('Active customer account required for checkout');
  }
  if (msg.includes('not yet available') || msg.includes('stock is insufficient')) {
    return new ConflictError('One of your items is unavailable or has insufficient stock');
  }
  if (msg.includes('photo does not belong to this account')) {
    return new ForbiddenError('Uploaded photo does not belong to your account');
  }
  if (
    msg.includes('invalid checkout details') ||
    msg.includes('invalid quantity') ||
    msg.includes('invalid photo list') ||
    msg.includes('photo submission is required') ||
    msg.includes('invalid drive link')
  ) {
    return new BadRequestError(error.message ?? 'Invalid checkout details');
  }
  return mapSupabaseDatabaseError(error);
}

export async function listCustomerV2Orders(
  client: SupabaseClient,
  customerId: string,
  params: OrdersQuery,
): Promise<PaginatedResult<CustomerV2OrderDto>> {
  try {
    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;

    const { data, error, count } = await client
      .from('photo_v2_orders')
      .select(CUSTOMER_V2_ORDER_COLUMNS, { count: 'exact' })
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const ownedRows = ((data ?? []) as RawRow[]).filter((row) => isOwnedRow(row, customerId));
    const items = ownedRows.map(mapCustomerV2Order);
    const total = count ?? items.length;

    return {
      items,
      total,
      page: params.page,
      limit: params.limit,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    };
  } catch (err) {
    rethrowSafe(err);
  }
}

export async function getCustomerV2OrderById(
  client: SupabaseClient,
  customerId: string,
  orderId: string,
): Promise<CustomerV2OrderDto | null> {
  try {
    const { data, error } = await client
      .from('photo_v2_orders')
      .select(CUSTOMER_V2_ORDER_COLUMNS)
      .eq('id', orderId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }

    const row = data as RawRow;
    if (!isOwnedRow(row, customerId)) {
      return null;
    }
    return mapCustomerV2Order(row);
  } catch (err) {
    rethrowSafe(err);
  }
}

export async function getCustomerV2OrderHistory(
  client: SupabaseClient,
  customerId: string,
  orderId: string,
): Promise<OrderHistoryEntry[] | null> {
  try {
    const { data, error } = await client
      .from('photo_v2_orders')
      .select('id, customer_id, stage_history')
      .eq('id', orderId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }

    const row = data as RawRow;
    if (!isOwnedRow(row, customerId)) {
      return null;
    }
    return mapStageHistoryEntries(orderId, row.stage_history);
  } catch (err) {
    rethrowSafe(err);
  }
}

/**
 * Executes the existing 6-arg `public.photo_checkout_v2` RPC under the authenticated
 * customer's RLS client. Note: referral attribution is NOT supported by the existing
 * 6-arg RPC or v1 `photo_referral_orders` FK; do not pass or fake referral codes here.
 */
export async function executeCustomerV2Checkout(
  client: SupabaseClient,
  customerId: string,
  input: CheckoutV2OrderBody,
): Promise<CustomerV2OrderDto> {
  for (const line of input.lines) {
    for (const photoPath of line.photos) {
      if (!photoPath.startsWith(`${customerId}/`)) {
        throw new ForbiddenError('Checkout photo paths must belong to your account');
      }
    }
  }

  try {
    const { data, error } = await client.rpc('photo_checkout_v2', {
      p_request: input.requestId,
      p_name: input.customerName,
      p_phone: input.customerPhone,
      p_address: input.deliveryAddress,
      p_notes: input.deliveryNotes,
      p_lines: input.lines.map((line) => ({
        sku: line.sku,
        qty: line.qty,
        photos: line.photos,
        ...(line.googleDriveLink ? { googleDriveLink: line.googleDriveLink } : {}),
        ...(line.monogram ? { monogram: line.monogram } : {}),
      })),
    });

    if (error) {
      throw mapCheckoutV2RpcError(error);
    }

    if (typeof data !== 'string' || data.trim().length === 0) {
      throw new ServiceUnavailableError('Checkout did not return a valid order identifier');
    }

    const created = await getCustomerV2OrderById(client, customerId, data);
    if (!created) {
      throw new ServiceUnavailableError('Created order could not be loaded');
    }
    return created;
  } catch (err) {
    rethrowSafe(err);
  }
}
