import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminAmbassadorsQuery,
  AdminCustomersQuery,
  AdminHistoriesQuery,
  AdminManufacturersQuery,
  AdminNotificationsQuery,
  AdminOrdersQuery,
  AdminPayoutsQuery,
  AdminPostsQuery,
  AdminReviewsQuery,
} from '../schemas/admin.schema';
import type { CatalogueQuery } from '../schemas/catalogue.schema';
import type { ManufacturerStockHistoryQuery } from '../schemas/manufacturer.schema';
import type {
  AdminActivityDto,
  AdminAmbassadorCommissionSummaryDto,
  AdminAmbassadorDetailDto,
  AdminAmbassadorsPageDto,
  AdminAmbassadorSummaryDto,
  AdminCatalogueComboUpdateDto,
  AdminCatalogueProductUpdateDto,
  AdminCommissionOrderRowDto,
  AdminCustomerDetailDto,
  AdminCustomersPageDto,
  AdminCustomerSummaryDto,
  AdminDashboardSummaryDto,
  AdminHistoriesPageDto,
  AdminHistoryCategory,
  AdminManufacturerDetailDto,
  AdminManufacturersPageDto,
  AdminManufacturerSummaryDto,
  AdminNotificationDto,
  AdminNotificationsPageDto,
  AdminOrderDetailDto,
  AdminOrdersPageDto,
  AdminOrderSummaryDto,
  AdminPaymentOverviewDto,
  AdminPayoutDto,
  AdminPayoutsPageDto,
  AdminPendingReviewDto,
  AdminPendingReviewsPageDto,
  AdminPostDto,
  AdminPostsPageDto,
  AdminProfileDto,
  AdminReviewModerationDecision,
  AdminReviewModerationResultDto,
  CreateAdminPostBodyDto,
  UpdateAdminProfileBodyDto,
} from '../types/admin';
import type {
  ManufacturerOrderPhotoSignedUrlsResultDto,
  ManufacturerStageUpdateResultDto,
  ManufacturerStockMovementDto,
} from '../types/manufacturer';
import {
  extractAllowedOrderPhotoPaths,
  type StageTransitionDirection,
} from '../utils/manufacturerDomain';
import {
  asNonNegativeInt,
  asNullableString,
  asString,
  DEFAULT_ORDER_STAGE_MODE,
  getOrderStageConfig,
  mapOrderStageLabel,
  normalizePaymentStatus,
  type OrderStageMode,
} from '../utils/rowNormalization';
import type { CatalogueProductRecord } from './catalogue.repository';
import type { PaginatedResult } from './index';
import { mapManufacturerOrderItems } from './manufacturer.repository';

/**
 * Standard ambassador referral commission rate (2%).
 */
export const AMBASSADOR_COMMISSION_RATE = 0.02;

/**
 * Verified active Admin identity required by every Admin repository contract.
 */
export interface VerifiedAdminIdentity {
  userId: string;
  role: 'admin';
  active: true;
}

export interface AdminAmbassadorPayoutBalance {
  earnedCommission: number;
  paidCommission: number;
  requestedCommission: number;
  availableBalance: number;
  settleableBalance: number;
}

export interface AdminOrderAccessRecord {
  orderId: string;
  stageIndex: number;
  paymentStatus: 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
  manufacturerId: string | null;
  allowedPhotoPaths: string[];
}

export interface AdminProfileRepository {
  /**
   * Must be `true` only once `photo_staff` includes `role` and verified Admin mutations
   * are authorized by database RLS / SECURITY DEFINER RPCs.
   */
  readonly verifiedAdminRpcAvailable: boolean;
  getAdminProfile(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
  ): Promise<AdminProfileDto | null>;
  updateAdminProfile(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    input: UpdateAdminProfileBodyDto,
  ): Promise<AdminProfileDto>;
  getDashboardSummary(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
  ): Promise<AdminDashboardSummaryDto>;
}

export interface AdminCustomersRepository {
  readonly verifiedAdminRpcAvailable: boolean;
  listCustomers(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminCustomersQuery,
  ): Promise<AdminCustomersPageDto>;
  getCustomerDetail(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    customerId: string,
  ): Promise<AdminCustomerDetailDto | null>;
  setCustomerActiveStatus(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      customerId: string;
      active: boolean;
      updatedBy: string;
    },
  ): Promise<AdminCustomerSummaryDto>;
}

export interface AdminAmbassadorsRepository {
  readonly verifiedAdminRpcAvailable: boolean;
  listAmbassadors(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminAmbassadorsQuery,
  ): Promise<AdminAmbassadorsPageDto>;
  getAmbassadorDetail(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    ambassadorId: string,
  ): Promise<AdminAmbassadorDetailDto | null>;
  createAmbassadorAccount(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      name: string;
      email: string;
      phone?: string;
      college: string;
      createdBy: string;
    },
  ): Promise<AdminAmbassadorSummaryDto>;
  reviewAmbassadorApplication(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      applicationId: string;
      decision: 'Approved' | 'Rejected';
      notes?: string;
      reviewedBy: string;
    },
  ): Promise<{
    applicationId: string;
    decision: 'Approved' | 'Rejected';
    ambassadorUserId: string | null;
  }>;
  setAmbassadorActiveStatus(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      ambassadorId: string;
      active: boolean;
      updatedBy: string;
    },
  ): Promise<AdminAmbassadorSummaryDto>;
  assignAmbassadorCollege(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      ambassadorId: string;
      college: string;
      updatedBy: string;
    },
  ): Promise<AdminAmbassadorSummaryDto>;
}

export interface AdminManufacturersRepository {
  readonly verifiedAdminRpcAvailable: boolean;
  listManufacturers(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminManufacturersQuery,
  ): Promise<AdminManufacturersPageDto>;
  getManufacturerDetail(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    manufacturerId: string,
  ): Promise<AdminManufacturerDetailDto | null>;
  getManufacturerAssignmentCandidate(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    manufacturerId: string,
  ): Promise<{
    userId: string;
    role: 'manufacturer' | 'admin' | string;
    active: boolean;
  } | null>;
  createManufacturerAccount(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      name: string;
      email: string;
      phone?: string;
      createdBy: string;
    },
  ): Promise<AdminManufacturerSummaryDto>;
  setManufacturerActiveStatus(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      manufacturerId: string;
      active: boolean;
      updatedBy: string;
    },
  ): Promise<AdminManufacturerSummaryDto>;
}

export interface AdminOrdersRepository {
  readonly verifiedAdminRpcAvailable: boolean;
  listOrders(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminOrdersQuery,
  ): Promise<AdminOrdersPageDto>;
  getOrderDetail(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    orderId: string,
  ): Promise<AdminOrderDetailDto | null>;
  getOrderAccess(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    orderId: string,
  ): Promise<AdminOrderAccessRecord | null>;
  assignOrderManufacturer(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      orderId: string;
      manufacturerId: string;
      assignedBy: string;
    },
  ): Promise<AdminOrderSummaryDto>;
  executeOrderStageTransition(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      orderId: string;
      expectedStage: number;
      targetStage: number;
      direction: StageTransitionDirection;
      reason?: string;
      changedBy: string;
    },
  ): Promise<ManufacturerStageUpdateResultDto>;
  recordOrderPayment(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      orderId: string;
      action: 'confirm' | 'refund';
      gatewayReference?: string;
      actorId: string;
    },
  ): Promise<AdminOrderSummaryDto>;
  listPaymentOverview(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
  ): Promise<AdminPaymentOverviewDto>;
}

export interface AdminPhotoStorageContract {
  /**
   * Must be `true` only once `storage.objects` policies verify `'admin'` role access
   * alongside scoped Manufacturer download policies.
   */
  readonly staffStorageAuthEnabled: boolean;
  createSignedOrderPhotoUrls(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      orderId: string;
      paths: string[];
      expiresInSeconds: number;
    },
  ): Promise<ManufacturerOrderPhotoSignedUrlsResultDto>;
}

export interface AdminPayoutsRepository {
  readonly verifiedAdminRpcAvailable: boolean;
  listPayouts(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminPayoutsQuery,
  ): Promise<AdminPayoutsPageDto>;
  getPayoutById(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    payoutId: string,
  ): Promise<AdminPayoutDto | null>;
  getAmbassadorPayoutBalance(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    ambassadorId: string,
  ): Promise<AdminAmbassadorPayoutBalance>;
  settlePayout(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      payoutId: string;
      transactionReference: string;
      processedBy: string;
    },
  ): Promise<AdminPayoutDto>;
}

export interface AdminCatalogueRepository {
  readonly verifiedAdminRpcAvailable: boolean;
  listProducts(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: CatalogueQuery,
  ): Promise<CatalogueProductRecord[]>;
  updateProduct(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      productId: string;
      input: AdminCatalogueProductUpdateDto;
      updatedBy: string;
    },
  ): Promise<CatalogueProductRecord>;
  updateCombo(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      slug: string;
      input: AdminCatalogueComboUpdateDto;
      updatedBy: string;
    },
  ): Promise<{ slug: string; updatedAt: string }>;
  toggleProductPause(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      productId: string;
      paused: boolean;
      variantKey?: string;
      updatedBy: string;
    },
  ): Promise<CatalogueProductRecord>;
  adjustProductStock(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      productId: string;
      delta: number;
      reason?: string;
      variantKey?: string;
      actorId: string;
    },
  ): Promise<CatalogueProductRecord>;
  listStockHistory(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: ManufacturerStockHistoryQuery,
  ): Promise<PaginatedResult<ManufacturerStockMovementDto>>;
}

export interface AdminGovernanceRepository {
  readonly verifiedAdminRpcAvailable: boolean;
  listPosts(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminPostsQuery,
  ): Promise<AdminPostsPageDto>;
  createPost(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      input: CreateAdminPostBodyDto;
      createdBy: string;
    },
  ): Promise<AdminPostDto>;
  listHistories(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminHistoriesQuery,
  ): Promise<AdminHistoriesPageDto>;
}

export interface AdminReviewsRepository {
  /**
   * Must remain `false` until PostgreSQL separates `'admin'` role and secures
   * review queue & moderation RPCs (`has_staff_role('admin')`).
   */
  readonly verifiedAdminRpcAvailable: boolean;
  listPendingReviews(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminReviewsQuery,
  ): Promise<AdminPendingReviewsPageDto>;
  getReviewById(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    reviewId: string,
  ): Promise<AdminPendingReviewDto | null>;
  moderateReview(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      reviewId: string;
      decision: AdminReviewModerationDecision;
      reason?: string;
      moderatedBy: string;
    },
  ): Promise<AdminReviewModerationResultDto>;
}

export interface AdminNotificationsRepository {
  /**
   * Must remain `false` until notification storage & Admin-only RPC contracts exist.
   */
  readonly verifiedAdminRpcAvailable: boolean;
  listNotifications(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    query: AdminNotificationsQuery,
  ): Promise<AdminNotificationsPageDto>;
  createNotification(
    client: SupabaseClient,
    identity: VerifiedAdminIdentity,
    params: {
      title: string;
      message: string;
      category: AdminHistoryCategory;
      referenceId?: string;
      createdBy: string;
    },
  ): Promise<AdminNotificationDto>;
}

type RawRow = Record<string, unknown>;

export interface RawCommissionSourceOrder {
  orderId: string;
  orderNumber: string;
  orderTotal: number;
  orderStageIndex: number;
  paymentStatus: 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';
  createdAt: string;
}

function normalizePayoutStatus(value: unknown): 'Requested' | 'Paid' | 'Rejected' {
  if (value === 'Paid' || value === 'Rejected') {
    return value;
  }
  return 'Requested';
}

function normalizeHistoryCategory(value: unknown): AdminHistoryCategory {
  if (
    value === 'Customers' ||
    value === 'Ambassadors' ||
    value === 'Manufacturers' ||
    value === 'Orders' ||
    value === 'Payments' ||
    value === 'Posts'
  ) {
    return value;
  }
  return 'Admin';
}

/**
 * Calculates deterministic integer referral commission at the configured rate (default 2%).
 */
export function calculateOrderCommission(
  orderTotal: number,
  commissionRate = AMBASSADOR_COMMISSION_RATE,
): number {
  if (!Number.isFinite(orderTotal) || orderTotal <= 0) {
    return 0;
  }
  if (!Number.isFinite(commissionRate) || commissionRate < 0) {
    return 0;
  }
  return Math.round(orderTotal * commissionRate);
}

/**
 * Computes an ambassador's commission breakdown and payout balances from referred orders and payouts.
 * - Earned only when paymentStatus === 'Confirmed' and stage >= deliveredStageIndex (`7` in DB `'0-7'` mode, `8` in `'0-8'` mode).
 * - Reversed when paymentStatus === 'Refunded' or 'Failed'.
 */
export function computeAmbassadorCommissionSummary(params: {
  orders: readonly RawCommissionSourceOrder[];
  payouts: readonly AdminPayoutDto[];
  commissionRate?: number;
  stageMode?: OrderStageMode;
}): AdminAmbassadorCommissionSummaryDto {
  const commissionRate = params.commissionRate ?? AMBASSADOR_COMMISSION_RATE;
  const stageMode = params.stageMode ?? DEFAULT_ORDER_STAGE_MODE;
  const deliveredStageIndex = getOrderStageConfig(stageMode).deliveredStageIndex;
  let earnedCommission = 0;
  let pendingCommission = 0;

  const rows: AdminCommissionOrderRowDto[] = params.orders.map((order) => {
    const commission = calculateOrderCommission(order.orderTotal, commissionRate);
    let commissionStatus: 'Pending' | 'Earned' | 'Reversed';

    if (order.paymentStatus === 'Refunded' || order.paymentStatus === 'Failed') {
      commissionStatus = 'Reversed';
    } else if (
      order.paymentStatus === 'Confirmed' &&
      order.orderStageIndex >= deliveredStageIndex
    ) {
      commissionStatus = 'Earned';
      earnedCommission += commission;
    } else {
      commissionStatus = 'Pending';
      pendingCommission += commission;
    }

    return {
      orderId: order.orderId,
      orderNumber: order.orderNumber,
      orderTotal: order.orderTotal,
      orderStageIndex: order.orderStageIndex,
      orderStageLabel: mapOrderStageLabel(order.orderStageIndex, stageMode),
      paymentStatus: order.paymentStatus,
      commission,
      commissionStatus,
      createdAt: order.createdAt,
    };
  });

  const paidCommission = params.payouts
    .filter((payout) => payout.status === 'Paid')
    .reduce((sum, payout) => sum + payout.amount, 0);

  const requestedCommission = params.payouts
    .filter((payout) => payout.status === 'Requested')
    .reduce((sum, payout) => sum + payout.amount, 0);

  const availableBalance = Math.max(0, earnedCommission - paidCommission - requestedCommission);

  return {
    commissionRate,
    totalCommission: earnedCommission + pendingCommission,
    pendingCommission,
    earnedCommission,
    paidCommission,
    requestedCommission,
    availableBalance,
    rows,
    payouts: [...params.payouts],
  };
}

/**
 * Pure mapper converting a raw payout row into an `AdminPayoutDto`.
 */
export function mapAdminPayoutRow(row: RawRow): AdminPayoutDto {
  return {
    id: asString(row.id),
    ambassadorId: asString(row.ambassador_id),
    ambassadorName: asString(row.ambassador_name, 'Ambassador'),
    referralCode: asString(row.referral_code),
    amount: asNonNegativeInt(row.amount, 0),
    status: normalizePayoutStatus(row.status),
    transactionReference: asNullableString(row.transaction_reference),
    requestedAt: asString(row.requested_at),
    processedAt: asNullableString(row.processed_at),
  };
}

/**
 * Pure mapper converting a raw activity/audit row into an `AdminActivityDto`.
 */
export function mapAdminActivityRow(row: RawRow): AdminActivityDto {
  return {
    id: asString(row.id),
    category: normalizeHistoryCategory(row.category),
    actor: asString(row.actor, 'System'),
    actorId: asNullableString(row.actor_id),
    portal: asString(row.portal, 'Admin'),
    action: asString(row.action),
    recordId: asString(row.record_id),
    details: asString(row.details),
    createdAt: asString(row.created_at),
  };
}

/**
 * Pure mapper converting a raw `photo_orders` row into an `AdminOrderSummaryDto`.
 */
export function mapAdminOrderSummary(
  row: RawRow,
  itemRows: readonly RawRow[] = [],
  stageMode: OrderStageMode = DEFAULT_ORDER_STAGE_MODE,
): AdminOrderSummaryDto {
  const id = asString(row.id);
  const mappedItems = mapManufacturerOrderItems(itemRows);
  const stageIndex = asNonNegativeInt(row.stage, 0);
  const subtotal = asNonNegativeInt(row.subtotal, 0);
  const gst = asNonNegativeInt(row.gst, 0);

  return {
    id,
    orderNumber: asString(row.order_number, id),
    customerId: asString(row.customer_id),
    customerName: asString(row.customer_name, 'Customer'),
    customerEmail: asString(row.customer_email),
    customerPhone: asString(row.customer_phone),
    manufacturerId: asNullableString(row.manufacturer_id),
    manufacturerName: asNullableString(row.manufacturer_name),
    itemNames: mappedItems.map((item) => item.name),
    subtotal,
    gst,
    total: subtotal + gst,
    stageIndex,
    stageLabel: mapOrderStageLabel(stageIndex, stageMode),
    paymentMethod: asString(row.payment_method),
    paymentStatus: normalizePaymentStatus(row.payment_status),
    paymentConfirmedAt: asNullableString(row.payment_confirmed_at),
    referralCode: asNullableString(row.referral_code),
    uploadedPhotoCount: mappedItems.reduce((sum, item) => sum + item.photoPaths.length, 0),
    driveLinkCount: mappedItems.filter((item) => Boolean(item.googleDriveLink)).length,
    createdAt: asString(row.created_at),
  };
}

/**
 * Pure mapper converting a raw `photo_orders` row, items, and history rows into `AdminOrderDetailDto`.
 */
export function mapAdminOrderDetail(
  row: RawRow,
  itemRows: readonly RawRow[],
  historyRows: readonly RawRow[],
  stageMode: OrderStageMode = DEFAULT_ORDER_STAGE_MODE,
): AdminOrderDetailDto {
  const summary = mapAdminOrderSummary(row, itemRows, stageMode);
  const mappedItems = mapManufacturerOrderItems(itemRows);

  return {
    ...summary,
    deliveryAddress: asString(row.delivery_address),
    deliveryNotes: asString(row.delivery_notes),
    items: mappedItems,
    history: historyRows.map((entry) => {
      const stageIndex = asNonNegativeInt(entry.stage, 0);
      return {
        id: asString(entry.id, String(entry.id ?? '')),
        stageIndex,
        stageLabel: mapOrderStageLabel(stageIndex, stageMode),
        changedAt: asString(entry.changed_at),
        reason: asNullableString(entry.reason),
        actorRole: asNullableString(entry.actor_role),
        changedBy: asNullableString(entry.changed_by),
      };
    }),
  };
}

export function extractAdminOrderAccessRecord(
  row: RawRow,
  itemRows: readonly RawRow[],
): AdminOrderAccessRecord {
  const mappedItems = mapManufacturerOrderItems(itemRows);
  return {
    orderId: asString(row.id),
    stageIndex: asNonNegativeInt(row.stage, 0),
    paymentStatus: normalizePaymentStatus(row.payment_status),
    manufacturerId: asNullableString(row.manufacturer_id),
    allowedPhotoPaths: extractAllowedOrderPhotoPaths(mappedItems),
  };
}

/**
 * Pure mapper converting a raw `photo_reviews` row into an `AdminPendingReviewDto`
 * without exposing private reviewer account IDs (`user_id`).
 */
export function mapAdminPendingReviewRow(row: RawRow): AdminPendingReviewDto {
  return {
    id: asString(row.id),
    productId: asString(row.product_id),
    author: asString(row.author, 'Customer'),
    rating: asNonNegativeInt(row.rating, 0),
    comment: asString(row.comment),
    published: row.published === true,
    createdAt: asString(row.created_at),
  };
}

/**
 * Pure mapper converting a raw Admin notification row into an `AdminNotificationDto`.
 */
export function mapAdminNotificationRow(row: RawRow): AdminNotificationDto {
  return {
    id: asString(row.id),
    title: asString(row.title),
    message: asString(row.message),
    category: normalizeHistoryCategory(row.category),
    referenceId: asNullableString(row.reference_id),
    createdBy: asString(row.created_by),
    createdAt: asString(row.created_at),
  };
}
