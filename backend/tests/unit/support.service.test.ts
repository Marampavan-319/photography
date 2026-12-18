import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchCustomerSupportTickets,
  submitCustomerSupportTicket,
} from '../../src/services/support.service';
import {
  BadRequestError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';

const CUSTOMER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '99999999-9999-4999-8999-999999999999';

describe('Support service', () => {
  describe('fetchCustomerSupportTickets', () => {
    it('queries owned tickets sorted newest-first with pagination and enforces user_id isolation', async () => {
      const rows = [
        {
          id: 'sup-2',
          user_id: CUSTOMER_ID,
          subject: 'Album cover question',
          message: 'Can I preview ivory mulberry silk texture?',
          status: 'In Review',
          created_at: '2026-12-12T12:00:00.000Z',
        },
        {
          id: 'sup-other',
          user_id: OTHER_USER_ID,
          subject: 'Other customer ticket',
          message: 'Should never be returned',
          status: 'Received',
          created_at: '2026-12-11T12:00:00.000Z',
        },
      ];

      const range = vi.fn().mockResolvedValue({ data: rows, error: null, count: 2 });
      const order = vi.fn().mockReturnValue({ range });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      const result = await fetchCustomerSupportTickets(client, CUSTOMER_ID, {
        page: 1,
        limit: 10,
      });

      expect(from).toHaveBeenCalledWith('photo_support');
      expect(select).toHaveBeenCalledWith(
        'id, user_id, subject, message, status, created_at',
        { count: 'exact' },
      );
      expect(eq).toHaveBeenCalledWith('user_id', CUSTOMER_ID);
      expect(order).toHaveBeenCalledWith('created_at', { ascending: false });
      expect(range).toHaveBeenCalledWith(0, 9);
      expect(result).toEqual({
        items: [
          {
            id: 'sup-2',
            subject: 'Album cover question',
            message: 'Can I preview ivory mulberry silk texture?',
            status: 'In Review',
            createdAt: '2026-12-12T12:00:00.000Z',
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
    });

    it('masks PostgreSQL permission and unexpected errors safely', async () => {
      const range = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '42501', message: 'permission denied for table photo_support' },
        count: null,
      });
      const order = vi.fn().mockReturnValue({ range });
      const eq = vi.fn().mockReturnValue({ order });
      const select = vi.fn().mockReturnValue({ eq });
      const client = { from: vi.fn().mockReturnValue({ select }) } as unknown as SupabaseClient;

      let permErr: unknown;
      try {
        await fetchCustomerSupportTickets(client, CUSTOMER_ID, { page: 1, limit: 10 });
      } catch (err) {
        permErr = err;
      }

      expect(permErr).toBeInstanceOf(ForbiddenError);
      expect((permErr as Error).message).not.toContain('photo_support');

      const networkClient = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                range: vi.fn().mockRejectedValue(new Error('ETIMEDOUT')),
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      await expect(
        fetchCustomerSupportTickets(networkClient, CUSTOMER_ID, { page: 1, limit: 10 }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });
  });

  describe('submitCustomerSupportTicket', () => {
    it('inserts allowed columns with authenticated user_id and returns the created ticket', async () => {
      const createdRow = {
        id: 'sup-1',
        user_id: CUSTOMER_ID,
        subject: 'Print sizing guidance',
        message: 'Which paper finish suits portrait prints best?',
        status: 'Received',
        created_at: '2026-12-12T14:00:00.000Z',
      };

      const single = vi.fn().mockResolvedValue({ data: createdRow, error: null });
      const select = vi.fn().mockReturnValue({ single });
      const insert = vi.fn().mockReturnValue({ select });
      const from = vi.fn().mockReturnValue({ insert });
      const client = { from } as unknown as SupabaseClient;

      const result = await submitCustomerSupportTicket(client, CUSTOMER_ID, {
        subject: 'Print sizing guidance',
        message: 'Which paper finish suits portrait prints best?',
      });

      expect(from).toHaveBeenCalledWith('photo_support');
      expect(insert).toHaveBeenCalledWith({
        user_id: CUSTOMER_ID,
        subject: 'Print sizing guidance',
        message: 'Which paper finish suits portrait prints best?',
      });
      expect(result).toEqual({
        ticket: {
          id: 'sup-1',
          subject: 'Print sizing guidance',
          message: 'Which paper finish suits portrait prints best?',
          status: 'Received',
          createdAt: '2026-12-12T14:00:00.000Z',
        },
      });
    });

    it('maps check-constraint, permission, and unexpected errors cleanly', async () => {
      const constraintSingle = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '23514', message: 'violates check constraint photo_support_subject_check' },
      });
      const constraintClient = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({ single: constraintSingle }),
          }),
        }),
      } as unknown as SupabaseClient;

      await expect(
        submitCustomerSupportTicket(constraintClient, CUSTOMER_ID, {
          subject: 'Valid subject',
          message: 'Valid support inquiry message.',
        }),
      ).rejects.toBeInstanceOf(BadRequestError);

      const permSingle = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '42501', message: 'new row violates row-level security policy for table photo_support' },
      });
      const permClient = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({ single: permSingle }),
          }),
        }),
      } as unknown as SupabaseClient;

      let permErr: unknown;
      try {
        await submitCustomerSupportTicket(permClient, CUSTOMER_ID, {
          subject: 'Valid subject',
          message: 'Valid support inquiry message.',
        });
      } catch (err) {
        permErr = err;
      }

      expect(permErr).toBeInstanceOf(ForbiddenError);
      expect((permErr as Error).message).not.toContain('photo_support');
    });
  });
});
