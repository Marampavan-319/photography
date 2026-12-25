import type { SupabaseClient } from '@supabase/supabase-js';
import pino from 'pino';
import { Writable } from 'node:stream';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';
import { parseEnv } from '../../src/config/env';
import { REDACTED_FIELDS } from '../../src/config/logger';

function createMockSupabaseClient(
  implementation: () => Promise<{ data: unknown[] | null; error: { message: string } | null }>,
): {
  client: SupabaseClient;
  fromMock: ReturnType<typeof vi.fn>;
  selectMock: ReturnType<typeof vi.fn>;
  limitMock: ReturnType<typeof vi.fn>;
} {
  const limitMock = vi.fn(implementation);
  const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
  const fromMock = vi.fn().mockReturnValue({ select: selectMock });
  return {
    client: { from: fromMock } as unknown as SupabaseClient,
    fromMock,
    selectMock,
    limitMock,
  };
}

describe('GET /api/v1/health', () => {
  const unconfiguredConfig = parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
  });
  const unconfiguredApp = createApp({ config: unconfiguredConfig });

  it('returns 200 with not_configured database status and security headers when Supabase is missing', async () => {
    const response = await request(unconfiguredApp).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(typeof response.headers['x-request-id']).toBe('string');

    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      status: 'ok',
      service: 'mindful-photography-backend',
      version: '1.0.0',
      environment: 'test',
      checks: {
        process: 'up',
        database: 'not_configured',
      },
    });
    expect(typeof response.body.data.uptimeSeconds).toBe('number');
    expect(typeof response.body.data.timestamp).toBe('string');
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
  });

  it('reports connected status when the read-only photo_v2_inventory check succeeds', async () => {
    const secretPublishableKey = 'sb_publishable_sensitive_test_key_value';
    const supabaseUrl = 'https://example-project.supabase.co';
    const config = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
      SUPABASE_URL: supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: secretPublishableKey,
    });

    const { client, fromMock, selectMock, limitMock } = createMockSupabaseClient(async () => ({
      data: [],
      error: null,
    }));

    const app = createApp({ config, supabaseClient: client });
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      status: 'ok',
      checks: {
        process: 'up',
        database: 'connected',
      },
    });
    expect(fromMock).toHaveBeenCalledWith('photo_v2_inventory');
    expect(selectMock).toHaveBeenCalledWith('sku');
    expect(limitMock).toHaveBeenCalledWith(1);

    const serializedBody = JSON.stringify(response.body);
    expect(serializedBody).not.toContain(secretPublishableKey);
    expect(serializedBody).not.toContain(supabaseUrl);
  });

  it('reports degraded/disconnected status and never exposes sensitive env values in responses or logs', async () => {
    const secretPublishableKey = 'sb_publishable_never_leak_this_key';
    const supabaseUrl = 'https://secret-project-ref.supabase.co';
    const internalDbError = `connect ECONNREFUSED ${supabaseUrl} apikey=${secretPublishableKey}`;

    const config = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
      SUPABASE_URL: supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: secretPublishableKey,
      LOG_LEVEL: 'info',
    });

    const logChunks: string[] = [];
    const logStream = new Writable({
      write(chunk, _encoding, callback) {
        logChunks.push(chunk.toString());
        callback();
      },
    });

    const logger = pino(
      {
        level: 'info',
        redact: { paths: REDACTED_FIELDS, censor: '[REDACTED]' },
      },
      logStream,
    );

    const { client } = createMockSupabaseClient(async () => {
      throw new Error(internalDbError);
    });

    const app = createApp({ config, logger, supabaseClient: client });
    const response = await request(app)
      .get('/api/v1/health')
      .set('apikey', secretPublishableKey);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      status: 'degraded',
      checks: {
        process: 'up',
        database: 'disconnected',
      },
    });

    const serializedBody = JSON.stringify(response.body);
    expect(serializedBody).not.toContain(secretPublishableKey);
    expect(serializedBody).not.toContain(supabaseUrl);
    expect(serializedBody).not.toContain('ECONNREFUSED');

    const capturedLogs = logChunks.join('');
    expect(capturedLogs).not.toContain(secretPublishableKey);
    expect(capturedLogs).not.toContain(supabaseUrl);
    expect(capturedLogs).not.toContain('ECONNREFUSED');
  });

  it('preserves valid X-Request-Id and replaces unsafe X-Request-Id headers', async () => {
    const validRes = await request(unconfiguredApp)
      .get('/api/v1/health')
      .set('X-Request-Id', 'trace-req-123');
    expect(validRes.status).toBe(200);
    expect(validRes.headers['x-request-id']).toBe('trace-req-123');

    const unsafeRes = await request(unconfiguredApp)
      .get('/api/v1/health')
      .set('X-Request-Id', 'bad<script>id');
    expect(unsafeRes.status).toBe(200);
    expect(unsafeRes.headers['x-request-id']).not.toBe('bad<script>id');
    expect(unsafeRes.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
});

describe('GET /', () => {
  it('returns 200 with FOUND status and not_configured database when Supabase is missing', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
    });
    const app = createApp({ config });

    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      code: 'FOUND',
      message: 'Mindful Photography API is running',
      data: {
        status: 'ok',
        process: 'up',
        database: 'not_configured',
        service: 'mindful-photography-backend',
        version: '1.0.0',
        environment: 'test',
      },
    });
    expect(typeof response.body.data.uptimeSeconds).toBe('number');
    expect(typeof response.body.data.timestamp).toBe('string');
    expect(response.body.meta.requestId).toBe(response.headers['x-request-id']);
    expect(typeof response.body.meta.timestamp).toBe('string');
  });

  it('returns data.database as connected only when the Supabase connectivity check succeeds', async () => {
    const secretPublishableKey = 'sb_publishable_root_test_key';
    const supabaseUrl = 'https://example-project.supabase.co';
    const config = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
      SUPABASE_URL: supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: secretPublishableKey,
    });

    const { client, fromMock, selectMock, limitMock } = createMockSupabaseClient(async () => ({
      data: [],
      error: null,
    }));

    const app = createApp({ config, supabaseClient: client });
    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      code: 'FOUND',
      message: 'Mindful Photography API is running',
      data: {
        status: 'ok',
        process: 'up',
        database: 'connected',
      },
    });
    expect(fromMock).toHaveBeenCalledWith('photo_v2_inventory');
    expect(selectMock).toHaveBeenCalledWith('sku');
    expect(limitMock).toHaveBeenCalledWith(1);
    expect(JSON.stringify(response.body)).not.toContain(secretPublishableKey);
  });

  it('reports disconnected database and degraded status when the Supabase check fails', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_root_fail_key',
    });

    const { client } = createMockSupabaseClient(async () => ({
      data: null,
      error: { message: 'database unreachable' },
    }));

    const app = createApp({ config, supabaseClient: client });
    const response = await request(app).get('/');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      code: 'FOUND',
      message: 'Mindful Photography API is running',
      data: {
        status: 'degraded',
        process: 'up',
        database: 'disconnected',
      },
    });
  });

  it('keeps non-GET methods on / returning 404 NOT_FOUND', async () => {
    const config = parseEnv({ NODE_ENV: 'test' });
    const app = createApp({ config });

    const response = await request(app).post('/');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
