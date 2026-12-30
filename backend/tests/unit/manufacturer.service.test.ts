import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/http';
import {
  filterAndMapAssignedOrderSummaries,
  mapAssignedOrderDetail,
  mapManufacturerProfileRow,
  mapManufacturerStockHistoryRow,
  mapManufacturerSupportTicketRow,
  type ManufacturerInventoryMutationContract,
  type ManufacturerOrderAccessRecord,
  type ManufacturerOrdersRepository,
  type ManufacturerPhotoStorageContract,
  type ManufacturerProductionRpcContract,
  type ManufacturerProfileRepository,
  type ManufacturerSupportMutationContract,
} from '../../src/repositories';
import {
  applyManufacturerProductPause,
  applyManufacturerStockAdjustment,
  assertVerifiedManufacturer,
  authorizeAndSignManufacturerOrderPhotos,
  fetchManufacturerDashboardSummary,
  fetchManufacturerOrderDetail,
  fetchManufacturerOrders,
  fetchManufacturerProfile,
  markManufacturerSupportTicketInReview,
  transitionManufacturerOrderStage,
  validateManufacturerSupportStatusTransition,
} from '../../src/services/manufacturer.service';
import type { VerifiedAccessContext } from '../../src/types/auth';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../src/utils/AppError';

const MFG_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_MFG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const TICKET_ID = '22222222-2222-4222-8222-222222222222';
const FAKE_CLIENT = {} as SupabaseClient;

function verifiedManufacturerContext(
  overrides: Partial<VerifiedAccessContext> = {},
): VerifiedAccessContext {
  return {
    userId: MFG_ID,
    role: 'manufacturer',
    active: true,
    profileId: MFG_ID,
    ...overrides,
  };
}

describe('Manufacturer backend services (Phase 7.2.2)', () => {
  describe('Fail-closed Manufacturer identity enforcement', () => {
    it('rejects null, inactive, customer, ambassador, and admin contexts cleanly', () => {
      expect(() => assertVerifiedManufacturer(null)).toThrow(ForbiddenError);
      expect(() => assertVerifiedManufacturer(undefined)).toThrow(ForbiddenError);

      try {
        assertVerifiedManufacturer(verifiedManufacturerContext({ active: false }));
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenError);
        expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
      }

      for (const nonMfgRole of ['customer', 'ambassador', 'admin'] as const) {
        let caught: unknown;
        try {
          assertVerifiedManufacturer(verifiedManufacturerContext({ role: nonMfgRole }));
        } catch (err) {
          caught = err;
        }
        expect(caught).toBeInstanceOf(ForbiddenError);
        expect((caught as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
      }
    });
  });

  describe('Order read services, assignment boundaries & PII minimization', () => {
    it('filters out unassigned or foreign-manufacturer orders and strips unnecessary customer PII', () => {
      const itemsMap = new Map([
        [
          ORDER_ID,
          [
            {
              id: 'item-1',
              product_id: 'mp-frames-01',
              snapshot: { name: 'Studio Portrait Frame', category: 'Frames' },
              qty: 2,
              price: 599,
              options: { Size: '12 x 18' },
              photo_path: 'cust-1/photo1.jpg',
            },
          ],
        ],
      ]);

      const summaries = filterAndMapAssignedOrderSummaries(
        [
          {
            id: ORDER_ID,
            order_number: 'MP-2026-1001',
            manufacturer_id: MFG_ID,
            customer_id: 'secret-customer-uuid',
            customer_name: 'Riya Sharma',
            customer_email: 'riya@private.com',
            customer_phone: '+91 98450 11111',
            delivery_address: 'Secret street',
            stage: 2,
            subtotal: 1198,
            gst: 144,
            payment_status: 'Confirmed',
            created_at: '2026-12-16T08:00:00.000Z',
          },
          {
            id: 'unassigned-order',
            order_number: 'MP-2026-1002',
            manufacturer_id: null,
            customer_name: 'Hidden Unassigned',
            stage: 0,
            subtotal: 500,
            gst: 60,
          },
          {
            id: 'other-mfg-order',
            order_number: 'MP-2026-1003',
            manufacturer_id: OTHER_MFG_ID,
            customer_name: 'Hidden Other Mfg',
            stage: 1,
            subtotal: 900,
            gst: 108,
          },
        ],
        MFG_ID,
        itemsMap,
      );

      expect(summaries).toHaveLength(1);
      expect(summaries[0]).toEqual({
        id: ORDER_ID,
        orderNumber: 'MP-2026-1001',
        customerName: 'Riya Sharma',
        itemNames: ['Studio Portrait Frame'],
        totalQty: 2,
        total: 1342,
        stageIndex: 2,
        stageLabel: 'Manufacturer Processing',
        paymentStatus: 'Confirmed',
        referralCode: null,
        uploadedPhotoCount: 1,
        driveLinkCount: 0,
        createdAt: '2026-12-16T08:00:00.000Z',
      });

      const serialized = JSON.stringify(summaries[0]);
      expect(serialized).not.toContain('riya@private.com');
      expect(serialized).not.toContain('+91 98450 11111');
      expect(serialized).not.toContain('secret-customer-uuid');
      expect(serialized).not.toContain('Secret street');
    });

    it('rejects foreign-assigned order details even if repository leaks a mismatched row', async () => {
      const ordersRepo: ManufacturerOrdersRepository = {
        listAssignedOrders: vi.fn(),
        getAssignedOrderDetail: vi.fn().mockResolvedValue({
          id: ORDER_ID,
          orderNumber: 'MP-2026-1001',
          manufacturerId: OTHER_MFG_ID,
          customerName: 'Hidden',
          deliveryAddress: 'Bengaluru',
          deliveryNotes: '',
          itemNames: [],
          totalQty: 0,
          subtotal: 100,
          gst: 12,
          total: 112,
          stageIndex: 1,
          stageLabel: 'Order Confirmed',
          paymentStatus: 'Pending',
          paymentMethod: 'UPI',
          paymentConfirmedAt: null,
          referralCode: null,
          uploadedPhotoCount: 0,
          driveLinkCount: 0,
          createdAt: '2026-12-16T08:00:00.000Z',
          items: [],
          history: [],
        }),
        getAssignedOrderAccess: vi.fn(),
        listAssignedOrderStages: vi.fn(),
      };

      await expect(
        fetchManufacturerOrderDetail({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          ordersRepo,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(
        mapAssignedOrderDetail(
          { id: ORDER_ID, manufacturer_id: OTHER_MFG_ID, customer_name: 'Leak' },
          [],
          [],
          MFG_ID,
        ),
      ).toBeNull();
    });

    it('minimizes customer PII in assigned order details and aggregates assigned KPIs cleanly', async () => {
      const detail = mapAssignedOrderDetail(
        {
          id: ORDER_ID,
          order_number: 'MP-2026-1001',
          manufacturer_id: MFG_ID,
          customer_id: 'secret-cust-id',
          customer_name: 'Riya Sharma',
          customer_email: 'riya@private.com',
          customer_phone: '+91 98450 11111',
          delivery_address: 'Indiranagar, Bengaluru',
          delivery_notes: 'Ring bell twice',
          stage: 3,
          subtotal: 1000,
          gst: 120,
          payment_status: 'Confirmed',
          payment_method: 'UPI',
          created_at: '2026-12-16T08:00:00.000Z',
        },
        [],
        [{ id: '1', stage: 0, changed_at: '2026-12-16T08:00:00.000Z' }],
        MFG_ID,
      );

      expect(detail).not.toBeNull();
      const serialized = JSON.stringify(detail);
      expect(serialized).not.toContain('riya@private.com');
      expect(serialized).not.toContain('+91 98450 11111');
      expect(serialized).not.toContain('secret-cust-id');
      expect(detail?.deliveryAddress).toBe('Indiranagar, Bengaluru');

      const listAssignedOrders = vi.fn().mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      const listAssignedOrderStages = vi.fn().mockResolvedValue([0, 2, 4, 5, 7]);
      const ordersRepo: ManufacturerOrdersRepository = {
        listAssignedOrders,
        getAssignedOrderDetail: vi.fn(),
        getAssignedOrderAccess: vi.fn(),
        listAssignedOrderStages,
      };

      await fetchManufacturerOrders({
        client: FAKE_CLIENT,
        accessContext: verifiedManufacturerContext(),
        query: { page: 1, limit: 20 },
        ordersRepo,
      });
      expect(listAssignedOrders).toHaveBeenCalledWith(
        FAKE_CLIENT,
        { userId: MFG_ID, role: 'manufacturer', active: true },
        { page: 1, limit: 20 },
      );

      const dashboard = await fetchManufacturerDashboardSummary({
        client: FAKE_CLIENT,
        accessContext: verifiedManufacturerContext(),
        ordersRepo,
      });
      expect(dashboard).toEqual({
        totalOrders: 5,
        newOrders: 1,
        processing: 1,
        pendingQc: 1,
        readyDispatch: 1,
        inDelivery: 0,
        completed: 1,
      });
    });
  });

  describe('Production workflow, optimistic locking & Delivered protection', () => {
    function buildStageDeps(accessRecord: ManufacturerOrderAccessRecord | null, rpcReady = true) {
      const executeStageTransition = vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        fromStage: accessRecord?.stageIndex ?? 0,
        toStage: (accessRecord?.stageIndex ?? 0) + 1,
        toLabel: 'Production',
        direction: 'advance',
      });
      const ordersRepo: ManufacturerOrdersRepository = {
        listAssignedOrders: vi.fn(),
        getAssignedOrderDetail: vi.fn(),
        getAssignedOrderAccess: vi.fn().mockResolvedValue(accessRecord),
        listAssignedOrderStages: vi.fn(),
      };
      const rpcContract: ManufacturerProductionRpcContract = {
        verifiedRpcAvailable: rpcReady,
        executeStageTransition,
      };
      return { ordersRepo, rpcContract, executeStageTransition };
    }

    it('blocks transitions on unassigned orders, foreign orders, stale expectedStage, Delivered orders, and missing revert reason', async () => {
      // 1. Missing / unassigned order -> 404
      const missing = buildStageDeps(null);
      await expect(
        transitionManufacturerOrderStage({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          direction: 'advance',
          expectedStage: 0,
          ...missing,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      // 2. Foreign manufacturer's order -> 403
      const foreign = buildStageDeps({
        orderId: ORDER_ID,
        manufacturerId: OTHER_MFG_ID,
        stageIndex: 2,
        allowedPhotoPaths: [],
      });
      await expect(
        transitionManufacturerOrderStage({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          direction: 'advance',
          expectedStage: 2,
          ...foreign,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      // 3. Optimistic lock mismatch -> 409 ConflictError
      const stale = buildStageDeps({
        orderId: ORDER_ID,
        manufacturerId: MFG_ID,
        stageIndex: 3,
        allowedPhotoPaths: [],
      });
      await expect(
        transitionManufacturerOrderStage({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          direction: 'advance',
          expectedStage: 2,
          ...stale,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      // 4. Delivered order (stage 8) cannot advance or revert
      const delivered = buildStageDeps({
        orderId: ORDER_ID,
        manufacturerId: MFG_ID,
        stageIndex: 8,
        allowedPhotoPaths: [],
      });
      await expect(
        transitionManufacturerOrderStage({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          direction: 'advance',
          expectedStage: 8,
          ...delivered,
        }),
      ).rejects.toBeInstanceOf(BadRequestError);
      await expect(
        transitionManufacturerOrderStage({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          direction: 'revert',
          expectedStage: 8,
          reason: 'Cannot revert delivered',
          ...delivered,
        }),
      ).rejects.toBeInstanceOf(BadRequestError);

      // 5. Missing revert reason -> 400 BadRequestError
      const revertNoReason = buildStageDeps({
        orderId: ORDER_ID,
        manufacturerId: MFG_ID,
        stageIndex: 3,
        allowedPhotoPaths: [],
      });
      await expect(
        transitionManufacturerOrderStage({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          direction: 'revert',
          expectedStage: 3,
          reason: '  ',
          ...revertNoReason,
        }),
      ).rejects.toBeInstanceOf(BadRequestError);
    });

    it('refuses direct writes when verifiedRpcAvailable is false and delegates cleanly when available', async () => {
      const blocked = buildStageDeps(
        {
          orderId: ORDER_ID,
          manufacturerId: MFG_ID,
          stageIndex: 2,
          allowedPhotoPaths: [],
        },
        false,
      );

      await expect(
        transitionManufacturerOrderStage({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          direction: 'advance',
          expectedStage: 2,
          ...blocked,
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
      expect(blocked.executeStageTransition).not.toHaveBeenCalled();

      const ready = buildStageDeps(
        {
          orderId: ORDER_ID,
          manufacturerId: MFG_ID,
          stageIndex: 2,
          allowedPhotoPaths: [],
        },
        true,
      );
      await transitionManufacturerOrderStage({
        client: FAKE_CLIENT,
        accessContext: verifiedManufacturerContext(),
        orderId: ORDER_ID,
        direction: 'advance',
        expectedStage: 2,
        ...ready,
      });
      expect(ready.executeStageTransition).toHaveBeenCalledWith(
        FAKE_CLIENT,
        { userId: MFG_ID, role: 'manufacturer', active: true },
        {
          orderId: ORDER_ID,
          expectedStage: 2,
          targetStage: 3,
          direction: 'advance',
        },
      );
    });
  });

  describe('Order photo isolation & deferred signed-URL guard', () => {
    it('prevents cross-order paths and refuses signing when staffStorageAuthEnabled is false', async () => {
      const createSignedOrderPhotoUrls = vi.fn();
      const ordersRepo: ManufacturerOrdersRepository = {
        listAssignedOrders: vi.fn(),
        getAssignedOrderDetail: vi.fn(),
        getAssignedOrderAccess: vi.fn().mockResolvedValue({
          orderId: ORDER_ID,
          manufacturerId: MFG_ID,
          stageIndex: 2,
          allowedPhotoPaths: ['cust-1/photo-a.jpg'],
        }),
        listAssignedOrderStages: vi.fn(),
      };
      const storageDisabled: ManufacturerPhotoStorageContract = {
        staffStorageAuthEnabled: false,
        createSignedOrderPhotoUrls,
      };

      // Cross-order / unattached path rejected before Storage call
      await expect(
        authorizeAndSignManufacturerOrderPhotos({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          requestedPaths: ['cust-1/photo-b.jpg'],
          expiresInSeconds: 120,
          ordersRepo,
          storageContract: storageDisabled,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      // Even for a valid attached path, refuse signing until staff Storage RLS exists
      await expect(
        authorizeAndSignManufacturerOrderPhotos({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          requestedPaths: ['cust-1/photo-a.jpg'],
          expiresInSeconds: 120,
          ordersRepo,
          storageContract: storageDisabled,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(createSignedOrderPhotoUrls).not.toHaveBeenCalled();

      // Foreign-assigned order rejected
      const foreignOrdersRepo: ManufacturerOrdersRepository = {
        ...ordersRepo,
        getAssignedOrderAccess: vi.fn().mockResolvedValue({
          orderId: ORDER_ID,
          manufacturerId: OTHER_MFG_ID,
          stageIndex: 2,
          allowedPhotoPaths: ['cust-1/photo-a.jpg'],
        }),
      };
      await expect(
        authorizeAndSignManufacturerOrderPhotos({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          orderId: ORDER_ID,
          requestedPaths: ['cust-1/photo-a.jpg'],
          expiresInSeconds: 120,
          ordersRepo: foreignOrdersRepo,
          storageContract: {
            staffStorageAuthEnabled: true,
            createSignedOrderPhotoUrls,
          },
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('Inventory validation, stock history mapping & mutation guard', () => {
    it('maps photo_stock_history rows accurately and validates/guards stock & pause mutations', async () => {
      const mapped = mapManufacturerStockHistoryRow({
        id: 'hist-1',
        product_id: 'mp-wa-01',
        delta: 10,
        stock_after: 24,
        reason: 'New batch received',
        created_at: '2026-12-16T09:00:00.000Z',
      });
      expect(mapped).toEqual({
        id: 'hist-1',
        productId: 'mp-wa-01',
        variantKey: null,
        delta: 10,
        previousQuantity: 14,
        newQuantity: 24,
        reason: 'New batch received',
        actor: 'Staff',
        createdAt: '2026-12-16T09:00:00.000Z',
      });

      const mutationContract: ManufacturerInventoryMutationContract = {
        verifiedMutationContractEnabled: false,
        setProductPaused: vi.fn(),
        adjustProductStock: vi.fn(),
      };

      await expect(
        applyManufacturerStockAdjustment({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          productId: 'mp-wa-01',
          input: { delta: -5 },
          mutationContract,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        applyManufacturerStockAdjustment({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          productId: 'mp-wa-01',
          input: { delta: 5, reason: 'Restocked' },
          mutationContract,
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);

      await expect(
        applyManufacturerProductPause({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          productId: 'mp-wa-01',
          input: { paused: true },
          mutationContract,
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
      expect(mutationContract.adjustProductStock).not.toHaveBeenCalled();
      expect(mutationContract.setProductPaused).not.toHaveBeenCalled();
    });
  });

  describe('Support ticket DTO mapping & status validation', () => {
    it('preserves Received/In Review statuses strictly, rejects unsupported Resolved, and blocks unverified mutation writes', async () => {
      const mapped = mapManufacturerSupportTicketRow({
        id: TICKET_ID,
        user_id: 'secret-customer-id',
        subject: 'Question about shipping',
        message: 'When will my album dispatch?',
        status: 'Resolved', // Even if malformed upstream, mapper never emits unsupported Resolved
        created_at: '2026-12-16T09:00:00.000Z',
      });
      expect(mapped).toEqual({
        id: TICKET_ID,
        customerName: 'Customer',
        subject: 'Question about shipping',
        message: 'When will my album dispatch?',
        status: 'Received',
        orderId: null,
        createdAt: '2026-12-16T09:00:00.000Z',
      });
      expect(JSON.stringify(mapped)).not.toContain('secret-customer-id');

      expect(() =>
        validateManufacturerSupportStatusTransition('Received', { status: 'Resolved' }),
      ).toThrow(ValidationError);

      expect(() =>
        validateManufacturerSupportStatusTransition('In Review', { status: 'In Review' }),
      ).toThrow(BadRequestError);

      const supportMutation: ManufacturerSupportMutationContract = {
        verifiedMutationContractEnabled: false,
        markTicketInReview: vi.fn(),
      };
      await expect(
        markManufacturerSupportTicketInReview({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          ticketId: TICKET_ID,
          currentStatus: 'Received',
          input: { status: 'In Review' },
          mutationContract: supportMutation,
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
      expect(supportMutation.markTicketInReview).not.toHaveBeenCalled();
    });
  });

  describe('Manufacturer profile read service (Phase 7.6)', () => {
    it('allows a verified active Manufacturer to retrieve their own profile', async () => {
      const getProfile = vi.fn().mockResolvedValue({
        userId: MFG_ID,
        role: 'manufacturer' as const,
        active: true,
        name: 'Print Studio',
        email: 'studio@mindful.example',
        phone: '+91 98450 22222',
        city: 'Bengaluru',
        avatarUrl: '',
        createdAt: '2026-12-01T10:00:00.000Z',
      });
      const profileRepo: ManufacturerProfileRepository = { getProfile };

      const result = await fetchManufacturerProfile({
        client: FAKE_CLIENT,
        accessContext: verifiedManufacturerContext(),
        profileRepo,
      });

      expect(getProfile).toHaveBeenCalledWith(FAKE_CLIENT, {
        userId: MFG_ID,
        role: 'manufacturer',
        active: true,
      });
      expect(result.profile.userId).toBe(MFG_ID);
      expect(result.profile.role).toBe('manufacturer');
      expect(result.profile.name).toBe('Print Studio');
    });

    it('rejects customer, ambassador, and admin identities before calling repository', async () => {
      const getProfile = vi.fn();
      const profileRepo: ManufacturerProfileRepository = { getProfile };

      for (const role of ['customer', 'ambassador', 'admin'] as const) {
        try {
          await fetchManufacturerProfile({
            client: FAKE_CLIENT,
            accessContext: verifiedManufacturerContext({ role }),
            profileRepo,
          });
          expect.unreachable(`Expected ${role} to be rejected`);
        } catch (err) {
          expect(err).toBeInstanceOf(ForbiddenError);
          expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
        }
      }

      expect(getProfile).not.toHaveBeenCalled();
    });

    it('fails closed on missing/unverified access context and rejects inactive Manufacturer', async () => {
      const getProfile = vi.fn();
      const profileRepo: ManufacturerProfileRepository = { getProfile };

      await expect(
        fetchManufacturerProfile({
          client: FAKE_CLIENT,
          accessContext: null,
          profileRepo,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        fetchManufacturerProfile({
          client: FAKE_CLIENT,
          accessContext: undefined,
          profileRepo,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      try {
        await fetchManufacturerProfile({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext({ active: false }),
          profileRepo,
        });
        expect.unreachable('Expected inactive rejection');
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenError);
        expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
      }

      expect(getProfile).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when profile does not exist and propagates repository errors', async () => {
      const missingRepo: ManufacturerProfileRepository = {
        getProfile: vi.fn().mockResolvedValue(null),
      };

      await expect(
        fetchManufacturerProfile({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          profileRepo: missingRepo,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);

      const errorRepo: ManufacturerProfileRepository = {
        getProfile: vi
          .fn()
          .mockRejectedValue(new ServiceUnavailableError('Database query failed')),
      };

      await expect(
        fetchManufacturerProfile({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          profileRepo: errorRepo,
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });

    it('cannot return another user profile and filters unrelated DB fields in row mapper', async () => {
      // Service rejects mismatched userId even if a faulty repository returns another user
      const crossUserRepo: ManufacturerProfileRepository = {
        getProfile: vi.fn().mockResolvedValue({
          userId: OTHER_MFG_ID,
          role: 'manufacturer' as const,
          active: true,
          name: 'Other Studio',
          email: 'other@mindful.example',
          phone: '',
          city: '',
          avatarUrl: '',
          createdAt: '2026-12-01T10:00:00.000Z',
        }),
      };

      await expect(
        fetchManufacturerProfile({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          profileRepo: crossUserRepo,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      // Service rejects inactive record even if repository returned active: false
      const inactiveRowRepo: ManufacturerProfileRepository = {
        getProfile: vi.fn().mockResolvedValue({
          userId: MFG_ID,
          role: 'manufacturer' as const,
          active: false,
          name: 'Disabled Studio',
          email: 'disabled@mindful.example',
          phone: '',
          city: '',
          avatarUrl: '',
          createdAt: '2026-12-01T10:00:00.000Z',
        }),
      };

      try {
        await fetchManufacturerProfile({
          client: FAKE_CLIENT,
          accessContext: verifiedManufacturerContext(),
          profileRepo: inactiveRowRepo,
        });
        expect.unreachable('Expected inactive profile row rejection');
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenError);
        expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
      }

      // Row mapper rejects foreign user rows and strips non-contract fields
      const identity = { userId: MFG_ID, role: 'manufacturer' as const, active: true as const };
      expect(mapManufacturerProfileRow({ user_id: OTHER_MFG_ID, active: true }, identity)).toBeNull();

      const mapped = mapManufacturerProfileRow(
        {
          user_id: MFG_ID,
          active: true,
          name: 'Studio One',
          email: 'one@mindful.example',
          phone: '+91 98450 00001',
          city: 'Chennai',
          avatar_url: 'https://cdn.example/avatar.png',
          created_at: '2026-12-01T10:00:00.000Z',
          secret_token: 'should-never-leak',
          password_hash: 'should-never-leak',
        },
        identity,
      );
      expect(mapped).toEqual({
        userId: MFG_ID,
        role: 'manufacturer',
        active: true,
        name: 'Studio One',
        email: 'one@mindful.example',
        phone: '+91 98450 00001',
        city: 'Chennai',
        avatarUrl: 'https://cdn.example/avatar.png',
        createdAt: '2026-12-01T10:00:00.000Z',
      });
      expect(JSON.stringify(mapped)).not.toContain('should-never-leak');
    });
  });
});
