import { describe, expect, it } from 'vitest';
import {
  adjustProductStockBodySchema,
  advanceManufacturerOrderBodySchema,
  manufacturerOrderParamsSchema,
  manufacturerOrdersQuerySchema,
  manufacturerProductParamsSchema,
  manufacturerStockHistoryQuerySchema,
  manufacturerSupportQuerySchema,
  revertManufacturerOrderBodySchema,
  toggleProductPauseBodySchema,
  updateSupportTicketStatusBodySchema,
} from '../../src/schemas/manufacturer.schema';
import { BadRequestError, ForbiddenError } from '../../src/utils/AppError';
import {
  assertRequestedPathsBelongToOrder,
  computeManufacturerDashboardMetrics,
  extractAllowedOrderPhotoPaths,
  resolveStageTransition,
  toManufacturerCustomerFulfillment,
} from '../../src/utils/manufacturerDomain';

describe('Manufacturer schemas (Phase 7.2.1)', () => {
  it('validates pagination, stage filter, and search query on orders listing while rejecting unknown keys', () => {
    const valid = manufacturerOrdersQuerySchema.safeParse({
      page: '2',
      limit: '25',
      q: '  MP-2026  ',
      stage: '4',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data).toEqual({
        page: 2,
        limit: 25,
        q: 'MP-2026',
        stage: 4,
      });
    }

    expect(
      manufacturerOrdersQuerySchema.safeParse({ page: 1, limit: 10, manufacturerId: 'override' })
        .success,
    ).toBe(false);
    expect(manufacturerOrdersQuerySchema.safeParse({ stage: 9 }).success).toBe(false);
    expect(manufacturerOrdersQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(
      manufacturerOrderParamsSchema.safeParse({ id: '11111111-1111-4111-8111-111111111111' })
        .success,
    ).toBe(true);
    expect(manufacturerOrderParamsSchema.safeParse({ id: 'bad-id' }).success).toBe(false);
  });

  it('validates advance and revert stage bodies with mandatory trimmed reason on revert', () => {
    expect(advanceManufacturerOrderBodySchema.safeParse({ expectedStage: 0 }).success).toBe(true);
    expect(advanceManufacturerOrderBodySchema.safeParse({ expectedStage: 8 }).success).toBe(false);
    expect(
      advanceManufacturerOrderBodySchema.safeParse({ expectedStage: 2, extra: true }).success,
    ).toBe(false);

    const validRevert = revertManufacturerOrderBodySchema.safeParse({
      expectedStage: 3,
      reason: '   Print blur detected in QC   ',
    });
    expect(validRevert.success).toBe(true);
    if (validRevert.success) {
      expect(validRevert.data.reason).toBe('Print blur detected in QC');
    }

    expect(
      revertManufacturerOrderBodySchema.safeParse({ expectedStage: 0, reason: 'Cannot revert 0' })
        .success,
    ).toBe(false);
    expect(
      revertManufacturerOrderBodySchema.safeParse({ expectedStage: 8, reason: 'Delivered' })
        .success,
    ).toBe(false);
    expect(
      revertManufacturerOrderBodySchema.safeParse({ expectedStage: 2, reason: 'ab' }).success,
    ).toBe(false);
  });

  it('validates pause toggles, stock adjustments (mandatory reason when reducing), and stock history queries', () => {
    expect(toggleProductPauseBodySchema.safeParse({ paused: true }).success).toBe(true);
    expect(
      toggleProductPauseBodySchema.safeParse({
        paused: false,
        variantKey: 'combo-family-premium-pack',
      }).success,
    ).toBe(true);

    expect(adjustProductStockBodySchema.safeParse({ delta: 0, reason: 'Test' }).success).toBe(false);
    expect(adjustProductStockBodySchema.safeParse({ delta: -5 }).success).toBe(false);
    expect(adjustProductStockBodySchema.safeParse({ delta: -5, reason: 'Damaged batch' }).success).toBe(
      true,
    );
    expect(adjustProductStockBodySchema.safeParse({ delta: 10 }).success).toBe(true);
    expect(adjustProductStockBodySchema.safeParse({ delta: 10_001, reason: 'Too large' }).success).toBe(
      false,
    );

    expect(manufacturerProductParamsSchema.safeParse({ id: 'mp-albums-01' }).success).toBe(true);
    expect(manufacturerProductParamsSchema.safeParse({ id: 'bad/path' }).success).toBe(false);
    expect(
      manufacturerStockHistoryQuerySchema.safeParse({
        page: 1,
        limit: 20,
        productId: 'mp-frames-01',
      }).success,
    ).toBe(true);
  });

  it('validates support ticket queries and status transition payloads', () => {
    expect(
      manufacturerSupportQuerySchema.safeParse({ page: 1, limit: 10, status: 'In Review' }).success,
    ).toBe(true);
    expect(
      manufacturerSupportQuerySchema.safeParse({ status: 'Closed' }).success,
    ).toBe(false);
    expect(
      manufacturerSupportQuerySchema.safeParse({ status: 'Resolved' }).success,
    ).toBe(false);
    expect(updateSupportTicketStatusBodySchema.safeParse({ status: 'In Review' }).success).toBe(true);
    expect(updateSupportTicketStatusBodySchema.safeParse({ status: 'Resolved' }).success).toBe(false);
    expect(updateSupportTicketStatusBodySchema.safeParse({ status: 'Received' }).success).toBe(false);
  });
});

describe('Manufacturer domain helpers (Phase 7.2.1)', () => {
  it('enforces single-step advance/revert rules and locks Delivered orders against revert', () => {
    const advanced = resolveStageTransition({ direction: 'advance', currentStage: 1 });
    expect(advanced).toEqual({
      fromStage: 1,
      toStage: 2,
      toLabel: 'Manufacturer Processing',
      direction: 'advance',
    });

    const reverted = resolveStageTransition({
      direction: 'revert',
      currentStage: 4,
      reason: 'Reprint matte cover',
    });
    expect(reverted).toEqual({
      fromStage: 4,
      toStage: 3,
      toLabel: 'Production',
      direction: 'revert',
      reason: 'Reprint matte cover',
    });

    const advancedToDelivered = resolveStageTransition({ direction: 'advance', currentStage: 6 });
    expect(advancedToDelivered).toEqual({
      fromStage: 6,
      toStage: 7,
      toLabel: 'Delivered',
      direction: 'advance',
    });

    expect(() =>
      resolveStageTransition({ direction: 'advance', currentStage: 7 }),
    ).toThrow(BadRequestError);

    expect(() =>
      resolveStageTransition({ direction: 'advance', currentStage: 8 }),
    ).toThrow(BadRequestError);

    expect(() =>
      resolveStageTransition({
        direction: 'revert',
        currentStage: 7,
        reason: 'Already delivered in 0-7 mode',
      }),
    ).toThrow(BadRequestError);

    expect(() =>
      resolveStageTransition({
        direction: 'revert',
        currentStage: 8,
        reason: 'Too late',
        stageConfig: { mode: '0-8', stage8ContractVerified: true },
      }),
    ).toThrow(BadRequestError);

    expect(() =>
      resolveStageTransition({
        direction: 'revert',
        currentStage: 2,
        reason: '  ',
      }),
    ).toThrow(BadRequestError);
  });

  it('computes all 7 dashboard KPI buckets accurately in default 0-7 DB mode and explicit 0-8 mode', () => {
    const dbMetrics = computeManufacturerDashboardMetrics([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(dbMetrics).toEqual({
      totalOrders: 8,
      newOrders: 2,
      processing: 2,
      pendingQc: 1,
      readyDispatch: 2,
      inDelivery: 0,
      completed: 1,
    });

    const targetMetrics = computeManufacturerDashboardMetrics(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 8],
      { mode: '0-8', stage8ContractVerified: true },
    );
    expect(targetMetrics).toEqual({
      totalOrders: 10,
      newOrders: 2,
      processing: 2,
      pendingQc: 1,
      readyDispatch: 2,
      inDelivery: 1,
      completed: 2,
    });
  });

  it('extracts only valid storage paths from order items and blocks signing unrelated paths', () => {
    const allowed = extractAllowedOrderPhotoPaths([
      {
        photoPath: 'cust-1/aaa.jpg',
        photoPaths: ['cust-1/bbb.png', '../escape.jpg', 'https://drive.google.com/drive/folders/1'],
      },
      {
        photoPaths: ['cust-1/bbb.png', 'cust-1/ccc.webp'],
      },
    ]);

    expect(allowed).toEqual(['cust-1/aaa.jpg', 'cust-1/bbb.png', 'cust-1/ccc.webp']);

    expect(
      assertRequestedPathsBelongToOrder(['cust-1/aaa.jpg', 'cust-1/ccc.webp'], allowed),
    ).toEqual(['cust-1/aaa.jpg', 'cust-1/ccc.webp']);

    expect(() =>
      assertRequestedPathsBelongToOrder(['cust-2/foreign.jpg'], allowed),
    ).toThrow(ForbiddenError);

    expect(() =>
      assertRequestedPathsBelongToOrder(['cust-1/../secret.jpg'], allowed),
    ).toThrow(ForbiddenError);
  });

  it('minimizes customer contact fields cleanly for Manufacturer fulfillment', () => {
    expect(
      toManufacturerCustomerFulfillment({
        customerName: '  Asha Menon  ',
        deliveryAddress: '  12 MG Road, Bengaluru  ',
        deliveryNotes: '  Call on arrival ',
      }),
    ).toEqual({
      customerName: 'Asha Menon',
      deliveryAddress: '12 MG Road, Bengaluru',
      deliveryNotes: 'Call on arrival',
    });
  });
});
