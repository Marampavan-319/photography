import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { Writable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import type { RequestScopedSupabaseClientFactory } from '../../src/config/supabase';
import { ERROR_CODES, HTTP_STATUS } from '../../src/constants/http';
import {
  fetchAuthenticatedProfile,
  getAuthenticatedProfile,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
  toAuthSessionData,
  updateUserPassword,
} from '../../src/services/auth.service';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../../src/utils/AppError';

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    app_metadata: { provider: 'email' },
    user_metadata: { internal_flag: 'ignored' },
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'member@example.com',
    email_confirmed_at: '2026-01-01T00:05:00.000Z',
    last_sign_in_at: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

function createFakeSession(user: User, overrides: Partial<Session> = {}): Session {
  return {
    access_token: 'access.jwt.token',
    refresh_token: 'refresh-token-value',
    expires_in: 3600,
    expires_at: 1800000000,
    token_type: 'bearer',
    user,
    ...overrides,
  };
}

function createAccessMockFactory(userId: string): RequestScopedSupabaseClientFactory {
  const client = {
    from: vi.fn((table: string) => {
      const data = table === 'photo_profiles' ? { id: userId, active: true } : null;
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
          }),
        }),
      };
    }),
  } as unknown as SupabaseClient;

  return () => client;
}

function createFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

describe('Auth service', () => {
  describe('registerUser', () => {
    it('registers a user via Supabase Auth without manual profile inserts or assumed metadata', async () => {
      const user = createFakeUser({ email_confirmed_at: undefined, last_sign_in_at: undefined });
      const signUp = vi.fn().mockResolvedValue({
        data: { user, session: null },
        error: null,
      });
      const from = vi.fn();
      const client = { auth: { signUp }, from } as unknown as SupabaseClient;

      const result = await registerUser(client, {
        email: 'member@example.com',
        password: 'StrongPassword123!',
      });

      expect(signUp).toHaveBeenCalledWith({
        email: 'member@example.com',
        password: 'StrongPassword123!',
      });
      expect(from).not.toHaveBeenCalled();
      expect(result.requiresEmailConfirmation).toBe(true);
      expect(result.session).toBeNull();
      expect(result.user).toEqual({
        id: user.id,
        email: 'member@example.com',
        emailConfirmedAt: null,
        createdAt: user.created_at,
        lastSignInAt: null,
      });
    });

    it('passes optional sanitized name and phone metadata into Supabase signup without manual profile inserts', async () => {
      const user = createFakeUser();
      const signUp = vi.fn().mockResolvedValue({
        data: { user, session: null },
        error: null,
      });
      const from = vi.fn();
      const client = { auth: { signUp }, from } as unknown as SupabaseClient;

      await registerUser(client, {
        email: 'member@example.com',
        password: 'StrongPassword123!',
        name: 'Meera Nair',
        phone: '+91 98450 12345',
      });

      expect(signUp).toHaveBeenCalledWith({
        email: 'member@example.com',
        password: 'StrongPassword123!',
        options: {
          data: {
            name: 'Meera Nair',
            phone: '+91 98450 12345',
          },
        },
      });
      expect(from).not.toHaveBeenCalled();
    });

    it('throws ServiceUnavailableError when Supabase returns neither user nor error on signup', async () => {
      const signUp = vi.fn().mockResolvedValue({
        data: { user: null, session: null },
        error: null,
      });
      const client = { auth: { signUp } } as unknown as SupabaseClient;

      await expect(
        registerUser(client, { email: 'member@example.com', password: 'StrongPassword123!' }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });

    it('throws ServiceUnavailableError when signUp rejects due to a network failure', async () => {
      const signUp = vi.fn().mockRejectedValue(new Error('ECONNRESET while calling Supabase'));
      const client = { auth: { signUp } } as unknown as SupabaseClient;

      let caught: unknown;
      try {
        await registerUser(client, {
          email: 'member@example.com',
          password: 'StrongPassword123!',
        });
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ServiceUnavailableError);
      expect((caught as Error).message).not.toContain('ECONNRESET');
    });

    it('maps Supabase Auth signup errors accurately', async () => {
      const cases: Array<{
        error: Partial<AuthError>;
        expectedClass: new (...args: never[]) => AppError;
        expectedStatus: number;
        expectedCode: string;
      }> = [
        {
          error: { name: 'AuthApiError', status: 422, code: 'user_already_exists', message: 'User already registered' },
          expectedClass: ConflictError,
          expectedStatus: HTTP_STATUS.CONFLICT,
          expectedCode: ERROR_CODES.CONFLICT,
        },
        {
          error: { name: 'AuthApiError', status: 422, code: 'email_exists', message: 'Email exists' },
          expectedClass: ConflictError,
          expectedStatus: HTTP_STATUS.CONFLICT,
          expectedCode: ERROR_CODES.CONFLICT,
        },
        {
          error: { name: 'AuthApiError', status: 422, code: 'weak_password', message: 'Password too weak' },
          expectedClass: ValidationError,
          expectedStatus: HTTP_STATUS.UNPROCESSABLE_ENTITY,
          expectedCode: ERROR_CODES.VALIDATION_ERROR,
        },
        {
          error: { name: 'AuthApiError', status: 429, code: 'over_email_send_rate_limit', message: 'Rate limit' },
          expectedClass: AppError,
          expectedStatus: HTTP_STATUS.TOO_MANY_REQUESTS,
          expectedCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
        },
        {
          error: { name: 'AuthRetryableFetchError', status: 0, message: 'Fetch failed' },
          expectedClass: ServiceUnavailableError,
          expectedStatus: HTTP_STATUS.SERVICE_UNAVAILABLE,
          expectedCode: ERROR_CODES.SERVICE_UNAVAILABLE,
        },
        {
          error: { name: 'AuthApiError', status: 502, code: 'unexpected_failure', message: 'Upstream 502' },
          expectedClass: ServiceUnavailableError,
          expectedStatus: HTTP_STATUS.SERVICE_UNAVAILABLE,
          expectedCode: ERROR_CODES.SERVICE_UNAVAILABLE,
        },
        {
          error: { name: 'AuthApiError', status: 400, code: 'signup_disabled', message: 'Signups disabled' },
          expectedClass: BadRequestError,
          expectedStatus: HTTP_STATUS.BAD_REQUEST,
          expectedCode: ERROR_CODES.BAD_REQUEST,
        },
      ];

      for (const testCase of cases) {
        const signUp = vi.fn().mockResolvedValue({
          data: { user: null, session: null },
          error: testCase.error,
        });
        const client = { auth: { signUp } } as unknown as SupabaseClient;

        let caught: unknown;
        try {
          await registerUser(client, {
            email: 'member@example.com',
            password: 'StrongPassword123!',
          });
        } catch (err) {
          caught = err;
        }

        expect(caught).toBeInstanceOf(testCase.expectedClass);
        expect((caught as AppError).statusCode).toBe(testCase.expectedStatus);
        expect((caught as AppError).code).toBe(testCase.expectedCode);
      }
    });
  });

  describe('loginUser', () => {
    it('authenticates a user and returns session tokens, expiry, and safe user info', async () => {
      const user = createFakeUser();
      const session = createFakeSession(user);
      const signInWithPassword = vi.fn().mockResolvedValue({
        data: { user, session },
        error: null,
      });
      const client = { auth: { signInWithPassword } } as unknown as SupabaseClient;

      const result = await loginUser(
        client,
        {
          email: 'member@example.com',
          password: 'StrongPassword123!',
        },
        createAccessMockFactory(user.id),
      );

      expect(result.session).toEqual({
        accessToken: 'access.jwt.token',
        refreshToken: 'refresh-token-value',
        tokenType: 'bearer',
        expiresIn: 3600,
        expiresAt: 1800000000,
      });
      expect(result.user).toEqual({
        id: user.id,
        email: 'member@example.com',
        emailConfirmedAt: '2026-01-01T00:05:00.000Z',
        createdAt: user.created_at,
        lastSignInAt: '2026-01-02T00:00:00.000Z',
      });
    });

    it('omits refreshToken when unavailable and sets expiresAt to null if absent', () => {
      const user = createFakeUser();
      const session = createFakeSession(user, {
        refresh_token: '',
        expires_at: undefined,
      });

      const mapped = toAuthSessionData(session);
      expect(mapped).toEqual({
        accessToken: 'access.jwt.token',
        tokenType: 'bearer',
        expiresIn: 3600,
        expiresAt: null,
      });
      expect(mapped).not.toHaveProperty('refreshToken');
    });

    it('rejects missing user or missing session responses with UnauthorizedError', async () => {
      const user = createFakeUser();
      const session = createFakeSession(user);

      for (const data of [
        { user: null, session: null },
        { user, session: null },
        { user: null, session },
      ]) {
        const signInWithPassword = vi.fn().mockResolvedValue({ data, error: null });
        const client = { auth: { signInWithPassword } } as unknown as SupabaseClient;

        await expect(
          loginUser(
            client,
            { email: 'member@example.com', password: 'StrongPassword123!' },
            createAccessMockFactory(user.id),
          ),
        ).rejects.toBeInstanceOf(UnauthorizedError);
      }
    });

    it('throws ServiceUnavailableError when signInWithPassword rejects due to a network failure', async () => {
      const signInWithPassword = vi.fn().mockRejectedValue(new Error('ETIMEDOUT calling Supabase Auth'));
      const client = { auth: { signInWithPassword } } as unknown as SupabaseClient;

      let caught: unknown;
      try {
        await loginUser(
          client,
          {
            email: 'member@example.com',
            password: 'StrongPassword123!',
          },
          createAccessMockFactory('22222222-2222-4222-8222-222222222222'),
        );
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(ServiceUnavailableError);
      expect((caught as Error).message).not.toContain('ETIMEDOUT');
    });

    it('maps Supabase Auth login errors accurately', async () => {
      const cases: Array<{
        error: Partial<AuthError>;
        expectedClass: new (...args: never[]) => AppError;
        expectedStatus: number;
        expectedCode: string;
        expectedMessage: string;
      }> = [
        {
          error: { name: 'AuthApiError', status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' },
          expectedClass: UnauthorizedError,
          expectedStatus: HTTP_STATUS.UNAUTHORIZED,
          expectedCode: ERROR_CODES.UNAUTHORIZED,
          expectedMessage: 'Invalid email or password',
        },
        {
          error: { name: 'AuthApiError', status: 400, code: 'email_not_confirmed', message: 'Email not confirmed' },
          expectedClass: UnauthorizedError,
          expectedStatus: HTTP_STATUS.UNAUTHORIZED,
          expectedCode: ERROR_CODES.UNAUTHORIZED,
          expectedMessage: 'Email address has not been confirmed',
        },
        {
          error: { name: 'AuthApiError', status: 429, code: 'over_request_rate_limit', message: 'Too many requests' },
          expectedClass: AppError,
          expectedStatus: HTTP_STATUS.TOO_MANY_REQUESTS,
          expectedCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
          expectedMessage: 'Too many login attempts. Please try again later.',
        },
        {
          error: { name: 'AuthRetryableFetchError', status: 0, message: 'Network error' },
          expectedClass: ServiceUnavailableError,
          expectedStatus: HTTP_STATUS.SERVICE_UNAVAILABLE,
          expectedCode: ERROR_CODES.SERVICE_UNAVAILABLE,
          expectedMessage: 'Authentication service is temporarily unavailable',
        },
        {
          error: { name: 'AuthApiError', status: 503, code: 'unexpected_failure', message: 'Service down' },
          expectedClass: ServiceUnavailableError,
          expectedStatus: HTTP_STATUS.SERVICE_UNAVAILABLE,
          expectedCode: ERROR_CODES.SERVICE_UNAVAILABLE,
          expectedMessage: 'Authentication service is temporarily unavailable',
        },
      ];

      for (const testCase of cases) {
        const signInWithPassword = vi.fn().mockResolvedValue({
          data: { user: null, session: null },
          error: testCase.error,
        });
        const client = { auth: { signInWithPassword } } as unknown as SupabaseClient;

        let caught: unknown;
        try {
          await loginUser(
            client,
            {
              email: 'member@example.com',
              password: 'StrongPassword123!',
            },
            createAccessMockFactory('22222222-2222-4222-8222-222222222222'),
          );
        } catch (err) {
          caught = err;
        }

        expect(caught).toBeInstanceOf(testCase.expectedClass);
        expect((caught as AppError).statusCode).toBe(testCase.expectedStatus);
        expect((caught as AppError).code).toBe(testCase.expectedCode);
        expect((caught as AppError).message).toBe(testCase.expectedMessage);
      }
    });

    it('requires active-account scopedClientFactory on every loginUser call', async () => {
      const user = createFakeUser();
      const signInWithPassword = vi.fn();
      const client = { auth: { signInWithPassword } } as unknown as SupabaseClient;

      await expect(
        loginUser(
          client,
          { email: 'member@example.com', password: 'StrongPassword123!' },
          undefined as unknown as RequestScopedSupabaseClientFactory,
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
      expect(signInWithPassword).not.toHaveBeenCalled();

      await expect(
        loginUser(
          client,
          { email: 'member@example.com', password: 'StrongPassword123!' },
          createAccessMockFactory(user.id),
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });
  });

  it('throws ServiceUnavailableError when Supabase client is null', async () => {
    await expect(
      registerUser(null, { email: 'member@example.com', password: 'StrongPassword123!' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      loginUser(
        null,
        { email: 'member@example.com', password: 'StrongPassword123!' },
        createAccessMockFactory('22222222-2222-4222-8222-222222222222'),
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
  });

  it('returns safe profile info for /me without assuming portal role', () => {
    const user = createFakeUser();
    const profile = getAuthenticatedProfile(user);

    expect(profile).toEqual({
      user: {
        id: user.id,
        email: 'member@example.com',
        emailConfirmedAt: '2026-01-01T00:05:00.000Z',
        createdAt: user.created_at,
        lastSignInAt: '2026-01-02T00:00:00.000Z',
      },
      access: null,
    });
    expect(profile.user).not.toHaveProperty('role');
    expect(profile.user).not.toHaveProperty('app_metadata');
  });

  describe('DB-backed access context, logout, forgot-password, and password-update', () => {
    const configuredEnv = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_unit_test',
    });

    function createAccessClient(options: {
      staff?: { user_id: string; active: boolean } | null;
      profile?: { id: string; active: boolean } | null;
      ambassador?: { user_id: string; active: boolean } | null;
    }) {
      return {
        from: vi.fn((table: string) => {
          const data =
            table === 'photo_v2_staff'
              ? (options.staff ?? null)
              : table === 'photo_profiles'
                ? (options.profile ?? null)
                : (options.ambassador ?? null);
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
              }),
            }),
          };
        }),
      } as unknown as SupabaseClient;
    }

    it('rejects inactive accounts on login and /me with 403 ACCOUNT_INACTIVE and leaves staff role unassigned', async () => {
      const user = createFakeUser();
      const session = createFakeSession(user);
      const signInWithPassword = vi.fn().mockResolvedValue({ data: { user, session }, error: null });
      const supabaseClient = { auth: { signInWithPassword } } as unknown as SupabaseClient;

      const inactiveCustomerClient = createAccessClient({
        profile: { id: user.id, active: false },
      });
      await expect(
        loginUser(
          supabaseClient,
          { email: 'member@example.com', password: 'StrongPassword123!' },
          () => inactiveCustomerClient,
        ),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.FORBIDDEN,
        code: ERROR_CODES.ACCOUNT_INACTIVE,
      });

      const activeStaffClient = createAccessClient({
        staff: { user_id: user.id, active: true },
        profile: { id: user.id, active: true },
      });
      const staffMe = await fetchAuthenticatedProfile(user, activeStaffClient);
      expect(staffMe.access).toBeNull();
    });

    it('handles logout via GoTrue user token with timeout signal and maps upstream errors/timeouts', async () => {
      const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
      const res = await logoutUser(
        { config: configuredEnv, accessToken: 'user.jwt.token', scope: 'local' },
        fetchMock as unknown as typeof fetch,
      );
      expect(res).toEqual({ loggedOut: true });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://example-project.supabase.co/auth/v1/logout?scope=local',
        expect.objectContaining({
          method: 'POST',
          headers: {
            apikey: 'sb_publishable_unit_test',
            Authorization: 'Bearer user.jwt.token',
          },
          signal: expect.any(AbortSignal),
        }),
      );

      const expiredFetch = vi.fn(async () => new Response(null, { status: 401 }));
      await expect(
        logoutUser(
          { config: configuredEnv, accessToken: 'expired.jwt.token' },
          expiredFetch as unknown as typeof fetch,
        ),
      ).rejects.toBeInstanceOf(UnauthorizedError);

      const networkErrorFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      await expect(
        logoutUser(
          { config: configuredEnv, accessToken: 'user.jwt.token' },
          networkErrorFetch as unknown as typeof fetch,
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);

      const hangingFetch = vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Request timed out', 'AbortError'));
            });
          }),
      );
      await expect(
        logoutUser(
          { config: configuredEnv, accessToken: 'user.jwt.token', timeoutMs: 15 },
          hangingFetch as unknown as typeof fetch,
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });

    it('requests password reset without enumerating emails or cooldowns and rejects wildcard redirect origins', async () => {
      const resetPasswordForEmail = vi
        .fn()
        .mockResolvedValueOnce({
          data: {},
          error: { name: 'AuthApiError', status: 400, code: 'user_not_found', message: 'Not found' },
        })
        .mockResolvedValueOnce({
          data: {},
          error: {
            name: 'AuthApiError',
            status: 429,
            code: 'over_email_send_rate_limit',
            message: 'Cooldown active',
          },
        });
      const client = { auth: { resetPasswordForEmail } } as unknown as SupabaseClient;

      const res = await requestPasswordReset(client, configuredEnv, {
        email: 'unknown@example.com',
        redirectTo: 'http://localhost:3000/customer/auth',
      });
      expect(res).toEqual({ sent: true });
      expect(resetPasswordForEmail).toHaveBeenCalledWith('unknown@example.com', {
        redirectTo: 'http://localhost:3000/customer/auth',
      });

      const cooldownRes = await requestPasswordReset(client, configuredEnv, {
        email: 'existing@example.com',
      });
      expect(cooldownRes).toEqual({ sent: true });

      await expect(
        requestPasswordReset(client, configuredEnv, {
          email: 'member@example.com',
          redirectTo: 'https://evil.example.com/reset',
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        requestPasswordReset(client, configuredEnv, {
          email: 'member@example.com',
          redirectTo: 'http://localhost:3000//evil.example.com',
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      const wildcardEnv = parseEnv({
        NODE_ENV: 'development',
        CORS_ORIGINS: '*',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_unit_test',
      });
      await expect(
        requestPasswordReset(client, wildcardEnv, {
          email: 'member@example.com',
          redirectTo: 'https://arbitrary-redirect.example.com/reset',
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('enforces currentPassword for normal sessions, revokes temp verification sessions, supports verified recovery JWTs, and checks timeouts', async () => {
      const user = createFakeUser();
      const tempVerifySession = createFakeSession(user, {
        access_token: 'temp.verify.session.jwt',
      });
      const signInWithPassword = vi
        .fn()
        .mockResolvedValueOnce({ data: { user, session: tempVerifySession }, error: null })
        .mockResolvedValueOnce({
          data: { user: null, session: null },
          error: { name: 'AuthApiError', status: 400, code: 'invalid_credentials', message: 'Wrong password' },
        });
      const supabaseClient = { auth: { signInWithPassword } } as unknown as SupabaseClient;
      const activeClient = createAccessClient({ profile: { id: user.id, active: true } });
      const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));

      // 1. Valid currentPassword verifies, revokes temporary verification session, then updates user password
      const updated = await updateUserPassword(
        {
          config: configuredEnv,
          supabaseClient,
          scopedClient: activeClient,
          user,
          accessToken: 'active.caller.jwt.token',
          input: { currentPassword: 'OldPassword123!', newPassword: 'NewStrongPassword123!' },
        },
        fetchMock as unknown as typeof fetch,
      );
      expect(updated).toEqual({ updated: true });
      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        'https://example-project.supabase.co/auth/v1/logout?scope=local',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer temp.verify.session.jwt',
          }),
          signal: expect.any(AbortSignal),
        }),
      );
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        'https://example-project.supabase.co/auth/v1/user',
        expect.objectContaining({
          method: 'PUT',
          headers: expect.objectContaining({
            Authorization: 'Bearer active.caller.jwt.token',
          }),
          body: JSON.stringify({ password: 'NewStrongPassword123!' }),
          signal: expect.any(AbortSignal),
        }),
      );

      // 2. Wrong currentPassword throws UnauthorizedError without calling PUT /user
      const callCountBeforeWrong = fetchMock.mock.calls.length;
      await expect(
        updateUserPassword(
          {
            config: configuredEnv,
            supabaseClient,
            scopedClient: activeClient,
            user,
            accessToken: 'active.caller.jwt.token',
            input: { currentPassword: 'WrongPassword!', newPassword: 'NewStrongPassword123!' },
          },
          fetchMock as unknown as typeof fetch,
        ),
      ).rejects.toBeInstanceOf(UnauthorizedError);
      expect(fetchMock).toHaveBeenCalledTimes(callCountBeforeWrong);

      // 3. Normal password-authenticated JWT or opaque token without currentPassword is rejected (403 FORBIDDEN)
      const normalAmrJwt = createFakeJwt({
        sub: user.id,
        amr: [{ method: 'password', timestamp: 1700000000 }],
      });
      for (const token of ['opaque.nonjwt.token', normalAmrJwt]) {
        await expect(
          updateUserPassword(
            {
              config: configuredEnv,
              supabaseClient,
              scopedClient: activeClient,
              user,
              accessToken: token,
              input: { newPassword: 'NewStrongPassword123!' },
            },
            fetchMock as unknown as typeof fetch,
          ),
        ).rejects.toMatchObject({
          statusCode: HTTP_STATUS.FORBIDDEN,
          code: ERROR_CODES.FORBIDDEN,
        });
      }

      // 4. Recovery JWT bound to wrong subject is rejected (403 FORBIDDEN)
      const mismatchedRecoveryJwt = createFakeJwt({
        sub: '99999999-9999-4999-8999-999999999999',
        amr: [{ method: 'recovery', timestamp: 1700000000 }],
      });
      await expect(
        updateUserPassword(
          {
            config: configuredEnv,
            supabaseClient,
            scopedClient: activeClient,
            user,
            accessToken: mismatchedRecoveryJwt,
            input: { newPassword: 'NewStrongPassword123!' },
          },
          fetchMock as unknown as typeof fetch,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);

      // 5. Verified recovery JWT bound to user.id updates password without currentPassword
      const validRecoveryJwt = createFakeJwt({
        sub: user.id,
        amr: [{ method: 'recovery', timestamp: 1700000000 }],
      });
      const recoveryFetch = vi.fn(async () => new Response('{}', { status: 200 }));
      const recoveryRes = await updateUserPassword(
        {
          config: configuredEnv,
          supabaseClient,
          scopedClient: activeClient,
          user,
          accessToken: validRecoveryJwt,
          input: { newPassword: 'RecoveredPassword123!' },
        },
        recoveryFetch as unknown as typeof fetch,
      );
      expect(recoveryRes).toEqual({ updated: true });
      expect(recoveryFetch).toHaveBeenCalledTimes(1);
      expect(recoveryFetch).toHaveBeenCalledWith(
        'https://example-project.supabase.co/auth/v1/user',
        expect.objectContaining({
          method: 'PUT',
          headers: expect.objectContaining({
            Authorization: `Bearer ${validRecoveryJwt}`,
          }),
        }),
      );

      // 6. Inactive account blocked even with recovery JWT
      const inactiveClient = createAccessClient({ profile: { id: user.id, active: false } });
      await expect(
        updateUserPassword(
          {
            config: configuredEnv,
            supabaseClient,
            scopedClient: inactiveClient,
            user,
            accessToken: validRecoveryJwt,
            input: { newPassword: 'NewStrongPassword123!' },
          },
          fetchMock as unknown as typeof fetch,
        ),
      ).rejects.toMatchObject({
        statusCode: HTTP_STATUS.FORBIDDEN,
        code: ERROR_CODES.ACCOUNT_INACTIVE,
      });

      // 7. Timeout aborts stalled GoTrue PUT /user call with 503 ServiceUnavailableError
      const hangingUserFetch = vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Request timed out', 'AbortError'));
            });
          }),
      );
      await expect(
        updateUserPassword(
          {
            config: configuredEnv,
            supabaseClient,
            scopedClient: activeClient,
            user,
            accessToken: validRecoveryJwt,
            input: { newPassword: 'RecoveredPassword123!' },
            timeoutMs: 15,
          },
          hangingUserFetch as unknown as typeof fetch,
        ),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });

    it('redacts currentPassword and newPassword fields in Pino logger output', async () => {
      const { default: pino } = await import('pino');
      const { REDACTED_FIELDS } = await import('../../src/config/logger');
      const chunks: string[] = [];
      const stream = new Writable({
        write(chunk, _encoding, callback) {
          chunks.push(chunk.toString());
          callback();
        },
      });
      const logger = pino(
        {
          level: 'info',
          redact: { paths: REDACTED_FIELDS, censor: '[REDACTED]' },
        },
        stream,
      );

      logger.info(
        {
          currentPassword: 'SecretOldPassword123!',
          newPassword: 'SecretNewPassword123!',
          body: {
            currentPassword: 'SecretOldPassword123!',
            newPassword: 'SecretNewPassword123!',
          },
          req: {
            body: {
              currentPassword: 'SecretOldPassword123!',
              newPassword: 'SecretNewPassword123!',
            },
          },
        },
        'password update check',
      );

      const output = chunks.join('');
      expect(REDACTED_FIELDS).toEqual(
        expect.arrayContaining([
          'currentPassword',
          'newPassword',
          'body.currentPassword',
          'body.newPassword',
          'req.body.currentPassword',
          'req.body.newPassword',
        ]),
      );
      expect(output).not.toContain('SecretOldPassword123!');
      expect(output).not.toContain('SecretNewPassword123!');
      expect(output).toContain('[REDACTED]');
    });

    it('rejects self-service password updates for active Ambassadors (normal and recovery sessions)', async () => {
      const user = createFakeUser();
      const signInWithPassword = vi.fn();
      const supabaseClient = { auth: { signInWithPassword } } as unknown as SupabaseClient;
      const ambassadorClient = createAccessClient({
        profile: { id: user.id, active: true },
        ambassador: { user_id: user.id, active: true },
      });
      const fetchMock = vi.fn();
      const recoveryJwt = createFakeJwt({
        sub: user.id,
        amr: [{ method: 'recovery', timestamp: 1700000000 }],
      });

      await expect(
        updateUserPassword(
          {
            config: configuredEnv,
            supabaseClient,
            scopedClient: ambassadorClient,
            user,
            accessToken: 'ambassador.jwt.token',
            input: { currentPassword: 'OldPassword123!', newPassword: 'NewStrongPassword123!' },
          },
          fetchMock as unknown as typeof fetch,
        ),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

      await expect(
        updateUserPassword(
          {
            config: configuredEnv,
            supabaseClient,
            scopedClient: ambassadorClient,
            user,
            accessToken: recoveryJwt,
            input: { newPassword: 'RecoveredPassword123!' },
          },
          fetchMock as unknown as typeof fetch,
        ),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

      expect(signInWithPassword).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
