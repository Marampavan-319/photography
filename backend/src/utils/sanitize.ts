const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Strips dangerous ASCII control characters (preserving tabs/newlines where explicitly allowed)
 * and trims whitespace from untrusted user input strings.
 */
export function sanitizeText(value: string): string {
  return value.replace(CONTROL_CHARS_REGEX, '').trim();
}

/**
 * Validates and normalizes an incoming X-Request-Id header to prevent header/log injection.
 */
export function sanitizeRequestId(rawId: unknown, maxLength = 128): string | null {
  if (typeof rawId !== 'string') {
    return null;
  }

  const trimmed = rawId.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) {
    return null;
  }

  // Allow only safe identifier characters
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return null;
  }

  return trimmed;
}
