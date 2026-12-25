import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import pino from 'pino';
import { Writable } from 'node:stream';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { requestScopedClientRef, factoryCalls } = vi.hoisted(() => ({
  requestScopedClientRef: { current: null as SupabaseClient | null },
  factoryCalls: vi.fn<(token: string) => void>(),
}));

vi.mock('../../src/config/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/config/supabase')>();
  return {
    ...actual,
    createRequestScopedSupabaseClientFactory: () => {
      return (verifiedAccessToken: string) => {
        factoryCalls(verifiedAccessToken);
        return requestScopedClientRef.current;
      };
    },
  };
});

import { createApp } from '../../src/app';
import { parseEnv } from '../../src/config/env';
import { REDACTED_FIELDS } from '../../src/config/logger';

function createScopedAccessMock(options: {
  userId?: string;
  staff?: { user_id: string; active: boolean } | null;
  profile?: { id: string; active: boolean } | null;
  ambassador?: { user_id: string; active: boolean } | null;
} = {}): SupabaseClient {
  const uid = options.userId ?? '33333333-3333-4333-8333-333333333333';
  return {
    from: vi.fn((table: string) => {
      const data =
        table === 'photo_v2_staff'
          ? (options.staff ?? null)
          : table === 'photo_profiles'
            ? (options.profile === undefined ? { id: uid, active: true } : options.profile)
            : table === 'photo_ambassadors'
              ? (options.ambassador ?? null)
              : null;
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

function createConfiguredEnv(logLevel: 'silent' | 'info' = 'silent') {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_auth_test_key',
    LOG_LEVEL: logLevel,
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    app_metadata: { provider: 'email' },
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'photographer@example.com',
    email_confirmed_at: '2026-01-01T00:05:00.000Z',
    last_sign_in_at: '2026-01-02T00:00:00.000Z',
    ...overrides,
  };
}

function createFakeSession(user: User): Session {
  return {
    access_token: 'mock-access-jwt-token-secret',
    refresh_token: 'mock-refresh-token-secret',
    expires_in: 3600,
    expires_at: 1800000000,
    token_type: 'bearer',
    user,
  };
}

function createLogCapture() {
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
  return {
    logger,
    getLogs: () => chunks.join(''),
  };
}

describe('Phase 1 Authentication API (/api/v1/auth)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = createScopedAccessMock();
    factoryCalls.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('POST /api/v1/auth/register', () => {
    it('registers a new user and handles pending email confirmation without manual profile writes', async () => {
      const config = createConfiguredEnv();
      const { logger, getLogs } = createLogCapture();
      const user = createFakeUser({ email_confirmed_at: undefined, last_sign_in_at: undefined });
      const signUp = vi.fn().mockResolvedValue({
        data: { user, session: null },
        error: null,
      });
      const from = vi.fn();
      const supabaseClient = { auth: { signUp }, from } as unknown as SupabaseClient;

      const app = createApp({ config, logger, supabaseClient });
      const password = 'SuperSecretPassword123!';

      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: '  Photographer@Example.com  ', password });

      expect(response.status).toBe(201);
      expect(signUp).toHaveBeenCalledWith({
        email: 'photographer@example.com',
        password,
      });
      expect(from).not.toHaveBeenCalled();

      expect(response.body).toMatchObject({
        success: true,
        message: 'Registration successful. Please check your email to confirm your account.',
        data: {
          requiresEmailConfirmation: true,
          session: null,
          user: {
            id: user.id,
            email: 'photographer@example.com',
            emailConfirmedAt: null,
          },
        },
      });

      expect(JSON.stringify(response.body)).not.toContain(password);
      expect(getLogs()).not.toContain(password);
    });

    it('returns active session when Supabase returns user and session on registration', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const session = createFakeSession(user);
      const signUp = vi.fn().mockResolvedValue({
        data: { user, session },
        error: null,
      });
      const supabaseClient = { auth: { signUp } } as unknown as SupabaseClient;

      const app = createApp({ config, supabaseClient });
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });

      expect(response.status).toBe(201);
      expect(response.body.data.requiresEmailConfirmation).toBe(false);
      expect(response.body.data.session).toEqual({
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        tokenType: 'bearer',
        expiresIn: 3600,
        expiresAt: 1800000000,
      });
    });

    it('returns 422 VALIDATION_ERROR for invalid email or short password', async () => {
      const config = createConfiguredEnv();
      const signUp = vi.fn();
      const supabaseClient = { auth: { signUp } } as unknown as SupabaseClient;
      const app = createApp({ config, supabaseClient });

      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'not-an-email', password: 'short' });

      expect(response.status).toBe(422);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(response.body.error.details)).toBe(true);
      expect(response.body.error.details.length).toBeGreaterThanOrEqual(2);
      expect(signUp).not.toHaveBeenCalled();
    });

    it('forwards optional validated name and phone metadata to Supabase signup trigger and rejects invalid profile fields', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const signUp = vi.fn().mockResolvedValue({
        data: { user, session: null },
        error: null,
      });
      const from = vi.fn();
      const supabaseClient = { auth: { signUp }, from } as unknown as SupabaseClient;
      const app = createApp({ config, supabaseClient });

      const okRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'photographer@example.com',
          password: 'ValidPassword123!',
          name: '  Aarav Sharma  ',
          phone: ' +91 98450 00000 ',
        });

      expect(okRes.status).toBe(201);
      expect(signUp).toHaveBeenCalledWith({
        email: 'photographer@example.com',
        password: 'ValidPassword123!',
        options: {
          data: {
            name: 'Aarav Sharma',
            phone: '+91 98450 00000',
          },
        },
      });
      expect(from).not.toHaveBeenCalled();

      const invalidMetaRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'photographer@example.com',
          password: 'ValidPassword123!',
          name: 'A',
          phone: '123',
        });

      expect(invalidMetaRes.status).toBe(422);
      expect(invalidMetaRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(signUp).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('authenticates valid credentials and returns tokens, expiry, and safe user info', async () => {
      const config = createConfiguredEnv();
      const { logger, getLogs } = createLogCapture();
      const user = createFakeUser();
      const session = createFakeSession(user);
      const signInWithPassword = vi.fn().mockResolvedValue({
        data: { user, session },
        error: null,
      });
      const supabaseClient = { auth: { signInWithPassword } } as unknown as SupabaseClient;

      const app = createApp({ config, logger, supabaseClient });
      const password = 'LoginPasswordSecret123!';

      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        data: {
          user: {
            id: user.id,
            email: 'photographer@example.com',
            emailConfirmedAt: user.email_confirmed_at,
          },
          session: {
            accessToken: session.access_token,
            refreshToken: session.refresh_token,
            tokenType: 'bearer',
            expiresIn: 3600,
            expiresAt: 1800000000,
          },
        },
      });

      expect(JSON.stringify(response.body)).not.toContain(password);
      expect(getLogs()).not.toContain(password);
      expect(getLogs()).not.toContain(session.access_token);
      expect(getLogs()).not.toContain(session.refresh_token);
    });

    it('rejects invalid login credentials with 401 UNAUTHORIZED', async () => {
      const config = createConfiguredEnv();
      const signInWithPassword = vi.fn().mockResolvedValue({
        data: { user: null, session: null },
        error: { name: 'AuthApiError', status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' },
      });
      const supabaseClient = { auth: { signInWithPassword } } as unknown as SupabaseClient;

      const app = createApp({ config, supabaseClient });
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'WrongPassword!' });

      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Invalid email or password',
        },
      });
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('rejects missing Bearer token with 401 UNAUTHORIZED', async () => {
      const config = createConfiguredEnv();
      const getUser = vi.fn();
      const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
      const app = createApp({ config, supabaseClient });

      const response = await request(app).get('/api/v1/auth/me');

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
      expect(getUser).not.toHaveBeenCalled();
    });

    it('rejects malformed Bearer token with 401 UNAUTHORIZED', async () => {
      const config = createConfiguredEnv();
      const getUser = vi.fn();
      const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
      const app = createApp({ config, supabaseClient });

      const response = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Basic dXNlcjpwYXNz');

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
      expect(getUser).not.toHaveBeenCalled();
    });

    it('rejects invalid or expired token without leaking token in logs or response', async () => {
      const config = createConfiguredEnv();
      const { logger, getLogs } = createLogCapture();
      const token = 'secret-expired-jwt-token-999';
      const getUser = vi.fn().mockResolvedValue({
        data: { user: null },
        error: { name: 'AuthApiError', status: 401, message: 'invalid JWT' },
      });
      const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
      const app = createApp({ config, logger, supabaseClient });

      const response = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
      expect(JSON.stringify(response.body)).not.toContain(token);
      expect(getLogs()).not.toContain(token);
    });

    it('returns verified user safe profile info on valid Bearer token without token leakage', async () => {
      const config = createConfiguredEnv();
      const { logger, getLogs } = createLogCapture();
      const token = 'verified-jwt-access-token-12345';
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({
        data: { user },
        error: null,
      });
      const supabaseClient = { auth: { getUser } } as unknown as SupabaseClient;
      const app = createApp({ config, logger, supabaseClient });

      const response = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(getUser).toHaveBeenCalledWith(token);
      expect(response.body).toMatchObject({
        success: true,
        data: {
          user: {
            id: user.id,
            email: 'photographer@example.com',
            emailConfirmedAt: user.email_confirmed_at,
            createdAt: user.created_at,
            lastSignInAt: user.last_sign_in_at,
          },
        },
      });
      expect(response.body.data.user).not.toHaveProperty('role');
      expect(JSON.stringify(response.body)).not.toContain(token);
      expect(getLogs()).not.toContain(token);
      expect(getLogs()).not.toContain(config.supabase.publishableKey!);
    });
  });

  describe('Supabase unavailable handling', () => {
    it('returns 503 SERVICE_UNAVAILABLE on auth endpoints when Supabase is not configured', async () => {
      const config = parseEnv({ NODE_ENV: 'test', CORS_ORIGINS: 'http://localhost:3000' });
      const app = createApp({ config });

      const registerRes = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'user@example.com', password: 'ValidPassword123!' });
      expect(registerRes.status).toBe(503);
      expect(registerRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'user@example.com', password: 'ValidPassword123!' });
      expect(loginRes.status).toBe(503);
      expect(loginRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

      const meRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer some.jwt.token');
      expect(meRes.status).toBe(503);
      expect(meRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
    });

    it('returns 503 SERVICE_UNAVAILABLE on network failures during registration and login without leaking secrets', async () => {
      const config = createConfiguredEnv('info');
      const { logger, getLogs } = createLogCapture();
      const signUp = vi.fn().mockRejectedValue(new Error('ECONNREFUSED https://secret-host.internal'));
      const signInWithPassword = vi.fn().mockRejectedValue(new Error('ETIMEDOUT upstream auth'));
      const supabaseClient = {
        auth: { signUp, signInWithPassword },
      } as unknown as SupabaseClient;

      const app = createApp({ config, logger, supabaseClient });
      const password = 'NetworkFailurePassword123!';

      const registerRes = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'photographer@example.com', password });

      expect(registerRes.status).toBe(503);
      expect(registerRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(JSON.stringify(registerRes.body)).not.toContain('ECONNREFUSED');
      expect(JSON.stringify(registerRes.body)).not.toContain(password);

      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password });

      expect(loginRes.status).toBe(503);
      expect(loginRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(JSON.stringify(loginRes.body)).not.toContain('ETIMEDOUT');
      expect(JSON.stringify(loginRes.body)).not.toContain(password);

      expect(getLogs()).not.toContain(password);
    });
  });

  describe('Missing user/session and Supabase Auth error mappings', () => {
    it('returns 503 when signup returns null user and 401 when login returns null session', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const signUp = vi.fn().mockResolvedValue({ data: { user: null, session: null }, error: null });
      const signInWithPassword = vi.fn().mockResolvedValue({
        data: { user, session: null },
        error: null,
      });
      const supabaseClient = {
        auth: { signUp, signInWithPassword },
      } as unknown as SupabaseClient;

      const app = createApp({ config, supabaseClient });

      const registerRes = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      expect(registerRes.status).toBe(503);
      expect(registerRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      expect(loginRes.status).toBe(401);
      expect(loginRes.body.error.code).toBe('UNAUTHORIZED');
    });

    it('maps Supabase Auth conflict, weak password, unconfirmed email, and upstream rate-limit errors', async () => {
      const config = createConfiguredEnv();
      const signUp = vi
        .fn()
        .mockResolvedValueOnce({
          data: { user: null, session: null },
          error: { name: 'AuthApiError', status: 422, code: 'user_already_exists', message: 'Exists' },
        })
        .mockResolvedValueOnce({
          data: { user: null, session: null },
          error: { name: 'AuthApiError', status: 422, code: 'weak_password', message: 'Weak' },
        });
      const signInWithPassword = vi
        .fn()
        .mockResolvedValueOnce({
          data: { user: null, session: null },
          error: { name: 'AuthApiError', status: 400, code: 'email_not_confirmed', message: 'Unconfirmed' },
        })
        .mockResolvedValueOnce({
          data: { user: null, session: null },
          error: { name: 'AuthApiError', status: 429, code: 'over_request_rate_limit', message: 'Rate limited' },
        });
      const supabaseClient = {
        auth: { signUp, signInWithPassword },
      } as unknown as SupabaseClient;

      const app = createApp({ config, supabaseClient });

      const duplicateRes = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      expect(duplicateRes.status).toBe(409);
      expect(duplicateRes.body.error.code).toBe('CONFLICT');

      const weakRes = await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      expect(weakRes.status).toBe(422);
      expect(weakRes.body.error.code).toBe('VALIDATION_ERROR');

      const unconfirmedRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      expect(unconfirmedRes.status).toBe(401);
      expect(unconfirmedRes.body.error.code).toBe('UNAUTHORIZED');
      expect(unconfirmedRes.body.error.message).toBe('Email address has not been confirmed');

      const upstreamRateLimitRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      expect(upstreamRateLimitRes.status).toBe(429);
      expect(upstreamRateLimitRes.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('Authentication rate limiting (isolated per app instance)', () => {
    it('enforces dedicated auth and password-reset rate limits without blocking public catalogue or health', async () => {
      const config = parseEnv({
        NODE_ENV: 'test',
        CORS_ORIGINS: 'http://localhost:3000',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_auth_rate_limit_key',
        RATE_LIMIT_WINDOW_MS: '60000',
        RATE_LIMIT_MAX_REQUESTS: '10',
        AUTH_RATE_LIMIT_MAX_REQUESTS: '2',
        PASSWORD_RESET_RATE_LIMIT_MAX_REQUESTS: '1',
        HEALTH_RATE_LIMIT_MAX_REQUESTS: '5',
      });

      const user = createFakeUser();
      const session = createFakeSession(user);
      const signInWithPassword = vi.fn().mockResolvedValue({
        data: { user, session },
        error: null,
      });
      const resetPasswordForEmail = vi.fn().mockResolvedValue({ data: {}, error: null });
      const catalogueChain = {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 }),
            }),
          }),
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      };
      const from = vi.fn().mockReturnValue(catalogueChain);
      const supabaseClient = {
        auth: { signInWithPassword, resetPasswordForEmail },
        from,
      } as unknown as SupabaseClient;
      const app = createApp({ config, supabaseClient });

      const first = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      const second = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      const thirdLogin = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      const rateLimitedPassword = await request(app)
        .patch('/api/v1/auth/password')
        .set('Authorization', 'Bearer some.jwt.token')
        .send({ currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' });

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(thirdLogin.status).toBe(429);
      expect(thirdLogin.body).toMatchObject({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
        },
      });
      expect(rateLimitedPassword.status).toBe(429);
      expect(rateLimitedPassword.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(signInWithPassword).toHaveBeenCalledTimes(2);

      // Dedicated forgot-password limiter enforces PASSWORD_RESET_RATE_LIMIT_MAX_REQUESTS=1
      const reset1 = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'photographer@example.com' });
      const reset2 = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'photographer@example.com' });
      expect(reset1.status).toBe(200);
      expect(reset2.status).toBe(429);
      expect(reset2.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

      // Exhausting auth limit must not block public catalogue or health endpoints
      const catalogueRes = await request(app).get('/api/v1/catalogue');
      expect(catalogueRes.status).toBe(200);

      const healthRes = await request(app).get('/api/v1/health');
      expect(healthRes.status).toBe(200);
      expect(healthRes.body.data.checks.database).toBe('connected');
    });
  });

  describe('Task 2 & 2.2 RBAC active-status, session isolation, and auth endpoints', () => {
    function createJwtWithClaims(payload: Record<string, unknown>): string {
      const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
      const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
      return `${header}.${body}.sig`;
    }

    it('returns DB access context on login and /me, blocks inactive accounts (403), and leaves staff role unassigned', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const session = createFakeSession(user);
      const signInWithPassword = vi.fn().mockResolvedValue({ data: { user, session }, error: null });
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const app = createApp({
        config,
        supabaseClient: { auth: { signInWithPassword, getUser } } as unknown as SupabaseClient,
      });

      // Inactive profile on login & /me -> 403 ACCOUNT_INACTIVE
      requestScopedClientRef.current = createScopedAccessMock({
        userId: user.id,
        profile: { id: user.id, active: false },
      });

      const inactiveLoginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      expect(inactiveLoginRes.status).toBe(403);
      expect(inactiveLoginRes.body.error.code).toBe('ACCOUNT_INACTIVE');

      const inactiveMeRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer active.jwt.token');
      expect(inactiveMeRes.status).toBe(403);
      expect(inactiveMeRes.body.error.code).toBe('ACCOUNT_INACTIVE');

      // Active ambassador gets access.role = 'ambassador'
      requestScopedClientRef.current = createScopedAccessMock({
        userId: user.id,
        profile: { id: user.id, active: true },
        ambassador: { user_id: user.id, active: true },
      });
      const ambMeRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer active.jwt.token');
      expect(ambMeRes.status).toBe(200);
      expect(ambMeRes.body.data.access).toEqual({
        userId: user.id,
        role: 'ambassador',
        active: true,
        profileId: user.id,
      });

      // Active photo_staff keeps access = null (never guesses admin or manufacturer)
      requestScopedClientRef.current = createScopedAccessMock({
        userId: user.id,
        staff: { user_id: user.id, active: true },
        profile: { id: user.id, active: true },
      });
      const staffMeRes = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer active.jwt.token');
      expect(staffMeRes.status).toBe(200);
      expect(staffMeRes.body.data.access).toBeNull();
    });

    it('handles POST /api/v1/auth/logout with verified JWT without leaking token', async () => {
      const config = createConfiguredEnv('info');
      const { logger, getLogs } = createLogCapture();
      const user = createFakeUser();
      const token = 'logout-secret-jwt-token';
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
      vi.stubGlobal('fetch', fetchMock);

      const app = createApp({
        config,
        logger,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      const unauthRes = await request(app).post('/api/v1/auth/logout');
      expect(unauthRes.status).toBe(401);

      const okRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${token}`)
        .send({ scope: 'global' });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data).toEqual({ loggedOut: true });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://example-project.supabase.co/auth/v1/logout?scope=global',
        expect.objectContaining({
          method: 'POST',
          headers: {
            apikey: 'sb_publishable_auth_test_key',
            Authorization: `Bearer ${token}`,
          },
          signal: expect.any(AbortSignal),
        }),
      );
      expect(getLogs()).not.toContain(token);
      expect(getLogs()).not.toContain(config.supabase.publishableKey!);
    });

    it('handles POST /api/v1/auth/forgot-password with validation, non-wildcard redirect allowlist, and cooldown masking', async () => {
      const config = createConfiguredEnv();
      const resetPasswordForEmail = vi
        .fn()
        .mockResolvedValueOnce({ data: {}, error: null })
        .mockResolvedValueOnce({
          data: {},
          error: {
            name: 'AuthApiError',
            status: 429,
            code: 'over_email_send_rate_limit',
            message: 'Email cooldown',
          },
        });
      const app = createApp({
        config,
        supabaseClient: { auth: { resetPasswordForEmail } } as unknown as SupabaseClient,
      });

      const invalidEmailRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'not-valid' });
      expect(invalidEmailRes.status).toBe(422);

      const disallowedRedirectRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'user@example.com', redirectTo: 'https://evil.example.com/reset' });
      expect(disallowedRedirectRes.status).toBe(422);

      const okRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({
          email: '  USER@Example.com ',
          redirectTo: 'http://localhost:3000/customer/auth',
        });
      expect(okRes.status).toBe(200);
      expect(okRes.body.data).toEqual({ sent: true });
      expect(resetPasswordForEmail).toHaveBeenCalledWith('user@example.com', {
        redirectTo: 'http://localhost:3000/customer/auth',
      });

      // Upstream GoTrue email cooldown returns generic 200 without revealing email existence
      const cooldownRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'existing@example.com' });
      expect(cooldownRes.status).toBe(200);
      expect(cooldownRes.body.data).toEqual({ sent: true });

      // Wildcard CORS_ORIGINS='*' must not permit arbitrary redirectTo origins
      const wildcardApp = createApp({
        config: parseEnv({
          NODE_ENV: 'development',
          CORS_ORIGINS: '*',
          SUPABASE_URL: 'https://example-project.supabase.co',
          SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_auth_test_key',
        }),
        supabaseClient: { auth: { resetPasswordForEmail } } as unknown as SupabaseClient,
      });
      const wildcardRedirectRes = await request(wildcardApp)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'user@example.com', redirectTo: 'https://phishing.example.com/reset' });
      expect(wildcardRedirectRes.status).toBe(422);
    });

    it('handles PATCH /api/v1/auth/password securely across normal, wrong, recovery, and logging checks', async () => {
      const config = createConfiguredEnv('info');
      const { logger, getLogs } = createLogCapture();
      const user = createFakeUser();
      const verificationSession = createFakeSession(user);
      const token = 'password-update-secret-jwt';
      const normalAmrToken = createJwtWithClaims({
        sub: user.id,
        amr: [{ method: 'password', timestamp: 1700000000 }],
      });
      const recoveryAmrToken = createJwtWithClaims({
        sub: user.id,
        amr: [{ method: 'recovery', timestamp: 1700000000 }],
      });

      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const signInWithPassword = vi
        .fn()
        .mockResolvedValueOnce({ data: { user, session: verificationSession }, error: null })
        .mockResolvedValueOnce({
          data: { user: null, session: null },
          error: { name: 'AuthApiError', status: 400, code: 'invalid_credentials', message: 'Wrong password' },
        });
      const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);

      const app = createApp({
        config,
        logger,
        supabaseClient: { auth: { getUser, signInWithPassword } } as unknown as SupabaseClient,
      });

      const unauthRes = await request(app)
        .patch('/api/v1/auth/password')
        .send({ currentPassword: 'OldPassword123!', newPassword: 'BrandNewPassword123!' });
      expect(unauthRes.status).toBe(401);

      // Normal session omitting currentPassword is rejected (403 FORBIDDEN)
      const missingCurrentRes = await request(app)
        .patch('/api/v1/auth/password')
        .set('Authorization', `Bearer ${normalAmrToken}`)
        .send({ newPassword: 'BrandNewPassword123!' });
      expect(missingCurrentRes.status).toBe(403);
      expect(missingCurrentRes.body.error.code).toBe('FORBIDDEN');

      const samePasswordRes = await request(app)
        .patch('/api/v1/auth/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPassword: 'SamePassword123!', newPassword: 'SamePassword123!' });
      expect(samePasswordRes.status).toBe(422);

      // Valid currentPassword succeeds, revokes temp session, and redacts secrets from logs
      const newPassword = 'BrandNewPassword123!';
      const currentPassword = 'OldSecretPassword123!';
      const okRes = await request(app)
        .patch('/api/v1/auth/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPassword, newPassword });

      expect(okRes.status).toBe(200);
      expect(okRes.body.data).toEqual({ updated: true });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://example-project.supabase.co/auth/v1/logout?scope=local',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: `Bearer ${verificationSession.access_token}`,
          }),
        }),
      );

      // Wrong currentPassword returns 401
      const wrongRes = await request(app)
        .patch('/api/v1/auth/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ currentPassword: 'WrongPassword123!', newPassword: 'BrandNewPassword123!' });
      expect(wrongRes.status).toBe(401);

      // Verified recovery JWT updates password without currentPassword
      const recoveryRes = await request(app)
        .patch('/api/v1/auth/password')
        .set('Authorization', `Bearer ${recoveryAmrToken}`)
        .send({ newPassword: 'RecoveryUpdatedPassword123!' });
      expect(recoveryRes.status).toBe(200);
      expect(recoveryRes.body.data).toEqual({ updated: true });

      expect(getLogs()).not.toContain(currentPassword);
      expect(getLogs()).not.toContain(newPassword);
      expect(getLogs()).not.toContain(token);
      expect(getLogs()).not.toContain(recoveryAmrToken);
      expect(JSON.stringify(okRes.body)).not.toContain(newPassword);
    });

    it('blocks PATCH /api/v1/auth/password for active Ambassadors with 403 FORBIDDEN', async () => {
      const config = createConfiguredEnv('silent');
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const signInWithPassword = vi.fn();
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      requestScopedClientRef.current = createScopedAccessMock({
        userId: user.id,
        profile: { id: user.id, active: true },
        ambassador: { user_id: user.id, active: true },
      });

      const app = createApp({
        config,
        supabaseClient: { auth: { getUser, signInWithPassword } } as unknown as SupabaseClient,
      });

      const res = await request(app)
        .patch('/api/v1/auth/password')
        .set('Authorization', 'Bearer ambassador.jwt.token')
        .send({
          currentPassword: 'OldSecretPassword123!',
          newPassword: 'BrandNewPassword123!',
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(signInWithPassword).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('keeps shared singleton anonymous for public /catalogue and /health across simultaneous logins and signup', async () => {
      const config = parseEnv({
        NODE_ENV: 'test',
        CORS_ORIGINS: 'http://localhost:3000',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_anon_check_key',
        LOG_LEVEL: 'silent',
      });

      const userA = createFakeUser({
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        email: 'usera@example.com',
      });
      const userB = createFakeUser({
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        email: 'userb@example.com',
      });
      const userC = createFakeUser({
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        email: 'userc@example.com',
      });

      const restAuthHeaders: string[] = [];
      const fetchSpy = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const headers = new Headers(init?.headers);

        if (url.includes('/auth/v1/token')) {
          const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { email?: string };
          const targetUser = parsedBody.email === userA.email ? userA : userB;
          const jwt =
            targetUser.id === userA.id ? 'user-a.secret.jwt.token' : 'user-b.secret.jwt.token';
          return new Response(
            JSON.stringify({
              access_token: jwt,
              token_type: 'bearer',
              expires_in: 3600,
              refresh_token: `refresh-${targetUser.id}`,
              user: targetUser,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }

        if (url.includes('/auth/v1/signup')) {
          return new Response(
            JSON.stringify({
              access_token: 'user-c.signup.jwt.token',
              token_type: 'bearer',
              expires_in: 3600,
              refresh_token: 'refresh-user-c',
              user: userC,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }

        if (url.includes('/rest/v1/photo_catalogue') || url.includes('/rest/v1/photo_v2_inventory')) {
          const authHeader = headers.get('authorization') ?? '';
          restAuthHeaders.push(authHeader);
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Content-Range': '0-0/0',
            },
          });
        }

        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      vi.stubGlobal('fetch', fetchSpy);

      // Instantiate app WITHOUT an injected supabaseClient so real ephemeral + shared clients run
      const app = createApp({ config });

      const [loginARes, loginBRes, registerCRes] = await Promise.all([
        request(app)
          .post('/api/v1/auth/login')
          .send({ email: userA.email, password: 'PasswordA123!' }),
        request(app)
          .post('/api/v1/auth/login')
          .send({ email: userB.email, password: 'PasswordB123!' }),
        request(app)
          .post('/api/v1/auth/register')
          .send({ email: userC.email, password: 'PasswordC123!' }),
      ]);

      expect(loginARes.status).toBe(200);
      expect(loginARes.body.data.session.accessToken).toBe('user-a.secret.jwt.token');
      expect(loginBRes.status).toBe(200);
      expect(loginBRes.body.data.session.accessToken).toBe('user-b.secret.jwt.token');
      expect(registerCRes.status).toBe(201);
      expect(registerCRes.body.data.session.accessToken).toBe('user-c.signup.jwt.token');

      const catalogueRes = await request(app).get('/api/v1/catalogue');
      const healthRes = await request(app).get('/api/v1/health');

      expect(catalogueRes.status).toBe(200);
      expect(healthRes.status).toBe(200);
      expect(healthRes.body.data.checks.database).toBe('connected');
      expect(restAuthHeaders.length).toBeGreaterThanOrEqual(2);
      for (const header of restAuthHeaders) {
        expect(header).toBe(`Bearer ${config.supabase.publishableKey}`);
        expect(header).not.toContain('user-a');
        expect(header).not.toContain('user-b');
        expect(header).not.toContain('user-c');
      }
    });

    it('isolates POST /api/v1/auth/logout from general API rate limits', async () => {
      const config = parseEnv({
        NODE_ENV: 'test',
        CORS_ORIGINS: 'http://localhost:3000',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_logout_rate_key',
        RATE_LIMIT_MAX_REQUESTS: '2',
        AUTH_RATE_LIMIT_MAX_REQUESTS: '5',
        LOG_LEVEL: 'silent',
      });

      const user = createFakeUser({ email: 'logout.ratelimit@example.com' });
      const supabaseClient = {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
        },
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 }),
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      } as unknown as SupabaseClient;

      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
      );

      const app = createApp({ config, supabaseClient });

      // Exhaust the general API limiter
      expect((await request(app).get('/api/v1/catalogue')).status).toBe(200);
      expect((await request(app).get('/api/v1/catalogue')).status).toBe(200);
      expect((await request(app).get('/api/v1/catalogue')).status).toBe(429);

      // Logout still succeeds because it uses the dedicated auth limiter, not rateLimiters.api
      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', 'Bearer valid.jwt.token');
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.data).toEqual({ loggedOut: true });
    });
  });
});
