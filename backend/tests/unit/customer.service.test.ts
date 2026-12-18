import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchCustomerProfile,
  fetchCustomerState,
  modifyCustomerProfile,
  saveCustomerState,
} from '../../src/services/customer.service';
import {
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';

const SAMPLE_ADDRESS = {
  id: 'addr-1',
  label: 'Home',
  recipientName: 'Meera Nair',
  street: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
  phone: '+91 98450 00000',
  isDefault: true,
};

describe('Customer service', () => {
  describe('fetchCustomerProfile', () => {
    it('returns the customer photo_profiles record under RLS with explicit user_id filtering', async () => {
      const profileRow = {
        id: 'user-123',
        email: 'meera@example.com',
        name: 'Meera Nair',
      };
      const maybeSingle = vi.fn().mockResolvedValue({ data: profileRow, error: null });
      const limit = vi.fn().mockReturnValue({ maybeSingle });
      const eq = vi.fn().mockReturnValue({ limit });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      const result = await fetchCustomerProfile(client, 'user-123');

      expect(from).toHaveBeenCalledWith('photo_profiles');
      expect(eq).toHaveBeenCalledWith('id', 'user-123');
      expect(result).toEqual({ profile: profileRow });
    });

    it('throws NotFoundError when no profile record exists', async () => {
      const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const limit = vi.fn().mockReturnValue({ maybeSingle });
      const eq = vi.fn().mockReturnValue({ limit });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      await expect(fetchCustomerProfile(client, 'user-123')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('masks PostgreSQL permission errors without exposing table names', async () => {
      const maybeSingle = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '42501', message: 'permission denied for table photo_profiles' },
      });
      const limit = vi.fn().mockReturnValue({ maybeSingle });
      const eq = vi.fn().mockReturnValue({ limit });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      let caught: unknown;
      try {
        await fetchCustomerProfile(client, 'user-123');
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ForbiddenError);
      expect((caught as Error).message).not.toContain('photo_profiles');
    });
  });

  describe('modifyCustomerProfile', () => {
    it('updates allowed profile fields with explicit user_id filtering and returns updated profile', async () => {
      const updatedRow = {
        id: 'user-123',
        email: 'meera@example.com',
        name: 'Meera Nair',
        phone: '+91 98450 11111',
        city: 'Bengaluru',
        active: true,
      };
      const maybeSingle = vi.fn().mockResolvedValue({ data: updatedRow, error: null });
      const select = vi.fn().mockReturnValue({ maybeSingle });
      const eq = vi.fn().mockReturnValue({ select });
      const update = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ update });
      const client = { from } as unknown as SupabaseClient;

      const result = await modifyCustomerProfile(client, 'user-123', {
        name: 'Meera Nair',
        phone: '+91 98450 11111',
        city: 'Bengaluru',
      });

      expect(from).toHaveBeenCalledWith('photo_profiles');
      expect(update).toHaveBeenCalledWith({
        name: 'Meera Nair',
        phone: '+91 98450 11111',
        city: 'Bengaluru',
      });
      expect(eq).toHaveBeenCalledWith('id', 'user-123');
      expect(result).toEqual({ profile: updatedRow });
    });

    it('throws NotFoundError when update returns null under RLS or missing row', async () => {
      const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const select = vi.fn().mockReturnValue({ maybeSingle });
      const eq = vi.fn().mockReturnValue({ select });
      const update = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ update });
      const client = { from } as unknown as SupabaseClient;

      await expect(
        modifyCustomerProfile(client, 'user-123', { name: 'Meera Nair' }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('masks PostgreSQL permission and transport errors safely on update', async () => {
      const maybeSingle = vi.fn().mockResolvedValue({
        data: null,
        error: { code: '42501', message: 'permission denied for table photo_profiles' },
      });
      const select = vi.fn().mockReturnValue({ maybeSingle });
      const eq = vi.fn().mockReturnValue({ select });
      const update = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ update });
      const client = { from } as unknown as SupabaseClient;

      let caught: unknown;
      try {
        await modifyCustomerProfile(client, 'user-123', { city: 'Mysuru' });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ForbiddenError);
      expect((caught as Error).message).not.toContain('photo_profiles');

      const rejectingClient = {
        from: vi.fn().mockReturnValue({
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockRejectedValue(new Error('ECONNRESET')),
              }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      await expect(
        modifyCustomerProfile(rejectingClient, 'user-123', { city: 'Mysuru' }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });
  });

  describe('fetchCustomerState & saveCustomerState', () => {
    it('returns empty addresses and wishlist when no customer state row exists', async () => {
      const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      const state = await fetchCustomerState(client, 'user-123');

      expect(from).toHaveBeenCalledWith('photo_customer_state');
      expect(eq).toHaveBeenCalledWith('user_id', 'user-123');
      expect(state).toEqual({ addresses: [], wishlist: [] });
    });

    it('preserves existing wishlist when updating only addresses', async () => {
      const existingRow = {
        user_id: 'user-123',
        addresses: [],
        wishlist: ['mp-wa-01', 'mp-pf-01'],
      };
      const updatedRow = {
        user_id: 'user-123',
        addresses: [SAMPLE_ADDRESS],
        wishlist: ['mp-wa-01', 'mp-pf-01'],
      };

      const maybeSingle = vi.fn().mockResolvedValue({ data: existingRow, error: null });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const selectGet = vi.fn().mockReturnValue({ eq });

      const single = vi.fn().mockResolvedValue({ data: updatedRow, error: null });
      const selectUpsert = vi.fn().mockReturnValue({ single });
      const upsert = vi.fn().mockReturnValue({ select: selectUpsert });

      const from = vi.fn().mockReturnValue({
        select: selectGet,
        upsert,
      });
      const client = { from } as unknown as SupabaseClient;

      const saved = await saveCustomerState(client, 'user-123', {
        addresses: [SAMPLE_ADDRESS],
      });

      expect(upsert).toHaveBeenCalledWith(
        {
          user_id: 'user-123',
          addresses: [SAMPLE_ADDRESS],
          wishlist: ['mp-wa-01', 'mp-pf-01'],
        },
        { onConflict: 'user_id' },
      );
      expect(saved).toEqual({
        addresses: [SAMPLE_ADDRESS],
        wishlist: ['mp-wa-01', 'mp-pf-01'],
      });
    });

    it('preserves existing addresses when updating only wishlist', async () => {
      const existingRow = {
        user_id: 'user-123',
        addresses: [SAMPLE_ADDRESS],
        wishlist: ['mp-wa-01'],
      };
      const updatedRow = {
        user_id: 'user-123',
        addresses: [SAMPLE_ADDRESS],
        wishlist: ['mp-pf-02'],
      };

      const maybeSingle = vi.fn().mockResolvedValue({ data: existingRow, error: null });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const selectGet = vi.fn().mockReturnValue({ eq });

      const single = vi.fn().mockResolvedValue({ data: updatedRow, error: null });
      const selectUpsert = vi.fn().mockReturnValue({ single });
      const upsert = vi.fn().mockReturnValue({ select: selectUpsert });

      const from = vi.fn().mockReturnValue({
        select: selectGet,
        upsert,
      });
      const client = { from } as unknown as SupabaseClient;

      const saved = await saveCustomerState(client, 'user-123', {
        wishlist: ['mp-pf-02'],
      });

      expect(upsert).toHaveBeenCalledWith(
        {
          user_id: 'user-123',
          addresses: [SAMPLE_ADDRESS],
          wishlist: ['mp-pf-02'],
        },
        { onConflict: 'user_id' },
      );
      expect(saved).toEqual({
        addresses: [SAMPLE_ADDRESS],
        wishlist: ['mp-pf-02'],
      });
    });

    it('throws ServiceUnavailableError when state query rejects', async () => {
      const maybeSingle = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      const select = vi.fn().mockReturnValue({ eq });
      const from = vi.fn().mockReturnValue({ select });
      const client = { from } as unknown as SupabaseClient;

      await expect(fetchCustomerState(client, 'user-123')).rejects.toBeInstanceOf(
        ServiceUnavailableError,
      );
    });
  });
});
