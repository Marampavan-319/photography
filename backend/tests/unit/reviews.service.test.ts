import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  createCustomerReview,
  getPublishedReviews,
} from '../../src/services/reviews.service';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';

describe('Reviews service', () => {
  describe('getPublishedReviews', () => {
    it('queries public columns only, supports productId filtering and pagination, and calculates averageRating and reviewCount', async () => {
      const rows = [
        {
          id: 'rev-1',
          product_id: 'mp-wa-01',
          author: 'Meera',
          rating: 5,
          comment: 'Heirloom album binding looks timeless.',
          created_at: '2026-12-10T10:00:00.000Z',
        },
        {
          id: 'rev-2',
          product_id: 'mp-wa-01',
          author: 'Karthik',
          rating: 4,
          comment: 'Crisp cotton print finish.',
          created_at: '2026-12-09T10:00:00.000Z',
        },
      ];

      const range = vi.fn().mockResolvedValue({ data: rows, error: null, count: 2 });
      const order = vi.fn().mockReturnValue({ range });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      const result = await getPublishedReviews(client, {
        productId: 'mp-wa-01',
        page: 1,
        limit: 10,
      });

      expect(from).toHaveBeenCalledWith('photo_reviews');
      expect(select).toHaveBeenCalledWith(
        'id, product_id, author, rating, comment, created_at',
        { count: 'exact' },
      );
      expect(eq).toHaveBeenCalledWith('product_id', 'mp-wa-01');
      expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(range).toHaveBeenCalledWith(0, 9);
      expect(result).toEqual({
        items: [
          {
            id: 'rev-1',
            productId: 'mp-wa-01',
            author: 'Meera',
            rating: 5,
            comment: 'Heirloom album binding looks timeless.',
            createdAt: '2026-12-10T10:00:00.000Z',
          },
          {
            id: 'rev-2',
            productId: 'mp-wa-01',
            author: 'Karthik',
            rating: 4,
            comment: 'Crisp cotton print finish.',
            createdAt: '2026-12-09T10:00:00.000Z',
          },
        ],
        total: 2,
        page: 1,
        limit: 10,
        totalPages: 1,
        averageRating: 4.5,
        reviewCount: 2,
      });
    });

    it('excludes any unpublished rows defensively and computes multi-page averages accurately', async () => {
      const pageRows = [
        {
          id: 'rev-3',
          product_id: 'mp-pf-01',
          author: 'Aarav',
          rating: 5,
          comment: 'Great brass finish.',
          created_at: '2026-12-11T10:00:00.000Z',
          published: true,
        },
        {
          id: 'rev-draft',
          product_id: 'mp-pf-01',
          author: 'Hidden',
          rating: 1,
          comment: 'Should never appear publicly.',
          created_at: '2026-12-10T10:00:00.000Z',
          published: false,
        },
      ];

      const range = vi.fn().mockResolvedValue({ data: pageRows, error: null, count: 2 });
      const order = vi.fn().mockReturnValue({ range });
      const select = vi.fn().mockReturnValue({ order });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      const filteredResult = await getPublishedReviews(client, { page: 1, limit: 10 });
      expect(filteredResult.items).toHaveLength(1);
      expect(filteredResult.items[0]?.id).toBe('rev-3');
      expect(filteredResult.averageRating).toBe(5);
      expect(filteredResult.reviewCount).toBe(1);

      // Multi-page aggregate fetch
      const multiRange = vi.fn().mockResolvedValue({
        data: [
          {
            id: 'rev-p2',
            product_id: 'mp-pf-01',
            author: 'Nisha',
            rating: 3,
            comment: 'Nice walnut grain.',
            created_at: '2026-12-08T10:00:00.000Z',
          },
        ],
        error: null,
        count: 3,
      });
      const multiOrder = vi.fn().mockReturnValue({ range: multiRange });
      const ratingsLimit = vi.fn().mockResolvedValue({
        data: [{ rating: 5 }, { rating: 4 }, { rating: 3 }],
        error: null,
      });
      const multiSelect = vi
        .fn()
        .mockReturnValueOnce({ order: multiOrder })
        .mockReturnValueOnce({ limit: ratingsLimit });
      const multiClient = { from: vi.fn().mockReturnValue({ select: multiSelect }) } as unknown as SupabaseClient;

      const multiResult = await getPublishedReviews(multiClient, { page: 2, limit: 1 });
      expect(multiResult.total).toBe(3);
      expect(multiResult.totalPages).toBe(3);
      expect(multiResult.averageRating).toBe(4);
      expect(multiResult.reviewCount).toBe(3);
    });

    it('throws ServiceUnavailableError when unconfigured or when Supabase query fails', async () => {
      await expect(
        getPublishedReviews(null, { page: 1, limit: 10 }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);

      const rejectingClient = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              range: vi.fn().mockRejectedValue(new Error('ECONNRESET')),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      await expect(
        getPublishedReviews(rejectingClient, { page: 1, limit: 10 }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });
  });

  describe('createCustomerReview', () => {
    it('submits review exclusively through photo_submit_review RPC', async () => {
      const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
      const from = vi.fn();
      const client = { rpc, from } as unknown as SupabaseClient;

      const res = await createCustomerReview(client, {
        productId: 'mp-wa-01',
        rating: 5,
        comment: 'Exceptional quality print and binding.',
      });

      expect(rpc).toHaveBeenCalledWith('photo_submit_review', {
        p_product: 'mp-wa-01',
        p_rating: 5,
        p_comment: 'Exceptional quality print and binding.',
      });
      expect(from).not.toHaveBeenCalled();
      expect(res).toEqual({
        submitted: true,
        published: false,
        productId: 'mp-wa-01',
        rating: 5,
      });
    });

    it('maps ineligible delivered-order, duplicate, constraint, and permission errors safely', async () => {
      const ineligibleRpc = vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'P0001', message: 'A delivered order is required' },
      });
      await expect(
        createCustomerReview({ rpc: ineligibleRpc } as unknown as SupabaseClient, {
          productId: 'mp-wa-01',
          rating: 5,
          comment: 'Trying before delivery.',
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      const duplicateRpc = vi.fn().mockResolvedValue({
        data: null,
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint photo_reviews_user_id_product_id_key',
        },
      });
      let dupErr: unknown;
      try {
        await createCustomerReview({ rpc: duplicateRpc } as unknown as SupabaseClient, {
          productId: 'mp-wa-01',
          rating: 4,
          comment: 'Duplicate review attempt.',
        });
      } catch (err) {
        dupErr = err;
      }
      expect(dupErr).toBeInstanceOf(ConflictError);
      expect((dupErr as Error).message).not.toContain('photo_reviews');

      const constraintRpc = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '23514', message: 'violates check constraint' },
      });
      await expect(
        createCustomerReview({ rpc: constraintRpc } as unknown as SupabaseClient, {
          productId: 'mp-wa-01',
          rating: 5,
          comment: 'Constraint failure.',
        }),
      ).rejects.toBeInstanceOf(BadRequestError);

      const permissionRpc = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '42501', message: 'permission denied for function photo_submit_review' },
      });
      let permErr: unknown;
      try {
        await createCustomerReview({ rpc: permissionRpc } as unknown as SupabaseClient, {
          productId: 'mp-wa-01',
          rating: 5,
          comment: 'Blocked by grant.',
        });
      } catch (err) {
        permErr = err;
      }
      expect(permErr).toBeInstanceOf(ForbiddenError);
      expect((permErr as Error).message).not.toContain('photo_submit_review');
    });
  });
});
