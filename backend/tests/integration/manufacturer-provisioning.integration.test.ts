import type { SupabaseClient, User } from '@supabase/supabase-js';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { HTTP_STATUS } from '../../src/constants/http';
import { createErrorHandler } from '../../src/middleware/errorHandler';
import { requestIdMiddleware } from '../../src/middleware/requestId';
import { createAdminV2Router } from '../../src/routes/admin-v2.routes';
import { createLogger } from '../../src/config/logger';

const { requestScopedClientRef } = vi.hoisted(() => ({
  requestScopedClientRef: { current: null as SupabaseClient | null },
}));

vi.mock('../../src/config/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/config/supabase')>();
  return {
    ...actual,
    createRequestScopedSupabaseClientFactory: () => () => requestScopedClientRef.current,
  };
});

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const MFG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const CUST_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const NEW_MFG_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb9';

function makeUser(id: string): User {
  return {
    id,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-24T00:00:00.000Z',
    email: 'caller@example.com',
  };
}

function makeScopedClient(options: {
  userId: string;
  staffV2?: { user_id: string; role: 'admin' | 'manufacturer'; active: boolean } | null;
}) {
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: makeUser(options.userId) }, error: null }),
    },
    from: vi.fn((table: string) => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data:
              table === 'photo_v2_staff'
                ? (options.staffV2 ?? null)
                : table === 'photo_profiles'
                  ? { id: options.userId, active: true }
                  : null,
            error: null,
          }),
        }),
      }),
    })),
  } as unknown as SupabaseClient;
}

function buildApp(options: {
  scopedClient: SupabaseClient;
  provisioningClient?: SupabaseClient | null;
  withServiceRoleEnv?: boolean;
}) {
  requestScopedClientRef.current = options.scopedClient;
  const config = parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    ...(options.withServiceRoleEnv ? { SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_only' } : {}),
  });
  const logger = createLogger(config);
  const app = express();
  app.use(express.json());
  app.use(requestIdMiddleware);
  app.use(
    '/api/v1/admin',
    createAdminV2Router({
      config,
      supabaseClient: options.scopedClient,
      adminProvisioningClientFactory:
        options.provisioningClient === undefined
          ? undefined
          : () => options.provisioningClient ?? null,
    }),
  );
  app.use(createErrorHandler(logger));
  return app;
}

const VALID_PAYLOAD = {
  name: 'New Print Factory',
  email: 'factory@example.com',
  phone: '9876543210',
  password: 'StrongPassword123!',
};

describe('POST /api/v1/admin/manufacturers provisioning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requestScopedClientRef.current = null;
  });

  it('denies unauthenticated, customer, and manufacturer callers', async () => {
    const appAdmin = buildApp({
      scopedClient: makeScopedClient({ userId: ADMIN_ID }),
      provisioningClient: null,
    });
    await request(appAdmin)
      .post('/api/v1/admin/manufacturers')
      .send(VALID_PAYLOAD)
      .expect(HTTP_STATUS.UNAUTHORIZED);

    const appCust = buildApp({
      scopedClient: makeScopedClient({ userId: CUST_ID, staffV2: null }),
      provisioningClient: null,
    });
    await request(appCust)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send(VALID_PAYLOAD)
      .expect(HTTP_STATUS.FORBIDDEN);

    const appMfg = buildApp({
      scopedClient: makeScopedClient({
        userId: MFG_ID,
        staffV2: { user_id: MFG_ID, role: 'manufacturer', active: true },
      }),
      provisioningClient: null,
    });
    await request(appMfg)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send(VALID_PAYLOAD)
      .expect(HTTP_STATUS.FORBIDDEN);
  });

  it('rejects invalid input and extra fields with 422', async () => {
    const app = buildApp({
      scopedClient: makeScopedClient({
        userId: ADMIN_ID,
        staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      }),
      provisioningClient: null,
    });

    await request(app)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send({ ...VALID_PAYLOAD, password: 'short' })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);

    await request(app)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send({ ...VALID_PAYLOAD, role: 'admin' })
      .expect(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });

  it('fails safely with 503 when service-role credential is not configured', async () => {
    const app = buildApp({
      scopedClient: makeScopedClient({
        userId: ADMIN_ID,
        staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      }),
      withServiceRoleEnv: false,
    });

    const res = await request(app)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send(VALID_PAYLOAD)
      .expect(HTTP_STATUS.SERVICE_UNAVAILABLE);

    expect(JSON.stringify(res.body)).not.toContain('StrongPassword123!');
    expect(JSON.stringify(res.body)).not.toContain('SERVICE_ROLE');
  });

  it('creates Auth user and photo_v2_staff record without leaking credentials', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const createUser = vi.fn().mockResolvedValue({
      data: { user: { id: NEW_MFG_ID, created_at: '2026-12-24T06:00:00.000Z' } },
      error: null,
    });
    const deleteUser = vi.fn();

    const provisioningClient = {
      auth: { admin: { createUser, deleteUser } },
      from: vi.fn().mockReturnValue({ insert }),
    } as unknown as SupabaseClient;

    const app = buildApp({
      scopedClient: makeScopedClient({
        userId: ADMIN_ID,
        staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      }),
      provisioningClient,
      withServiceRoleEnv: true,
    });

    const res = await request(app)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send(VALID_PAYLOAD)
      .expect(HTTP_STATUS.CREATED);

    expect(res.body.data.account).toEqual({
      id: NEW_MFG_ID,
      name: 'New Print Factory',
      email: 'factory@example.com',
      phone: '9876543210',
      active: true,
      createdAt: '2026-12-24T06:00:00.000Z',
    });
    expect(JSON.stringify(res.body)).not.toContain('StrongPassword123!');
    expect(JSON.stringify(res.body)).not.toContain('sb_secret_test_only');
    expect(insert).toHaveBeenCalledWith({
      user_id: NEW_MFG_ID,
      role: 'manufacturer',
      active: true,
    });
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('returns 409 on duplicate email without inserting staff record', async () => {
    const insert = vi.fn();
    const createUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { code: 'email_exists', message: 'A user with this email address has already been registered', status: 422 },
    });

    const provisioningClient = {
      auth: { admin: { createUser, deleteUser: vi.fn() } },
      from: vi.fn().mockReturnValue({ insert }),
    } as unknown as SupabaseClient;

    const app = buildApp({
      scopedClient: makeScopedClient({
        userId: ADMIN_ID,
        staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      }),
      provisioningClient,
      withServiceRoleEnv: true,
    });

    await request(app)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send(VALID_PAYLOAD)
      .expect(HTTP_STATUS.CONFLICT);

    expect(insert).not.toHaveBeenCalled();
  });

  it('compensates by deleting newly created Auth user when staff insert fails', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { code: 'XX000', message: 'internal failure' } });
    const createUser = vi.fn().mockResolvedValue({
      data: { user: { id: NEW_MFG_ID, created_at: '2026-12-24T06:00:00.000Z' } },
      error: null,
    });
    const deleteUser = vi.fn().mockResolvedValue({ error: null });

    const provisioningClient = {
      auth: { admin: { createUser, deleteUser } },
      from: vi.fn().mockReturnValue({ insert }),
    } as unknown as SupabaseClient;

    const app = buildApp({
      scopedClient: makeScopedClient({
        userId: ADMIN_ID,
        staffV2: { user_id: ADMIN_ID, role: 'admin', active: true },
      }),
      provisioningClient,
      withServiceRoleEnv: true,
    });

    const res = await request(app)
      .post('/api/v1/admin/manufacturers')
      .set('Authorization', 'Bearer t')
      .send(VALID_PAYLOAD)
      .expect(HTTP_STATUS.SERVICE_UNAVAILABLE);

    expect(deleteUser).toHaveBeenCalledWith(NEW_MFG_ID);
    expect(JSON.stringify(res.body)).not.toContain('internal failure');
    expect(JSON.stringify(res.body)).not.toContain('StrongPassword123!');
  });
});
