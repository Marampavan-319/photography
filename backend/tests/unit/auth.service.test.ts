import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES, HTTP_STATUS } from '../../src/constants/http';
import {
  getAuthenticatedProfile,
  loginUser,
  registerUser,
  toAuthSessionData,
} from '../../src/services/auth.service';
import {
  AppError,
  BadRequestError,
  ConflictError,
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

      const result = await loginUser(client, {
        email: 'member@example.com',
        password: 'StrongPassword123!',
      });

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
          loginUser(client, { email: 'member@example.com', password: 'StrongPassword123!' }),
        ).rejects.toBeInstanceOf(UnauthorizedError);
      }
    });

    it('throws ServiceUnavailableError when signInWithPassword rejects due to a network failure', async () => {
      const signInWithPassword = vi.fn().mockRejectedValue(new Error('ETIMEDOUT calling Supabase Auth'));
      const client = { auth: { signInWithPassword } } as unknown as SupabaseClient;

      let caught: unknown;
      try {
        await loginUser(client, {
          email: 'member@example.com',
          password: 'StrongPassword123!',
        });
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
          await loginUser(client, {
            email: 'member@example.com',
            password: 'StrongPassword123!',
          });
        } catch (err) {
          caught = err;
        }

        expect(caught).toBeInstanceOf(testCase.expectedClass);
        expect((caught as AppError).statusCode).toBe(testCase.expectedStatus);
        expect((caught as AppError).code).toBe(testCase.expectedCode);
        expect((caught as AppError).message).toBe(testCase.expectedMessage);
      }
    });
  });

  it('throws ServiceUnavailableError when Supabase client is null', async () => {
    await expect(
      registerUser(null, { email: 'member@example.com', password: 'StrongPassword123!' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(
      loginUser(null, { email: 'member@example.com', password: 'StrongPassword123!' }),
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
    });
    expect(profile.user).not.toHaveProperty('role');
    expect(profile.user).not.toHaveProperty('app_metadata');
  });
});
