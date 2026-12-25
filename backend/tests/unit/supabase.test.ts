import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { checkDatabaseConnectivity } from '../../src/repositories/health.repository';

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}));

import {
  createRequestScopedSupabaseClient,
  createRequestScopedSupabaseClientFactory,
  createSupabaseClient,
} from '../../src/config/supabase';

describe('Supabase configuration & connectivity', () => {
  beforeEach(() => {
    createClientMock.mockReset();
  });

  describe('createSupabaseClient', () => {
    it('returns null when Supabase configuration is missing', () => {
      const config = parseEnv({ NODE_ENV: 'test' });
      const client = createSupabaseClient(config);

      expect(client).toBeNull();
      expect(createClientMock).not.toHaveBeenCalled();
    });

    it('initializes a stateless server client with required auth options', async () => {
      const fakeClient = { from: vi.fn() } as unknown as SupabaseClient;
      createClientMock.mockReturnValue(fakeClient);

      const config = parseEnv({
        NODE_ENV: 'test',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
      });

      const client = createSupabaseClient(config);

      expect(client).toBe(fakeClient);
      expect(createClientMock).toHaveBeenCalledTimes(1);
      expect(createClientMock).toHaveBeenCalledWith(
        'https://example-project.supabase.co',
        'sb_publishable_test_key',
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
          global: {
            fetch: expect.any(Function),
          },
        },
      );

      // Verify timed fetch attaches an AbortSignal and respects caller-provided AbortSignal
      const passedOptions = createClientMock.mock.calls[0]?.[2] as {
        global?: { fetch?: typeof fetch };
      };
      const fetchSpy = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
      vi.stubGlobal('fetch', fetchSpy);
      await passedOptions.global!.fetch!('https://example-project.supabase.co/rest/v1/test');
      const defaultInit = fetchSpy.mock.calls[0]?.[1] as RequestInit;
      expect(defaultInit.signal).toBeInstanceOf(AbortSignal);
      expect(defaultInit.signal?.aborted).toBe(false);

      const callerController = new AbortController();
      await passedOptions.global!.fetch!('https://example-project.supabase.co/rest/v1/test', {
        signal: callerController.signal,
      });
      const composedInit = fetchSpy.mock.calls[1]?.[1] as RequestInit;
      expect(composedInit.signal?.aborted).toBe(false);
      callerController.abort();
      expect(composedInit.signal?.aborted).toBe(true);
      vi.unstubAllGlobals();
    });
  });

  describe('createRequestScopedSupabaseClient', () => {
    it('attaches verified user JWT in Authorization header to enforce RLS policies', () => {
      const fakeClient = { from: vi.fn() } as unknown as SupabaseClient;
      createClientMock.mockReturnValue(fakeClient);

      const config = parseEnv({
        NODE_ENV: 'test',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
      });

      const factory = createRequestScopedSupabaseClientFactory(config);
      const client = factory('  verified.jwt.token  ');

      expect(client).toBe(fakeClient);
      expect(createClientMock).toHaveBeenCalledWith(
        'https://example-project.supabase.co',
        'sb_publishable_test_key',
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
          global: {
            fetch: expect.any(Function),
            headers: {
              Authorization: 'Bearer verified.jwt.token',
            },
          },
        },
      );
    });

    it('rejects empty access tokens so the publishable key is never used as user identity', () => {
      const config = parseEnv({
        NODE_ENV: 'test',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
      });

      expect(() => createRequestScopedSupabaseClient(config, '   ')).toThrow(
        /Verified user access token is required/,
      );
      expect(createClientMock).not.toHaveBeenCalled();
    });

    it('returns null when Supabase is not configured even if a valid token is passed', () => {
      const config = parseEnv({ NODE_ENV: 'test' });
      const client = createRequestScopedSupabaseClient(config, 'verified.jwt.token');

      expect(client).toBeNull();
      expect(createClientMock).not.toHaveBeenCalled();
    });
  });

  describe('checkDatabaseConnectivity', () => {
    it('returns not_configured when client is null', async () => {
      await expect(checkDatabaseConnectivity(null)).resolves.toBe('not_configured');
    });

    it('queries photo_v2_inventory (select sku limit 1) and returns connected when rows exist', async () => {
      const limitMock = vi.fn().mockResolvedValue({ data: [{ id: '123' }], error: null });
      const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
      const fromMock = vi.fn().mockReturnValue({ select: selectMock });
      const mockClient = { from: fromMock } as unknown as SupabaseClient;

      await expect(checkDatabaseConnectivity(mockClient)).resolves.toBe('connected');
      expect(fromMock).toHaveBeenCalledWith('photo_v2_inventory');
      expect(selectMock).toHaveBeenCalledWith('sku');
      expect(limitMock).toHaveBeenCalledWith(1);
    });

    it('treats zero visible rows as a successful connection', async () => {
      const limitMock = vi.fn().mockResolvedValue({ data: [], error: null });
      const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
      const fromMock = vi.fn().mockReturnValue({ select: selectMock });
      const mockClient = { from: fromMock } as unknown as SupabaseClient;

      await expect(checkDatabaseConnectivity(mockClient)).resolves.toBe('connected');
    });

    it('returns disconnected when Supabase returns a query error', async () => {
      const limitMock = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'postgres://user:secret@host/db connection failed' },
      });
      const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
      const fromMock = vi.fn().mockReturnValue({ select: selectMock });
      const mockClient = { from: fromMock } as unknown as SupabaseClient;

      await expect(checkDatabaseConnectivity(mockClient)).resolves.toBe('disconnected');
    });

    it('returns disconnected when the Supabase client throws an exception', async () => {
      const limitMock = vi.fn().mockRejectedValue(new Error('network timeout'));
      const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
      const fromMock = vi.fn().mockReturnValue({ select: selectMock });
      const mockClient = { from: fromMock } as unknown as SupabaseClient;

      await expect(checkDatabaseConnectivity(mockClient)).resolves.toBe('disconnected');
    });
  });
});
