import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv, type EnvConfig } from '../../src/config/env';
import { ServiceUnavailableError, UnauthorizedError } from '../../src/utils/AppError';

const { requestClientFactorySpy } = vi.hoisted(() => ({
  requestClientFactorySpy: vi.fn<(token: string) => void>(),
}));

vi.mock('../../src/config/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/config/supabase')>();
  return {
    ...actual,
    createRequestScopedSupabaseClientFactory: (config: EnvConfig) => {
      const realFactory = actual.createRequestScopedSupabaseClientFactory(config);
      return (verifiedAccessToken: string) => {
        requestClientFactorySpy(verifiedAccessToken);
        return realFactory(verifiedAccessToken);
      };
    },
  };
});

import { createAuthenticateMiddleware } from '../../src/middleware/authenticate';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'user@example.com',
    email_confirmed_at: '2026-01-01T00:05:00.000Z',
    last_sign_in_at: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('Authentication middleware', () => {
  beforeEach(() => {
    requestClientFactorySpy.mockReset();
  });

  it('returns ServiceUnavailableError and never creates a request-scoped client when Supabase is not configured', async () => {
    const config = parseEnv({ NODE_ENV: 'test' });
    const middleware = createAuthenticateMiddleware({ config, supabaseClient: null });

    const req = { headers: { authorization: 'Bearer some.jwt.token' } } as Request;
    const nextMock = vi.fn<(err?: unknown) => void>();
    const next = nextMock as unknown as NextFunction;

    await middleware(req, {} as Response, next);

    const err = nextMock.mock.calls[0]?.[0];
    expect(err).toBeInstanceOf(ServiceUnavailableError);
    expect((err as ServiceUnavailableError).statusCode).toBe(503);
    expect(requestClientFactorySpy).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
    expect(req.supabase).toBeUndefined();
  });

  it('rejects missing Authorization header with UnauthorizedError without creating a request-scoped client', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn();
    const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
    const middleware = createAuthenticateMiddleware({ config, supabaseClient });

    const req = { headers: {} } as Request;
    const nextMock = vi.fn<(err?: unknown) => void>();
    const next = nextMock as unknown as NextFunction;

    await middleware(req, {} as Response, next);

    expect(getUser).not.toHaveBeenCalled();
    expect(requestClientFactorySpy).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
    expect(req.supabase).toBeUndefined();
    const err = nextMock.mock.calls[0]?.[0];
    expect(err).toBeInstanceOf(UnauthorizedError);
    expect((err as UnauthorizedError).statusCode).toBe(401);
  });

  it('rejects malformed Authorization headers without creating a request-scoped client', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn();
    const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
    const middleware = createAuthenticateMiddleware({ config, supabaseClient });

    for (const header of ['Basic abc123', 'Bearer', 'Bearer tok1 tok2', 'Bearer bad\ntok']) {
      const req = { headers: { authorization: header } } as Request;
      const nextMock = vi.fn<(err?: unknown) => void>();
      const next = nextMock as unknown as NextFunction;

      await middleware(req, {} as Response, next);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(UnauthorizedError);
      expect((err as UnauthorizedError).statusCode).toBe(401);
      expect(req.supabase).toBeUndefined();
    }

    expect(getUser).not.toHaveBeenCalled();
    expect(requestClientFactorySpy).not.toHaveBeenCalled();
  });

  it('rejects invalid or expired tokens without creating a request-scoped client', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { name: 'AuthApiError', message: 'JWT expired', status: 401 },
    });
    const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
    const middleware = createAuthenticateMiddleware({ config, supabaseClient });

    const rawToken = 'expired.jwt.token';
    const req = { headers: { authorization: `Bearer ${rawToken}` } } as Request;
    const nextMock = vi.fn<(err?: unknown) => void>();
    const next = nextMock as unknown as NextFunction;

    await middleware(req, {} as Response, next);

    expect(getUser).toHaveBeenCalledWith(rawToken);
    expect(requestClientFactorySpy).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
    expect(req.supabase).toBeUndefined();
    const err = nextMock.mock.calls[0]?.[0];
    expect(err).toBeInstanceOf(UnauthorizedError);
    expect((err as Error).message).not.toContain(rawToken);
  });

  it('rejects responses with missing user even when error is null without creating a request-scoped client', async () => {
    const config = createConfiguredEnv();
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: null,
    });
    const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
    const middleware = createAuthenticateMiddleware({ config, supabaseClient });

    const req = { headers: { authorization: 'Bearer missing.user.jwt' } } as Request;
    const nextMock = vi.fn<(err?: unknown) => void>();
    const next = nextMock as unknown as NextFunction;

    await middleware(req, {} as Response, next);

    expect(getUser).toHaveBeenCalledWith('missing.user.jwt');
    expect(requestClientFactorySpy).not.toHaveBeenCalled();
    expect(req.user).toBeUndefined();
    expect(req.supabase).toBeUndefined();
    const err = nextMock.mock.calls[0]?.[0];
    expect(err).toBeInstanceOf(UnauthorizedError);
    expect((err as UnauthorizedError).statusCode).toBe(401);
  });

  it('returns ServiceUnavailableError when Supabase Auth returns a transport error or rejects', async () => {
    const config = createConfiguredEnv();

    for (const impl of [
      () => Promise.resolve({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0, message: 'Fetch failed' } }),
      () => Promise.resolve({ data: { user: null }, error: { name: 'AuthApiError', status: 503, message: 'Service unavailable' } }),
      () => Promise.reject(new Error('fetch failed')),
    ]) {
      const getUser = vi.fn(impl);
      const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
      const middleware = createAuthenticateMiddleware({ config, supabaseClient });

      const req = { headers: { authorization: 'Bearer valid.looking.jwt' } } as Request;
      const nextMock = vi.fn<(err?: unknown) => void>();
      const next = nextMock as unknown as NextFunction;

      await middleware(req, {} as Response, next);

      expect(requestClientFactorySpy).not.toHaveBeenCalled();
      expect(req.user).toBeUndefined();
      expect(req.supabase).toBeUndefined();
      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ServiceUnavailableError);
      expect((err as ServiceUnavailableError).statusCode).toBe(503);
    }
  });

  it('creates the request-scoped RLS Supabase client only after getUser verification succeeds', async () => {
    const config = createConfiguredEnv();
    const verifiedUser = createFakeUser();
    const getUser = vi.fn().mockImplementation(async () => {
      // Ensure the request-scoped client factory has not been called before verification resolves
      expect(requestClientFactorySpy).not.toHaveBeenCalled();
      return {
        data: { user: verifiedUser },
        error: null,
      };
    });
    const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
    const middleware = createAuthenticateMiddleware({ config, supabaseClient });

    const accessToken = 'verified.jwt.token.value';
    const req = { headers: { authorization: `Bearer ${accessToken}` } } as Request;
    const next = vi.fn() as unknown as NextFunction;

    await middleware(req, {} as Response, next);

    expect(getUser).toHaveBeenCalledTimes(1);
    expect(getUser).toHaveBeenCalledWith(accessToken);
    expect(requestClientFactorySpy).toHaveBeenCalledTimes(1);
    expect(requestClientFactorySpy).toHaveBeenCalledWith(accessToken);
    expect(getUser.mock.invocationCallOrder[0]!).toBeLessThan(
      requestClientFactorySpy.mock.invocationCallOrder[0]!,
    );
    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual(verifiedUser);
    expect(req.supabase).toBeDefined();
    expect(
      (req.supabase as unknown as { headers?: Record<string, string> }).headers?.Authorization,
    ).toBe(`Bearer ${accessToken}`);
  });
});
