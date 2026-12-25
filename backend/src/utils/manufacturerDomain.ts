import type { ManufacturerDashboardSummaryDto } from '../types/manufacturer';
import { BadRequestError, ForbiddenError, ServiceUnavailableError } from './AppError';
import {
  DEFAULT_ORDER_STAGE_MODE,
  DEFAULT_ORDER_STAGE_RUNTIME_CONFIG,
  ORDER_STAGES_CURRENT_0_7,
  ORDER_STAGES_TARGET_0_8,
  resolveOrderStageRuntimeConfig,
  type OrderStageMode,
  type OrderStageRuntimeConfig,
} from './rowNormalization';

export {
  DEFAULT_ORDER_STAGE_MODE,
  DEFAULT_ORDER_STAGE_RUNTIME_CONFIG,
  ORDER_STAGES_CURRENT_0_7,
  ORDER_STAGES_TARGET_0_8,
  type OrderStageMode,
  type OrderStageRuntimeConfig,
};

/**
 * Current PostgreSQL order stages (`0..7`): stage 7 is `Delivered`.
 */
export const MANUFACTURER_CURRENT_STAGES = ORDER_STAGES_CURRENT_0_7;
export const DELIVERED_CURRENT_STAGE_INDEX = ORDER_STAGES_CURRENT_0_7.length - 1; // 7

/**
 * Future target 9-stage production lifecycle (`0..8`) expected once DB adds stage 8 (`Delivery` -> `Delivered`).
 */
export const MANUFACTURER_TARGET_STAGES = ORDER_STAGES_TARGET_0_8;
export const DELIVERED_TARGET_STAGE_INDEX = ORDER_STAGES_TARGET_0_8.length - 1; // 8

export type StageTransitionDirection = 'advance' | 'revert';

export interface StageTransitionResult {
  fromStage: number;
  toStage: number;
  toLabel: string;
  direction: StageTransitionDirection;
  reason?: string;
}

const UNSAFE_STORAGE_PATH_SEGMENT = /(?:^|\/)\.\.?(?:\/|$)|[\\?#]|%2e|%2f|%5c|[\u0000-\u001F\u007F]/i;

/**
 * Validates and resolves a single-step production stage transition without mutating DB state.
 * Defaults strictly to current DB `'0-7'` mode (`stage 7 = Delivered`, locked against advance/revert).
 * Future `'0-8'` mode (`7 = Delivery`, `8 = Delivered`) requires explicit
 * `{ mode: '0-8', stage8ContractVerified: true }`.
 */
export function resolveStageTransition(params: {
  direction: StageTransitionDirection;
  currentStage: number;
  reason?: string;
  stageConfig?: Partial<OrderStageRuntimeConfig>;
  maxStage?: number;
  finalLockedStage?: number;
}): StageTransitionResult {
  const { direction, currentStage, reason, stageConfig } = params;
  const resolvedConfig = resolveOrderStageRuntimeConfig(stageConfig);

  if (
    ((params.maxStage !== undefined && params.maxStage > DELIVERED_CURRENT_STAGE_INDEX) ||
      (params.finalLockedStage !== undefined &&
        params.finalLockedStage > DELIVERED_CURRENT_STAGE_INDEX)) &&
    stageConfig?.stage8ContractVerified !== true
  ) {
    throw new ServiceUnavailableError(
      'Stage 0-8 boundaries cannot be enabled without explicit database stage 0..8 verification',
    );
  }

  const maxStage = params.maxStage ?? resolvedConfig.maxStage;
  const finalLockedStage = params.finalLockedStage ?? resolvedConfig.deliveredStageIndex;

  if (!Number.isInteger(currentStage) || currentStage < 0 || currentStage > maxStage) {
    throw new BadRequestError('Invalid current order stage');
  }

  if (direction === 'advance') {
    if (currentStage >= maxStage) {
      throw new BadRequestError('Order is already at the final production stage');
    }
    const nextStage = currentStage + 1;
    return {
      fromStage: currentStage,
      toStage: nextStage,
      toLabel: resolvedConfig.labels[nextStage] ?? `Stage ${nextStage}`,
      direction,
    };
  }

  if (currentStage >= finalLockedStage) {
    throw new BadRequestError('Delivered orders cannot be reverted to an earlier stage');
  }
  if (currentStage <= 0) {
    throw new BadRequestError('Order is already at the first production stage');
  }

  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  if (trimmedReason.length < 3) {
    throw new BadRequestError('A reason is required when reverting an order stage');
  }

  const prevStage = currentStage - 1;
  return {
    fromStage: currentStage,
    toStage: prevStage,
    toLabel: resolvedConfig.labels[prevStage] ?? `Stage ${prevStage}`,
    direction,
    reason: trimmedReason,
  };
}

/**
 * Computes the 7 KPI bucket counts rendered by the Manufacturer Dashboard from assigned order stages.
 * Defaults to current DB `'0-7'` mode (stage `>= 7` is Completed/Delivered, `inDelivery` is `0`).
 * Future `'0-8'` mode (`7 = Delivery`, `8 = Delivered`) requires `{ mode: '0-8', stage8ContractVerified: true }`.
 */
export function computeManufacturerDashboardMetrics(
  stages: readonly number[],
  stageConfig: Partial<OrderStageRuntimeConfig> = DEFAULT_ORDER_STAGE_RUNTIME_CONFIG,
): ManufacturerDashboardSummaryDto {
  const resolvedConfig = resolveOrderStageRuntimeConfig(stageConfig);
  let newOrders = 0;
  let processing = 0;
  let pendingQc = 0;
  let readyDispatch = 0;
  let inDelivery = 0;
  let completed = 0;

  for (const stage of stages) {
    if (!Number.isFinite(stage) || stage < 0) {
      continue;
    }
    if (stage <= 1) {
      newOrders += 1;
    } else if (stage <= 3) {
      processing += 1;
    } else if (stage === 4) {
      pendingQc += 1;
    } else if (stage <= 6) {
      readyDispatch += 1;
    } else if (resolvedConfig.mode === '0-8' && stage === 7) {
      inDelivery += 1;
    } else {
      completed += 1;
    }
  }

  return {
    totalOrders: stages.length,
    newOrders,
    processing,
    pendingQc,
    readyDispatch,
    inDelivery,
    completed,
  };
}

/**
 * Extracts normalized, safe Storage object paths belonging strictly to one order's items.
 * Supports both legacy single `photoPath` and future multi-photo `photoPaths` arrays.
 */
export function extractAllowedOrderPhotoPaths(
  items: ReadonlyArray<{ photoPath?: string | null; photoPaths?: readonly string[] }>,
): string[] {
  const allowed = new Set<string>();

  for (const item of items) {
    const candidates: string[] = [];
    if (typeof item.photoPath === 'string') {
      candidates.push(item.photoPath);
    }
    if (Array.isArray(item.photoPaths)) {
      candidates.push(...item.photoPaths);
    }

    for (const raw of candidates) {
      const trimmed = raw.trim();
      if (
        trimmed.length === 0 ||
        /^https?:\/\//i.test(trimmed) ||
        UNSAFE_STORAGE_PATH_SEGMENT.test(trimmed)
      ) {
        continue;
      }
      allowed.add(trimmed);
    }
  }

  return [...allowed];
}

/**
 * Ensures every Storage path requested by a Manufacturer for signed URLs is actually
 * attached to that specific assigned order. Throws `ForbiddenError` on any unattached path.
 */
export function assertRequestedPathsBelongToOrder(
  requestedPaths: readonly string[],
  allowedOrderPaths: readonly string[],
): string[] {
  const allowedSet = new Set(allowedOrderPaths);

  for (const requested of requestedPaths) {
    if (UNSAFE_STORAGE_PATH_SEGMENT.test(requested) || !allowedSet.has(requested)) {
      throw new ForbiddenError(
        'Requested photo path does not belong to the assigned order',
      );
    }
  }

  return [...requestedPaths];
}

/**
 * Returns fulfillment-minimal customer contact information for Manufacturer order responses,
 * omitting unnecessary private account identifiers or raw email when not required.
 */
export function toManufacturerCustomerFulfillment(order: {
  customerName?: unknown;
  deliveryAddress?: unknown;
  deliveryNotes?: unknown;
}): {
  customerName: string;
  deliveryAddress: string;
  deliveryNotes: string;
} {
  return {
    customerName: typeof order.customerName === 'string' ? order.customerName.trim() : '',
    deliveryAddress:
      typeof order.deliveryAddress === 'string' ? order.deliveryAddress.trim() : '',
    deliveryNotes: typeof order.deliveryNotes === 'string' ? order.deliveryNotes.trim() : '',
  };
}
