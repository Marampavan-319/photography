import type { SupabaseClient, User } from '@supabase/supabase-js';
import express, { type NextFunction, type Request, type Response } from 'express';
import pino from 'pino';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { ERROR_CODES, HTTP_STATUS } from '../../src/constants/http';
import {
  createRequireRoleMiddleware,
  createRoleGuard,
  requireRole,
} from '../../src/middleware/authorize';
import { createErrorHandler } from '../../src/middleware/errorHandler';
import {
  isPortalRole,
  PORTAL_ROLES,
  type AccessContextResolver,
  type PortalRole,
  type VerifiedAccessContext,
} from '../../src/types/auth';
import {
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../../src/utils/AppError';

function createFakeUser(id = '11111111-1111-4111-8111-111111111111'): User {
  return {
    id,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'user@example.com',
    email_confirmed_at: '2026-01-01T00:05:00.000Z',
    last_sign_in_at: '2026-01-02T00:00:00.000Z',
  };
}

function createFakeSupabaseClient(): SupabaseClient {
  return {} as SupabaseClient;
}

function createContext(overrides: Partial<VerifiedAccessContext> = {}): VerifiedAccessContext {
  return {
    userId: '11111111-1111-4111-8111-111111111111',
    role: 'customer',
    active: true,
    profileId: 'prof-1111',
    ...overrides,
  };
}

function buildAuthenticatedRequest(
  user = createFakeUser(),
  accessContext?: VerifiedAccessContext,
): Request {
  return {
    user,
    supabase: createFakeSupabaseClient(),
    ...(accessContext ? { accessContext } : {}),
  } as Request;
}

describe('RBAC authorization middleware (requireRole)', () => {
  it('validates all four portal roles in PORTAL_ROLES', () => {
    expect(PORTAL_ROLES).toEqual(['customer', 'ambassador', 'manufacturer', 'admin']);
    for (const role of PORTAL_ROLES) {
      expect(isPortalRole(role)).toBe(true);
    }
    expect(isPortalRole('superadmin')).toBe(false);
    expect(isPortalRole('')).toBe(false);
    expect(isPortalRole(null)).toBe(false);
    expect(isPortalRole(undefined)).toBe(false);
  });

  describe('missing authentication (401)', () => {
    it('rejects requests without req.user with UnauthorizedError (401)', async () => {
      const resolver = vi.fn();
      const middleware = createRequireRoleMiddleware(['admin'], {
        resolveAccessContext: resolver,
      });

      const req = { supabase: createFakeSupabaseClient() } as Request;
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      expect(resolver).not.toHaveBeenCalled();
      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(UnauthorizedError);
      expect((err as UnauthorizedError).statusCode).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect((err as UnauthorizedError).code).toBe(ERROR_CODES.UNAUTHORIZED);
    });

    it('rejects requests without request-scoped req.supabase with UnauthorizedError (401)', async () => {
      const resolver = vi.fn();
      const middleware = createRequireRoleMiddleware(['customer'], {
        resolveAccessContext: resolver,
      });

      const req = { user: createFakeUser() } as Request;
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      expect(resolver).not.toHaveBeenCalled();
      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(UnauthorizedError);
      expect((err as UnauthorizedError).statusCode).toBe(HTTP_STATUS.UNAUTHORIZED);
    });
  });

  describe('missing or invalid access context (403 FORBIDDEN)', () => {
    it('rejects when no access context and no resolver are provided', async () => {
      const middleware = requireRole('admin');
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.FORBIDDEN);
    });

    it('rejects when injected resolver returns null', async () => {
      const resolver: AccessContextResolver = vi.fn().mockResolvedValue(null);
      const middleware = createRequireRoleMiddleware(['customer'], {
        resolveAccessContext: resolver,
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      expect(resolver).toHaveBeenCalledTimes(1);
      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.FORBIDDEN);
      expect(req.accessContext).toBeUndefined();
    });

    it('rejects invalid role values with 403 FORBIDDEN', async () => {
      const resolver = vi.fn().mockResolvedValue({
        userId: '11111111-1111-4111-8111-111111111111',
        role: 'superadmin' as unknown as PortalRole,
        active: true,
        profileId: 'prof-1111',
      });
      const middleware = createRequireRoleMiddleware(['admin'], {
        resolveAccessContext: resolver,
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.FORBIDDEN);
      expect(req.accessContext).toBeUndefined();
    });

    it('rejects malformed or mismatched userId in access context with 403 FORBIDDEN', async () => {
      const resolver = vi.fn().mockResolvedValue(
        createContext({ userId: '99999999-9999-4999-8999-999999999999', role: 'admin' }),
      );
      const middleware = createRequireRoleMiddleware(['admin'], {
        resolveAccessContext: resolver,
      });
      const req = buildAuthenticatedRequest(createFakeUser('11111111-1111-4111-8111-111111111111'));
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.FORBIDDEN);
    });

    it('propagates unexpected resolver failures safely as 503 ServiceUnavailableError', async () => {
      const resolver = vi.fn().mockRejectedValue(new Error('raw db connection string leaked'));
      const middleware = createRequireRoleMiddleware(['admin'], {
        resolveAccessContext: resolver,
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ServiceUnavailableError);
      expect((err as ServiceUnavailableError).statusCode).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
      expect((err as Error).message).not.toContain('raw db connection string');
    });
  });

  describe('inactive account (403 ACCOUNT_INACTIVE)', () => {
    it('rejects inactive accounts with 403 ACCOUNT_INACTIVE even when role matches', async () => {
      const resolver = vi.fn().mockResolvedValue(
        createContext({ role: 'ambassador', active: false }),
      );
      const middleware = createRequireRoleMiddleware(['ambassador'], {
        resolveAccessContext: resolver,
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.ACCOUNT_INACTIVE);
    });
  });

  describe('cross-role access isolation (403 INSUFFICIENT_PERMISSIONS)', () => {
    it.each<PortalRole>(['ambassador', 'manufacturer', 'admin'])(
      'prevents customer from accessing %s staff routes',
      async (staffRole) => {
        const middleware = createRequireRoleMiddleware([staffRole], {
          resolveAccessContext: () => createContext({ role: 'customer', active: true }),
        });
        const req = buildAuthenticatedRequest();
        const nextMock = vi.fn<(err?: unknown) => void>();

        await middleware(req, {} as Response, nextMock as unknown as NextFunction);

        const err = nextMock.mock.calls[0]?.[0];
        expect(err).toBeInstanceOf(ForbiddenError);
        expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
        expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
      },
    );

    it('prevents ambassador from accessing manufacturer routes', async () => {
      const middleware = createRequireRoleMiddleware(['manufacturer'], {
        resolveAccessContext: () => createContext({ role: 'ambassador', active: true }),
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
    });

    it('prevents manufacturer from accessing admin routes', async () => {
      const middleware = createRequireRoleMiddleware(['admin'], {
        resolveAccessContext: () => createContext({ role: 'manufacturer', active: true }),
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
    });

    it('prevents admin from accessing customer-only routes', async () => {
      const middleware = createRequireRoleMiddleware(['customer'], {
        resolveAccessContext: () => createContext({ role: 'admin', active: true }),
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).statusCode).toBe(HTTP_STATUS.FORBIDDEN);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
    });

    it('denies all roles when allowedRoles allowlist is empty', async () => {
      const middleware = createRequireRoleMiddleware([], {
        resolveAccessContext: () => createContext({ role: 'admin', active: true }),
      });
      const req = buildAuthenticatedRequest();
      const nextMock = vi.fn<(err?: unknown) => void>();

      await middleware(req, {} as Response, nextMock as unknown as NextFunction);

      const err = nextMock.mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
      expect((err as ForbiddenError).code).toBe(ERROR_CODES.INSUFFICIENT_PERMISSIONS);
    });
  });

  describe('authorized role access', () => {
    it.each<PortalRole>(['customer', 'ambassador', 'manufacturer', 'admin'])(
      'allows active %s access and attaches VerifiedAccessContext on req.accessContext',
      async (role) => {
        const expected = createContext({ role, active: true, profileId: `prof-${role}` });
        const guard = createRoleGuard({
          resolveAccessContext: async () => expected,
        });
        const middleware = guard(role);
        const req = buildAuthenticatedRequest();
        const nextMock = vi.fn<(err?: unknown) => void>();

        await middleware(req, {} as Response, nextMock as unknown as NextFunction);

        expect(nextMock).toHaveBeenCalledTimes(1);
        expect(nextMock).toHaveBeenCalledWith();
        expect(req.accessContext).toEqual(expected);
      },
    );

    it('allows multi-role guard access and reuses req.accessContext without calling resolver twice', async () => {
      const resolver = vi.fn().mockResolvedValue(createContext({ role: 'manufacturer', active: true }));
      const guard = createRoleGuard({ resolveAccessContext: resolver });
      const firstMiddleware = guard('manufacturer', 'admin');
      const secondMiddleware = requireRole('manufacturer');

      const req = buildAuthenticatedRequest();
      const firstNext = vi.fn<(err?: unknown) => void>();
      const secondNext = vi.fn<(err?: unknown) => void>();

      await firstMiddleware(req, {} as Response, firstNext as unknown as NextFunction);
      await secondMiddleware(req, {} as Response, secondNext as unknown as NextFunction);

      expect(resolver).toHaveBeenCalledTimes(1);
      expect(firstNext).toHaveBeenCalledWith();
      expect(secondNext).toHaveBeenCalledWith();
    });

    it('integrates with centralized error handler to serialize HTTP statuses and error codes', async () => {
      const app = express();
      const logger = pino({ level: 'silent' });
      const resolveAccessContext: AccessContextResolver = ({ req }) => {
        const headerRole = req.headers['x-test-role'];
        if (headerRole === 'none') return null;
        return createContext({
          role: (typeof headerRole === 'string' ? headerRole : 'customer') as PortalRole,
          active: req.headers['x-test-active'] !== 'false',
        });
      };
      const guard = createRoleGuard({ resolveAccessContext });

      app.use((req, _res, next) => {
        if (req.headers['x-test-auth'] !== 'missing') {
          req.user = createFakeUser();
          req.supabase = createFakeSupabaseClient();
        }
        next();
      });
      app.get('/admin-only', guard('admin'), (req, res) => {
        res.status(HTTP_STATUS.OK).json({ success: true, data: { role: req.accessContext?.role } });
      });
      app.use(createErrorHandler(logger));

      const unauthRes = await request(app).get('/admin-only').set('x-test-auth', 'missing');
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.error.code).toBe('UNAUTHORIZED');

      const missingCtxRes = await request(app).get('/admin-only').set('x-test-role', 'none');
      expect(missingCtxRes.status).toBe(403);
      expect(missingCtxRes.body.error.code).toBe('FORBIDDEN');

      const inactiveRes = await request(app)
        .get('/admin-only')
        .set('x-test-role', 'admin')
        .set('x-test-active', 'false');
      expect(inactiveRes.status).toBe(403);
      expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');

      const wrongRoleRes = await request(app).get('/admin-only').set('x-test-role', 'customer');
      expect(wrongRoleRes.status).toBe(403);
      expect(wrongRoleRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      const okRes = await request(app).get('/admin-only').set('x-test-role', 'admin');
      expect(okRes.status).toBe(200);
      expect(okRes.body).toEqual({ success: true, data: { role: 'admin' } });
    });
  });
});
