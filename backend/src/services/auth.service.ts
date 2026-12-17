import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import type { LoginBody, RegisterBody } from '../schemas/auth.schema';
import type {
  AuthSessionData,
  LoginResult,
  MeResult,
  RegisterResult,
  SafeAuthUser,
} from '../types/auth';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../utils/AppError';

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
 * Registers a user via Supabase Auth. Profile creation is delegated to the existing database signup trigger;
 * no manual profile insert or assumed metadata fields are sent.
 */
export async function registerUser(
  supabaseClient: SupabaseClient | null,
  input: RegisterBody,
): Promise<RegisterResult> {
  if (!supabaseClient) {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }

  let data: { user: User | null; session: Session | null };
  let error: AuthError | null;

  try {
    const response = await supabaseClient.auth.signUp({
      email: input.email,
      password: input.password,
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
 * Authenticates a user with email and password through Supabase Auth.
 */
export async function loginUser(
  supabaseClient: SupabaseClient | null,
  input: LoginBody,
): Promise<LoginResult> {
  if (!supabaseClient) {
    throw new ServiceUnavailableError('Authentication service is not configured');
  }

  let data: { user: User | null; session: Session | null };
  let error: AuthError | null;

  try {
    const response = await supabaseClient.auth.signInWithPassword({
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

  return {
    user: toSafeAuthUser(data.user),
    session: toAuthSessionData(data.session),
  };
}

/**
 * Returns safe profile information from the verified Supabase Auth user without assuming portal roles.
 */
export function getAuthenticatedProfile(user: User): MeResult {
  return {
    user: toSafeAuthUser(user),
  };
}
