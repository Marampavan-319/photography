import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import pino from 'pino';
import { Writable } from 'node:stream';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';
import { parseEnv } from '../../src/config/env';
import { REDACTED_FIELDS } from '../../src/config/logger';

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
    it('enforces the API rate limit on /api/v1/auth/* while preserving the health rate limit policy', async () => {
      const config = parseEnv({
        NODE_ENV: 'test',
        CORS_ORIGINS: 'http://localhost:3000',
        SUPABASE_URL: 'https://example-project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_auth_rate_limit_key',
        RATE_LIMIT_WINDOW_MS: '60000',
        RATE_LIMIT_MAX_REQUESTS: '2',
        HEALTH_RATE_LIMIT_MAX_REQUESTS: '5',
      });

      const user = createFakeUser();
      const session = createFakeSession(user);
      const signInWithPassword = vi.fn().mockResolvedValue({
        data: { user, session },
        error: null,
      });
      const from = vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      });
      const supabaseClient = { auth: { signInWithPassword }, from } as unknown as SupabaseClient;
      const app = createApp({ config, supabaseClient });

      const first = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      const second = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });
      const third = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'photographer@example.com', password: 'ValidPassword123!' });

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(third.status).toBe(429);
      expect(third.body).toMatchObject({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
        },
      });
      expect(signInWithPassword).toHaveBeenCalledTimes(2);

      const healthRes = await request(app).get('/api/v1/health');
      expect(healthRes.status).toBe(200);
      expect(healthRes.body.data.checks.database).toBe('connected');
    });
  });
});
