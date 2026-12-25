import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchCustomerNotifications,
  fetchMyAmbassadorApplications,
  submitAmbassadorApplication,
} from '../../src/services/applications.service';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';

const CUSTOMER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_CUSTOMER_ID = '99999999-9999-4999-8999-999999999999';

describe('Ambassador Applications & Customer Notifications service', () => {
  describe('fetchMyAmbassadorApplications', () => {
    it('returns Not Applied when customer has no applications', async () => {
      const limit = vi.fn().mockResolvedValue({ data: [], error: null });
      const order = vi.fn().mockReturnValue({ limit });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      const client = { from: vi.fn().mockReturnValue({ select }) } as unknown as SupabaseClient;

      const res = await fetchMyAmbassadorApplications(client, CUSTOMER_ID);

      expect(eq).toHaveBeenCalledWith('customer_id', CUSTOMER_ID);
      expect(res).toEqual({
        status: 'Not Applied',
        application: null,
        history: [],
      });
    });

    it('returns own application history newest-first and drops non-matching customer rows defensively', async () => {
      const rows = [
        {
          id: 'app-2',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meeranair',
          reason: 'Passionate portrait photographer.',
          experience: 'Campus club lead',
          status: 'Approved',
          created_at: '2026-12-10T10:00:00.000Z',
          reviewed_at: '2026-12-11T10:00:00.000Z',
          review_notes: 'Welcome aboard',
        },
        {
          id: 'app-foreign',
          customer_id: OTHER_CUSTOMER_ID,
          full_name: 'Foreign User',
          phone: '+91 99999 00000',
          social: '@foreign',
          reason: 'Foreign submission',
          experience: '',
          status: 'Pending',
          created_at: '2026-12-09T10:00:00.000Z',
          reviewed_at: null,
          review_notes: null,
        },
      ];

      const limit = vi.fn().mockResolvedValue({ data: rows, error: null });
      const order = vi.fn().mockReturnValue({ limit });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      const client = { from: vi.fn().mockReturnValue({ select }) } as unknown as SupabaseClient;

      const res = await fetchMyAmbassadorApplications(client, CUSTOMER_ID);

      expect(res.status).toBe('Approved');
      expect(res.history).toHaveLength(1);
      expect(res.application).toEqual({
        id: 'app-2',
        fullName: 'Meera Nair',
        phone: '+91 98450 11111',
        social: '@meeranair',
        reason: 'Passionate portrait photographer.',
        experience: 'Campus club lead',
        status: 'Approved',
        createdAt: '2026-12-10T10:00:00.000Z',
        reviewedAt: '2026-12-11T10:00:00.000Z',
        reviewNotes: 'Welcome aboard',
        college: null,
        pincode: null,
      });
    });
  });

  describe('submitAmbassadorApplication', () => {
    it('inserts supported columns bound to verified customerId and handles conflicts/errors safely', async () => {
      const insertedRow = {
        id: 'app-new',
        customer_id: CUSTOMER_ID,
        full_name: 'Meera Nair',
        phone: '+91 98450 11111',
        social: '@meeranair',
        reason: 'Sharing archival prints with campus peers.',
        experience: 'Organized photo walks',
        status: 'Pending',
        created_at: '2026-12-12T10:00:00.000Z',
        reviewed_at: null,
        review_notes: null,
      };

      const single = vi.fn().mockResolvedValue({ data: insertedRow, error: null });
      const select = vi.fn().mockReturnValue({ single });
      const insert = vi.fn().mockReturnValue({ select });
      const from = vi.fn().mockReturnValue({ insert });
      const client = { from } as unknown as SupabaseClient;

      const res = await submitAmbassadorApplication(client, CUSTOMER_ID, {
        full_name: 'Meera Nair',
        phone: '+91 98450 11111',
        social: '@meeranair',
        reason: 'Sharing archival prints with campus peers.',
        experience: 'Organized photo walks',
      });

      expect(from).toHaveBeenCalledWith('photo_applications');
      expect(insert).toHaveBeenCalledWith({
        customer_id: CUSTOMER_ID,
        full_name: 'Meera Nair',
        phone: '+91 98450 11111',
        social: '@meeranair',
        reason: 'Sharing archival prints with campus peers.',
        experience: 'Organized photo walks',
      });
      expect(res.application.status).toBe('Pending');

      const dupClient = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: null,
                error: { code: '23505', message: 'duplicate key value violates unique constraint photo_one_open_application' },
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      let dupErr: unknown;
      try {
        await submitAmbassadorApplication(dupClient, CUSTOMER_ID, {
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meeranair',
          reason: 'Duplicate open application test.',
          experience: '',
        });
      } catch (err) {
        dupErr = err;
      }
      expect(dupErr).toBeInstanceOf(ConflictError);
      expect((dupErr as Error).message).not.toContain('photo_one_open_application');

      const checkClient = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: null,
                error: { code: '23514', message: 'violates check constraint' },
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      await expect(
        submitAmbassadorApplication(checkClient, CUSTOMER_ID, {
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meeranair',
          reason: 'Constraint test.',
          experience: '',
        }),
      ).rejects.toBeInstanceOf(BadRequestError);

      const permClient = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: null,
                error: { code: '42501', message: 'permission denied for table photo_applications' },
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      let permErr: unknown;
      try {
        await submitAmbassadorApplication(permClient, CUSTOMER_ID, {
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meeranair',
          reason: 'Permission test.',
          experience: '',
        });
      } catch (err) {
        permErr = err;
      }
      expect(permErr).toBeInstanceOf(ForbiddenError);
      expect((permErr as Error).message).not.toContain('photo_applications');
    });
  });

  describe('fetchCustomerNotifications', () => {
    it('synthesizes non-persisted notifications only for own Approved/Rejected applications without private fields', async () => {
      const rows = [
        {
          id: 'app-approved',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@secret_social_handle',
          reason: 'Private personal reason',
          experience: 'Private experience',
          status: 'Approved',
          created_at: '2026-12-10T10:00:00.000Z',
          reviewed_at: '2026-12-11T10:00:00.000Z',
          review_notes: 'Internal reviewer comment',
        },
        {
          id: 'app-pending',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meera',
          reason: 'Pending reason',
          experience: '',
          status: 'Pending',
          created_at: '2026-12-09T10:00:00.000Z',
          reviewed_at: null,
          review_notes: null,
        },
        {
          id: 'app-rejected',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meera',
          reason: 'Old reason',
          experience: '',
          status: 'Rejected',
          created_at: '2026-12-01T10:00:00.000Z',
          reviewed_at: '2026-12-02T10:00:00.000Z',
          review_notes: null,
        },
        {
          id: 'app-other-user',
          customer_id: OTHER_CUSTOMER_ID,
          full_name: 'Other Person',
          phone: '+91 99999 88888',
          social: '@other',
          reason: 'Other reason',
          experience: '',
          status: 'Approved',
          created_at: '2026-12-12T10:00:00.000Z',
          reviewed_at: '2026-12-12T11:00:00.000Z',
          review_notes: null,
        },
      ];

      const limit = vi.fn().mockResolvedValue({ data: rows, error: null });
      const order = vi.fn().mockReturnValue({ limit });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      const client = { from: vi.fn().mockReturnValue({ select }) } as unknown as SupabaseClient;

      const res = await fetchCustomerNotifications(client, CUSTOMER_ID);

      expect(res.synthesized).toBe(true);
      expect(res.persistentReadStateSupported).toBe(false);
      expect(res.items).toEqual([
        {
          id: 'application:app-approved:approved',
          type: 'approved',
          title: 'Ambassador Application Approved',
          message: 'Your Ambassador application has been approved. Your Partner account is now active.',
          applicationId: 'app-approved',
          status: 'Approved',
          createdAt: '2026-12-11T10:00:00.000Z',
          persisted: false,
        },
        {
          id: 'application:app-rejected:rejected',
          type: 'rejected',
          title: 'Ambassador Application Update',
          message: 'Your Ambassador application was not approved at this time.',
          applicationId: 'app-rejected',
          status: 'Rejected',
          createdAt: '2026-12-02T10:00:00.000Z',
          persisted: false,
        },
      ]);

      const serialized = JSON.stringify(res);
      expect(serialized).not.toContain('+91 98450 11111');
      expect(serialized).not.toContain('@secret_social_handle');
      expect(serialized).not.toContain('Private personal reason');
      expect(serialized).not.toContain('app-other-user');
    });

    it('throws ServiceUnavailableError on unexpected query rejection', async () => {
      const client = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockRejectedValue(new Error('network reset')),
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      await expect(fetchCustomerNotifications(client, CUSTOMER_ID)).rejects.toBeInstanceOf(
        ServiceUnavailableError,
      );
    });

    it('rejects inserted application row if returned customer_id does not match authenticated user', async () => {
      const foreignInsertedRow = {
        id: 'app-foreign',
        customer_id: OTHER_CUSTOMER_ID,
        full_name: 'Meera Nair',
        phone: '+91 98450 11111',
        social: '@meeranair',
        reason: 'Sharing archival prints with campus peers.',
        experience: '',
        status: 'Pending',
        created_at: '2026-12-12T10:00:00.000Z',
        reviewed_at: null,
        review_notes: null,
      };

      const client = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: foreignInsertedRow, error: null }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      await expect(
        submitAmbassadorApplication(client, CUSTOMER_ID, {
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meeranair',
          reason: 'Sharing archival prints with campus peers.',
          experience: '',
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });

    it('paginates synthesized notifications and returns zero totals when empty', async () => {
      const rows = [
        {
          id: 'app-1',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meera',
          reason: 'Reason 1',
          experience: '',
          status: 'Approved',
          created_at: '2026-12-10T10:00:00.000Z',
          reviewed_at: '2026-12-11T10:00:00.000Z',
          review_notes: null,
        },
        {
          id: 'app-2',
          customer_id: CUSTOMER_ID,
          full_name: 'Meera Nair',
          phone: '+91 98450 11111',
          social: '@meera',
          reason: 'Reason 2',
          experience: '',
          status: 'Rejected',
          created_at: '2026-12-08T10:00:00.000Z',
          reviewed_at: '2026-12-09T10:00:00.000Z',
          review_notes: null,
        },
      ];

      const client = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                limit: vi
                  .fn()
                  .mockResolvedValueOnce({ data: rows, error: null })
                  .mockResolvedValueOnce({ data: [], error: null }),
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      const page2 = await fetchCustomerNotifications(client, CUSTOMER_ID, { page: 2, limit: 1 });
      expect(page2.total).toBe(2);
      expect(page2.page).toBe(2);
      expect(page2.limit).toBe(1);
      expect(page2.totalPages).toBe(2);
      expect(page2.items).toHaveLength(1);
      expect(page2.items[0]?.applicationId).toBe('app-2');

      const empty = await fetchCustomerNotifications(client, CUSTOMER_ID, { page: 1, limit: 20 });
      expect(empty).toEqual({
        items: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
        synthesized: true,
        persistentReadStateSupported: false,
      });
    });
  });
});
