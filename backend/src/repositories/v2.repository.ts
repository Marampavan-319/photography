import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  V2CustomersListQuery,
  V2OrderListQuery,
  V2StockHistoryQuery,
  V2SupportListQuery,
} from '../schemas/v2.schema';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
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

const V2_ORDER_COLUMNS =
  'id, customer_id, request_id, manufacturer_id, created_at, customer_email, customer_name, customer_phone, delivery_address, delivery_notes, stage, payment_status, subtotal, gst, items, stage_history';

const ORDER_PHOTOS_BUCKET = 'photo-order-images';

type RawRow = Record<string, unknown>;

export interface V2OrderItemDto {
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

export interface V2OrderDto {
  id: string;
  orderNumber: string;
  customerId: string;
  requestId: string;
  manufacturerId: string | null;
  createdAt: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  deliveryAddress: string;
  deliveryNotes: string;
  stageIndex: number;
  status: string;
  paymentStatus: 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
  subtotal: number;
  gst: number;
  total: number;
  items: V2OrderItemDto[];
  stageHistory: Record<string, string>;
}

export interface V2InventoryItemDto {
  sku: string;
  productId: string;
  details: Record<string, unknown>;
  price: number;
  stock: number;
  active: boolean;
}

export interface V2StockHistoryDto {
  id: string;
  sku: string;
  actor: string;
  change: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  createdAt: string;
}

export interface V2SupportTicketDto {
  id: string;
  userId: string;
  orderId: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'Received' | 'In Review' | 'Resolved';
  createdAt: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function mapOrderItem(raw: unknown): V2OrderItemDto {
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

function mapStageHistory(value: unknown): Record<string, string> {
  const rec = asRecord(value);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

function mapV2Order(row: RawRow, includeCustomerContact: boolean): V2OrderDto {
  const id = asString(row.id);
  const subtotal = asNonNegativeInt(row.subtotal, 0);
  const gst = asNonNegativeInt(row.gst, 0);
  const stageIndex = asNonNegativeInt(row.stage, 0);
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const paymentStatus = normalizePaymentStatus(row.payment_status) ?? 'Pending';

  const base: V2OrderDto = {
    id,
    orderNumber: `MP-${id.slice(0, 8).toUpperCase()}`,
    customerId: asString(row.customer_id),
    requestId: asString(row.request_id),
    manufacturerId: asNullableString(row.manufacturer_id),
    createdAt: asString(row.created_at),
    customerName: asString(row.customer_name),
    deliveryAddress: asString(row.delivery_address),
    deliveryNotes: asString(row.delivery_notes),
    stageIndex,
    status: mapOrderStageLabel(stageIndex, '0-8') ?? 'Order Placed',
    paymentStatus,
    subtotal,
    gst,
    total: subtotal + gst,
    items: rawItems.map(mapOrderItem),
    stageHistory: mapStageHistory(row.stage_history),
  };

  if (includeCustomerContact) {
    base.customerEmail = asString(row.customer_email);
    base.customerPhone = asString(row.customer_phone);
  }

  return base;
}

function rethrowSafe(err: unknown, fallbackMessage: string): never {
  if (err instanceof Error && 'statusCode' in err) {
    throw err;
  }
  throw new ServiceUnavailableError(fallbackMessage);
}

function mapRpcError(error: { code?: string; message?: string }): Error {
  const msg = (error.message ?? '').toLowerCase();
  if (msg.includes('admin access required') || msg.includes('admin payment access required')) {
    return new ForbiddenError(error.message ?? 'Admin access required');
  }
  if (msg.includes('staff access required')) {
    return new ForbiddenError(error.message ?? 'Staff access required');
  }
  if (msg.includes('not found') || msg.includes('unavailable')) {
    return new NotFoundError(error.message ?? 'Resource not found');
  }
  if (
    msg.includes('invalid') ||
    msg.includes('active manufacturer required') ||
    msg.includes('negative') ||
    msg.includes('missing')
  ) {
    return new BadRequestError(error.message ?? 'Invalid request');
  }
  return mapSupabaseDatabaseError(error);
}

export async function listV2Orders(
  client: SupabaseClient,
  query: V2OrderListQuery,
  options: { manufacturerId?: string; includeCustomerContact: boolean },
): Promise<PaginatedResult<V2OrderDto>> {
  try {
    const from = (query.page - 1) * query.limit;
    const to = from + query.limit - 1;

    let req = client
      .from('photo_v2_orders')
      .select(V2_ORDER_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: false });

    if (options.manufacturerId) {
      req = req.eq('manufacturer_id', options.manufacturerId);
    } else if (query.assigned === 'assigned') {
      req = req.not('manufacturer_id', 'is', null);
    } else if (query.assigned === 'unassigned') {
      req = req.is('manufacturer_id', null);
    }

    if (query.stage !== undefined) {
      req = req.eq('stage', query.stage);
    }
    if (query.paymentStatus !== undefined) {
      req = req.eq('payment_status', query.paymentStatus);
    }

    const { data, error, count } = await req.range(from, to);
    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const items = ((data ?? []) as RawRow[]).map((row) =>
      mapV2Order(row, options.includeCustomerContact),
    );
    const total = count ?? items.length;
    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  } catch (err) {
    rethrowSafe(err, 'Orders service is temporarily unavailable');
  }
}

export async function getV2OrderById(
  client: SupabaseClient,
  orderId: string,
  options: { manufacturerId?: string; includeCustomerContact: boolean },
): Promise<V2OrderDto | null> {
  try {
    let req = client
      .from('photo_v2_orders')
      .select(V2_ORDER_COLUMNS)
      .eq('id', orderId);

    if (options.manufacturerId) {
      req = req.eq('manufacturer_id', options.manufacturerId);
    }

    const { data, error } = await req.maybeSingle();
    if (error) {
      throw mapSupabaseDatabaseError(error);
    }
    if (!data) {
      return null;
    }
    const row = data as RawRow;
    if (options.manufacturerId && row.manufacturer_id !== options.manufacturerId) {
      return null;
    }
    return mapV2Order(row, options.includeCustomerContact);
  } catch (err) {
    rethrowSafe(err, 'Orders service is temporarily unavailable');
  }
}

export async function assignV2OrderManufacturer(
  client: SupabaseClient,
  orderId: string,
  manufacturerId: string | null,
): Promise<void> {
  try {
    const { error } = await client.rpc('photo_order_assign_v2', {
      p_id: orderId,
      p_manufacturer_id: manufacturerId,
    });
    if (error) {
      throw mapRpcError(error);
    }
  } catch (err) {
    rethrowSafe(err, 'Order assignment service is temporarily unavailable');
  }
}

export async function updateV2Order(
  client: SupabaseClient,
  params: {
    orderId: string;
    expectedStage: number | null;
    targetStage: number | null;
    reason: string | null;
    paymentStatus: string | null;
  },
): Promise<void> {
  try {
    const { error } = await client.rpc('photo_order_update_v2', {
      p_id: params.orderId,
      p_expected: params.expectedStage,
      p_target: params.targetStage,
      p_reason: params.reason,
      p_payment: params.paymentStatus,
    });
    if (error) {
      throw mapRpcError(error);
    }
  } catch (err) {
    rethrowSafe(err, 'Order update service is temporarily unavailable');
  }
}

export async function createV2OrderPhotoSignedUrls(
  client: SupabaseClient,
  paths: string[],
  expiresIn: number,
): Promise<{ path: string; signedUrl: string | null; error: string | null }[]> {
  try {
    const { data, error } = await client.storage
      .from(ORDER_PHOTOS_BUCKET)
      .createSignedUrls(paths, expiresIn);

    if (error) {
      throw new ServiceUnavailableError('Could not generate signed URLs for order photos');
    }

    return (data ?? []).map((entry) => ({
      path: entry.path ?? '',
      signedUrl: entry.signedUrl ?? null,
      error: entry.error ?? null,
    }));
  } catch (err) {
    rethrowSafe(err, 'Order photo service is temporarily unavailable');
  }
}

export async function listV2Inventory(client: SupabaseClient): Promise<V2InventoryItemDto[]> {
  try {
    const { data, error } = await client
      .from('photo_v2_inventory')
      .select('sku, product_id, details, price, stock, active')
      .order('product_id', { ascending: true })
      .order('sku', { ascending: true });

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    return ((data ?? []) as RawRow[]).map((row) => ({
      sku: asString(row.sku),
      productId: asString(row.product_id),
      details: asRecord(row.details),
      price: asNonNegativeInt(row.price, 0),
      stock: asNonNegativeInt(row.stock, 0),
      active: Boolean(row.active),
    }));
  } catch (err) {
    rethrowSafe(err, 'Inventory service is temporarily unavailable');
  }
}

export async function updateV2Stock(
  client: SupabaseClient,
  params: {
    sku: string;
    delta: number | null;
    reason: string;
    active: boolean | null;
  },
): Promise<{ movementId: string | null }> {
  try {
    const { data, error } = await client.rpc('photo_stock_update_v2', {
      p_sku: params.sku,
      p_delta: params.delta,
      p_reason: params.reason,
      p_active: params.active,
    });
    if (error) {
      throw mapRpcError(error);
    }
    return { movementId: typeof data === 'string' ? data : null };
  } catch (err) {
    rethrowSafe(err, 'Inventory update service is temporarily unavailable');
  }
}

export async function listV2StockHistory(
  client: SupabaseClient,
  query: V2StockHistoryQuery,
): Promise<PaginatedResult<V2StockHistoryDto>> {
  try {
    const from = (query.page - 1) * query.limit;
    const to = from + query.limit - 1;

    let req = client
      .from('photo_v2_stock_history')
      .select('id, sku, actor, change, previous_quantity, new_quantity, reason, created_at', {
        count: 'exact',
      })
      .order('created_at', { ascending: false });

    if (query.sku) {
      req = req.eq('sku', query.sku);
    }

    const { data, error, count } = await req.range(from, to);
    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const items = ((data ?? []) as RawRow[]).map((row) => ({
      id: asString(row.id),
      sku: asString(row.sku),
      actor: asString(row.actor),
      change: Number(row.change ?? 0),
      previousQuantity: asNonNegativeInt(row.previous_quantity, 0),
      newQuantity: asNonNegativeInt(row.new_quantity, 0),
      reason: asString(row.reason),
      createdAt: asString(row.created_at),
    }));
    const total = count ?? items.length;
    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  } catch (err) {
    rethrowSafe(err, 'Stock history service is temporarily unavailable');
  }
}

export async function listV2SupportTickets(
  client: SupabaseClient,
  query: V2SupportListQuery,
): Promise<PaginatedResult<V2SupportTicketDto>> {
  try {
    const from = (query.page - 1) * query.limit;
    const to = from + query.limit - 1;

    let req = client
      .from('photo_v2_support')
      .select('id, user_id, order_id, name, email, subject, message, status, created_at', {
        count: 'exact',
      })
      .order('created_at', { ascending: false });

    if (query.status) {
      req = req.eq('status', query.status);
    }

    const { data, error, count } = await req.range(from, to);
    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const items = ((data ?? []) as RawRow[]).map((row) => {
      const rawStatus = asString(row.status);
      const status: V2SupportTicketDto['status'] =
        rawStatus === 'In Review' || rawStatus === 'Resolved' ? rawStatus : 'Received';
      return {
        id: asString(row.id),
        userId: asString(row.user_id),
        orderId: asNullableString(row.order_id),
        name: asString(row.name),
        email: asString(row.email),
        subject: asString(row.subject),
        message: asString(row.message),
        status,
        createdAt: asString(row.created_at),
      };
    });
    const total = count ?? items.length;
    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  } catch (err) {
    rethrowSafe(err, 'Support service is temporarily unavailable');
  }
}

export async function updateV2SupportTicketStatus(
  client: SupabaseClient,
  ticketId: string,
  status: 'Received' | 'In Review' | 'Resolved',
): Promise<void> {
  try {
    const { error } = await client.rpc('photo_support_update_v2', {
      p_id: ticketId,
      p_status: status,
    });
    if (error) {
      throw mapRpcError(error);
    }
  } catch (err) {
    rethrowSafe(err, 'Support update service is temporarily unavailable');
  }
}

export interface V2AdminCustomerDto {
  id: string;
  email: string;
  name: string;
  phone: string;
  city: string;
  active: boolean;
  createdAt: string;
}

export interface V2AdminCustomersResultDto {
  items: V2AdminCustomerDto[];
  total: number;
  limit: number;
  offset: number;
}

export interface V2AdminManufacturerDto {
  id: string;
  name: string;
  email: string;
  phone: string;
  active: boolean;
  createdAt: string;
}

export interface V2AdminManufacturersResultDto {
  items: V2AdminManufacturerDto[];
  total: number;
}

export async function listV2AdminCustomers(
  client: SupabaseClient,
  query: V2CustomersListQuery,
): Promise<V2AdminCustomersResultDto> {
  try {
    const { data, error } = await client.rpc('photo_admin_list_customers_v2', {
      p_limit: query.limit,
      p_offset: query.offset,
    });
    if (error) {
      throw mapRpcError(error);
    }
    if (!Array.isArray(data)) {
      throw new ServiceUnavailableError('Customer directory returned an invalid response');
    }

    const rows = data as RawRow[];
    const items: V2AdminCustomerDto[] = rows.map((row) => ({
      id: asString(row.id),
      email: asString(row.email),
      name: asString(row.name),
      phone: asString(row.phone),
      city: asString(row.city),
      active: Boolean(row.active),
      createdAt: asString(row.created_at),
    }));

    let total = 0;
    if (rows.length > 0) {
      total = asNonNegativeInt(rows[0]?.total_count, rows.length);
    } else if (query.offset > 0) {
      const probe = await client.rpc('photo_admin_list_customers_v2', {
        p_limit: 1,
        p_offset: 0,
      });
      if (probe.error) {
        throw mapRpcError(probe.error);
      }
      if (!Array.isArray(probe.data)) {
        throw new ServiceUnavailableError('Customer directory returned an invalid response');
      }
      if (probe.data.length > 0) {
        total = asNonNegativeInt((probe.data[0] as RawRow).total_count, 0);
      }
    }

    return {
      items,
      total,
      limit: query.limit,
      offset: query.offset,
    };
  } catch (err) {
    rethrowSafe(err, 'Customer directory service is temporarily unavailable');
  }
}

export async function listV2AdminManufacturers(
  client: SupabaseClient,
): Promise<V2AdminManufacturersResultDto> {
  try {
    const { data, error } = await client.rpc('photo_admin_list_manufacturers_v2');
    if (error) {
      throw mapRpcError(error);
    }
    if (!Array.isArray(data)) {
      throw new ServiceUnavailableError('Manufacturer directory returned an invalid response');
    }

    const items: V2AdminManufacturerDto[] = (data as RawRow[]).map((row) => ({
      id: asString(row.user_id),
      name: asString(row.name),
      email: asString(row.email),
      phone: asString(row.phone),
      active: Boolean(row.active),
      createdAt: asNullableString(row.created_at) ?? '',
    }));

    return {
      items,
      total: items.length,
    };
  } catch (err) {
    rethrowSafe(err, 'Manufacturer directory service is temporarily unavailable');
  }
}

export async function setV2ManufacturerActive(
  client: SupabaseClient,
  manufacturerId: string,
  active: boolean,
): Promise<void> {
  try {
    const { error } = await client.rpc('photo_staff_active_v2', {
      p_id: manufacturerId,
      p_active: active,
    });
    if (error) {
      throw mapRpcError(error);
    }
  } catch (err) {
    rethrowSafe(err, 'Staff status service is temporarily unavailable');
  }
}

export async function getV2OwnProfile(
  client: SupabaseClient,
  userId: string,
): Promise<{
  userId: string;
  email: string | null;
  name: string;
  phone: string | null;
  city: string | null;
  role: 'admin' | 'manufacturer' | null;
  active: boolean;
}> {
  try {
    const [profileRes, staffRes] = await Promise.all([
      client
        .from('photo_profiles')
        .select('id, email, name, phone, city, active')
        .eq('id', userId)
        .maybeSingle(),
      client
        .from('photo_v2_staff')
        .select('user_id, role, active')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    if (profileRes.error) {
      throw mapSupabaseDatabaseError(profileRes.error);
    }
    if (staffRes.error) {
      throw mapSupabaseDatabaseError(staffRes.error);
    }

    const p = (profileRes.data ?? {}) as RawRow;
    const s = (staffRes.data ?? {}) as RawRow;
    const role =
      s.role === 'admin' || s.role === 'manufacturer' ? s.role : null;

    return {
      userId,
      email: asNullableString(p.email),
      name: asString(p.name),
      phone: asNullableString(p.phone),
      city: asNullableString(p.city),
      role,
      active: Boolean(s.active),
    };
  } catch (err) {
    rethrowSafe(err, 'Profile service is temporarily unavailable');
  }
}
