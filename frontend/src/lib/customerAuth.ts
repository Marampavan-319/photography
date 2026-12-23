import { apiClient, ApiClientError } from "@/lib/apiClient";

export const CUSTOMER_AUTH_SESSION_KEY = "mp_customer_auth_session_v1";

export interface SafeAuthUser {
  id: string;
  email: string | null;
  emailConfirmedAt: string | null;
  createdAt: string;
  lastSignInAt: string | null;
}

export interface AuthSessionData {
  accessToken: string;
  tokenType: "bearer";
  expiresIn: number;
  expiresAt: number | null;
}

export interface LoginApiResponse {
  user: SafeAuthUser;
  session: AuthSessionData & { refreshToken?: string };
}

export interface RegisterApiResponse {
  user: SafeAuthUser;
  session: (AuthSessionData & { refreshToken?: string }) | null;
  requiresEmailConfirmation: boolean;
}

export interface StoredCustomerAuthSession {
  user: SafeAuthUser;
  session: AuthSessionData;
}

export interface RegisterCustomerApiResult {
  user: SafeAuthUser;
  session: AuthSessionData | null;
  requiresEmailConfirmation: boolean;
  message?: string;
}

function toSafeSessionData(session: AuthSessionData): AuthSessionData {
  return {
    accessToken: session.accessToken,
    tokenType: session.tokenType,
    expiresIn: session.expiresIn,
    expiresAt: session.expiresAt ?? null,
  };
}

export function isAuthSessionExpired(
  session: Pick<AuthSessionData, "expiresAt">,
  nowMs: number = Date.now()
): boolean {
  if (typeof session.expiresAt !== "number" || !Number.isFinite(session.expiresAt)) {
    return false;
  }
  return session.expiresAt * 1000 <= nowMs;
}

export function hasRawStoredCustomerAuthSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CUSTOMER_AUTH_SESSION_KEY) !== null;
  } catch {
    return false;
  }
}

export function clearStoredCustomerAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CUSTOMER_AUTH_SESSION_KEY);
  } catch {
    // Ignore storage removal errors in restricted browsing modes.
  }
}

export function readStoredCustomerAuthSession(): StoredCustomerAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CUSTOMER_AUTH_SESSION_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredCustomerAuthSession> | null;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !parsed.user ||
      typeof parsed.user.id !== "string" ||
      !parsed.session ||
      typeof parsed.session.accessToken !== "string" ||
      parsed.session.accessToken.trim().length === 0
    ) {
      clearStoredCustomerAuthSession();
      return null;
    }

    if (isAuthSessionExpired(parsed.session)) {
      clearStoredCustomerAuthSession();
      return null;
    }

    return {
      user: parsed.user,
      session: toSafeSessionData(parsed.session),
    };
  } catch {
    clearStoredCustomerAuthSession();
    return null;
  }
}

export function writeStoredCustomerAuthSession(
  stored: StoredCustomerAuthSession
): void {
  if (typeof window === "undefined") return;
  try {
    const safeRecord: StoredCustomerAuthSession = {
      user: stored.user,
      session: toSafeSessionData(stored.session),
    };
    window.localStorage.setItem(
      CUSTOMER_AUTH_SESSION_KEY,
      JSON.stringify(safeRecord)
    );
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function formatAuthApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError) {
    if (err.status === 422 && err.details && err.details.length > 0) {
      return err.details[0].message;
    }
    if (err.message.trim().length > 0) {
      return err.message;
    }
  }
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}

export async function loginCustomerAccount(
  email: string,
  password: string
): Promise<StoredCustomerAuthSession> {
  const result = await apiClient.post<LoginApiResponse>(
    "/auth/login",
    { email, password },
    { accessToken: null }
  );

  if (
    !result ||
    !result.user ||
    typeof result.user.id !== "string" ||
    !result.session ||
    typeof result.session.accessToken !== "string" ||
    result.session.accessToken.trim().length === 0
  ) {
    throw new ApiClientError({
      message: "Authentication service returned an incomplete session response",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  }

  return {
    user: result.user,
    session: toSafeSessionData(result.session),
  };
}

export async function registerCustomerAccount(
  email: string,
  password: string,
  metadata?: { name?: string; phone?: string }
): Promise<RegisterCustomerApiResult> {
  const payload: Record<string, unknown> = { email, password };
  if (metadata?.name && metadata.name.trim().length >= 2) {
    payload.name = metadata.name.trim();
  }
  if (metadata?.phone && metadata.phone.trim().length >= 7) {
    payload.phone = metadata.phone.trim();
  }

  const envelope = await apiClient.requestEnvelope<RegisterApiResponse>(
    "POST",
    "/auth/register",
    payload,
    { accessToken: null }
  );

  const data = envelope.data;
  if (!data || !data.user || typeof data.user.id !== "string") {
    throw new ApiClientError({
      message:
        "Authentication service returned an incomplete registration response",
      status: 503,
      code: "SERVICE_UNAVAILABLE",
    });
  }

  const safeSession =
    data.session &&
    typeof data.session.accessToken === "string" &&
    data.session.accessToken.trim().length > 0
      ? toSafeSessionData(data.session)
      : null;

  const requiresEmailConfirmation =
    Boolean(data.requiresEmailConfirmation) || safeSession === null;

  return {
    user: data.user,
    session: safeSession,
    requiresEmailConfirmation,
    message: envelope.message,
  };
}

export async function logoutCustomerAccount(): Promise<void> {
  try {
    await apiClient.post("/auth/logout", {});
  } catch {
    // Always clear local session even if server logout fails or session already expired.
  }
}

export async function forgotCustomerPassword(
  email: string,
  redirectTo?: string
): Promise<{ message: string }> {
  const envelope = await apiClient.requestEnvelope<{ sent?: boolean }>(
    "POST",
    "/auth/forgot-password",
    {
      email: email.trim().toLowerCase(),
      ...(redirectTo ? { redirectTo } : {}),
    },
    { accessToken: null }
  );
  return {
    message:
      envelope.message ||
      "If an account exists for that email, a password reset link has been sent.",
  };
}
