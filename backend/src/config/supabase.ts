import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EnvConfig } from './env';

const SERVER_AUTH_OPTIONS = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
} as const;

const SUPABASE_FETCH_TIMEOUT_MS = 10_000;

function createTimedSupabaseFetch(): typeof fetch {
  return (input, init) => {
    const timeoutSignal = AbortSignal.timeout(SUPABASE_FETCH_TIMEOUT_MS);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;
    return globalThis.fetch(input, {
      ...init,
      signal,
    });
  };
}

export type RequestScopedSupabaseClientFactory = (
  verifiedAccessToken: string,
) => SupabaseClient | null;

export type EphemeralSupabaseClientFactory = () => SupabaseClient | null;

/**
 * Creates a stateless server-side Supabase client using the project's publishable key.
 * Returns `null` when Supabase configuration is absent or uses placeholder values.
 *
 * Security notes:
 * - Never creates an administrative or service-role client.
 * - The publishable key only authenticates requests to the project API gateway;
 *   it must never be treated as proof of user identity.
 */
export function createSupabaseClient(config: EnvConfig): SupabaseClient | null {
  if (!config.supabase.isConfigured || !config.supabase.url || !config.supabase.publishableKey) {
    return null;
  }

  return createClient(config.supabase.url, config.supabase.publishableKey, {
    auth: {
      ...SERVER_AUTH_OPTIONS,
    },
    global: {
      fetch: createTimedSupabaseFetch(),
    },
  });
}

/**
 * Creates a request-scoped Supabase client bound to a verified user's JWT access token
 * so PostgreSQL Row-Level Security (RLS) policies are enforced for that user.
 *
 * Callers must pass an access token already verified by authentication middleware;
 * the publishable key is never used as proof of user identity.
 */
export function createRequestScopedSupabaseClient(
  config: EnvConfig,
  verifiedAccessToken: string,
): SupabaseClient | null {
  const token = verifiedAccessToken.trim();
  if (token.length === 0) {
    throw new Error('Verified user access token is required for a request-scoped Supabase client');
  }

  if (!config.supabase.isConfigured || !config.supabase.url || !config.supabase.publishableKey) {
    return null;
  }

  return createClient(config.supabase.url, config.supabase.publishableKey, {
    auth: {
      ...SERVER_AUTH_OPTIONS,
    },
    global: {
      fetch: createTimedSupabaseFetch(),
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
}

/**
 * Builds a factory for creating per-request RLS-scoped Supabase clients bound to a config.
 */
export function createRequestScopedSupabaseClientFactory(
  config: EnvConfig,
): RequestScopedSupabaseClientFactory {
  return (verifiedAccessToken: string) =>
    createRequestScopedSupabaseClient(config, verifiedAccessToken);
}
