import type { SupabaseClient } from '@supabase/supabase-js';
import type { EnvConfig } from '../config/env';
import { createSupabaseClient } from '../config/supabase';
import { checkDatabaseConnectivity } from '../repositories';
import type { HealthStatusData, RootStatusData } from '../types/api';

/**
 * Builds service health and readiness metadata, including read-only Supabase connectivity status.
 */
export async function getHealthStatus(
  config: EnvConfig,
  supabaseClient?: SupabaseClient | null,
): Promise<HealthStatusData> {
  const client =
    supabaseClient === undefined ? createSupabaseClient(config) : supabaseClient;
  const database = await checkDatabaseConnectivity(client);

  return {
    status: database === 'disconnected' ? 'degraded' : 'ok',
    service: config.appName,
    version: config.appVersion,
    environment: config.nodeEnv,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    checks: {
      process: 'up',
      database,
    },
  };
}

/**
 * Builds the root API status payload reusing the real health and database connectivity check.
 */
export async function getRootStatus(
  config: EnvConfig,
  supabaseClient?: SupabaseClient | null,
): Promise<RootStatusData> {
  const health = await getHealthStatus(config, supabaseClient);

  return {
    status: health.status,
    process: health.checks.process,
    database: health.checks.database,
    service: health.service,
    version: health.version,
    environment: health.environment,
    uptimeSeconds: health.uptimeSeconds,
    timestamp: health.timestamp,
  };
}
