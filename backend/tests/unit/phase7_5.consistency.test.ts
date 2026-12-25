import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/http';
import {
  computeAmbassadorCommissionSummary,
  filterAndMapAssignedOrderSummaries,
  mapAdminOrderSummary,
  type AdminOrdersRepository,
  type ManufacturerOrdersRepository,
  type ManufacturerProductionRpcContract,
} from '../../src/repositories';
import { resolveVerifiedAccessContext } from '../../src/services/access.service';
import {
  assertVerifiedAdmin,
  transitionAdminOrderStage,
} from '../../src/services/admin.service';
import {
  assertVerifiedManufacturer,
  fetchManufacturerDashboardSummary,
  transitionManufacturerOrderStage,
} from '../../src/services/manufacturer.service';
import type { VerifiedAccessContext } from '../../src/types/auth';
import {
  assertVerifiedDatabaseGate,
  DEFAULT_STAFF_DATABASE_GATES,
} from '../../src/types/staff';
import {
  BadRequestError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';
import { resolveStageTransition } from '../../src/utils/manufacturerDomain';
import {
  asNonNegativeInt,
  asNullableString,
  asString,
  DEFAULT_ORDER_STAGE_MODE,
  DEFAULT_ORDER_STAGE_RUNTIME_CONFIG,
  getOrderStageConfig,
  mapOrderStageLabel,
  mapRawOrderStageLabel,
  normalizePaymentStatus,
  ORDER_STAGES_CURRENT_0_7,
  ORDER_STAGES_TARGET_0_8,
  resolveOrderStageRuntimeConfig,
} from '../../src/utils/rowNormalization';

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MFG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CUSTOMER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const FAKE_CLIENT = {} as SupabaseClient;

function adminCtx(): VerifiedAccessContext {
  return { userId: ADMIN_ID, role: 'admin', active: true, profileId: ADMIN_ID };
}

function mfgCtx(): VerifiedAccessContext {
  return { userId: MFG_ID, role: 'manufacturer', active: true, profileId: MFG_ID };
}

describe('Phase 7.5 – Shared Normalization Consistency', () => {
  it('normalizes strings, trimmed nullables, non-negative ints, and payment statuses uniformly', () => {
    expect(asString('ok', 'fallback')).toBe('ok');
    expect(asString(null, 'fallback')).toBe('fallback');

    expect(asNullableString('  hello  ')).toBe('hello');
    expect(asNullableString('   ')).toBeNull();
    expect(asNullableString(null)).toBeNull();

    expect(asNonNegativeInt(42.9)).toBe(42);
    expect(asNonNegativeInt(' 150 ')).toBe(150);
    expect(asNonNegativeInt(-10)).toBe(0);
    expect(asNonNegativeInt('not-a-num', 7)).toBe(7);

    expect(normalizePaymentStatus('Confirmed')).toBe('Confirmed');
    expect(normalizePaymentStatus('Refunded')).toBe('Refunded');
    expect(normalizePaymentStatus('Failed')).toBe('Failed');
    expect(normalizePaymentStatus('unknown-status')).toBe('Pending');
  });

  it('produces identical stage labels across Admin, Manufacturer, and raw helpers', () => {
    expect(DEFAULT_ORDER_STAGE_MODE).toBe('0-7');
    expect(ORDER_STAGES_CURRENT_0_7[7]).toBe('Delivered');
    expect(ORDER_STAGES_TARGET_0_8[7]).toBe('Delivery');
    expect(ORDER_STAGES_TARGET_0_8[8]).toBe('Delivered');

    const adminRow = mapAdminOrderSummary({
      id: ORDER_ID,
      customer_id: CUSTOMER_ID,
      stage: 7,
      subtotal: 500,
      gst: 60,
      referral_code: '   ',
    });
    const mfgRows = filterAndMapAssignedOrderSummaries(
      [
        {
          id: ORDER_ID,
          manufacturer_id: MFG_ID,
          customer_name: 'Asha',
          stage: 7,
          subtotal: 500,
          gst: 60,
          referral_code: '   ',
        },
      ],
      MFG_ID,
    );

    expect(adminRow.stageLabel).toBe('Delivered');
    expect(adminRow.referralCode).toBeNull();
    expect(mfgRows[0]?.stageLabel).toBe('Delivered');
    expect(mfgRows[0]?.referralCode).toBeNull();
    expect(mapOrderStageLabel(7)).toBe('Delivered');
    expect(mapRawOrderStageLabel('7')).toBe('Delivered');
    expect(mapOrderStageLabel(7, '0-8')).toBe('Delivery');
    expect(mapOrderStageLabel(8, '0-8')).toBe('Delivered');
  });
});

describe('Phase 7.5 – Explicit Order Stage 0-7 vs 0-8 Safety & Delivered Protection', () => {
  it('defaults to DB 0-7 mode, treats stage 7 as Delivered, and blocks 0-8 without explicit verification', () => {
    expect(DEFAULT_ORDER_STAGE_RUNTIME_CONFIG).toEqual({
      mode: '0-7',
      stage8ContractVerified: false,
    });
    expect(getOrderStageConfig('0-7').deliveredStageIndex).toBe(7);

    // Unverified 0-8 must fail closed with ServiceUnavailableError
    expect(() =>
      resolveOrderStageRuntimeConfig({ mode: '0-8', stage8ContractVerified: false }),
    ).toThrow(ServiceUnavailableError);

    expect(() =>
      resolveStageTransition({
        direction: 'advance',
        currentStage: 6,
        stageConfig: { mode: '0-8' },
      }),
    ).toThrow(ServiceUnavailableError);

    expect(() =>
      resolveStageTransition({
        direction: 'advance',
        currentStage: 6,
        maxStage: 8,
      }),
    ).toThrow(ServiceUnavailableError);

    // Current DB 0-7 mode: 6 -> 7 reaches Delivered, then locks against advance and revert
    expect(resolveStageTransition({ direction: 'advance', currentStage: 6 })).toEqual({
      fromStage: 6,
      toStage: 7,
      toLabel: 'Delivered',
      direction: 'advance',
    });
    expect(() => resolveStageTransition({ direction: 'advance', currentStage: 7 })).toThrow(
      BadRequestError,
    );
    expect(() =>
      resolveStageTransition({
        direction: 'revert',
        currentStage: 7,
        reason: 'Undo delivered',
      }),
    ).toThrow(BadRequestError);
  });

  it('supports 0-8 workflow cleanly when explicitly enabled with stage8ContractVerified: true', () => {
    const advanceDelivery = resolveStageTransition({
      direction: 'advance',
      currentStage: 6,
      stageConfig: { mode: '0-8', stage8ContractVerified: true },
    });
    expect(advanceDelivery.toStage).toBe(7);
    expect(advanceDelivery.toLabel).toBe('Delivery');

    const advanceDelivered = resolveStageTransition({
      direction: 'advance',
      currentStage: 7,
      stageConfig: { mode: '0-8', stage8ContractVerified: true },
    });
    expect(advanceDelivered.toStage).toBe(8);
    expect(advanceDelivered.toLabel).toBe('Delivered');

    expect(() =>
      resolveStageTransition({
        direction: 'advance',
        currentStage: 8,
        stageConfig: { mode: '0-8', stage8ContractVerified: true },
      }),
    ).toThrow(BadRequestError);

    expect(() =>
      resolveStageTransition({
        direction: 'revert',
        currentStage: 8,
        reason: 'Already delivered',
        stageConfig: { mode: '0-8', stage8ContractVerified: true },
      }),
    ).toThrow(BadRequestError);

    const commissions07 = computeAmbassadorCommissionSummary({
      orders: [
        {
          orderId: ORDER_ID,
          orderNumber: 'ORD-7',
          orderTotal: 1000,
          orderStageIndex: 7,
          paymentStatus: 'Confirmed',
          createdAt: '2026-12-18T10:00:00Z',
        },
      ],
      payouts: [],
    });
    expect(commissions07.earnedCommission).toBe(20);

    const commissions08 = computeAmbassadorCommissionSummary({
      orders: [
        {
          orderId: ORDER_ID,
          orderNumber: 'ORD-7',
          orderTotal: 1000,
          orderStageIndex: 7,
          paymentStatus: 'Confirmed',
          createdAt: '2026-12-18T10:00:00Z',
        },
      ],
      payouts: [],
      stageMode: '0-8',
    });
    expect(commissions08.earnedCommission).toBe(0);
    expect(commissions08.pendingCommission).toBe(20);
  });

  it('enforces Delivered lock in both Manufacturer and Admin stage services in default 0-7 mode and explicit 0-8 mode', async () => {
    const mfgOrdersRepo: ManufacturerOrdersRepository = {
      listAssignedOrders: vi.fn(),
      getAssignedOrderDetail: vi.fn(),
      getAssignedOrderAccess: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        manufacturerId: MFG_ID,
        stageIndex: 7,
        allowedPhotoPaths: [],
      }),
      listAssignedOrderStages: vi.fn().mockResolvedValue([0, 7]),
    };
    const mfgRpc: ManufacturerProductionRpcContract = {
      verifiedRpcAvailable: true,
      executeStageTransition: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        fromStage: 7,
        toStage: 8,
        toLabel: 'Delivered',
        direction: 'advance',
      }),
    };

    // Default 0-7 mode locks stage 7 (Delivered)
    await expect(
      transitionManufacturerOrderStage({
        client: FAKE_CLIENT,
        accessContext: mfgCtx(),
        orderId: ORDER_ID,
        direction: 'advance',
        expectedStage: 7,
        ordersRepo: mfgOrdersRepo,
        rpcContract: mfgRpc,
      }),
    ).rejects.toBeInstanceOf(BadRequestError);

    // Unverified 0-8 request is rejected before RPC execution
    await expect(
      transitionManufacturerOrderStage({
        client: FAKE_CLIENT,
        accessContext: mfgCtx(),
        orderId: ORDER_ID,
        direction: 'advance',
        expectedStage: 7,
        ordersRepo: mfgOrdersRepo,
        rpcContract: mfgRpc,
        stageConfig: { mode: '0-8', stage8ContractVerified: false },
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    // Verified 0-8 allows stage 7 -> 8
    const advanced08 = await transitionManufacturerOrderStage({
      client: FAKE_CLIENT,
      accessContext: mfgCtx(),
      orderId: ORDER_ID,
      direction: 'advance',
      expectedStage: 7,
      ordersRepo: mfgOrdersRepo,
      rpcContract: mfgRpc,
      stageConfig: { mode: '0-8', stage8ContractVerified: true },
    });
    expect(advanced08.toStage).toBe(8);

    // Admin stage service behaves symmetrically
    const adminOrdersRepo: AdminOrdersRepository = {
      verifiedAdminRpcAvailable: true,
      listOrders: vi.fn(),
      getOrderDetail: vi.fn(),
      getOrderAccess: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        stageIndex: 7,
        paymentStatus: 'Confirmed',
        manufacturerId: MFG_ID,
        allowedPhotoPaths: [],
      }),
      assignOrderManufacturer: vi.fn(),
      executeOrderStageTransition: vi.fn(),
      recordOrderPayment: vi.fn(),
      listPaymentOverview: vi.fn(),
    };

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        adminCtx(),
        ORDER_ID,
        'advance',
        { expectedStage: 7 },
        adminOrdersRepo,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        adminCtx(),
        ORDER_ID,
        'advance',
        { expectedStage: 7 },
        adminOrdersRepo,
        { mode: '0-8' },
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    const kpi07 = await fetchManufacturerDashboardSummary({
      client: FAKE_CLIENT,
      accessContext: mfgCtx(),
      ordersRepo: mfgOrdersRepo,
    });
    expect(kpi07).toEqual({
      totalOrders: 2,
      newOrders: 1,
      processing: 0,
      pendingQc: 0,
      readyDispatch: 0,
      inDelivery: 0,
      completed: 1,
    });
  });
});

describe('Phase 7.5 – Readiness Defaults, Gate Enforcement & RBAC Isolation', () => {
  it('keeps all default database readiness flags strictly false and rejects non-true flags', () => {
    expect(DEFAULT_STAFF_DATABASE_GATES).toEqual({
      verifiedAdminRpcAvailable: false,
      verifiedRpcAvailable: false,
      verifiedMutationContractEnabled: false,
      staffStorageAuthEnabled: false,
      stage8ContractVerified: false,
    });
    expect(Object.isFrozen(DEFAULT_STAFF_DATABASE_GATES)).toBe(true);

    for (const badValue of [false, undefined, null, 'true', 1]) {
      expect(() => assertVerifiedDatabaseGate(badValue, 'Test capability')).toThrow(
        ServiceUnavailableError,
      );
    }
    expect(() => assertVerifiedDatabaseGate(true, 'Test capability')).not.toThrow();
  });

  it('maintains strict separation between Admin, Manufacturer, Customer, and Ambassador contexts', async () => {
    expect(() => assertVerifiedAdmin(mfgCtx())).toThrow(ForbiddenError);
    expect(() => assertVerifiedManufacturer(adminCtx())).toThrow(ForbiddenError);

    const clientFor = (tableData: {
      staff: { user_id: string; active: boolean } | null;
      profile: { id: string; active: boolean } | null;
      ambassador: { user_id: string; active: boolean } | null;
    }) =>
      ({
        from: vi.fn((table: string) => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data:
                  table === 'photo_v2_staff'
                    ? tableData.staff
                    : table === 'photo_profiles'
                      ? tableData.profile
                      : tableData.ambassador,
                error: null,
              }),
            }),
          }),
        })),
      }) as unknown as SupabaseClient;

    // Customer resolves strictly to customer
    await expect(
      resolveVerifiedAccessContext({
        userId: CUSTOMER_ID,
        supabase: clientFor({
          staff: null,
          profile: { id: CUSTOMER_ID, active: true },
          ambassador: null,
        }),
      }),
    ).resolves.toEqual({
      userId: CUSTOMER_ID,
      role: 'customer',
      active: true,
      profileId: CUSTOMER_ID,
    });

    // Ambassador resolves strictly to ambassador (not customer)
    await expect(
      resolveVerifiedAccessContext({
        userId: CUSTOMER_ID,
        supabase: clientFor({
          staff: null,
          profile: { id: CUSTOMER_ID, active: true },
          ambassador: { user_id: CUSTOMER_ID, active: true },
        }),
      }),
    ).resolves.toEqual({
      userId: CUSTOMER_ID,
      role: 'ambassador',
      active: true,
      profileId: CUSTOMER_ID,
    });

    // Active staff without DB role column fails closed as null
    await expect(
      resolveVerifiedAccessContext({
        userId: ADMIN_ID,
        supabase: clientFor({
          staff: { user_id: ADMIN_ID, active: true },
          profile: { id: ADMIN_ID, active: true },
          ambassador: null,
        }),
      }),
    ).resolves.toBeNull();

    // Inactive staff throws ACCOUNT_INACTIVE
    try {
      await resolveVerifiedAccessContext({
        userId: ADMIN_ID,
        supabase: clientFor({
          staff: { user_id: ADMIN_ID, active: false },
          profile: null,
          ambassador: null,
        }),
      });
      expect.unreachable('Expected inactive staff error');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
    }
  });
});
