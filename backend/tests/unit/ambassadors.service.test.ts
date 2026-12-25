import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchAmbassadorProfile,
  fetchAmbassadorReferrals,
  modifyAmbassadorProfile,
} from '../../src/services/ambassadors.service';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';

const AMBASSADOR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_AMBASSADOR_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const APPLICATION_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function buildAmbassadorClientMock(options: {
  profileSelect?: { data: unknown; error?: unknown };
  profileUpdate?: { data: unknown; error?: unknown };
  ambassadorSelect?: { data: unknown; error?: unknown };
  applicationSelect?: { data: unknown; error?: unknown };
  referralSelect?: { data: unknown[] | null; count?: number | null; error?: unknown };
}) {
  const spies = {
    profileSelectEq: vi.fn(),
    profileUpdatePayload: vi.fn(),
    profileUpdateEq: vi.fn(),
    ambassadorSelectEq: vi.fn(),
    applicationEqCalls: [] as Array<[string, string]>,
    referralSelect: vi.fn(),
    referralEq: vi.fn(),
    referralGte: vi.fn(),
    referralLte: vi.fn(),
    referralOrder: vi.fn(),
    referralRange: vi.fn(),
  };

  const from = vi.fn((table: string) => {
    if (table === 'photo_profiles') {
      const api: Record<string, unknown> = {};
      if (options.profileSelect) {
        const maybeSingle = vi.fn().mockResolvedValue({
          data: options.profileSelect.data,
          error: options.profileSelect.error ?? null,
        });
        const limit = vi.fn().mockReturnValue({ maybeSingle });
        const eq = vi.fn((col: string, val: string) => {
          spies.profileSelectEq(col, val);
          return { limit };
        });
        api.select = vi.fn().mockReturnValue({ eq });
      }
      if (options.profileUpdate) {
        const maybeSingle = vi.fn().mockResolvedValue({
          data: options.profileUpdate.data,
          error: options.profileUpdate.error ?? null,
        });
        const select = vi.fn().mockReturnValue({ maybeSingle });
        const eq = vi.fn((col: string, val: string) => {
          spies.profileUpdateEq(col, val);
          return { select };
        });
        api.update = vi.fn((payload: unknown) => {
          spies.profileUpdatePayload(payload);
          return { eq };
        });
      }
      return api;
    }

    if (table === 'photo_ambassadors') {
      const maybeSingle = vi.fn().mockResolvedValue({
        data: options.ambassadorSelect?.data ?? null,
        error: options.ambassadorSelect?.error ?? null,
      });
      const limit = vi.fn().mockReturnValue({ maybeSingle });
      const eq = vi.fn((col: string, val: string) => {
        spies.ambassadorSelectEq(col, val);
        return { limit };
      });
      return {
        select: vi.fn().mockReturnValue({ eq }),
      };
    }

    if (table === 'photo_applications') {
      const maybeSingle = vi.fn().mockResolvedValue({
        data: options.applicationSelect?.data ?? null,
        error: options.applicationSelect?.error ?? null,
      });
      const limit = vi.fn().mockReturnValue({ maybeSingle });
      const eqSecond = vi.fn((col: string, val: string) => {
        spies.applicationEqCalls.push([col, val]);
        return { limit };
      });
      const eqFirst = vi.fn((col: string, val: string) => {
        spies.applicationEqCalls.push([col, val]);
        return { eq: eqSecond };
      });
      return {
        select: vi.fn().mockReturnValue({ eq: eqFirst }),
      };
    }

    if (table === 'photo_referral_orders') {
      const range = vi.fn((start: number, end: number) => {
        spies.referralRange(start, end);
        return Promise.resolve({
          data: options.referralSelect?.data ?? [],
          count: options.referralSelect?.count ?? 0,
          error: options.referralSelect?.error ?? null,
        });
      });
      const order = vi.fn((col: string, opts: { ascending: boolean }) => {
        spies.referralOrder(col, opts);
        return { range };
      });
      const queryBuilder = {
        gte: vi.fn((col: string, val: string) => {
          spies.referralGte(col, val);
          return queryBuilder;
        }),
        lte: vi.fn((col: string, val: string) => {
          spies.referralLte(col, val);
          return queryBuilder;
        }),
        order,
      };
      const eq = vi.fn((col: string, val: string) => {
        spies.referralEq(col, val);
        return queryBuilder;
      });
      return {
        select: vi.fn((cols: string, opts: { count: 'exact' }) => {
          spies.referralSelect(cols, opts);
          return { eq };
        }),
      };
    }

    return {};
  });

  return {
    client: { from } as unknown as SupabaseClient,
    from,
    spies,
  };
}

describe('Ambassadors service', () => {
  describe('fetchAmbassadorProfile', () => {
    it('merges photo_profiles, photo_ambassadors, and own photo_applications scoped to authenticated userId', async () => {
      const { client, from, spies } = buildAmbassadorClientMock({
        profileSelect: {
          data: {
            id: AMBASSADOR_ID,
            email: 'ananya@example.com',
            name: 'Ananya Rao',
            phone: '+91 98450 12345',
            city: 'Bengaluru',
            active: true,
            created_at: '2026-12-01T10:00:00.000Z',
          },
        },
        ambassadorSelect: {
          data: {
            user_id: AMBASSADOR_ID,
            application_id: APPLICATION_ID,
            referral_code: 'MP-0123456789ABCDEF0123456789ABCDEF',
            active: true,
            created_at: '2026-12-10T10:00:00.000Z',
          },
        },
        applicationSelect: {
          data: {
            id: APPLICATION_ID,
            customer_id: AMBASSADOR_ID,
            social: '@ananyarao',
            experience: 'Campus photography lead',
          },
        },
      });

      const result = await fetchAmbassadorProfile(client, AMBASSADOR_ID);

      expect(from).toHaveBeenCalledWith('photo_profiles');
      expect(from).toHaveBeenCalledWith('photo_ambassadors');
      expect(from).toHaveBeenCalledWith('photo_applications');
      expect(spies.profileSelectEq).toHaveBeenCalledWith('id', AMBASSADOR_ID);
      expect(spies.ambassadorSelectEq).toHaveBeenCalledWith('user_id', AMBASSADOR_ID);
      expect(spies.applicationEqCalls).toEqual([
        ['id', APPLICATION_ID],
        ['customer_id', AMBASSADOR_ID],
      ]);

      expect(result).toEqual({
        profile: {
          userId: AMBASSADOR_ID,
          email: 'ananya@example.com',
          name: 'Ananya Rao',
          phone: '+91 98450 12345',
          city: 'Bengaluru',
          profileActive: true,
          ambassadorActive: true,
          referralCode: 'MP-0123456789ABCDEF0123456789ABCDEF',
          applicationId: APPLICATION_ID,
          createdAt: '2026-12-10T10:00:00.000Z',
          social: '@ananyarao',
          experience: 'Campus photography lead',
          socialLinks: null,
          bio: null,
          college: null,
          pincode: null,
        },
      });
    });

    it('rejects cross-ambassador rows defensively by throwing NotFoundError', async () => {
      const { client } = buildAmbassadorClientMock({
        profileSelect: {
          data: {
            id: OTHER_AMBASSADOR_ID,
            email: 'other@example.com',
            name: 'Other User',
            phone: '+91 99999 00000',
            city: 'Mysuru',
            active: true,
            created_at: '2026-12-01T10:00:00.000Z',
          },
        },
        ambassadorSelect: {
          data: {
            user_id: OTHER_AMBASSADOR_ID,
            application_id: APPLICATION_ID,
            referral_code: 'MP-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
            active: true,
            created_at: '2026-12-10T10:00:00.000Z',
          },
        },
      });

      await expect(fetchAmbassadorProfile(client, AMBASSADOR_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('drops application fields if photo_applications row belongs to another customer', async () => {
      const { client } = buildAmbassadorClientMock({
        profileSelect: {
          data: {
            id: AMBASSADOR_ID,
            email: 'ananya@example.com',
            name: 'Ananya Rao',
            phone: '+91 98450 12345',
            city: 'Bengaluru',
            active: true,
            created_at: '2026-12-01T10:00:00.000Z',
          },
        },
        ambassadorSelect: {
          data: {
            user_id: AMBASSADOR_ID,
            application_id: APPLICATION_ID,
            referral_code: 'MP-0123456789ABCDEF0123456789ABCDEF',
            active: true,
            created_at: '2026-12-10T10:00:00.000Z',
          },
        },
        applicationSelect: {
          data: {
            id: APPLICATION_ID,
            customer_id: OTHER_AMBASSADOR_ID,
            social: '@leaked_handle',
            experience: 'Leaked experience',
          },
        },
      });

      const result = await fetchAmbassadorProfile(client, AMBASSADOR_ID);
      expect(result.profile.social).toBe('');
      expect(result.profile.experience).toBe('');
    });

    it('masks internal database error messages safely', async () => {
      const { client } = buildAmbassadorClientMock({
        profileSelect: {
          data: null,
          error: {
            code: '42501',
            message: 'permission denied for table photo_profiles in schema public',
          },
        },
        ambassadorSelect: { data: null },
      });

      let caught: unknown;
      try {
        await fetchAmbassadorProfile(client, AMBASSADOR_ID);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ForbiddenError);
      expect((caught as Error).message).not.toContain('photo_profiles');
      expect((caught as Error).message).not.toContain('schema public');
    });
  });

  describe('modifyAmbassadorProfile', () => {
    it('updates only provided profile fields scoped to userId and returns refreshed ambassador DTO', async () => {
      const { client, spies } = buildAmbassadorClientMock({
        profileUpdate: {
          data: {
            id: AMBASSADOR_ID,
            email: 'ananya@example.com',
            name: 'Ananya R.',
            phone: '+91 98450 99999',
            city: 'Mysuru',
            active: true,
            created_at: '2026-12-01T10:00:00.000Z',
          },
        },
        ambassadorSelect: {
          data: {
            user_id: AMBASSADOR_ID,
            application_id: APPLICATION_ID,
            referral_code: 'MP-0123456789ABCDEF0123456789ABCDEF',
            active: true,
            created_at: '2026-12-10T10:00:00.000Z',
          },
        },
        applicationSelect: {
          data: {
            id: APPLICATION_ID,
            customer_id: AMBASSADOR_ID,
            social: '@ananyarao',
            experience: 'Campus photography lead',
          },
        },
      });

      const result = await modifyAmbassadorProfile(client, AMBASSADOR_ID, {
        name: 'Ananya R.',
        phone: '+91 98450 99999',
        city: 'Mysuru',
      });

      expect(spies.profileUpdatePayload).toHaveBeenCalledWith({
        name: 'Ananya R.',
        phone: '+91 98450 99999',
        city: 'Mysuru',
      });
      expect(spies.profileUpdateEq).toHaveBeenCalledWith('id', AMBASSADOR_ID);
      expect(result.profile.name).toBe('Ananya R.');
      expect(result.profile.city).toBe('Mysuru');
      expect(result.profile.referralCode).toBe('MP-0123456789ABCDEF0123456789ABCDEF');
    });

    it('maps constraint violations cleanly and masks SQL errors on unexpected failures', async () => {
      const constraintMock = buildAmbassadorClientMock({
        profileUpdate: {
          data: null,
          error: { code: '23502', message: 'null value in column photo_profiles.name' },
        },
      });
      await expect(
        modifyAmbassadorProfile(constraintMock.client, AMBASSADOR_ID, { name: 'Valid Name' }),
      ).rejects.toBeInstanceOf(BadRequestError);

      const unknownErrorMock = buildAmbassadorClientMock({
        profileUpdate: {
          data: null,
          error: { code: 'XX000', message: 'internal postgres failure on photo_profiles' },
        },
      });
      let caught: unknown;
      try {
        await modifyAmbassadorProfile(unknownErrorMock.client, AMBASSADOR_ID, { name: 'Valid Name' });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(ServiceUnavailableError);
      expect((caught as Error).message).not.toContain('photo_profiles');
    });
  });

  describe('fetchAmbassadorReferrals', () => {
    it('queries only photo_referral_orders filtered by ambassador_id sorted newest-first with pagination', async () => {
      const { client, from, spies } = buildAmbassadorClientMock({
        referralSelect: {
          count: 5,
          data: [
            {
              order_id: '11111111-1111-4111-8111-111111111111',
              ambassador_id: AMBASSADOR_ID,
              created_at: '2026-12-15T10:00:00.000Z',
            },
            {
              order_id: '22222222-2222-4222-8222-222222222222',
              ambassador_id: AMBASSADOR_ID,
              created_at: '2026-12-14T10:00:00.000Z',
            },
          ],
        },
      });

      const result = await fetchAmbassadorReferrals(client, AMBASSADOR_ID, { page: 2, limit: 2 });

      expect(from).toHaveBeenCalledWith('photo_referral_orders');
      expect(spies.referralSelect).toHaveBeenCalledWith('order_id, ambassador_id, created_at', {
        count: 'exact',
      });
      expect(spies.referralEq).toHaveBeenCalledWith('ambassador_id', AMBASSADOR_ID);
      expect(spies.referralOrder).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(spies.referralRange).toHaveBeenCalledWith(2, 3);
      expect(result).toEqual({
        items: [
          {
            orderId: '11111111-1111-4111-8111-111111111111',
            createdAt: '2026-12-15T10:00:00.000Z',
          },
          {
            orderId: '22222222-2222-4222-8222-222222222222',
            createdAt: '2026-12-14T10:00:00.000Z',
          },
        ],
        total: 5,
        page: 2,
        limit: 2,
        totalPages: 3,
      });
    });

    it('returns empty items and zero totals when no referrals exist', async () => {
      const { client } = buildAmbassadorClientMock({
        referralSelect: { count: 0, data: [] },
      });

      const result = await fetchAmbassadorReferrals(client, AMBASSADOR_ID, { page: 1, limit: 20 });

      expect(result).toEqual({
        items: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
    });

    it('defensively drops rows belonging to another ambassador and strips any unexpected fields', async () => {
      const { client } = buildAmbassadorClientMock({
        referralSelect: {
          count: 2,
          data: [
            {
              order_id: '11111111-1111-4111-8111-111111111111',
              ambassador_id: AMBASSADOR_ID,
              created_at: '2026-12-15T10:00:00.000Z',
              customer_email: 'private@example.com',
              subtotal: 4999,
            },
            {
              order_id: '99999999-9999-4999-8999-999999999999',
              ambassador_id: OTHER_AMBASSADOR_ID,
              created_at: '2026-12-16T10:00:00.000Z',
            },
          ],
        },
      });

      const result = await fetchAmbassadorReferrals(client, AMBASSADOR_ID, { page: 1, limit: 20 });

      expect(result).toEqual({
        items: [
          {
            orderId: '11111111-1111-4111-8111-111111111111',
            createdAt: '2026-12-15T10:00:00.000Z',
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      expect(Object.keys(result.items[0] as object)).toEqual(['orderId', 'createdAt']);
    });

    it('maps database errors safely without leaking SQL details', async () => {
      const { client } = buildAmbassadorClientMock({
        referralSelect: {
          data: null,
          error: {
            code: '42501',
            message: 'permission denied for table photo_referral_orders',
          },
        },
      });

      let caught: unknown;
      try {
        await fetchAmbassadorReferrals(client, AMBASSADOR_ID, { page: 1, limit: 20 });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ForbiddenError);
      expect((caught as Error).message).not.toContain('photo_referral_orders');
    });

    it('applies from and to date filters on created_at scoped to ambassador_id', async () => {
      const { client, spies } = buildAmbassadorClientMock({
        referralSelect: {
          count: 1,
          data: [
            {
              order_id: '11111111-1111-4111-8111-111111111111',
              ambassador_id: AMBASSADOR_ID,
              created_at: '2026-12-15T10:00:00.000Z',
            },
          ],
        },
      });

      const result = await fetchAmbassadorReferrals(client, AMBASSADOR_ID, {
        page: 1,
        limit: 20,
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-31T23:59:59.999Z',
      });

      expect(spies.referralEq).toHaveBeenCalledWith('ambassador_id', AMBASSADOR_ID);
      expect(spies.referralGte).toHaveBeenCalledWith('created_at', '2026-12-01T00:00:00.000Z');
      expect(spies.referralLte).toHaveBeenCalledWith('created_at', '2026-12-31T23:59:59.999Z');
      expect(result.total).toBe(1);
      expect(result.items).toHaveLength(1);
    });
  });
});
