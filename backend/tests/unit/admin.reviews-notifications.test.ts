import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '../../src/constants/http';
import {
  mapAdminNotificationRow,
  mapAdminPendingReviewRow,
  type AdminNotificationsRepository,
  type AdminReviewsRepository,
} from '../../src/repositories';
import {
  createAdminNotification,
  listAdminNotifications,
  listAdminPendingReviews,
  moderateAdminReview,
} from '../../src/services/admin.service';
import type { VerifiedAccessContext } from '../../src/types/auth';
import { DEFAULT_STAFF_DATABASE_GATES } from '../../src/types/staff';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../src/utils/AppError';

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const REVIEW_ID = '11111111-1111-4111-8111-111111111111';
const REF_ID = '22222222-2222-4222-8222-222222222222';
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

function createMockReviewsRepo(
  overrides: Partial<AdminReviewsRepository> = {},
): AdminReviewsRepository {
  return {
    verifiedAdminRpcAvailable: true,
    listPendingReviews: vi.fn().mockResolvedValue({
      items: [
        {
          id: REVIEW_ID,
          productId: 'mp-albums-01',
          author: 'Asha',
          rating: 5,
          comment: 'Great print quality.',
          published: false,
          createdAt: '2026-12-18T10:00:00Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    }),
    getReviewById: vi.fn().mockResolvedValue({
      id: REVIEW_ID,
      productId: 'mp-albums-01',
      author: 'Asha',
      rating: 5,
      comment: 'Great print quality.',
      published: false,
      createdAt: '2026-12-18T10:00:00Z',
    }),
    moderateReview: vi.fn().mockResolvedValue({
      reviewId: REVIEW_ID,
      decision: 'publish',
      published: true,
      moderatedBy: ADMIN_ID,
      moderatedAt: '2026-12-18T10:05:00Z',
      reason: null,
    }),
    ...overrides,
  };
}

function createMockNotificationsRepo(
  overrides: Partial<AdminNotificationsRepository> = {},
): AdminNotificationsRepository {
  return {
    verifiedAdminRpcAvailable: true,
    listNotifications: vi.fn().mockResolvedValue({
      items: [
        {
          id: REF_ID,
          title: 'Batch Dispatched',
          message: 'May batch orders have been handed off.',
          category: 'Orders',
          referenceId: null,
          createdBy: ADMIN_ID,
          createdAt: '2026-12-18T10:10:00Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    }),
    createNotification: vi.fn().mockResolvedValue({
      id: REF_ID,
      title: 'Batch Dispatched',
      message: 'May batch orders have been handed off.',
      category: 'Orders',
      referenceId: REVIEW_ID,
      createdBy: ADMIN_ID,
      createdAt: '2026-12-18T10:10:00Z',
    }),
    ...overrides,
  };
}

describe('Phase 7.7 – Admin Review Moderation Services', () => {
  it('allows verified active Admin to list pending reviews and publish/reject with server-derived moderatedBy', async () => {
    const reviewsRepo = createMockReviewsRepo();

    const listResult = await listAdminPendingReviews(
      FAKE_CLIENT,
      verifiedAdminContext(),
      { page: '1', limit: '20', productId: 'mp-albums-01' },
      reviewsRepo,
    );
    expect(listResult.items).toHaveLength(1);
    expect(reviewsRepo.listPendingReviews).toHaveBeenCalledWith(
      FAKE_CLIENT,
      { userId: ADMIN_ID, role: 'admin', active: true },
      { page: 1, limit: 20, productId: 'mp-albums-01' },
    );

    const published = await moderateAdminReview(
      FAKE_CLIENT,
      verifiedAdminContext(),
      REVIEW_ID,
      { decision: 'publish' },
      reviewsRepo,
    );
    expect(published.published).toBe(true);
    expect(reviewsRepo.moderateReview).toHaveBeenCalledWith(
      FAKE_CLIENT,
      { userId: ADMIN_ID, role: 'admin', active: true },
      {
        reviewId: REVIEW_ID,
        decision: 'publish',
        reason: undefined,
        moderatedBy: ADMIN_ID,
      },
    );

    await moderateAdminReview(
      FAKE_CLIENT,
      verifiedAdminContext(),
      REVIEW_ID,
      { decision: 'reject', reason: 'Contains spam URL' },
      reviewsRepo,
    );
    expect(reviewsRepo.moderateReview).toHaveBeenLastCalledWith(
      FAKE_CLIENT,
      { userId: ADMIN_ID, role: 'admin', active: true },
      {
        reviewId: REVIEW_ID,
        decision: 'reject',
        reason: 'Contains spam URL',
        moderatedBy: ADMIN_ID,
      },
    );
  });

  it('rejects customer, ambassador, manufacturer, missing role, and inactive Admin before calling repository', async () => {
    const reviewsRepo = createMockReviewsRepo();

    for (const role of ['customer', 'ambassador', 'manufacturer'] as const) {
      try {
        await listAdminPendingReviews(
          FAKE_CLIENT,
          verifiedAdminContext({ role }),
          {},
          reviewsRepo,
        );
        expect.unreachable(`Expected ${role} rejection`);
      } catch (err) {
        expect(err).toBeInstanceOf(ForbiddenError);
        expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
      }

      await expect(
        moderateAdminReview(
          FAKE_CLIENT,
          verifiedAdminContext({ role }),
          REVIEW_ID,
          { decision: 'publish' },
          reviewsRepo,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);
    }

    await expect(
      listAdminPendingReviews(FAKE_CLIENT, null, {}, reviewsRepo),
    ).rejects.toBeInstanceOf(ForbiddenError);

    try {
      await moderateAdminReview(
        FAKE_CLIENT,
        verifiedAdminContext({ active: false }),
        REVIEW_ID,
        { decision: 'publish' },
        reviewsRepo,
      );
      expect.unreachable('Expected inactive rejection');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
    }

    expect(reviewsRepo.listPendingReviews).not.toHaveBeenCalled();
    expect(reviewsRepo.getReviewById).not.toHaveBeenCalled();
    expect(reviewsRepo.moderateReview).not.toHaveBeenCalled();
  });

  it('fails closed when readiness gate is false and rejects invalid or spoofed moderation inputs', async () => {
    expect(DEFAULT_STAFF_DATABASE_GATES.verifiedAdminRpcAvailable).toBe(false);

    const disabledRepo = createMockReviewsRepo({
      verifiedAdminRpcAvailable: DEFAULT_STAFF_DATABASE_GATES.verifiedAdminRpcAvailable,
    });

    await expect(
      listAdminPendingReviews(FAKE_CLIENT, verifiedAdminContext(), {}, disabledRepo),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      moderateAdminReview(
        FAKE_CLIENT,
        verifiedAdminContext(),
        REVIEW_ID,
        { decision: 'publish' },
        disabledRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    expect(disabledRepo.listPendingReviews).not.toHaveBeenCalled();
    expect(disabledRepo.getReviewById).not.toHaveBeenCalled();
    expect(disabledRepo.moderateReview).not.toHaveBeenCalled();

    const enabledRepo = createMockReviewsRepo();

    // Missing reason on reject -> ValidationError
    await expect(
      moderateAdminReview(
        FAKE_CLIENT,
        verifiedAdminContext(),
        REVIEW_ID,
        { decision: 'reject' },
        enabledRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Client-supplied actor / moderatedBy -> ValidationError (.strict())
    await expect(
      moderateAdminReview(
        FAKE_CLIENT,
        verifiedAdminContext(),
        REVIEW_ID,
        { decision: 'publish', moderatedBy: 'spoofed-user' },
        enabledRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Invalid UUID -> ValidationError
    await expect(
      moderateAdminReview(
        FAKE_CLIENT,
        verifiedAdminContext(),
        'bad-uuid',
        { decision: 'publish' },
        enabledRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('maps missing/already-published reviews and repository failures safely', async () => {
    const missingRepo = createMockReviewsRepo({
      getReviewById: vi.fn().mockResolvedValue(null),
    });
    await expect(
      moderateAdminReview(
        FAKE_CLIENT,
        verifiedAdminContext(),
        REVIEW_ID,
        { decision: 'publish' },
        missingRepo,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);

    const publishedRepo = createMockReviewsRepo({
      getReviewById: vi.fn().mockResolvedValue({
        id: REVIEW_ID,
        productId: 'mp-albums-01',
        author: 'Asha',
        rating: 5,
        comment: 'Great',
        published: true,
        createdAt: '2026-12-18T10:00:00Z',
      }),
    });
    await expect(
      moderateAdminReview(
        FAKE_CLIENT,
        verifiedAdminContext(),
        REVIEW_ID,
        { decision: 'publish' },
        publishedRepo,
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    const failingRepo = createMockReviewsRepo({
      listPendingReviews: vi
        .fn()
        .mockRejectedValue(new ServiceUnavailableError('Database offline')),
    });
    await expect(
      listAdminPendingReviews(FAKE_CLIENT, verifiedAdminContext(), {}, failingRepo),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    const mapped = mapAdminPendingReviewRow({
      id: REVIEW_ID,
      user_id: 'secret-customer-id',
      product_id: 'mp-albums-01',
      author: 'Asha',
      rating: 5,
      comment: 'Clean finish',
      published: false,
      created_at: '2026-12-18T10:00:00Z',
    });
    expect(JSON.stringify(mapped)).not.toContain('secret-customer-id');
    expect(mapped.published).toBe(false);
  });
});

describe('Phase 7.7 – Admin Notification Preparation Services', () => {
  it('allows verified active Admin to list and create notifications with server-derived createdBy', async () => {
    const notificationsRepo = createMockNotificationsRepo();

    const listed = await listAdminNotifications(
      FAKE_CLIENT,
      verifiedAdminContext(),
      { page: '1', limit: '20', category: 'Orders' },
      notificationsRepo,
    );
    expect(listed.items).toHaveLength(1);

    const created = await createAdminNotification(
      FAKE_CLIENT,
      verifiedAdminContext(),
      {
        title: 'Batch Dispatched',
        message: 'May batch orders have been handed off.',
        category: 'Orders',
        referenceId: REVIEW_ID,
      },
      notificationsRepo,
    );
    expect(created.createdBy).toBe(ADMIN_ID);
    expect(notificationsRepo.createNotification).toHaveBeenCalledWith(
      FAKE_CLIENT,
      { userId: ADMIN_ID, role: 'admin', active: true },
      {
        title: 'Batch Dispatched',
        message: 'May batch orders have been handed off.',
        category: 'Orders',
        referenceId: REVIEW_ID,
        createdBy: ADMIN_ID,
      },
    );
  });

  it('rejects non-admin roles, unverified contexts, inactive Admins, and disabled readiness gate', async () => {
    const notificationsRepo = createMockNotificationsRepo();

    for (const role of ['customer', 'ambassador', 'manufacturer'] as const) {
      await expect(
        createAdminNotification(
          FAKE_CLIENT,
          verifiedAdminContext({ role }),
          { title: 'Notice', message: 'Valid notification body' },
          notificationsRepo,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);
    }

    await expect(
      listAdminNotifications(FAKE_CLIENT, null, {}, notificationsRepo),
    ).rejects.toBeInstanceOf(ForbiddenError);

    try {
      await createAdminNotification(
        FAKE_CLIENT,
        verifiedAdminContext({ active: false }),
        { title: 'Notice', message: 'Valid notification body' },
        notificationsRepo,
      );
      expect.unreachable('Expected inactive rejection');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
    }

    const disabledRepo = createMockNotificationsRepo({
      verifiedAdminRpcAvailable: DEFAULT_STAFF_DATABASE_GATES.verifiedAdminRpcAvailable,
    });
    await expect(
      listAdminNotifications(FAKE_CLIENT, verifiedAdminContext(), {}, disabledRepo),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
    await expect(
      createAdminNotification(
        FAKE_CLIENT,
        verifiedAdminContext(),
        { title: 'Notice', message: 'Valid notification body' },
        disabledRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(disabledRepo.listNotifications).not.toHaveBeenCalled();
    expect(disabledRepo.createNotification).not.toHaveBeenCalled();
  });

  it('rejects invalid notification payloads, spoofed actor/recipient fields, and propagates repository errors', async () => {
    const notificationsRepo = createMockNotificationsRepo();

    // Too short title / message
    await expect(
      createAdminNotification(
        FAKE_CLIENT,
        verifiedAdminContext(),
        { title: 'A', message: 'Valid notification body' },
        notificationsRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      createAdminNotification(
        FAKE_CLIENT,
        verifiedAdminContext(),
        { title: 'Valid Title', message: 'Hi' },
        notificationsRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Spoofed createdBy or invented recipient fields rejected by .strict()
    await expect(
      createAdminNotification(
        FAKE_CLIENT,
        verifiedAdminContext(),
        {
          title: 'Valid Title',
          message: 'Valid notification body',
          createdBy: 'spoofed-admin',
        },
        notificationsRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      createAdminNotification(
        FAKE_CLIENT,
        verifiedAdminContext(),
        {
          title: 'Valid Title',
          message: 'Valid notification body',
          recipients: ['cust-1'],
        },
        notificationsRepo,
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const failingRepo = createMockNotificationsRepo({
      createNotification: vi
        .fn()
        .mockRejectedValue(new ServiceUnavailableError('Notification store unavailable')),
    });
    await expect(
      createAdminNotification(
        FAKE_CLIENT,
        verifiedAdminContext(),
        { title: 'Valid Title', message: 'Valid notification body' },
        failingRepo,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    const mapped = mapAdminNotificationRow({
      id: REF_ID,
      title: 'System Notice',
      message: 'Scheduled maintenance tonight.',
      category: 'Admin',
      reference_id: null,
      created_by: ADMIN_ID,
      created_at: '2026-12-18T12:00:00Z',
    });
    expect(mapped.createdBy).toBe(ADMIN_ID);
    expect(mapped.category).toBe('Admin');
  });
});
