const DEV_TRUSTED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
] as const;

function parseStrictOrigin(raw: string): string | null {
  if (!raw || raw === "null") {
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.origin !== raw) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export interface BffOriginCheckEnv {
  NODE_ENV?: string;
  APP_ALLOWED_ORIGINS?: string;
}

/**
 * Validates the HTTP `Origin` header for Next.js BFF routes without trusting
 * client-controlled `Host` or `X-Forwarded-Host` headers.
 *
 * - Missing `Origin` header (null) is permitted for same-origin non-browser calls.
 * - Malformed, empty, `"null"`, path-bearing, or non-http(s) origins are rejected.
 * - In development (`NODE_ENV !== "production"`), explicitly trusts
 *   `http://localhost:3000` and `http://127.0.0.1:3000`.
 * - In production, trusts only `requestOrigin` and explicit server-configured
 *   origins in `APP_ALLOWED_ORIGINS` (comma-separated, never wildcards).
 */
export function isTrustedBffOrigin(
  originHeader: string | null,
  requestOrigin: string,
  env: BffOriginCheckEnv = process.env,
): boolean {
  if (originHeader === null) {
    return true;
  }

  const normalizedOrigin = parseStrictOrigin(originHeader);
  if (!normalizedOrigin) {
    return false;
  }

  const allowed = new Set<string>();
  const normalizedRequestOrigin = parseStrictOrigin(requestOrigin);
  if (normalizedRequestOrigin) {
    allowed.add(normalizedRequestOrigin);
  }

  if (env.NODE_ENV !== "production") {
    for (const devOrigin of DEV_TRUSTED_ORIGINS) {
      allowed.add(devOrigin);
    }
  } else if (typeof env.APP_ALLOWED_ORIGINS === "string") {
    for (const candidate of env.APP_ALLOWED_ORIGINS.split(",")) {
      const normalized = parseStrictOrigin(candidate.trim());
      if (normalized) {
        allowed.add(normalized);
      }
    }
  }

  return allowed.has(normalizedOrigin);
}
