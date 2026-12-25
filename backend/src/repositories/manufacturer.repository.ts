import type { SupabaseClient } from '@supabase/supabase-js';
import type { CatalogueQuery } from '../schemas/catalogue.schema';
import type {
  ManufacturerOrdersQuery,
  ManufacturerStockHistoryQuery,
  ManufacturerSupportQuery,
} from '../schemas/manufacturer.schema';
import type {
  ManufacturerOrderDetailDto,
  ManufacturerOrderHistoryDto,
  ManufacturerOrderItemDto,
  ManufacturerOrderPhotoSignedUrlsResultDto,
  ManufacturerOrderSummaryDto,
  ManufacturerProfileDto,
  ManufacturerStageUpdateResultDto,
  ManufacturerStockMovementDto,
  ManufacturerSupportStatus,
  ManufacturerSupportTicketDto,
} from '../types/manufacturer';
import {
  extractAllowedOrderPhotoPaths,
  toManufacturerCustomerFulfillment,
  type StageTransitionDirection,
} from '../utils/manufacturerDomain';
import {
  asNonNegativeInt,
  asNullableString,
  asString,
  DEFAULT_ORDER_STAGE_MODE,
  mapOrderStageLabel,
  normalizePaymentStatus,
  type OrderStageMode,
} from '../utils/rowNormalization';
import type { CatalogueProductRecord } from './catalogue.repository';
import type { PaginatedResult } from './index';

/**
 * Verified active Manufacturer identity required by every Manufacturer repository contract.
 */
export interface VerifiedManufacturerIdentity {
  userId: string;
  role: 'manufacturer';
  active: true;
}

export interface ManufacturerProfileRepository {
  getProfile(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
  ): Promise<ManufacturerProfileDto | null>;
}

export interface ManufacturerOrderAccessRecord {
  orderId: string;
  manufacturerId: string;
  stageIndex: number;
  allowedPhotoPaths: string[];
}

export interface ManufacturerOrdersRepository {
  listAssignedOrders(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    query: ManufacturerOrdersQuery,
  ): Promise<PaginatedResult<ManufacturerOrderSummaryDto>>;
  getAssignedOrderDetail(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    orderId: string,
  ): Promise<ManufacturerOrderDetailDto | null>;
  getAssignedOrderAccess(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    orderId: string,
  ): Promise<ManufacturerOrderAccessRecord | null>;
  listAssignedOrderStages(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
  ): Promise<number[]>;
}

export interface ManufacturerProductionRpcContract {
  /**
   * Must be `true` only once the PostgreSQL RPC enforces `has_staff_role('manufacturer')`
   * and `photo_orders.manufacturer_id = auth.uid()`.
   */
  readonly verifiedRpcAvailable: boolean;
  executeStageTransition(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    params: {
      orderId: string;
      expectedStage: number;
      targetStage: number;
      direction: StageTransitionDirection;
      reason?: string;
    },
  ): Promise<ManufacturerStageUpdateResultDto>;
}

export interface ManufacturerPhotoStorageContract {
  /**
   * Must be `true` only once `storage.objects` `photo_download_scoped` RLS verifies
   * Manufacturer role & order assignment (`manufacturer_id = auth.uid()`).
   */
  readonly staffStorageAuthEnabled: boolean;
  createSignedOrderPhotoUrls(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    params: {
      orderId: string;
      paths: string[];
      expiresInSeconds: number;
    },
  ): Promise<ManufacturerOrderPhotoSignedUrlsResultDto>;
}

export interface ManufacturerInventoryRepository {
  listPublishedCatalogue(
    client: SupabaseClient,
    params: CatalogueQuery,
  ): Promise<PaginatedResult<CatalogueProductRecord>>;
  listStockHistory(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    query: ManufacturerStockHistoryQuery,
  ): Promise<PaginatedResult<ManufacturerStockMovementDto>>;
}

export interface ManufacturerInventoryMutationContract {
  /**
   * Must be `true` only once inventory RPCs verify `has_staff_role('manufacturer')`.
   */
  readonly verifiedMutationContractEnabled: boolean;
  setProductPaused(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    params: {
      productId: string;
      paused: boolean;
      variantKey?: string;
    },
  ): Promise<void>;
  adjustProductStock(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    params: {
      productId: string;
      delta: number;
      reason: string;
      variantKey?: string;
    },
  ): Promise<ManufacturerStockMovementDto>;
}

export interface ManufacturerSupportRepository {
  listSupportTickets(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    query: ManufacturerSupportQuery,
  ): Promise<PaginatedResult<ManufacturerSupportTicketDto>>;
}

export interface ManufacturerSupportMutationContract {
  /**
   * Must be `true` only once `photography_private.operation` verifies Manufacturer role.
   */
  readonly verifiedMutationContractEnabled: boolean;
  markTicketInReview(
    client: SupabaseClient,
    identity: VerifiedManufacturerIdentity,
    ticketId: string,
  ): Promise<ManufacturerSupportTicketDto | null>;
}

type RawRow = Record<string, unknown>;

function isOrderAssignedToManufacturer(row: RawRow, manufacturerId: string): boolean {
  return (
    typeof row.manufacturer_id === 'string' &&
    row.manufacturer_id.length > 0 &&
    row.manufacturer_id === manufacturerId
  );
}

/**
 * Normalizes order item rows for Manufacturer fulfillment while extracting only
 * valid Storage paths and Google Drive links.
 */
export function mapManufacturerOrderItems(rows: readonly RawRow[]): ManufacturerOrderItemDto[] {
  return rows.map((row) => {
    const snapshot =
      row.snapshot && typeof row.snapshot === 'object' && !Array.isArray(row.snapshot)
        ? (row.snapshot as RawRow)
        : {};
    const optionsRaw =
      row.options && typeof row.options === 'object' && !Array.isArray(row.options)
        ? (row.options as RawRow)
        : {};

    const options: Record<string, string> = {};
    for (const [k, v] of Object.entries(optionsRaw)) {
      if (typeof v === 'string') {
        options[k] = v;
      }
    }

    const singlePhotoPath = asNullableString(row.photo_path);
    const extraPaths = Array.isArray(row.photo_paths)
      ? row.photo_paths.filter((p): p is string => typeof p === 'string')
      : [];
    const photoPaths = extractAllowedOrderPhotoPaths([
      { photoPath: singlePhotoPath, photoPaths: extraPaths },
    ]);
    const googleDriveLink = asNullableString(row.google_drive_link);

    return {
      id: asString(row.id),
      productId: asString(row.product_id),
      name: asString(snapshot.name, asString(row.product_id)),
      category: asString(snapshot.category),
      qty: Math.max(1, asNonNegativeInt(row.qty, 1)),
      price: asNonNegativeInt(row.price, 0),
      options,
      monogram: asNullableString(row.monogram),
      priceNote: asNullableString(row.price_note),
      isCombo: Boolean(row.is_combo),
      comboSlug: asNullableString(row.combo_slug),
      comboOptionId: asNullableString(row.combo_option_id),
      submissionType: googleDriveLink && photoPaths.length === 0 ? 'drive' : 'upload',
      googleDriveLink,
      photoPaths,
    };
  });
}

/**
 * Filters raw `photo_orders` rows strictly to orders assigned to `manufacturerId`
 * and maps privacy-minimized summaries (omitting email, phone, user ID, and address).
 */
export function filterAndMapAssignedOrderSummaries(
  orderRows: readonly RawRow[],
  manufacturerId: string,
  itemsByOrderId: ReadonlyMap<string, readonly RawRow[]> = new Map(),
  stageMode: OrderStageMode = DEFAULT_ORDER_STAGE_MODE,
): ManufacturerOrderSummaryDto[] {
  const summaries: ManufacturerOrderSummaryDto[] = [];

  for (const row of orderRows) {
    if (!isOrderAssignedToManufacturer(row, manufacturerId)) {
      continue;
    }

    const id = asString(row.id);
    const itemRows = itemsByOrderId.get(id) ?? [];
    const mappedItems = mapManufacturerOrderItems(itemRows);
    const stageIndex = asNonNegativeInt(row.stage, 0);
    const subtotal = asNonNegativeInt(row.subtotal, 0);
    const gst = asNonNegativeInt(row.gst, 0);

    const customer = toManufacturerCustomerFulfillment({
      customerName: row.customer_name,
    });

    summaries.push({
      id,
      orderNumber: asString(row.order_number, id),
      customerName: customer.customerName,
      itemNames: mappedItems.map((item) => item.name),
      totalQty: mappedItems.reduce((sum, item) => sum + item.qty, 0),
      total: subtotal + gst,
      stageIndex,
      stageLabel: mapOrderStageLabel(stageIndex, stageMode),
      paymentStatus: normalizePaymentStatus(row.payment_status),
      referralCode: asNullableString(row.referral_code),
      uploadedPhotoCount: mappedItems.reduce((sum, item) => sum + item.photoPaths.length, 0),
      driveLinkCount: mappedItems.filter((item) => Boolean(item.googleDriveLink)).length,
      createdAt: asString(row.created_at),
    });
  }

  return summaries;
}

/**
 * Maps an assigned order detail DTO strictly when `row.manufacturer_id === manufacturerId`
 * and minimizes customer PII to fulfillment fields (`customerName`, `deliveryAddress`, `deliveryNotes`).
 */
export function mapAssignedOrderDetail(
  row: RawRow,
  itemRows: readonly RawRow[],
  historyRows: readonly RawRow[],
  manufacturerId: string,
  stageMode: OrderStageMode = DEFAULT_ORDER_STAGE_MODE,
): ManufacturerOrderDetailDto | null {
  if (!isOrderAssignedToManufacturer(row, manufacturerId)) {
    return null;
  }

  const id = asString(row.id);
  const mappedItems = mapManufacturerOrderItems(itemRows);
  const stageIndex = asNonNegativeInt(row.stage, 0);
  const subtotal = asNonNegativeInt(row.subtotal, 0);
  const gst = asNonNegativeInt(row.gst, 0);

  const fulfillment = toManufacturerCustomerFulfillment({
    customerName: row.customer_name,
    deliveryAddress: row.delivery_address,
    deliveryNotes: row.delivery_notes,
  });

  const history: ManufacturerOrderHistoryDto[] = historyRows.map((entry) => {
    const entryStage = asNonNegativeInt(entry.stage, 0);
    return {
      id: asString(entry.id, String(entry.id ?? '')),
      stageIndex: entryStage,
      stageLabel: mapOrderStageLabel(entryStage, stageMode),
      changedAt: asString(entry.changed_at),
      reason: asNullableString(entry.reason),
      actorRole: asNullableString(entry.actor_role),
    };
  });

  return {
    id,
    orderNumber: asString(row.order_number, id),
    manufacturerId,
    customerName: fulfillment.customerName,
    deliveryAddress: fulfillment.deliveryAddress,
    deliveryNotes: fulfillment.deliveryNotes,
    itemNames: mappedItems.map((item) => item.name),
    totalQty: mappedItems.reduce((sum, item) => sum + item.qty, 0),
    subtotal,
    gst,
    total: subtotal + gst,
    stageIndex,
    stageLabel: mapOrderStageLabel(stageIndex, stageMode),
    paymentStatus: normalizePaymentStatus(row.payment_status),
    paymentMethod: asString(row.payment_method),
    paymentConfirmedAt: asNullableString(row.payment_confirmed_at),
    referralCode: asNullableString(row.referral_code),
    uploadedPhotoCount: mappedItems.reduce((sum, item) => sum + item.photoPaths.length, 0),
    driveLinkCount: mappedItems.filter((item) => Boolean(item.googleDriveLink)).length,
    createdAt: asString(row.created_at),
    items: mappedItems,
    history,
  };
}

/**
 * Preserves the confirmed `public.photo_stock_history` contract
 * (`id`, `product_id`, `delta`, `stock_after`, `reason`, `created_at`).
 */
export function mapManufacturerStockHistoryRow(row: RawRow): ManufacturerStockMovementDto {
  const delta = Number(row.delta ?? 0);
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const stockAfter = asNonNegativeInt(row.stock_after, 0);
  const previousQuantity = Math.max(0, stockAfter - safeDelta);

  return {
    id: asString(row.id),
    productId: asString(row.product_id),
    variantKey: asNullableString(row.variant_key),
    delta: safeDelta,
    previousQuantity,
    newQuantity: stockAfter,
    reason: asString(row.reason),
    actor: asString(row.actor, 'Staff'),
    createdAt: asString(row.created_at),
  };
}

/**
 * Preserves confirmed `public.photo_support` fields and statuses (`'Received' | 'In Review'`).
 * Never maps unsupported `'Resolved'` status or exposes customer private identifiers (`user_id`).
 */
export function mapManufacturerSupportTicketRow(row: RawRow): ManufacturerSupportTicketDto {
  const status: ManufacturerSupportStatus =
    row.status === 'In Review' ? 'In Review' : 'Received';

  return {
    id: asString(row.id),
    customerName: asString(row.customer_name, 'Customer'),
    subject: asString(row.subject),
    message: asString(row.message),
    status,
    orderId: asNullableString(row.order_id),
    createdAt: asString(row.created_at),
  };
}

/**
 * Maps a raw staff profile row strictly to established `ManufacturerProfileDto` fields
 * when the row matches the verified Manufacturer identity (`user_id` or `id`).
 * Never exposes unrelated database columns or cross-user records.
 */
export function mapManufacturerProfileRow(
  row: RawRow,
  identity: VerifiedManufacturerIdentity,
): ManufacturerProfileDto | null {
  const rowUserId = asNullableString(row.user_id) ?? asNullableString(row.id);
  if (!rowUserId || rowUserId !== identity.userId) {
    return null;
  }

  return {
    userId: identity.userId,
    role: 'manufacturer',
    active: row.active === true,
    name: asString(row.name),
    email: asString(row.email),
    phone: asString(row.phone),
    city: asString(row.city),
    avatarUrl: asString(row.avatar_url),
    createdAt: asString(row.created_at),
  };
}
