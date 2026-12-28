import type { SupabaseClient } from '@supabase/supabase-js';
import { ERROR_CODES } from '../constants/http';
import type {
  ManufacturerInventoryMutationContract,
  ManufacturerInventoryRepository,
  ManufacturerOrderAccessRecord,
  ManufacturerOrdersRepository,
  ManufacturerPhotoStorageContract,
  ManufacturerProductionRpcContract,
  ManufacturerProfileRepository,
  ManufacturerSupportMutationContract,
  ManufacturerSupportRepository,
  PaginatedResult,
  VerifiedManufacturerIdentity,
} from '../repositories';
import type { CatalogueProductRecord } from '../repositories/catalogue.repository';
import type { CatalogueQuery } from '../schemas/catalogue.schema';
import {
  adjustProductStockBodySchema,
  toggleProductPauseBodySchema,
  updateSupportTicketStatusBodySchema,
  type AdjustProductStockBody,
  type ManufacturerOrdersQuery,
  type ManufacturerStockHistoryQuery,
  type ManufacturerSupportQuery,
  type ToggleProductPauseBody,
  type UpdateSupportTicketStatusBody,
} from '../schemas/manufacturer.schema';
import type { VerifiedAccessContext } from '../types/auth';
import { assertVerifiedDatabaseGate } from '../types/staff';
import type {
  ManufacturerDashboardSummaryDto,
  ManufacturerOrderDetailDto,
  ManufacturerOrderPhotoSignedUrlsResultDto,
  ManufacturerOrderSummaryDto,
  ManufacturerProfileDto,
  ManufacturerStageUpdateResultDto,
  ManufacturerStockMovementDto,
  ManufacturerSupportStatus,
  ManufacturerSupportTicketDto,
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
  computeManufacturerDashboardMetrics,
  DEFAULT_ORDER_STAGE_RUNTIME_CONFIG,
  resolveStageTransition,
  type OrderStageRuntimeConfig,
  type StageTransitionDirection,
} from '../utils/manufacturerDomain';

/**
 * Fail-closed gate ensuring the caller has a verified, active `'manufacturer'` access context.
 * Rejects `null`/`undefined` (including unseparated `photo_staff`), deactivated accounts,
 * customers, ambassadors, and admin accounts.
 */
export function assertVerifiedManufacturer(
  accessContext: VerifiedAccessContext | null | undefined,
): VerifiedManufacturerIdentity {
  if (!accessContext || !accessContext.userId) {
    throw new ForbiddenError('Manufacturer access context is missing or unverified', ERROR_CODES.FORBIDDEN);
  }

  if (!accessContext.active) {
    throw new ForbiddenError(
      'This account has been deactivated. Please contact an administrator.',
      ERROR_CODES.ACCOUNT_INACTIVE,
    );
  }

  if (accessContext.role !== 'manufacturer') {
    throw new ForbiddenError(
      'You do not have permission to access Manufacturer resources',
      ERROR_CODES.INSUFFICIENT_PERMISSIONS,
    );
  }

  return {
    userId: accessContext.userId,
    role: 'manufacturer',
    active: true,
  };
}

function assertOrderAssigned(
  order: ManufacturerOrderAccessRecord | null,
  manufacturerId: string,
): ManufacturerOrderAccessRecord {
  if (!order) {
    throw new NotFoundError('Assigned order not found');
  }

  if (order.manufacturerId !== manufacturerId) {
    throw new ForbiddenError(
      'You do not have permission to access orders assigned to another manufacturer',
      ERROR_CODES.INSUFFICIENT_PERMISSIONS,
    );
  }

  return order;
}

/**
 * Retrieves the verified Manufacturer's own profile via an injected repository contract.
 * Derives identity strictly from `accessContext` and rejects mismatched or inactive records.
 */
export async function fetchManufacturerProfile(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  profileRepo: ManufacturerProfileRepository;
}): Promise<{ profile: ManufacturerProfileDto }> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  const profile = await params.profileRepo.getProfile(params.client, identity);

  if (!profile) {
    throw new NotFoundError('Manufacturer profile not found');
  }

  if (profile.userId !== identity.userId || profile.role !== 'manufacturer') {
    throw new ForbiddenError(
      'You do not have permission to access another profile',
      ERROR_CODES.INSUFFICIENT_PERMISSIONS,
    );
  }

  if (!profile.active) {
    throw new ForbiddenError(
      'This account has been deactivated. Please contact an administrator.',
      ERROR_CODES.ACCOUNT_INACTIVE,
    );
  }

  return { profile };
}

/**
 * Lists only orders explicitly assigned to the verified Manufacturer.
 */
export async function fetchManufacturerOrders(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  query: ManufacturerOrdersQuery;
  ordersRepo: ManufacturerOrdersRepository;
}): Promise<PaginatedResult<ManufacturerOrderSummaryDto>> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  return params.ordersRepo.listAssignedOrders(params.client, identity, params.query);
}

/**
 * Retrieves one order detail only if assigned to the verified Manufacturer.
 */
export async function fetchManufacturerOrderDetail(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  orderId: string;
  ordersRepo: ManufacturerOrdersRepository;
}): Promise<{ order: ManufacturerOrderDetailDto }> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  const order = await params.ordersRepo.getAssignedOrderDetail(
    params.client,
    identity,
    params.orderId,
  );

  if (!order) {
    throw new NotFoundError('Assigned order not found');
  }

  if (order.manufacturerId !== identity.userId) {
    throw new ForbiddenError(
      'You do not have permission to access orders assigned to another manufacturer',
      ERROR_CODES.INSUFFICIENT_PERMISSIONS,
    );
  }

  return { order };
}

/**
 * Computes Manufacturer dashboard KPI counts strictly from orders assigned to the verified Manufacturer.
 */
export async function fetchManufacturerDashboardSummary(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  ordersRepo: ManufacturerOrdersRepository;
  stageConfig?: Partial<OrderStageRuntimeConfig>;
}): Promise<ManufacturerDashboardSummaryDto> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  const stages = await params.ordersRepo.listAssignedOrderStages(params.client, identity);
  return computeManufacturerDashboardMetrics(
    stages,
    params.stageConfig ?? DEFAULT_ORDER_STAGE_RUNTIME_CONFIG,
  );
}

/**
 * Validates and executes a production stage transition through a verified RPC contract only.
 * Never performs direct table updates when the authorized RPC contract is unavailable.
 */
export async function transitionManufacturerOrderStage(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  orderId: string;
  direction: StageTransitionDirection;
  expectedStage: number;
  reason?: string;
  ordersRepo: ManufacturerOrdersRepository;
  rpcContract: ManufacturerProductionRpcContract;
  stageConfig?: Partial<OrderStageRuntimeConfig>;
  maxStage?: number;
  finalLockedStage?: number;
}): Promise<ManufacturerStageUpdateResultDto> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  const assignedOrder = assertOrderAssigned(
    await params.ordersRepo.getAssignedOrderAccess(params.client, identity, params.orderId),
    identity.userId,
  );

  if (assignedOrder.stageIndex !== params.expectedStage) {
    throw new ConflictError('Order stage changed; reload and retry');
  }

  const transition = resolveStageTransition({
    direction: params.direction,
    currentStage: assignedOrder.stageIndex,
    reason: params.reason,
    stageConfig: params.stageConfig,
    maxStage: params.maxStage,
    finalLockedStage: params.finalLockedStage,
  });

  assertVerifiedDatabaseGate(
    params.rpcContract.verifiedRpcAvailable,
    'Manufacturer production stage RPC',
  );

  return params.rpcContract.executeStageTransition(params.client, identity, {
    orderId: assignedOrder.orderId,
    expectedStage: params.expectedStage,
    targetStage: transition.toStage,
    direction: params.direction,
    ...(transition.reason ? { reason: transition.reason } : {}),
  });
}

/**
 * Validates Manufacturer assignment and per-order photo ownership before minting signed URLs.
 * Refuses signing until staff Storage authorization exists in RLS.
 */
export async function authorizeAndSignManufacturerOrderPhotos(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  orderId: string;
  requestedPaths: readonly string[];
  expiresInSeconds: number;
  ordersRepo: ManufacturerOrdersRepository;
  storageContract: ManufacturerPhotoStorageContract;
}): Promise<ManufacturerOrderPhotoSignedUrlsResultDto> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  const assignedOrder = assertOrderAssigned(
    await params.ordersRepo.getAssignedOrderAccess(params.client, identity, params.orderId),
    identity.userId,
  );

  const verifiedPaths = assertRequestedPathsBelongToOrder(
    params.requestedPaths,
    assignedOrder.allowedPhotoPaths,
  );

  assertVerifiedDatabaseGate(
    params.storageContract.staffStorageAuthEnabled,
    'Manufacturer storage photo signing',
    () =>
      new ForbiddenError(
        'Manufacturer storage photo signing requires database assignment and Storage RLS contracts',
        ERROR_CODES.FORBIDDEN,
      ),
  );

  return params.storageContract.createSignedOrderPhotoUrls(params.client, identity, {
    orderId: assignedOrder.orderId,
    paths: verifiedPaths,
    expiresInSeconds: params.expiresInSeconds,
  });
}

/**
 * Validates stock adjustment payloads strictly before invoking any inventory mutation contract.
 */
export function validateManufacturerStockAdjustment(input: unknown): AdjustProductStockBody {
  const parsed = adjustProductStockBodySchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid stock adjustment payload',
    );
  }
  return parsed.data;
}

/**
 * Validates product pause/resume payloads strictly before invoking any inventory mutation contract.
 */
export function validateManufacturerPauseToggle(input: unknown): ToggleProductPauseBody {
  const parsed = toggleProductPauseBodySchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid product pause payload',
    );
  }
  return parsed.data;
}

export async function fetchManufacturerCatalogue(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  query: CatalogueQuery;
  inventoryRepo: ManufacturerInventoryRepository;
}): Promise<PaginatedResult<CatalogueProductRecord>> {
  assertVerifiedManufacturer(params.accessContext);
  return params.inventoryRepo.listPublishedCatalogue(params.client, params.query);
}

export async function fetchManufacturerStockHistory(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  query: ManufacturerStockHistoryQuery;
  inventoryRepo: ManufacturerInventoryRepository;
}): Promise<PaginatedResult<ManufacturerStockMovementDto>> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  return params.inventoryRepo.listStockHistory(params.client, identity, params.query);
}

export async function applyManufacturerProductPause(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  productId: string;
  input: unknown;
  mutationContract: ManufacturerInventoryMutationContract;
}): Promise<void> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  const validated = validateManufacturerPauseToggle(params.input);

  assertVerifiedDatabaseGate(
    params.mutationContract.verifiedMutationContractEnabled,
    'Manufacturer inventory pause mutation',
  );

  return params.mutationContract.setProductPaused(params.client, identity, {
    productId: params.productId,
    paused: validated.paused,
    ...(validated.variantKey ? { variantKey: validated.variantKey } : {}),
  });
}

export async function applyManufacturerStockAdjustment(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  productId: string;
  input: unknown;
  mutationContract: ManufacturerInventoryMutationContract;
}): Promise<ManufacturerStockMovementDto> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  const validated = validateManufacturerStockAdjustment(params.input);
  const effectiveReason = validated.reason ?? 'New stock received';

  assertVerifiedDatabaseGate(
    params.mutationContract.verifiedMutationContractEnabled,
    'Manufacturer inventory stock adjustment',
  );

  return params.mutationContract.adjustProductStock(params.client, identity, {
    productId: params.productId,
    delta: validated.delta,
    reason: effectiveReason,
    ...(validated.variantKey ? { variantKey: validated.variantKey } : {}),
  });
}

/**
 * Validates support status transitions strictly against DB-supported statuses (`'In Review'` only).
 * Rejects unsupported `'Resolved'` or backwards transitions to `'Received'`.
 */
export function validateManufacturerSupportStatusTransition(
  currentStatus: ManufacturerSupportStatus,
  input: unknown,
): UpdateSupportTicketStatusBody {
  const parsed = updateSupportTicketStatusBodySchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(
      'Only transition to In Review is currently supported by the database contract',
    );
  }

  if (currentStatus === 'In Review') {
    throw new BadRequestError('Support ticket is already In Review');
  }

  return parsed.data;
}

export async function fetchManufacturerSupportTickets(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  query: ManufacturerSupportQuery;
  supportRepo: ManufacturerSupportRepository;
}): Promise<PaginatedResult<ManufacturerSupportTicketDto>> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  return params.supportRepo.listSupportTickets(params.client, identity, params.query);
}

export async function markManufacturerSupportTicketInReview(params: {
  client: SupabaseClient;
  accessContext: VerifiedAccessContext | null | undefined;
  ticketId: string;
  currentStatus: ManufacturerSupportStatus;
  input: unknown;
  mutationContract: ManufacturerSupportMutationContract;
}): Promise<ManufacturerSupportTicketDto> {
  const identity = assertVerifiedManufacturer(params.accessContext);
  validateManufacturerSupportStatusTransition(params.currentStatus, params.input);

  assertVerifiedDatabaseGate(
    params.mutationContract.verifiedMutationContractEnabled,
    'Manufacturer support mutation',
  );

  const updated = await params.mutationContract.markTicketInReview(
    params.client,
    identity,
    params.ticketId,
  );
  if (!updated) {
    throw new NotFoundError('Support ticket not found');
  }
  return updated;
}
