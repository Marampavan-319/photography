import { ServiceUnavailableError } from './AppError';

/**
 * Current database order stages (`0..7`): stage 7 is `Delivered`.
 */
export const ORDER_STAGES_CURRENT_0_7 = [
  'Order Placed',
  'Order Confirmed',
  'Manufacturer Processing',
  'Production',
  'Quality Check',
  'Packaging',
  'Dispatch',
  'Delivered',
] as const;

/**
 * Future target order stages (`0..8`) for 9-step fulfillment UI:
 * stage 7 is `Delivery` and stage 8 is `Delivered`.
 */
export const ORDER_STAGES_TARGET_0_8 = [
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

export type OrderStageMode = '0-7' | '0-8';

export type OrderPaymentStatus = 'Pending' | 'Confirmed' | 'Failed' | 'Refunded';

export interface OrderStageConfig {
  readonly mode: OrderStageMode;
  readonly maxStage: number;
  readonly deliveredStageIndex: number;
  readonly labels: readonly string[];
}

export interface OrderStageRuntimeConfig {
  readonly mode: OrderStageMode;
  /**
   * Must be explicitly set to `true` only once PostgreSQL supports `stage between 0 and 8`
   * and updated production RPC/review constraints are deployed.
   */
  readonly stage8ContractVerified: boolean;
}

export const DEFAULT_ORDER_STAGE_MODE: OrderStageMode = '0-7';

export const DEFAULT_ORDER_STAGE_RUNTIME_CONFIG: Readonly<OrderStageRuntimeConfig> = Object.freeze({
  mode: '0-7',
  stage8ContractVerified: false,
});

const STAGE_CONFIGS: Readonly<Record<OrderStageMode, OrderStageConfig>> = {
  '0-7': Object.freeze({
    mode: '0-7',
    maxStage: ORDER_STAGES_CURRENT_0_7.length - 1,
    deliveredStageIndex: ORDER_STAGES_CURRENT_0_7.length - 1,
    labels: ORDER_STAGES_CURRENT_0_7,
  }),
  '0-8': Object.freeze({
    mode: '0-8',
    maxStage: ORDER_STAGES_TARGET_0_8.length - 1,
    deliveredStageIndex: ORDER_STAGES_TARGET_0_8.length - 1,
    labels: ORDER_STAGES_TARGET_0_8,
  }),
};

/**
 * Returns the canonical immutable stage definition for `'0-7'` (current DB) or `'0-8'` (future).
 */
export function getOrderStageConfig(mode: OrderStageMode = DEFAULT_ORDER_STAGE_MODE): OrderStageConfig {
  return STAGE_CONFIGS[mode];
}

/**
 * Resolves runtime stage configuration while failing closed if `'0-8'` mode is requested
 * without explicit `stage8ContractVerified: true`.
 */
export function resolveOrderStageRuntimeConfig(
  runtimeConfig: Partial<OrderStageRuntimeConfig> = DEFAULT_ORDER_STAGE_RUNTIME_CONFIG,
): OrderStageConfig {
  const mode = runtimeConfig.mode ?? DEFAULT_ORDER_STAGE_MODE;
  if (mode === '0-8' && runtimeConfig.stage8ContractVerified !== true) {
    throw new ServiceUnavailableError(
      'Stage 0-8 fulfillment mode cannot be enabled until database stage 0..8 support is verified',
    );
  }
  return getOrderStageConfig(mode);
}

/**
 * Maps a numeric order stage index cleanly using the explicit stage mode (default `'0-7'`).
 */
export function mapOrderStageLabel(
  stageIndex: number,
  mode: OrderStageMode = DEFAULT_ORDER_STAGE_MODE,
): string {
  const config = getOrderStageConfig(mode);
  if (!Number.isInteger(stageIndex) || stageIndex < 0) {
    return `Stage ${stageIndex}`;
  }
  return config.labels[stageIndex] ?? `Stage ${stageIndex}`;
}

/**
 * Maps raw database order stage values (numeric or string) for customer order responses.
 */
export function mapRawOrderStageLabel(
  value: unknown,
  mode: OrderStageMode = DEFAULT_ORDER_STAGE_MODE,
): string | null {
  const config = getOrderStageConfig(mode);

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return null;
    }
    const index = Math.trunc(value);
    return config.labels[index] ?? String(index);
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }
    if (/^\d+$/.test(trimmed)) {
      const index = Number(trimmed);
      return config.labels[index] ?? trimmed;
    }
    return trimmed;
  }

  return null;
}

/**
 * Extracts a string value safely or returns `fallback`.
 */
export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/**
 * Extracts a trimmed non-empty string or returns `null`.
 */
export function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Parses finite numbers or numeric strings into non-negative truncated integers.
 */
export function asNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.trunc(value));
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.trunc(parsed));
    }
  }
  return fallback;
}

/**
 * Normalizes order payment status strings strictly to supported domain values.
 */
export function normalizePaymentStatus(value: unknown): OrderPaymentStatus {
  if (value === 'Confirmed' || value === 'Failed' || value === 'Refunded') {
    return value;
  }
  return 'Pending';
}
