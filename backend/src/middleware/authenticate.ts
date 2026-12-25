import type { SupabaseClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';
import type { EnvConfig } from '../config/env';
import { createRequestScopedSupabaseClientFactory } from '../config/supabase';
import { ServiceUnavailableError, UnauthorizedError } from '../utils/AppError';

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

export interface AuthenticateMiddlewareDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
}

type BearerParseResult =
  | { ok: true; token: string }
  | { ok: false; reason: 'missing' | 'malformed' };

function parseBearerToken(authorizationHeader: unknown): BearerParseResult {
  if (authorizationHeader === undefined) {
    return { ok: false, reason: 'missing' };
  }

  if (typeof authorizationHeader !== 'string') {
    return { ok: false, reason: 'malformed' };
  }

  const trimmed = authorizationHeader.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: 'missing' };
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length !== 2) {
    return { ok: false, reason: 'malformed' };
  }

  const [scheme, token] = parts;
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token || CONTROL_CHARS_REGEX.test(token)) {
    return { ok: false, reason: 'malformed' };
  }

  return { ok: true, token };
}

function isSupabaseTransportError(error: { status?: number; name?: string }): boolean {
  return (
    error.name === 'AuthRetryableFetchError' ||
    error.name === 'AuthUnknownError' ||
    error.status === 0 ||
    (typeof error.status === 'number' && error.status >= 500)
  );
}

/**
 * Verifies the incoming Bearer token with Supabase Auth (`getUser`), attaches the verified user
 * and a request-scoped RLS-enforcing Supabase client to the request, and rejects unauthenticated
 * or malformed requests without logging credentials or tokens.
 */
export function createAuthenticateMiddleware({
  config,
  supabaseClient,
}: AuthenticateMiddlewareDependencies) {
  const createRequestClient = createRequestScopedSupabaseClientFactory(config);

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!supabaseClient || !config.supabase.isConfigured) {
      next(new ServiceUnavailableError('Authentication service is not configured'));
      return;
    }

    const parsed = parseBearerToken(req.headers.authorization);
    if (!parsed.ok) {
      const message =
        parsed.reason === 'missing'
          ? 'Authorization Bearer token is required'
          : 'Malformed Authorization header. Expected Bearer token';
      next(new UnauthorizedError(message));
      return;
    }

    try {
      const { data, error } = await supabaseClient.auth.getUser(parsed.token);

      if (error) {
        if (isSupabaseTransportError(error)) {
          next(new ServiceUnavailableError('Authentication service is temporarily unavailable'));
          return;
        }
        next(new UnauthorizedError('Invalid or expired access token'));
        return;
      }

      if (!data.user) {
        next(new UnauthorizedError('Invalid or expired access token'));
        return;
      }

      const requestScopedClient = createRequestClient(parsed.token);
      if (!requestScopedClient) {
        next(new ServiceUnavailableError('Authentication service is not configured'));
        return;
      }

      req.user = data.user;
      req.accessToken = parsed.token;
      req.supabase = requestScopedClient;
      next();
    } catch {
      next(new ServiceUnavailableError('Authentication service is temporarily unavailable'));
    }
  };
}
