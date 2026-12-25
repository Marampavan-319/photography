import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { getHealthStatus, getRootStatus } from '../../src/services/health.service';

function createMockSupabaseClient(
  resolver: () => Promise<{ data: unknown[] | null; error: { message: string } | null }>,
): SupabaseClient {
  const limit = vi.fn(resolver);
  const select = vi.fn().mockReturnValue({ limit });
  const from = vi.fn().mockReturnValue({ select });
  return { from } as unknown as SupabaseClient;
}

describe('Health service', () => {
  it('returns process up and not_configured database status when Supabase is unconfigured', async () => {
    const config = parseEnv({ NODE_ENV: 'test' });
    const status = await getHealthStatus(config);

    expect(status.status).toBe('ok');
    expect(status.service).toBe('mindful-photography-backend');
    expect(status.environment).toBe('test');
    expect(status.checks.process).toBe('up');
    expect(status.checks.database).toBe('not_configured');
    expect(typeof status.uptimeSeconds).toBe('number');
    expect(Number.isNaN(Date.parse(status.timestamp))).toBe(false);
  });

  it('reports ok and connected when the read-only photo_v2_inventory check succeeds with zero rows', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
    });
    const mockClient = createMockSupabaseClient(async () => ({ data: [], error: null }));

    const status = await getHealthStatus(config, mockClient);

    expect(status.status).toBe('ok');
    expect(status.checks.process).toBe('up');
    expect(status.checks.database).toBe('connected');
  });

  it('reports degraded and disconnected when the read-only database check fails', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
    });
    const mockClient = createMockSupabaseClient(async () => ({
      data: null,
      error: { message: 'connection refused' },
    }));

    const status = await getHealthStatus(config, mockClient);

    expect(status.status).toBe('degraded');
    expect(status.checks.process).toBe('up');
    expect(status.checks.database).toBe('disconnected');
  });

  it('builds root status reusing the real database connectivity check', async () => {
    const unconfigured = await getRootStatus(parseEnv({ NODE_ENV: 'test' }));
    expect(unconfigured.status).toBe('ok');
    expect(unconfigured.process).toBe('up');
    expect(unconfigured.database).toBe('not_configured');

    const config = parseEnv({
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
    });

    const connectedClient = createMockSupabaseClient(async () => ({ data: [], error: null }));
    const connected = await getRootStatus(config, connectedClient);
    expect(connected.status).toBe('ok');
    expect(connected.process).toBe('up');
    expect(connected.database).toBe('connected');

    const disconnectedClient = createMockSupabaseClient(async () => ({
      data: null,
      error: { message: 'connection refused' },
    }));
    const disconnected = await getRootStatus(config, disconnectedClient);
    expect(disconnected.status).toBe('degraded');
    expect(disconnected.process).toBe('up');
    expect(disconnected.database).toBe('disconnected');
  });
});
