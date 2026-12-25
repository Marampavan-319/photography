import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { EnvConfig } from '../config/env';
import type {
  EphemeralSupabaseClientFactory,
  RequestScopedSupabaseClientFactory,
} from '../config/supabase';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import type {
  ForgotPasswordBody,
  LoginBody,
  LogoutBody,
  RegisterBody,
  UpdatePasswordBody,
} from '../schemas/auth.schema';
import type {
  AuthSessionData,
  ForgotPasswordResult,
  LoginResult,
  LogoutResult,
  MeResult,
  RegisterResult,
  SafeAuthUser,
  UpdatePasswordResult,
  VerifiedAccessContext,
} from '../types/auth';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../utils/AppError';
import { assertAccountActiveAndResolveAccess } from './access.service';

export type AuthClientOrFactory = SupabaseClient | null | EphemeralSupabaseClientFactory;

export const AUTH_HTTP_TIMEOUT_MS = 10_000;

function resolveAuthClient(clientOrFactory: AuthClientOrFactory): SupabaseClient | null {
  return typeof clientOrFactory === 'function' ? clientOrFactory() : clientOrFactory;
}

async function fetchWithTimeout(
  fetchImpl: typeof globalThis.fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

function decodeVerifiedJwtClaims(verifiedAccessToken: string): Record<string, unknown> | null {
  const parts = verifiedAccessToken.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return null;
  }

  try {
    const json = Buffer.from(parts[1], 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Checks whether a GoTrue-verified JWT access token (`getUser` already succeeded)
 * explicitly carries a password-recovery `amr` claim bound to the same user ID.
 */
function hasVerifiedRecoverySession(user: User, verifiedAccessToken: string): boolean {
  const claims = decodeVerifiedJwtClaims(verifiedAccessToken);
  if (!claims || claims.sub !== user.id || !Array.isArray(claims.amr)) {
    return false;
  }

  return claims.amr.some((entry) => {
    if (entry === 'recovery') {
      return true;
    }
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      return (entry as { method?: unknown }).method === 'recovery';
    }
    return false;
  });
}

function isServiceUnavailableError(error: Pick<AuthError, 'status' | 'name'>): boolean {
  return (
    error.name === 'AuthRetryableFetchError' ||
    error.name === 'AuthUnknownError' ||
    error.status === 0 ||
    (typeof error.status === 'number' && error.status >= 500)
  );
}

function isRateLimitError(error: Pick<AuthError, 'status' | 'code'>): boolean {
  return (
    error.status === HTTP_STATUS.TOO_MANY_REQUESTS ||
    error.code === 'over_request_rate_limit' ||
    error.code === 'over_email_send_rate_limit'
  );
}

/**
 * Maps a Supabase Auth User to a safe public/authenticated DTO without sensitive or role-assumed fields.
 */
export function toSafeAuthUser(user: User): SafeAuthUser {
  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmedAt: user.email_confirmed_at ?? null,
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
  };
}

/**
 * Maps a Supabase Auth Session to safe token & expiry metadata.
 */
export function toAuthSessionData(session: Session): AuthSessionData {
  return {
    accessToken: session.access_token,
    ...(session.refresh_token ? { refreshToken: session.refresh_token } : {}),
    tokenType: session.token_type,
    expiresIn: session.expires_in,
    expiresAt: session.expires_at ?? null,
  };
}

function mapSignUpError(error: AuthError): AppError {
  if (isServiceUnavailableError(error)) {
    return new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }
  if (isRateLimitError(error)) {
    return new AppError({
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      message: 'Too many registration attempts. Please try again later.',
    });
  }
  if (error.code === 'user_already_exists' || error.code === 'email_exists') {
    return new ConflictError('An account with this email already exists');
  }
  if (error.code === 'weak_password') {
    return new ValidationError('Password does not meet security requirements');
  }
  return new BadRequestError('Unable to complete registration with the provided details');
}

function mapLoginError(error: AuthError): AppError {
  if (isServiceUnavailableError(error)) {
    return new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }
  if (isRateLimitError(error)) {
    return new AppError({
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      message: 'Too many login attempts. Please try again later.',
    });
  }
  if (error.code === 'email_not_confirmed') {
    return new UnauthorizedError('Email address has not been confirmed');
  }
  return new UnauthorizedError('Invalid email or password');
}

/**
 * Registers a user via Supabase Auth. Profile creation is delegated to the existing database
 * `photo_profile_after_signup` trigger (`photography_private.create_profile()`), passing only
 * validated optional `name` and `phone` signup metadata without manual profile table inserts.
 */
export async function registerUser(
  clientOrFactory: AuthClientOrFactory,
  input: RegisterBody,
): Promise<RegisterResult> {
  const authClient = resolveAuthClient(clientOrFactory);
  if (!authClient) {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }

  let data: { user: User | null; session: Session | null };
  let error: AuthError | null;

  const metadata: { name?: string; phone?: string } = {};
  if (input.name !== undefined) {
    metadata.name = input.name;
  }
  if (input.phone !== undefined) {
    metadata.phone = input.phone;
  }

  try {
    const response = await authClient.auth.signUp({
      email: input.email,
      password: input.password,
      ...(Object.keys(metadata).length > 0 ? { options: { data: metadata } } : {}),
    });
    data = response.data;
    error = response.error;
  } catch {
    throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }

  if (error) {
    throw mapSignUpError(error);
  }

  if (!data.user) {
    throw new ServiceUnavailableError('Authentication service returned an incomplete registration response');
  }

  const session = data.session ? toAuthSessionData(data.session) : null;

  return {
    user: toSafeAuthUser(data.user),
    session,
    requiresEmailConfirmation: session === null,
  };
}

/**
 * Authenticates a user with email and password through an isolated Supabase Auth client
 * and enforces account active status via a verified request-scoped client.
 */
export async function loginUser(
  clientOrFactory: AuthClientOrFactory,
  input: LoginBody,
  scopedClientFactory: RequestScopedSupabaseClientFactory,
): Promise<LoginResult> {
  const authClient = resolveAuthClient(clientOrFactory);
  if (!authClient || typeof scopedClientFactory !== 'function') {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }

  let data: { user: User | null; session: Session | null };
  let error: AuthError | null;

  try {
    const response = await authClient.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });
    data = response.data;
    error = response.error;
  } catch {
    throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }

  if (error) {
    throw mapLoginError(error);
  }

  if (!data.user || !data.session) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const scopedClient = scopedClientFactory(data.session.access_token);
  if (!scopedClient) {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }
  const access: VerifiedAccessContext | null = await assertAccountActiveAndResolveAccess({
    userId: data.user.id,
    supabase: scopedClient,
  });

  return {
    user: toSafeAuthUser(data.user),
    session: toAuthSessionData(data.session),
    access,
  };
}

/**
 * Returns safe profile information from the verified Supabase Auth user without assuming portal roles.
 */
export function getAuthenticatedProfile(user: User): MeResult {
  return {
    user: toSafeAuthUser(user),
    access: null,
  };
}

/**
 * Verifies account activation via existing database tables (`photo_staff`, `photo_profiles`,
 * `photo_ambassadors`) under RLS and returns verified Auth user + safe DB access context (`null`
 * when staff role separation is pending).
 */
export async function fetchAuthenticatedProfile(
  user: User,
  scopedClient: SupabaseClient,
): Promise<MeResult> {
  const access = await assertAccountActiveAndResolveAccess({
    userId: user.id,
    supabase: scopedClient,
  });

  return {
    user: toSafeAuthUser(user),
    access,
  };
}

type AuthFetch = typeof globalThis.fetch;

async function parseErrorCodeSafe(response: Response): Promise<string | undefined> {
  try {
    const payload = (await response.json()) as { error_code?: unknown; code?: unknown } | null;
    if (typeof payload?.error_code === 'string') {
      return payload.error_code;
    }
    if (typeof payload?.code === 'string') {
      return payload.code;
    }
  } catch {
    // Ignore non-JSON error responses from GoTrue
  }
  return undefined;
}

/**
 * Revokes the authenticated user's Supabase Auth session using their verified Bearer JWT and
 * project publishable key (stateless GoTrue `/auth/v1/logout`).
 */
export async function logoutUser(
  params: {
    config: EnvConfig;
    accessToken: string | undefined;
    scope?: LogoutBody['scope'];
    timeoutMs?: number;
  },
  fetchImpl: AuthFetch = globalThis.fetch,
): Promise<LogoutResult> {
  if (!params.config.supabase.isConfigured || !params.config.supabase.url || !params.config.supabase.publishableKey) {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }

  const token = params.accessToken?.trim();
  if (!token) {
    throw new UnauthorizedError('Authentication required');
  }

  const baseUrl = params.config.supabase.url.replace(/\/+$/, '');
  const scope = params.scope ?? 'global';
  const timeoutMs = params.timeoutMs ?? AUTH_HTTP_TIMEOUT_MS;

  let response: Response;
  try {
    response = await fetchWithTimeout(
      fetchImpl,
      `${baseUrl}/auth/v1/logout?scope=${encodeURIComponent(scope)}`,
      {
        method: 'POST',
        headers: {
          apikey: params.config.supabase.publishableKey,
          Authorization: `Bearer ${token}`,
        },
      },
      timeoutMs,
    );
  } catch {
    throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }

  if (!response.ok) {
    if (response.status === HTTP_STATUS.UNAUTHORIZED || response.status === HTTP_STATUS.FORBIDDEN) {
      throw new UnauthorizedError('Invalid or expired access token');
    }
    if (response.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
      throw new AppError({
        statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
        message: 'Too many logout attempts. Please try again later.',
      });
    }
    if (response.status >= 500) {
      throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
    }
    throw new BadRequestError('Unable to complete logout request');
  }

  return { loggedOut: true };
}

async function revokeTemporaryVerificationSession(
  config: EnvConfig,
  verificationAccessToken: string,
  fetchImpl: AuthFetch,
  timeoutMs: number,
): Promise<void> {
  const token = verificationAccessToken.trim();
  if (!token || !config.supabase.url || !config.supabase.publishableKey) {
    return;
  }

  const baseUrl = config.supabase.url.replace(/\/+$/, '');
  try {
    await fetchWithTimeout(
      fetchImpl,
      `${baseUrl}/auth/v1/logout?scope=local`,
      {
        method: 'POST',
        headers: {
          apikey: config.supabase.publishableKey,
          Authorization: `Bearer ${token}`,
        },
      },
      timeoutMs,
    );
  } catch {
    // Best-effort cleanup of the ephemeral password-verification session
  }
}

function validateAllowedRedirectUrl(rawRedirectTo: string, allowedOrigins: readonly string[]): string {
  let parsed: URL;
  try {
    parsed = new URL(rawRedirectTo);
  } catch {
    throw new ValidationError('Invalid redirectTo URL');
  }

  if (
    (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    parsed.username ||
    parsed.password ||
    parsed.pathname.startsWith('//')
  ) {
    throw new ValidationError('Invalid redirectTo URL');
  }

  const explicitOrigins = allowedOrigins.filter((origin) => origin !== '*');
  if (explicitOrigins.length === 0 || !explicitOrigins.includes(parsed.origin)) {
    throw new ValidationError('redirectTo origin is not allowlisted');
  }

  return parsed.toString();
}

/**
 * Triggers a Supabase Auth password recovery email without revealing whether the email exists.
 */
export async function requestPasswordReset(
  clientOrFactory: AuthClientOrFactory,
  config: EnvConfig,
  input: ForgotPasswordBody,
): Promise<ForgotPasswordResult> {
  const authClient = resolveAuthClient(clientOrFactory);
  if (!authClient || !config.supabase.isConfigured) {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }

  const redirectTo = input.redirectTo
    ? validateAllowedRedirectUrl(input.redirectTo, config.corsOrigins)
    : undefined;

  let error: AuthError | null;
  try {
    const response = await authClient.auth.resetPasswordForEmail(
      input.email,
      redirectTo ? { redirectTo } : undefined,
    );
    error = response.error;
  } catch {
    throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }

  if (error && isServiceUnavailableError(error)) {
    throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }

  return { sent: true };
}

/**
 * Updates the authenticated active user's password via Supabase Auth (`/auth/v1/user`)
 * using their verified Bearer JWT (never using a service-role key). Normal sessions must
 * re-authenticate with `currentPassword`; recovery omission is allowed only for verified
 * recovery sessions (`amr` includes `recovery`).
 */
export async function updateUserPassword(
  params: {
    config: EnvConfig;
    supabaseClient: AuthClientOrFactory;
    scopedClient: SupabaseClient;
    user: User;
    accessToken: string | undefined;
    input: UpdatePasswordBody;
    timeoutMs?: number;
  },
  fetchImpl: AuthFetch = globalThis.fetch,
): Promise<UpdatePasswordResult> {
  if (
    !params.config.supabase.isConfigured ||
    !params.config.supabase.url ||
    !params.config.supabase.publishableKey
  ) {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }

  const token = params.accessToken?.trim();
  if (!token) {
    throw new UnauthorizedError('Authentication required');
  }

  const accessContext = await assertAccountActiveAndResolveAccess({
    userId: params.user.id,
    supabase: params.scopedClient,
  });

  if (accessContext?.role === 'ambassador') {
    throw new ForbiddenError(
      'Ambassadors cannot change their own password while active Ambassador access is enabled. Contact an administrator for password assistance.',
      ERROR_CODES.FORBIDDEN,
    );
  }

  const timeoutMs = params.timeoutMs ?? AUTH_HTTP_TIMEOUT_MS;

  if (params.input.currentPassword === undefined) {
    if (!hasVerifiedRecoverySession(params.user, token)) {
      throw new ForbiddenError(
        'Current password is required unless authenticating with a verified recovery session',
        ERROR_CODES.FORBIDDEN,
      );
    }
  } else {
    if (!params.user.email) {
      throw new BadRequestError('Account email is required to verify current password');
    }

    const verifyClient = resolveAuthClient(params.supabaseClient);
    if (!verifyClient) {
      throw new ServiceUnavailableError('Authentication service is not configured');
    }

    let verifyData: { user: User | null; session: Session | null };
    let verifyError: AuthError | null;
    try {
      const verifyResponse = await verifyClient.auth.signInWithPassword({
        email: params.user.email,
        password: params.input.currentPassword,
      });
      verifyData = verifyResponse.data;
      verifyError = verifyResponse.error;
    } catch {
      throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
    }

    const temporaryAccessToken = verifyData.session?.access_token;
    try {
      if (verifyError) {
        if (isServiceUnavailableError(verifyError)) {
          throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
        }
        if (isRateLimitError(verifyError)) {
          throw new AppError({
            statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
            code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
            message: 'Too many password verification attempts. Please try again later.',
          });
        }
        throw new UnauthorizedError('Current password is incorrect');
      }

      if (!verifyData.user || !verifyData.session || verifyData.user.id !== params.user.id) {
        throw new UnauthorizedError('Current password is incorrect');
      }
    } finally {
      if (temporaryAccessToken) {
        await revokeTemporaryVerificationSession(
          params.config,
          temporaryAccessToken,
          fetchImpl,
          timeoutMs,
        );
      }
    }
  }

  const baseUrl = params.config.supabase.url.replace(/\/+$/, '');
  let response: Response;
  try {
    response = await fetchWithTimeout(
      fetchImpl,
      `${baseUrl}/auth/v1/user`,
      {
        method: 'PUT',
        headers: {
          apikey: params.config.supabase.publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: params.input.newPassword }),
      },
      timeoutMs,
    );
  } catch {
    throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
  }

  if (!response.ok) {
    if (response.status === HTTP_STATUS.UNAUTHORIZED || response.status === HTTP_STATUS.FORBIDDEN) {
      throw new UnauthorizedError('Invalid or expired access token');
    }
    if (response.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
      throw new AppError({
        statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
        message: 'Too many password update attempts. Please try again later.',
      });
    }
    if (response.status === HTTP_STATUS.UNPROCESSABLE_ENTITY) {
      const errCode = await parseErrorCodeSafe(response);
      if (errCode === 'same_password') {
        throw new ValidationError('New password must be different from your current password');
      }
      throw new ValidationError('Password does not meet security requirements');
    }
    if (response.status >= 500) {
      throw new ServiceUnavailableError('Authentication service is temporarily unavailable');
    }
    throw new BadRequestError('Unable to update password');
  }

  return { updated: true };
}
