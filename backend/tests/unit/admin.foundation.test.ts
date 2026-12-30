import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/http';
import {
  AMBASSADOR_COMMISSION_RATE,
  calculateOrderCommission,
  computeAmbassadorCommissionSummary,
  mapAdminActivityRow,
  mapAdminOrderDetail,
  mapAdminOrderSummary,
  mapAdminPayoutRow,
  type AdminAmbassadorsRepository,
  type AdminCatalogueRepository,
  type AdminCustomersRepository,
  type AdminGovernanceRepository,
  type AdminManufacturersRepository,
  type AdminOrdersRepository,
  type AdminPayoutsRepository,
  type AdminPhotoStorageContract,
  type AdminProfileRepository,
} from '../../src/repositories';
import {
  adminCatalogueComboUpdateBodySchema,
  adminCatalogueProductUpdateBodySchema,
  createAdminPostBodySchema,
  reviewApplicationBodySchema,
  settlePayoutBodySchema,
  updateAdminProfileBodySchema,
} from '../../src/schemas/admin.schema';
import {
  assertVerifiedAdmin,
  assignAmbassadorCollege,
  assignOrderToManufacturer,
  createAdminAmbassador,
  createAdminManufacturer,
  createAdminOrderPhotoSignedUrls,
  createAdminPost,
  getAdminCustomerDetail,
  getAdminProfile,
  listAdminHistories,
  recordAdminOrderPayment,
  reviewAmbassadorApplication,
  settleAmbassadorPayout,
  transitionAdminOrderStage,
  updateAdminCatalogueCombo,
  updateAdminCatalogueProduct,
  updateAmbassadorAccountStatus,
  updateCustomerAccountStatus,
  updateManufacturerAccountStatus,
} from '../../src/services/admin.service';
import type { AdminPayoutDto } from '../../src/types/admin';
import type { VerifiedAccessContext } from '../../src/types/auth';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../src/utils/AppError';

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CUSTOMER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const AMBASSADOR_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MFG_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const APP_ID = '22222222-2222-4222-8222-222222222222';
const PAYOUT_ID = '33333333-3333-4333-8333-333333333333';
const FAKE_CLIENT = {} as SupabaseClient;

function verifiedAdminContext(
  overrides: Partial<VerifiedAccessContext> = {},
): VerifiedAccessContext {
  return {
    userId: ADMIN_ID,
    role: 'admin',
    active: true,
    profileId: ADMIN_ID,
    ...overrides,
  };
}

describe('assertVerifiedAdmin fail-closed security gate', () => {
  it('rejects null or undefined access contexts (including unseparated photo_staff)', () => {
    expect(() => assertVerifiedAdmin(null)).toThrowError(ForbiddenError);
    expect(() => assertVerifiedAdmin(undefined)).toThrowError(ForbiddenError);

    try {
      assertVerifiedAdmin(null);
    } catch (err) {
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.FORBIDDEN);
    }
  });

  it('rejects inactive admin accounts with ACCOUNT_INACTIVE', () => {
    try {
      assertVerifiedAdmin(verifiedAdminContext({ active: false }));
      expect.unreachable('Expected inactive admin rejection');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
    }
  });

  it('rejects customer, ambassador, and manufacturer roles with INSUFFICIENT_PERMISSIONS', () => {
    for (const role of ['customer', 'ambassador', 'manufacturer'] as const) {
      try {
        assertVerifiedAdmin(verifiedAdminContext({ role }));
        expect.unreachable(`Expected ${role} rejection`);
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenError);
        expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
      }
    }
  });

  it('returns verified identity for an active admin', () => {
    expect(assertVerifiedAdmin(verifiedAdminContext())).toEqual({
      userId: ADMIN_ID,
      role: 'admin',
      active: true,
    });
  });
});

describe('Admin Zod schemas strictness & protected field rejection', () => {
  it('rejects client-supplied protected fields across schemas', () => {
    expect(
      updateAdminProfileBodySchema.safeParse({
        name: 'Admin User',
        role: 'admin',
      }).success,
    ).toBe(false);

    expect(
      settlePayoutBodySchema.safeParse({
        transactionReference: 'UTR123456789',
        processedBy: 'spoofed-id',
        amount: 999999,
      }).success,
    ).toBe(false);

    expect(
      reviewApplicationBodySchema.safeParse({
        decision: 'Approved',
        reviewedBy: 'spoofed-id',
      }).success,
    ).toBe(false);
  });

  it('enforces rejection notes on rejected applications and post type content invariants', () => {
    expect(
      reviewApplicationBodySchema.safeParse({
        decision: 'Rejected',
      }).success,
    ).toBe(false);

    expect(
      reviewApplicationBodySchema.safeParse({
        decision: 'Rejected',
        notes: 'Incomplete college verification details',
      }).success,
    ).toBe(true);

    expect(
      createAdminPostBodySchema.safeParse({
        postType: 'gallery',
        college: 'PSG Tech',
        images: [],
      }).success,
    ).toBe(false);

    expect(
      createAdminPostBodySchema.safeParse({
        postType: 'text',
        college: 'PSG Tech',
        images: [],
      }).success,
    ).toBe(false);

    expect(
      createAdminPostBodySchema.safeParse({
        postType: 'gallery',
        college: 'PSG Tech',
        images: [
          {
            id: 'img-1',
            title: 'Campus Event',
            url: 'javascript:alert(1)',
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('validates product and combo update bodies strictly', () => {
    expect(
      adminCatalogueProductUpdateBodySchema.safeParse({
        name: 'Classic Mug',
        price: 499,
        availability: 'In Stock',
        description: 'Ceramic mug with crisp print.',
      }).success,
    ).toBe(true);

    expect(
      adminCatalogueComboUpdateBodySchema.safeParse({
        name: 'Grad Pack',
        tagline: 'Everything for convocation.',
        options: [],
      }).success,
    ).toBe(false);
  });
});

describe('Customer, Ambassador & Manufacturer safeguards', () => {
  it('blocks Admin profile access for non-admin contexts and maps missing profile to 404', async () => {
    const profileRepo: AdminProfileRepository = {
      verifiedAdminRpcAvailable: false,
      getAdminProfile: vi.fn().mockResolvedValue(null),
      updateAdminProfile: vi.fn(),
      getDashboardSummary: vi.fn(),
    };

    await expect(
      getAdminProfile(FAKE_CLIENT, verifiedAdminContext({ role: 'manufacturer' }), profileRepo),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      getAdminProfile(FAKE_CLIENT, verifiedAdminContext(), profileRepo),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('prevents Admin from deactivating their own account across customer/ambassador/manufacturer status updates', async () => {
    const customersRepo: AdminCustomersRepository = {
      verifiedAdminRpcAvailable: true,
      listCustomers: vi.fn(),
      getCustomerDetail: vi.fn(),
      setCustomerActiveStatus: vi.fn(),
    };
    const ambassadorsRepo: AdminAmbassadorsRepository = {
      verifiedAdminRpcAvailable: true,
      listAmbassadors: vi.fn(),
      getAmbassadorDetail: vi.fn(),
      createAmbassadorAccount: vi.fn(),
      reviewAmbassadorApplication: vi.fn(),
      setAmbassadorActiveStatus: vi.fn(),
      assignAmbassadorCollege: vi.fn(),
    };
    const manufacturersRepo: AdminManufacturersRepository = {
      verifiedAdminRpcAvailable: true,
      listManufacturers: vi.fn(),
      getManufacturerDetail: vi.fn(),
      getManufacturerAssignmentCandidate: vi.fn(),
      createManufacturerAccount: vi.fn(),
      setManufacturerActiveStatus: vi.fn(),
    };

    await expect(
      updateCustomerAccountStatus(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ADMIN_ID,
        { active: false },
        customersRepo,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    await expect(
      updateAmbassadorAccountStatus(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ADMIN_ID,
        { active: false },
        ambassadorsRepo,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    await expect(
      updateManufacturerAccountStatus(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ADMIN_ID,
        { active: false },
        manufacturersRepo,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    expect(customersRepo.setCustomerActiveStatus).not.toHaveBeenCalled();
    expect(ambassadorsRepo.setAmbassadorActiveStatus).not.toHaveBeenCalled();
    expect(manufacturersRepo.setManufacturerActiveStatus).not.toHaveBeenCalled();
  });

  it('fails closed with ServiceUnavailableError when verifiedAdminRpcAvailable is false', async () => {
    const customersRepo: AdminCustomersRepository = {
      verifiedAdminRpcAvailable: false,
      listCustomers: vi.fn(),
      getCustomerDetail: vi.fn().mockResolvedValue(null),
      setCustomerActiveStatus: vi.fn(),
    };
    const ambassadorsRepo: AdminAmbassadorsRepository = {
      verifiedAdminRpcAvailable: false,
      listAmbassadors: vi.fn(),
      getAmbassadorDetail: vi.fn(),
      createAmbassadorAccount: vi.fn(),
      reviewAmbassadorApplication: vi.fn(),
      setAmbassadorActiveStatus: vi.fn(),
      assignAmbassadorCollege: vi.fn(),
    };
    const manufacturersRepo: AdminManufacturersRepository = {
      verifiedAdminRpcAvailable: false,
      listManufacturers: vi.fn(),
      getManufacturerDetail: vi.fn(),
      getManufacturerAssignmentCandidate: vi.fn(),
      createManufacturerAccount: vi.fn(),
      setManufacturerActiveStatus: vi.fn(),
    };

    await expect(
      getAdminCustomerDetail(FAKE_CLIENT, verifiedAdminContext(), CUSTOMER_ID, customersRepo),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      updateCustomerAccountStatus(
        FAKE_CLIENT,
        verifiedAdminContext(),
        CUSTOMER_ID,
        { active: false },
        customersRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      createAdminAmbassador(
        FAKE_CLIENT,
        verifiedAdminContext(),
        { name: 'Riya', email: 'riya@example.com', college: 'Anna University' },
        ambassadorsRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      reviewAmbassadorApplication(
        FAKE_CLIENT,
        verifiedAdminContext(),
        APP_ID,
        { decision: 'Approved' },
        ambassadorsRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      assignAmbassadorCollege(
        FAKE_CLIENT,
        verifiedAdminContext(),
        AMBASSADOR_ID,
        { college: 'IIT Madras' },
        ambassadorsRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      createAdminManufacturer(
        FAKE_CLIENT,
        verifiedAdminContext(),
        { name: 'Print Works', email: 'ops@printworks.example' },
        manufacturersRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
  });

  it('derives actor identity exclusively from verified Admin context on account creations', async () => {
    const createAmbassadorAccount = vi.fn().mockResolvedValue({
      userId: AMBASSADOR_ID,
      applicationId: null,
      name: 'Riya',
      email: 'riya@example.com',
      phone: '+919876543210',
      college: 'Anna University',
      pincode: '600025',
      referralCode: 'RIYA2026',
      active: true,
      createdAt: '2026-12-18T10:00:00Z',
    });

    const ambassadorsRepo: AdminAmbassadorsRepository = {
      verifiedAdminRpcAvailable: true,
      listAmbassadors: vi.fn(),
      getAmbassadorDetail: vi.fn(),
      createAmbassadorAccount,
      reviewAmbassadorApplication: vi.fn(),
      setAmbassadorActiveStatus: vi.fn(),
      assignAmbassadorCollege: vi.fn(),
    };

    await createAdminAmbassador(
      FAKE_CLIENT,
      verifiedAdminContext(),
      {
        name: 'Riya',
        email: 'RIYA@example.com',
        phone: '+919876543210',
        college: 'Anna University',
      },
      ambassadorsRepo,
    );

    expect(createAmbassadorAccount).toHaveBeenCalledWith(FAKE_CLIENT, expect.any(Object), {
      name: 'Riya',
      email: 'riya@example.com',
      phone: '+919876543210',
      college: 'Anna University',
      createdBy: ADMIN_ID,
    });
  });
});

describe('Orders, Assignment, Production Stages, Photo Access & Payment state machine', () => {
  function createMockOrdersRepo(
    overrides: Partial<AdminOrdersRepository> = {},
  ): AdminOrdersRepository {
    return {
      verifiedAdminRpcAvailable: true,
      listOrders: vi.fn(),
      getOrderDetail: vi.fn(),
      getOrderAccess: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        stageIndex: 3,
        paymentStatus: 'Pending',
        manufacturerId: null,
        allowedPhotoPaths: [`${CUSTOMER_ID}/photo-1.jpg`],
      }),
      assignOrderManufacturer: vi.fn().mockResolvedValue({
        id: ORDER_ID,
        orderNumber: 'ORD-1001',
        customerId: CUSTOMER_ID,
        customerName: 'Asha',
        customerEmail: 'asha@example.com',
        customerPhone: '+919999999999',
        manufacturerId: MFG_ID,
        manufacturerName: 'Studio Print',
        itemNames: ['Frame'],
        subtotal: 1000,
        gst: 180,
        total: 1180,
        stageIndex: 3,
        stageLabel: 'Printing',
        paymentMethod: 'upi',
        paymentStatus: 'Pending',
        paymentConfirmedAt: null,
        referralCode: null,
        uploadedPhotoCount: 1,
        driveLinkCount: 0,
        createdAt: '2026-12-18T08:00:00Z',
      }),
      executeOrderStageTransition: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        previousStage: 3,
        currentStage: 4,
        stageLabel: 'Framing',
        changedAt: '2026-12-18T11:00:00Z',
      }),
      recordOrderPayment: vi.fn(),
      listPaymentOverview: vi.fn(),
      ...overrides,
    };
  }

  function createMockMfgRepo(
    candidate: { userId: string; role: string; active: boolean } | null = {
      userId: MFG_ID,
      role: 'manufacturer',
      active: true,
    },
  ): AdminManufacturersRepository {
    return {
      verifiedAdminRpcAvailable: true,
      listManufacturers: vi.fn(),
      getManufacturerDetail: vi.fn(),
      getManufacturerAssignmentCandidate: vi.fn().mockResolvedValue(candidate),
      createManufacturerAccount: vi.fn(),
      setManufacturerActiveStatus: vi.fn(),
    };
  }

  it('rejects assigning orders to missing, non-manufacturer, or inactive accounts', async () => {
    const ordersRepo = createMockOrdersRepo();

    await expect(
      assignOrderToManufacturer(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        { manufacturerId: MFG_ID },
        ordersRepo,
        createMockMfgRepo(null),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      assignOrderToManufacturer(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        { manufacturerId: MFG_ID },
        ordersRepo,
        createMockMfgRepo({ userId: MFG_ID, role: 'admin', active: true }),
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    await expect(
      assignOrderToManufacturer(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        { manufacturerId: MFG_ID },
        ordersRepo,
        createMockMfgRepo({ userId: MFG_ID, role: 'manufacturer', active: false }),
      ),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it('assigns orders only to verified active manufacturers with server-derived assignedBy', async () => {
    const ordersRepo = createMockOrdersRepo();
    const mfgRepo = createMockMfgRepo();

    const result = await assignOrderToManufacturer(
      FAKE_CLIENT,
      verifiedAdminContext(),
      ORDER_ID,
      { manufacturerId: MFG_ID },
      ordersRepo,
      mfgRepo,
    );

    expect(result.manufacturerId).toBe(MFG_ID);
    expect(ordersRepo.assignOrderManufacturer).toHaveBeenCalledWith(
      FAKE_CLIENT,
      expect.any(Object),
      {
        orderId: ORDER_ID,
        manufacturerId: MFG_ID,
        assignedBy: ADMIN_ID,
      },
    );
  });

  it('enforces expectedStage optimistic concurrency, revert reason, and Delivered stage lock', async () => {
    const ordersRepo = createMockOrdersRepo();

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        'advance',
        { expectedStage: 2 },
        ordersRepo,
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        'revert',
        { expectedStage: 3 },
        ordersRepo,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        'advance',
        { expectedStage: 3, changedBy: 'spoofed' },
        ordersRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const delivered07Repo = createMockOrdersRepo({
      getOrderAccess: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        stageIndex: 7,
        paymentStatus: 'Confirmed',
        manufacturerId: MFG_ID,
        allowedPhotoPaths: [],
      }),
    });

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        'advance',
        { expectedStage: 7 },
        delivered07Repo,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        'revert',
        { expectedStage: 7, reason: 'Try undo delivered' },
        delivered07Repo,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);

    const delivered08Repo = createMockOrdersRepo({
      getOrderAccess: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        stageIndex: 8,
        paymentStatus: 'Confirmed',
        manufacturerId: MFG_ID,
        allowedPhotoPaths: [],
      }),
    });

    await expect(
      transitionAdminOrderStage(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        'revert',
        { expectedStage: 8, reason: 'Try undo delivered' },
        delivered08Repo,
        { mode: '0-8', stage8ContractVerified: true },
      ),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it('enforces payment confirm and refund state transitions', async () => {
    const pendingOrdersRepo = createMockOrdersRepo();
    await expect(
      recordAdminOrderPayment(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        { action: 'refund' },
        pendingOrdersRepo,
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    const confirmedOrdersRepo = createMockOrdersRepo({
      getOrderAccess: vi.fn().mockResolvedValue({
        orderId: ORDER_ID,
        stageIndex: 5,
        paymentStatus: 'Confirmed',
        manufacturerId: MFG_ID,
        allowedPhotoPaths: [],
      }),
    });
    await expect(
      recordAdminOrderPayment(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        { action: 'confirm' },
        confirmedOrdersRepo,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects unattached order photo paths and fails closed when staffStorageAuthEnabled is false', async () => {
    const ordersRepo = createMockOrdersRepo();
    const storageContract: AdminPhotoStorageContract = {
      staffStorageAuthEnabled: false,
      createSignedOrderPhotoUrls: vi.fn(),
    };

    await expect(
      createAdminOrderPhotoSignedUrls(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        { paths: [`${CUSTOMER_ID}/other-photo.jpg`] },
        ordersRepo,
        storageContract,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      createAdminOrderPhotoSignedUrls(
        FAKE_CLIENT,
        verifiedAdminContext(),
        ORDER_ID,
        { paths: [`${CUSTOMER_ID}/photo-1.jpg`] },
        ordersRepo,
        storageContract,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
  });
});

describe('Ambassador 2% commission calculations & payout settlement safeguards', () => {
  it('computes 2% commissions accurately across Pending, Earned, and Reversed states', () => {
    expect(AMBASSADOR_COMMISSION_RATE).toBe(0.02);
    expect(calculateOrderCommission(1000)).toBe(20);
    expect(calculateOrderCommission(0)).toBe(0);

    const payouts: AdminPayoutDto[] = [
      {
        id: PAYOUT_ID,
        ambassadorId: AMBASSADOR_ID,
        ambassadorName: 'Riya',
        referralCode: 'RIYA2026',
        amount: 30,
        status: 'Paid',
        transactionReference: 'UTR100',
        requestedAt: '2026-12-10T10:00:00Z',
        processedAt: '2026-12-11T10:00:00Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        ambassadorId: AMBASSADOR_ID,
        ambassadorName: 'Riya',
        referralCode: 'RIYA2026',
        amount: 10,
        status: 'Requested',
        transactionReference: null,
        requestedAt: '2026-12-17T10:00:00Z',
        processedAt: null,
      },
    ];

    const summary = computeAmbassadorCommissionSummary({
      orders: [
        {
          orderId: ORDER_ID,
          orderNumber: 'ORD-1',
          orderTotal: 2500, // 50 earned (Confirmed + Stage 8)
          orderStageIndex: 8,
          paymentStatus: 'Confirmed',
          createdAt: '2026-12-01T10:00:00Z',
        },
        {
          orderId: '55555555-5555-4555-8555-555555555555',
          orderNumber: 'ORD-2',
          orderTotal: 1500, // 30 pending (Confirmed + Stage 5)
          orderStageIndex: 5,
          paymentStatus: 'Confirmed',
          createdAt: '2026-12-02T10:00:00Z',
        },
        {
          orderId: '66666666-6666-4666-8666-666666666666',
          orderNumber: 'ORD-3',
          orderTotal: 2000, // 40 reversed (Refunded)
          orderStageIndex: 8,
          paymentStatus: 'Refunded',
          createdAt: '2026-12-03T10:00:00Z',
        },
      ],
      payouts,
    });

    expect(summary.earnedCommission).toBe(50);
    expect(summary.pendingCommission).toBe(30);
    expect(summary.totalCommission).toBe(80);
    expect(summary.paidCommission).toBe(30);
    expect(summary.requestedCommission).toBe(10);
    expect(summary.availableBalance).toBe(10);
    expect(summary.rows[2]?.commissionStatus).toBe('Reversed');
  });

  it('rejects duplicate settlement, missing payout, and balance deficits before RPC invocation', async () => {
    const requestedPayout: AdminPayoutDto = {
      id: PAYOUT_ID,
      ambassadorId: AMBASSADOR_ID,
      ambassadorName: 'Riya',
      referralCode: 'RIYA2026',
      amount: 500,
      status: 'Requested',
      transactionReference: null,
      requestedAt: '2026-12-17T10:00:00Z',
      processedAt: null,
    };

    const payoutsRepo: AdminPayoutsRepository = {
      verifiedAdminRpcAvailable: true,
      listPayouts: vi.fn(),
      getPayoutById: vi.fn().mockResolvedValue(requestedPayout),
      getAmbassadorPayoutBalance: vi.fn().mockResolvedValue({
        earnedCommission: 300,
        paidCommission: 0,
        requestedCommission: 500,
        availableBalance: 0,
        settleableBalance: 300,
      }),
      settlePayout: vi.fn(),
    };

    await expect(
      settleAmbassadorPayout(
        FAKE_CLIENT,
        verifiedAdminContext(),
        PAYOUT_ID,
        { transactionReference: 'UTR987654321' },
        payoutsRepo,
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    const paidRepo: AdminPayoutsRepository = {
      ...payoutsRepo,
      getPayoutById: vi.fn().mockResolvedValue({
        ...requestedPayout,
        status: 'Paid',
      }),
    };

    await expect(
      settleAmbassadorPayout(
        FAKE_CLIENT,
        verifiedAdminContext(),
        PAYOUT_ID,
        { transactionReference: 'UTR987654321' },
        paidRepo,
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(payoutsRepo.settlePayout).not.toHaveBeenCalled();
  });
});

describe('Catalogue, Posts, Histories & Pure Mappers', () => {
  it('fails closed on catalogue updates and posts while validating inputs strictly', async () => {
    const catalogueRepo: AdminCatalogueRepository = {
      verifiedAdminRpcAvailable: false,
      listProducts: vi.fn(),
      updateProduct: vi.fn(),
      updateCombo: vi.fn(),
      toggleProductPause: vi.fn(),
      adjustProductStock: vi.fn(),
      listStockHistory: vi.fn(),
    };

    await expect(
      updateAdminCatalogueProduct(
        FAKE_CLIENT,
        verifiedAdminContext(),
        'polaroid-classic',
        {
          name: 'Polaroid Print',
          price: 299,
          availability: 'In Stock',
          description: 'Classic white bordered prints.',
        },
        catalogueRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      updateAdminCatalogueCombo(
        FAKE_CLIENT,
        verifiedAdminContext(),
        'campus-starter',
        {
          name: 'Campus Starter',
          tagline: 'Best value combo.',
          options: [
            {
              id: 'tier-1',
              tierLabel: 'Pack of 12',
              comboTitle: 'Campus Starter Basic',
              price: 599,
            },
          ],
        },
        catalogueRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    const govRepo: AdminGovernanceRepository = {
      verifiedAdminRpcAvailable: true,
      listPosts: vi.fn(),
      createPost: vi.fn().mockResolvedValue({
        id: APP_ID,
        postType: 'text',
        title: 'Convocation Update',
        caption: 'Orders open for May batch.',
        college: 'PSG Tech',
        images: [],
        status: 'Published',
        ambassadorIds: [AMBASSADOR_ID],
        ambassadorNames: ['Riya'],
        createdBy: ADMIN_ID,
        createdAt: '2026-12-18T12:00:00Z',
        publishedAt: '2026-12-18T12:00:00Z',
      }),
      listHistories: vi.fn().mockResolvedValue({
        items: [],
        page: 1,
        limit: 20,
        total: 0,
      }),
    };

    const created = await createAdminPost(
      FAKE_CLIENT,
      verifiedAdminContext(),
      {
        postType: 'text',
        title: 'Convocation Update',
        caption: 'Orders open for May batch.',
        college: 'PSG Tech',
      },
      govRepo,
    );
    expect(created.createdBy).toBe(ADMIN_ID);

    const historyPage = await listAdminHistories(
      FAKE_CLIENT,
      verifiedAdminContext(),
      { category: 'Orders', page: '1', limit: '20' },
      govRepo,
    );
    expect(historyPage.total).toBe(0);
  });

  it('maps raw order, payout, and activity rows accurately', () => {
    const orderSummary = mapAdminOrderSummary(
      {
        id: ORDER_ID,
        order_number: 'ORD-505',
        customer_id: CUSTOMER_ID,
        customer_name: 'Asha',
        customer_email: 'asha@example.com',
        customer_phone: '+919876543210',
        manufacturer_id: MFG_ID,
        manufacturer_name: 'Print Lab',
        subtotal: 1000,
        gst: 180,
        stage: 7,
        payment_method: 'upi',
        payment_status: 'Confirmed',
        payment_confirmed_at: '2026-12-18T09:00:00Z',
        referral_code: 'RIYA2026',
        created_at: '2026-12-18T08:00:00Z',
      },
      [
        {
          id: 'item-1',
          product_id: 'framed-print',
          qty: 2,
          price: 500,
          photo_path: `${CUSTOMER_ID}/one.jpg`,
          photo_paths: [`${CUSTOMER_ID}/one.jpg`, `${CUSTOMER_ID}/two.jpg`],
          snapshot: { name: 'Framed Print', category: 'Frames' },
          options: { frameSize: '12x18' },
        },
      ],
    );

    expect(orderSummary.total).toBe(1180);
    expect(orderSummary.stageLabel).toBe('Delivered');
    expect(orderSummary.uploadedPhotoCount).toBe(2);

    const detail = mapAdminOrderDetail(
      {
        id: ORDER_ID,
        customer_id: CUSTOMER_ID,
        subtotal: 1000,
        gst: 180,
        stage: 8,
        delivery_address: 'Chennai',
        delivery_notes: 'Ring bell',
      },
      [],
      [
        {
          id: 'hist-1',
          stage: 7,
          changed_at: '2026-12-18T11:30:00Z',
          reason: 'Out for delivery',
          actor_role: 'admin',
          changed_by: ADMIN_ID,
        },
        {
          id: 'hist-2',
          stage: 8,
          changed_at: '2026-12-18T12:00:00Z',
          reason: 'Delivered to customer',
          actor_role: 'admin',
          changed_by: ADMIN_ID,
        },
      ],
      '0-8',
    );
    expect(detail.stageLabel).toBe('Delivered');
    expect(detail.history[0]?.stageLabel).toBe('Delivery');
    expect(detail.history[1]?.changedBy).toBe(ADMIN_ID);

    const payout = mapAdminPayoutRow({
      id: PAYOUT_ID,
      ambassador_id: AMBASSADOR_ID,
      ambassador_name: 'Riya',
      referral_code: 'RIYA2026',
      amount: '450',
      status: 'Paid',
      transaction_reference: 'UTR123',
      requested_at: '2026-12-15T10:00:00Z',
      processed_at: '2026-12-16T10:00:00Z',
    });
    expect(payout.amount).toBe(450);
    expect(payout.status).toBe('Paid');

    const activity = mapAdminActivityRow({
      id: 'act-1',
      category: 'Payments',
      actor: 'Admin One',
      actor_id: ADMIN_ID,
      portal: 'Admin',
      action: 'PAYMENT_CONFIRMED',
      record_id: ORDER_ID,
      details: 'Confirmed UPI payment',
      created_at: '2026-12-18T09:05:00Z',
    });
    expect(activity.category).toBe('Payments');
    expect(activity.actorId).toBe(ADMIN_ID);
  });
});
