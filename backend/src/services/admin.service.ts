import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import { ERROR_CODES } from '../constants/http';
import type {
  AdminAmbassadorsRepository,
  AdminCatalogueRepository,
  AdminCustomersRepository,
  AdminGovernanceRepository,
  AdminManufacturersRepository,
  AdminNotificationsRepository,
  AdminOrdersRepository,
  AdminPayoutsRepository,
  AdminPhotoStorageContract,
  AdminProfileRepository,
  AdminReviewsRepository,
  PaginatedResult,
  VerifiedAdminIdentity,
} from '../repositories';
import type { CatalogueProductRecord } from '../repositories/catalogue.repository';
import {
  adminAdjustProductStockBodySchema,
  adminAmbassadorsQuerySchema,
  adminCatalogueComboUpdateBodySchema,
  adminCatalogueProductUpdateBodySchema,
  adminComboParamsSchema,
  adminCustomersQuerySchema,
  adminHistoriesQuerySchema,
  adminManufacturersQuerySchema,
  adminNotificationsQuerySchema,
  adminOrdersQuerySchema,
  adminOrderStageTransitionBodySchema,
  adminPayoutsQuerySchema,
  adminPostsQuerySchema,
  adminProductParamsSchema,
  adminReviewsQuerySchema,
  adminStockHistoryQuerySchema,
  adminToggleProductPauseBodySchema,
  adminUuidParamsSchema,
  assignAmbassadorCollegeBodySchema,
  assignOrderManufacturerBodySchema,
  createAdminNotificationBodySchema,
  createAdminPostBodySchema,
  createAmbassadorBodySchema,
  createManufacturerBodySchema,
  moderateReviewBodySchema,
  recordOrderPaymentBodySchema,
  reviewApplicationBodySchema,
  settlePayoutBodySchema,
  updateAccountStatusBodySchema,
  updateAdminProfileBodySchema,
} from '../schemas/admin.schema';
import { catalogueQuerySchema } from '../schemas/catalogue.schema';
import { signedUrlsBodySchema } from '../schemas/uploads.schema';
import type {
  AdminActivityDto,
  AdminAmbassadorDetailDto,
  AdminAmbassadorsPageDto,
  AdminAmbassadorSummaryDto,
  AdminCustomerDetailDto,
  AdminCustomersPageDto,
  AdminCustomerSummaryDto,
  AdminDashboardSummaryDto,
  AdminHistoriesPageDto,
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
  AdminPendingReviewsPageDto,
  AdminPostDto,
  AdminPostsPageDto,
  AdminProfileDto,
  AdminReviewModerationResultDto,
} from '../types/admin';
import type { VerifiedAccessContext } from '../types/auth';
import { assertVerifiedDatabaseGate } from '../types/staff';
import type {
  ManufacturerOrderPhotoSignedUrlsResultDto,
  ManufacturerStageUpdateResultDto,
  ManufacturerStockMovementDto,
} from '../types/manufacturer';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../utils/AppError';
import {
  assertRequestedPathsBelongToOrder,
  resolveStageTransition,
  type OrderStageRuntimeConfig,
  type StageTransitionDirection,
} from '../utils/manufacturerDomain';

const ADMIN_SIGNED_URL_TTL_SECONDS = 300;

/**
 * Fail-closed gate ensuring the caller has a verified, active `'admin'` access context.
 * Rejects `null`/`undefined` (including unseparated `photo_staff`), deactivated accounts,
 * customers, ambassadors, and manufacturer accounts.
 */
export function assertVerifiedAdmin(
  accessContext: VerifiedAccessContext | null | undefined,
): VerifiedAdminIdentity {
  if (!accessContext || !accessContext.userId) {
    throw new ForbiddenError('Admin access context is missing or unverified', ERROR_CODES.FORBIDDEN);
  }

  if (!accessContext.active) {
    throw new ForbiddenError(
      'This account has been deactivated. Please contact an administrator.',
      ERROR_CODES.ACCOUNT_INACTIVE,
    );
  }

  if (accessContext.role !== 'admin') {
    throw new ForbiddenError(
      'You do not have permission to access Admin resources',
      ERROR_CODES.INSUFFICIENT_PERMISSIONS,
    );
  }

  return {
    userId: accessContext.userId,
    role: 'admin',
    active: true,
  };
}

function parseAdminInput<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  input: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw new ValidationError(firstIssue?.message ?? 'Invalid Admin request input');
  }
  return result.data;
}

function assertVerifiedAdminWriteEnabled(enabled: unknown, capability: string): void {
  assertVerifiedDatabaseGate(enabled, capability);
}

function parseTargetIdAndStatus(
  idInput: unknown,
  rawBody: unknown,
  adminUserId: string,
  selfDeactivationMessage: string,
): { targetId: string; active: boolean } {
  const { id: targetId } = parseAdminInput(adminUuidParamsSchema, { id: idInput });
  const { active } = parseAdminInput(updateAccountStatusBodySchema, rawBody);

  if (targetId === adminUserId && !active) {
    throw new BadRequestError(selfDeactivationMessage);
  }

  return { targetId, active };
}

// ---------------------------------------------------------------------------
// Profile & Dashboard Services
// ---------------------------------------------------------------------------

export async function getAdminProfile(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  repository: AdminProfileRepository,
): Promise<AdminProfileDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const profile = await repository.getAdminProfile(client, identity);
  if (!profile) {
    throw new NotFoundError('Admin profile not found');
  }
  return profile;
}

export async function updateAdminProfile(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawBody: unknown,
  repository: AdminProfileRepository,
): Promise<AdminProfileDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const body = parseAdminInput(updateAdminProfileBodySchema, rawBody);
  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Admin profile update',
  );
  return repository.updateAdminProfile(client, identity, body);
}

export async function getAdminDashboardSummary(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  repository: AdminProfileRepository,
): Promise<AdminDashboardSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  return repository.getDashboardSummary(client, identity);
}

// ---------------------------------------------------------------------------
// Customer Management Services (Task 2)
// ---------------------------------------------------------------------------

export async function listAdminCustomers(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminCustomersRepository,
): Promise<AdminCustomersPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminCustomersQuerySchema, rawQuery);
  return repository.listCustomers(client, identity, query);
}

export async function getAdminCustomerDetail(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  customerIdInput: unknown,
  repository: AdminCustomersRepository,
): Promise<AdminCustomerDetailDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: customerId } = parseAdminInput(adminUuidParamsSchema, { id: customerIdInput });
  const detail = await repository.getCustomerDetail(client, identity, customerId);
  if (!detail) {
    throw new NotFoundError('Customer account not found');
  }
  return detail;
}

export async function updateCustomerAccountStatus(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  customerIdInput: unknown,
  rawBody: unknown,
  repository: AdminCustomersRepository,
): Promise<AdminCustomerSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { targetId: customerId, active } = parseTargetIdAndStatus(
    customerIdInput,
    rawBody,
    identity.userId,
    'Admin accounts cannot deactivate themselves',
  );

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Customer status update',
  );

  return repository.setCustomerActiveStatus(client, identity, {
    customerId,
    active,
    updatedBy: identity.userId,
  });
}

// ---------------------------------------------------------------------------
// Ambassador & Application Management Services (Task 3)
// ---------------------------------------------------------------------------

export async function listAdminAmbassadors(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminAmbassadorsRepository,
): Promise<AdminAmbassadorsPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminAmbassadorsQuerySchema, rawQuery);
  return repository.listAmbassadors(client, identity, query);
}

export async function getAdminAmbassadorDetail(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  ambassadorIdInput: unknown,
  repository: AdminAmbassadorsRepository,
): Promise<AdminAmbassadorDetailDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: ambassadorId } = parseAdminInput(adminUuidParamsSchema, { id: ambassadorIdInput });
  const detail = await repository.getAmbassadorDetail(client, identity, ambassadorId);
  if (!detail) {
    throw new NotFoundError('Ambassador account not found');
  }
  return detail;
}

export async function createAdminAmbassador(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawBody: unknown,
  repository: AdminAmbassadorsRepository,
): Promise<AdminAmbassadorSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const body = parseAdminInput(createAmbassadorBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Ambassador account creation',
  );

  return repository.createAmbassadorAccount(client, identity, {
    name: body.name,
    email: body.email,
    phone: body.phone,
    college: body.college,
    createdBy: identity.userId,
  });
}

export async function reviewAmbassadorApplication(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  applicationIdInput: unknown,
  rawBody: unknown,
  repository: AdminAmbassadorsRepository,
): Promise<{
  applicationId: string;
  decision: 'Approved' | 'Rejected';
  ambassadorUserId: string | null;
}> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: applicationId } = parseAdminInput(adminUuidParamsSchema, {
    id: applicationIdInput,
  });
  const body = parseAdminInput(reviewApplicationBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Ambassador application review',
  );

  return repository.reviewAmbassadorApplication(client, identity, {
    applicationId,
    decision: body.decision,
    notes: body.notes,
    reviewedBy: identity.userId,
  });
}

export async function updateAmbassadorAccountStatus(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  ambassadorIdInput: unknown,
  rawBody: unknown,
  repository: AdminAmbassadorsRepository,
): Promise<AdminAmbassadorSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { targetId: ambassadorId, active } = parseTargetIdAndStatus(
    ambassadorIdInput,
    rawBody,
    identity.userId,
    'Admin accounts cannot deactivate themselves',
  );

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Ambassador status update',
  );

  return repository.setAmbassadorActiveStatus(client, identity, {
    ambassadorId,
    active,
    updatedBy: identity.userId,
  });
}

export async function assignAmbassadorCollege(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  ambassadorIdInput: unknown,
  rawBody: unknown,
  repository: AdminAmbassadorsRepository,
): Promise<AdminAmbassadorSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: ambassadorId } = parseAdminInput(adminUuidParamsSchema, { id: ambassadorIdInput });
  const body = parseAdminInput(assignAmbassadorCollegeBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Ambassador college assignment',
  );

  return repository.assignAmbassadorCollege(client, identity, {
    ambassadorId,
    college: body.college,
    updatedBy: identity.userId,
  });
}

// ---------------------------------------------------------------------------
// Manufacturer Management Services (Task 4)
// ---------------------------------------------------------------------------

export async function listAdminManufacturers(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminManufacturersRepository,
): Promise<AdminManufacturersPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminManufacturersQuerySchema, rawQuery);
  return repository.listManufacturers(client, identity, query);
}

export async function getAdminManufacturerDetail(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  manufacturerIdInput: unknown,
  repository: AdminManufacturersRepository,
): Promise<AdminManufacturerDetailDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: manufacturerId } = parseAdminInput(adminUuidParamsSchema, {
    id: manufacturerIdInput,
  });
  const detail = await repository.getManufacturerDetail(client, identity, manufacturerId);
  if (!detail) {
    throw new NotFoundError('Manufacturer account not found');
  }
  return detail;
}

export async function createAdminManufacturer(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawBody: unknown,
  repository: AdminManufacturersRepository,
): Promise<AdminManufacturerSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const body = parseAdminInput(createManufacturerBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Manufacturer account creation',
  );

  return repository.createManufacturerAccount(client, identity, {
    name: body.name,
    email: body.email,
    phone: body.phone,
    createdBy: identity.userId,
  });
}

export async function updateManufacturerAccountStatus(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  manufacturerIdInput: unknown,
  rawBody: unknown,
  repository: AdminManufacturersRepository,
): Promise<AdminManufacturerSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { targetId: manufacturerId, active } = parseTargetIdAndStatus(
    manufacturerIdInput,
    rawBody,
    identity.userId,
    'Admin accounts cannot deactivate themselves',
  );

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Manufacturer status update',
  );

  return repository.setManufacturerActiveStatus(client, identity, {
    manufacturerId,
    active,
    updatedBy: identity.userId,
  });
}

// ---------------------------------------------------------------------------
// Orders, Assignment, Stage Transition, Photo Access & Payments (Task 5)
// ---------------------------------------------------------------------------

export async function listAdminOrders(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminOrdersRepository,
): Promise<AdminOrdersPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminOrdersQuerySchema, rawQuery);
  return repository.listOrders(client, identity, query);
}

export async function getAdminOrderDetail(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  orderIdInput: unknown,
  repository: AdminOrdersRepository,
): Promise<AdminOrderDetailDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: orderId } = parseAdminInput(adminUuidParamsSchema, { id: orderIdInput });
  const detail = await repository.getOrderDetail(client, identity, orderId);
  if (!detail) {
    throw new NotFoundError('Order not found');
  }
  return detail;
}

export async function assignOrderToManufacturer(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  orderIdInput: unknown,
  rawBody: unknown,
  ordersRepository: AdminOrdersRepository,
  manufacturersRepository: AdminManufacturersRepository,
): Promise<AdminOrderSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: orderId } = parseAdminInput(adminUuidParamsSchema, { id: orderIdInput });
  const { manufacturerId } = parseAdminInput(assignOrderManufacturerBodySchema, rawBody);

  const candidate = await manufacturersRepository.getManufacturerAssignmentCandidate(
    client,
    identity,
    manufacturerId,
  );
  if (!candidate) {
    throw new NotFoundError('Target manufacturer account not found');
  }
  if (candidate.role !== 'manufacturer') {
    throw new BadRequestError('Orders can only be assigned to verified manufacturer accounts');
  }
  if (!candidate.active) {
    throw new BadRequestError('Orders cannot be assigned to an inactive manufacturer account');
  }

  const orderAccess = await ordersRepository.getOrderAccess(client, identity, orderId);
  if (!orderAccess) {
    throw new NotFoundError('Order not found');
  }

  assertVerifiedAdminWriteEnabled(
    ordersRepository.verifiedAdminRpcAvailable,
    'Order manufacturer assignment',
  );

  return ordersRepository.assignOrderManufacturer(client, identity, {
    orderId,
    manufacturerId,
    assignedBy: identity.userId,
  });
}

export async function transitionAdminOrderStage(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  orderIdInput: unknown,
  direction: StageTransitionDirection,
  rawBody: unknown,
  ordersRepository: AdminOrdersRepository,
  stageConfig?: Partial<OrderStageRuntimeConfig>,
): Promise<ManufacturerStageUpdateResultDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: orderId } = parseAdminInput(adminUuidParamsSchema, { id: orderIdInput });
  const body = parseAdminInput(adminOrderStageTransitionBodySchema, rawBody);

  const orderAccess = await ordersRepository.getOrderAccess(client, identity, orderId);
  if (!orderAccess) {
    throw new NotFoundError('Order not found');
  }

  if (orderAccess.stageIndex !== body.expectedStage) {
    throw new ConflictError(
      `Order stage has changed (current stage ${orderAccess.stageIndex}, expected ${body.expectedStage}). Refresh and retry.`,
    );
  }

  const transition = resolveStageTransition({
    direction,
    currentStage: orderAccess.stageIndex,
    reason: body.reason,
    stageConfig,
  });

  assertVerifiedAdminWriteEnabled(
    ordersRepository.verifiedAdminRpcAvailable,
    'Admin order stage transition',
  );

  return ordersRepository.executeOrderStageTransition(client, identity, {
    orderId,
    expectedStage: body.expectedStage,
    targetStage: transition.toStage,
    direction,
    reason: body.reason,
    changedBy: identity.userId,
  });
}

export async function recordAdminOrderPayment(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  orderIdInput: unknown,
  rawBody: unknown,
  ordersRepository: AdminOrdersRepository,
): Promise<AdminOrderSummaryDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: orderId } = parseAdminInput(adminUuidParamsSchema, { id: orderIdInput });
  const body = parseAdminInput(recordOrderPaymentBodySchema, rawBody);

  const orderAccess = await ordersRepository.getOrderAccess(client, identity, orderId);
  if (!orderAccess) {
    throw new NotFoundError('Order not found');
  }

  if (body.action === 'confirm' && orderAccess.paymentStatus !== 'Pending') {
    throw new ConflictError(
      `Payment can only be confirmed when current status is Pending (current: ${orderAccess.paymentStatus})`,
    );
  }

  if (body.action === 'refund' && orderAccess.paymentStatus !== 'Confirmed') {
    throw new ConflictError(
      `Payment can only be refunded when current status is Confirmed (current: ${orderAccess.paymentStatus})`,
    );
  }

  assertVerifiedAdminWriteEnabled(
    ordersRepository.verifiedAdminRpcAvailable,
    'Order payment recording',
  );

  return ordersRepository.recordOrderPayment(client, identity, {
    orderId,
    action: body.action,
    gatewayReference: body.gatewayReference,
    actorId: identity.userId,
  });
}

export async function createAdminOrderPhotoSignedUrls(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  orderIdInput: unknown,
  rawBody: unknown,
  ordersRepository: AdminOrdersRepository,
  storageContract: AdminPhotoStorageContract,
): Promise<ManufacturerOrderPhotoSignedUrlsResultDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: orderId } = parseAdminInput(adminUuidParamsSchema, { id: orderIdInput });
  const body = parseAdminInput(signedUrlsBodySchema, rawBody);

  const orderAccess = await ordersRepository.getOrderAccess(client, identity, orderId);
  if (!orderAccess) {
    throw new NotFoundError('Order not found');
  }

  assertRequestedPathsBelongToOrder(body.paths, orderAccess.allowedPhotoPaths);
  assertVerifiedAdminWriteEnabled(
    storageContract.staffStorageAuthEnabled,
    'Admin order photo signed URL generation',
  );

  return storageContract.createSignedOrderPhotoUrls(client, identity, {
    orderId,
    paths: body.paths,
    expiresInSeconds: ADMIN_SIGNED_URL_TTL_SECONDS,
  });
}

// ---------------------------------------------------------------------------
// Payments Overview & Ambassador Payout Settlement Services (Task 7)
// ---------------------------------------------------------------------------

export async function getAdminPaymentsOverview(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  ordersRepository: AdminOrdersRepository,
): Promise<AdminPaymentOverviewDto> {
  const identity = assertVerifiedAdmin(accessContext);
  return ordersRepository.listPaymentOverview(client, identity);
}

export async function listAdminPayouts(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  payoutsRepository: AdminPayoutsRepository,
): Promise<AdminPayoutsPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminPayoutsQuerySchema, rawQuery);
  return payoutsRepository.listPayouts(client, identity, query);
}

export async function settleAmbassadorPayout(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  payoutIdInput: unknown,
  rawBody: unknown,
  payoutsRepository: AdminPayoutsRepository,
): Promise<AdminPayoutDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: payoutId } = parseAdminInput(adminUuidParamsSchema, { id: payoutIdInput });
  const body = parseAdminInput(settlePayoutBodySchema, rawBody);

  const payout = await payoutsRepository.getPayoutById(client, identity, payoutId);
  if (!payout) {
    throw new NotFoundError('Payout request not found');
  }

  if (payout.status !== 'Requested') {
    throw new ConflictError(
      `Payout request is already ${payout.status.toLowerCase()} and cannot be settled again`,
    );
  }

  if (payout.amount <= 0) {
    throw new BadRequestError('Payout amount must be greater than zero');
  }

  const balance = await payoutsRepository.getAmbassadorPayoutBalance(
    client,
    identity,
    payout.ambassadorId,
  );
  if (payout.amount > balance.settleableBalance) {
    throw new ConflictError(
      `Requested payout (${payout.amount}) exceeds available earned commission balance (${balance.settleableBalance})`,
    );
  }

  assertVerifiedAdminWriteEnabled(
    payoutsRepository.verifiedAdminRpcAvailable,
    'Ambassador payout settlement',
  );

  return payoutsRepository.settlePayout(client, identity, {
    payoutId,
    transactionReference: body.transactionReference,
    processedBy: identity.userId,
  });
}

// ---------------------------------------------------------------------------
// Catalogue & Stock Management Services (Task 6)
// ---------------------------------------------------------------------------

export async function listAdminCatalogue(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminCatalogueRepository,
): Promise<CatalogueProductRecord[]> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(catalogueQuerySchema, rawQuery);
  return repository.listProducts(client, identity, query);
}

export async function updateAdminCatalogueProduct(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  productIdInput: unknown,
  rawBody: unknown,
  repository: AdminCatalogueRepository,
): Promise<CatalogueProductRecord> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: productId } = parseAdminInput(adminProductParamsSchema, { id: productIdInput });
  const body = parseAdminInput(adminCatalogueProductUpdateBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Catalogue product update',
  );

  return repository.updateProduct(client, identity, {
    productId,
    input: body,
    updatedBy: identity.userId,
  });
}

export async function updateAdminCatalogueCombo(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  slugInput: unknown,
  rawBody: unknown,
  repository: AdminCatalogueRepository,
): Promise<{ slug: string; updatedAt: string }> {
  const identity = assertVerifiedAdmin(accessContext);
  const { slug } = parseAdminInput(adminComboParamsSchema, { slug: slugInput });
  const body = parseAdminInput(adminCatalogueComboUpdateBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Catalogue combo update',
  );

  return repository.updateCombo(client, identity, {
    slug,
    input: body,
    updatedBy: identity.userId,
  });
}

export async function toggleAdminProductPause(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  productIdInput: unknown,
  rawBody: unknown,
  repository: AdminCatalogueRepository,
): Promise<CatalogueProductRecord> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: productId } = parseAdminInput(adminProductParamsSchema, { id: productIdInput });
  const body = parseAdminInput(adminToggleProductPauseBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Product pause toggle',
  );

  return repository.toggleProductPause(client, identity, {
    productId,
    paused: body.paused,
    variantKey: body.variantKey,
    updatedBy: identity.userId,
  });
}

export async function adjustAdminProductStock(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  productIdInput: unknown,
  rawBody: unknown,
  repository: AdminCatalogueRepository,
): Promise<CatalogueProductRecord> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: productId } = parseAdminInput(adminProductParamsSchema, { id: productIdInput });
  const body = parseAdminInput(adminAdjustProductStockBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Stock adjustment',
  );

  return repository.adjustProductStock(client, identity, {
    productId,
    delta: body.delta,
    reason: body.reason,
    variantKey: body.variantKey,
    actorId: identity.userId,
  });
}

export async function listAdminStockHistory(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminCatalogueRepository,
): Promise<PaginatedResult<ManufacturerStockMovementDto>> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminStockHistoryQuerySchema, rawQuery);
  return repository.listStockHistory(client, identity, query);
}

// ---------------------------------------------------------------------------
// Posts & Audit Histories Services (Task 8)
// ---------------------------------------------------------------------------

export async function listAdminPosts(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminGovernanceRepository,
): Promise<AdminPostsPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminPostsQuerySchema, rawQuery);
  return repository.listPosts(client, identity, query);
}

export async function createAdminPost(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawBody: unknown,
  repository: AdminGovernanceRepository,
): Promise<AdminPostDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const body = parseAdminInput(createAdminPostBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Admin post creation',
  );

  return repository.createPost(client, identity, {
    input: body,
    createdBy: identity.userId,
  });
}

export async function listAdminHistories(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminGovernanceRepository,
): Promise<AdminHistoriesPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminHistoriesQuerySchema, rawQuery);
  return repository.listHistories(client, identity, query);
}

// ---------------------------------------------------------------------------
// Review Moderation Services (Phase 7.7)
// ---------------------------------------------------------------------------

export async function listAdminPendingReviews(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminReviewsRepository,
): Promise<AdminPendingReviewsPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminReviewsQuerySchema, rawQuery);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Admin review queue read',
  );

  return repository.listPendingReviews(client, identity, query);
}

export async function moderateAdminReview(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  reviewIdInput: unknown,
  rawBody: unknown,
  repository: AdminReviewsRepository,
): Promise<AdminReviewModerationResultDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const { id: reviewId } = parseAdminInput(adminUuidParamsSchema, { id: reviewIdInput });
  const body = parseAdminInput(moderateReviewBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Admin review moderation',
  );

  const existing = await repository.getReviewById(client, identity, reviewId);
  if (!existing) {
    throw new NotFoundError('Review not found');
  }

  if (existing.published && body.decision === 'publish') {
    throw new ConflictError('Review is already published');
  }

  return repository.moderateReview(client, identity, {
    reviewId,
    decision: body.decision,
    reason: body.reason,
    moderatedBy: identity.userId,
  });
}

// ---------------------------------------------------------------------------
// Admin Notification Preparation Services (Phase 7.7)
// ---------------------------------------------------------------------------

export async function listAdminNotifications(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawQuery: unknown,
  repository: AdminNotificationsRepository,
): Promise<AdminNotificationsPageDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const query = parseAdminInput(adminNotificationsQuerySchema, rawQuery);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Admin notification retrieval',
  );

  return repository.listNotifications(client, identity, query);
}

export async function createAdminNotification(
  client: SupabaseClient,
  accessContext: VerifiedAccessContext | null | undefined,
  rawBody: unknown,
  repository: AdminNotificationsRepository,
): Promise<AdminNotificationDto> {
  const identity = assertVerifiedAdmin(accessContext);
  const body = parseAdminInput(createAdminNotificationBodySchema, rawBody);

  assertVerifiedAdminWriteEnabled(
    repository.verifiedAdminRpcAvailable,
    'Admin notification creation',
  );

  return repository.createNotification(client, identity, {
    title: body.title,
    message: body.message,
    category: body.category,
    referenceId: body.referenceId,
    createdBy: identity.userId,
  });
}

export type { AdminActivityDto };
