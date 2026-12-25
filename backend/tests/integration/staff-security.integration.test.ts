import type { SupabaseClient, User } from '@supabase/supabase-js';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { createLogger } from '../../src/config/logger';
import { HTTP_STATUS } from '../../src/constants/http';
import { createAuthenticateMiddleware } from '../../src/middleware/authenticate';
import { createRoleGuard } from '../../src/middleware/authorize';
import { createErrorHandler } from '../../src/middleware/errorHandler';
import { requestIdMiddleware } from '../../src/middleware/requestId';
import { createAccessContextResolver } from '../../src/services/access.service';
import type { PortalRole } from '../../src/types/auth';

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

const USER_ID = '55555555-5555-4555-8555-555555555555';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_staff_security_test',
  });
}

function createFakeUser(overrides: Partial<User> = {}): User {
  return {
    id: USER_ID,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-01T10:00:00.000Z',
    email: 'staff@example.com',
    ...overrides,
  };
}

function createDbAccessScopedClient(
  userId: string,
  tables: {
    staff?: { user_id: string; active: boolean } | null;
    profile?: { id: string; active: boolean } | null;
    ambassador?: { user_id: string; active: boolean } | null;
  } = {},
) {
  const from = vi.fn((table: string) => {
    let data: unknown = null;
    if (table === 'photo_v2_staff') {
      data = tables.staff ?? null;
    } else if (table === 'photo_profiles') {
      data = tables.profile === undefined ? { id: userId, active: true } : tables.profile;
    } else if (table === 'photo_ambassadors') {
      data = tables.ambassador ?? null;
    }

    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
        }),
      }),
    };
  });

  return { from } as unknown as SupabaseClient;
}

/**
 * Mounts an ephemeral test-only Express pipeline wired with the exact production
 * `authenticate`, `createAccessContextResolver`, and `requireRole` middleware without
 * exposing any placeholder staff endpoints in production routes.
 */
function createWiredStaffBoundaryApp(
  supabaseClient: SupabaseClient | null,
  injectedRoleOverride?: (req: express.Request) => PortalRole | null,
) {
  const config = createConfiguredEnv();
  const logger = createLogger(config);
  const app = express();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });
  const requireRole = createRoleGuard({
    resolveAccessContext: async (params) => {
      if (injectedRoleOverride) {
        const overrideRole = injectedRoleOverride(params.req);
        if (overrideRole) {
          return {
            userId: params.user.id,
            role: overrideRole,
            active: true,
            profileId: params.user.id,
          };
        }
      }
      return createAccessContextResolver()(params);
    },
  });

  app.use(requestIdMiddleware);
  app.use(authenticate);

  app.get('/__test/manufacturer', requireRole('manufacturer'), (_req, res) => {
    res.status(HTTP_STATUS.OK).json({ success: true, data: { portal: 'manufacturer' } });
  });
  app.get('/__test/admin', requireRole('admin'), (_req, res) => {
    res.status(HTTP_STATUS.OK).json({ success: true, data: { portal: 'admin' } });
  });
  app.use(createErrorHandler(logger));

  return app;
}

describe('Shared Staff Security Foundation (/api/v1 & wired RBAC pipeline)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('rejects unauthenticated and unverified JWT requests with 401 before creating a request-scoped Supabase client', async () => {
    const getUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: 'invalid jwt', status: 401, name: 'AuthApiError' },
    });
    const app = createWiredStaffBoundaryApp({
      auth: { getUser },
    } as unknown as SupabaseClient);

    // 1. Missing Authorization header -> 401 without calling auth.getUser
    for (const path of ['/__test/manufacturer', '/__test/admin']) {
      const missingRes = await request(app).get(path);
      expect(missingRes.status).toBe(401);
      expect(missingRes.body.error.code).toBe('UNAUTHORIZED');
    }
    expect(getUser).not.toHaveBeenCalled();
    expect(factoryCalls).not.toHaveBeenCalled();

    // 2. Malformed Bearer header -> 401 without calling auth.getUser
    const malformedRes = await request(app)
      .get('/__test/admin')
      .set('Authorization', 'Basic dGVzdDp0ZXN0');
    expect(malformedRes.status).toBe(401);
    expect(getUser).not.toHaveBeenCalled();

    // 3. Invalid/unverified JWT -> auth.getUser called, request-scoped client never created
    const invalidJwtRes = await request(app)
      .get('/__test/manufacturer')
      .set('Authorization', 'Bearer forged.jwt.token');
    expect(invalidJwtRes.status).toBe(401);
    expect(invalidJwtRes.body.error.code).toBe('UNAUTHORIZED');
    expect(getUser).toHaveBeenCalledWith('forged.jwt.token');
    expect(factoryCalls).not.toHaveBeenCalled();
  });

  it('blocks inactive V2 staff with missing role with 403 ACCOUNT_INACTIVE across auth and both staff guards', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    requestScopedClientRef.current = createDbAccessScopedClient(user.id, {
      staff: { user_id: user.id, active: false },
    });

    const wiredApp = createWiredStaffBoundaryApp({
      auth: { getUser },
    } as unknown as SupabaseClient);

    for (const path of ['/__test/manufacturer', '/__test/admin']) {
      const res = await request(wiredApp)
        .get(path)
        .set('Authorization', 'Bearer inactive.staff.jwt');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    }

    const fullApp = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });
    const meRes = await request(fullApp)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer inactive.staff.jwt');
    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('blocks active V2 staff with missing role without a verified DB role (returns 403 FORBIDDEN rather than inferring admin or manufacturer)', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    requestScopedClientRef.current = createDbAccessScopedClient(user.id, {
      staff: { user_id: user.id, active: true },
    });

    const wiredApp = createWiredStaffBoundaryApp({
      auth: { getUser },
    } as unknown as SupabaseClient);

    // Neither manufacturer nor admin accepts generic active V2 staff with missing role
    for (const path of ['/__test/manufacturer', '/__test/admin']) {
      const res = await request(wiredApp)
        .get(path)
        .set('Authorization', 'Bearer active.staff.jwt');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    // /api/v1/auth/me authenticates JWT & active status cleanly but keeps access = null
    const fullApp = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });
    const meRes = await request(fullApp)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer active.staff.jwt');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.access).toBeNull();
    expect(factoryCalls).toHaveBeenCalledWith('active.staff.jwt');
  });

  it('prevents customers and ambassadors from accessing manufacturer or admin resources (403 INSUFFICIENT_PERMISSIONS)', async () => {
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const wiredApp = createWiredStaffBoundaryApp({
      auth: { getUser },
    } as unknown as SupabaseClient);

    // Customer -> rejected by both manufacturer & admin
    requestScopedClientRef.current = createDbAccessScopedClient(user.id, {
      staff: null,
      profile: { id: user.id, active: true },
      ambassador: null,
    });
    for (const path of ['/__test/manufacturer', '/__test/admin']) {
      const res = await request(wiredApp)
        .get(path)
        .set('Authorization', 'Bearer customer.jwt');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    }

    // Ambassador -> rejected by both manufacturer & admin
    requestScopedClientRef.current = createDbAccessScopedClient(user.id, {
      staff: null,
      profile: { id: user.id, active: true },
      ambassador: { user_id: user.id, active: true },
    });
    for (const path of ['/__test/manufacturer', '/__test/admin']) {
      const res = await request(wiredApp)
        .get(path)
        .set('Authorization', 'Bearer ambassador.jwt');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    }
  });

  it('enforces strict boundary between verified manufacturer and admin roles and blocks staff from customer/ambassador routes', async () => {
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const wiredApp = createWiredStaffBoundaryApp(
      { auth: { getUser } } as unknown as SupabaseClient,
      (req) => {
        const simulated = req.headers['x-simulated-staff-role'];
        if (simulated === 'manufacturer' || simulated === 'admin') {
          return simulated;
        }
        return null;
      },
    );

    requestScopedClientRef.current = createDbAccessScopedClient(user.id, {
      staff: { user_id: user.id, active: true },
    });

    // Manufacturer can access manufacturer ONLY, blocked on admin
    const mfgOnMfg = await request(wiredApp)
      .get('/__test/manufacturer')
      .set('Authorization', 'Bearer mfg.jwt')
      .set('x-simulated-staff-role', 'manufacturer');
    expect(mfgOnMfg.status).toBe(200);

    const mfgOnAdmin = await request(wiredApp)
      .get('/__test/admin')
      .set('Authorization', 'Bearer mfg.jwt')
      .set('x-simulated-staff-role', 'manufacturer');
    expect(mfgOnAdmin.status).toBe(403);
    expect(mfgOnAdmin.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    // Admin can access admin ONLY, blocked on manufacturer
    const adminOnAdmin = await request(wiredApp)
      .get('/__test/admin')
      .set('Authorization', 'Bearer admin.jwt')
      .set('x-simulated-staff-role', 'admin');
    expect(adminOnAdmin.status).toBe(200);

    const adminOnMfg = await request(wiredApp)
      .get('/__test/manufacturer')
      .set('Authorization', 'Bearer admin.jwt')
      .set('x-simulated-staff-role', 'admin');
    expect(adminOnMfg.status).toBe(403);
    expect(adminOnMfg.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

    // Active staff cannot access existing customer or ambassador endpoints
    const config = createConfiguredEnv();
    const fullApp = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });
    for (const protectedRoute of ['/api/v1/customers/me', '/api/v1/ambassadors/me']) {
      const res = await request(fullApp)
        .get(protectedRoute)
        .set('Authorization', 'Bearer active.staff.jwt');
      expect(res.status).toBe(403);
    }
  });
});
