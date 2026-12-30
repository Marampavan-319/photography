import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const GUEST_CHAT_COOKIE_NAME = 'mp_chat_guest_v1';
export const GUEST_TOKEN_BYTES = 32;
export const GUEST_SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

/**
 * Generates a cryptographically random opaque guest token.
 * Only its SHA-256 hash should ever be stored in Supabase.
 */
export function generateGuestToken(): string {
  return randomBytes(GUEST_TOKEN_BYTES).toString('base64url');
}

/**
 * Returns the SHA-256 hex hash of a raw guest token.
 * Never store raw guest tokens in the database.
 */
export function hashGuestToken(rawToken: string): string {
  const trimmed = rawToken.trim();
  if (trimmed.length < 16) {
    throw new Error('Invalid guest token');
  }
  return createHash('sha256').update(trimmed).digest('hex');
}

/**
 * Constant-time comparison between a raw guest token and a stored SHA-256 hex hash.
 */
export function verifyGuestTokenHash(rawToken: string, expectedHash: string): boolean {
  try {
    const actual = Buffer.from(hashGuestToken(rawToken), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Builds secure HttpOnly cookie attributes for opaque guest chat sessions.
 * Never uses localStorage or sessionStorage.
 */
export function buildGuestCookieOptions(isProduction: boolean) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict' as const,
    path: '/api/chatbot',
    maxAge: GUEST_SESSION_TTL_SECONDS,
  };
}
