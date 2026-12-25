import { ApiClientError, apiClient } from "@/lib/apiClient";

export const ADMIN_AUTH_STORAGE_KEY = "mp_admin_auth_v1";
const LEGACY_ADMIN_SESSION_KEY = "mindful_admin_authenticated";
const SHARED_BACKEND_SESSION_KEY = "mp_backend_session_v2";

export interface StoredAdminAuthSession {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number | null;
  expiresIn: number | null;
  userId: string;
  email: string;
}

interface AuthUserPayload {
  id: string;
  email: string | null;
}

interface AuthSessionPayload {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number | null;
  expiresIn: number | null;
}

interface AuthAccessPayload {
  userId: string;
  role: string | null;
  active: boolean;
  profileId: string;
}

interface AuthLoginResponse {
  user: AuthUserPayload;
  session: AuthSessionPayload | null;
  access: AuthAccessPayload | null;
}

interface AuthMeResponse {
  user: AuthUserPayload;
  access: AuthAccessPayload | null;
}

export class AdminAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 403, code = "ADMIN_AUTH_ERROR") {
    super(message);
    this.name = "AdminAuthError";
    this.status = status;
    this.code = code;
  }
}

export interface ServerAdminProfile {
  userId: string;
  email: string | null;
  name: string;
  phone: string | null;
  city: string | null;
  role: string;
  active: boolean;
}

export async function fetchAdminProfileWithApi(): Promise<ServerAdminProfile> {
  const token = readStoredAdminAuthSession()?.accessToken;
  if (!token) {
    throw new AdminAuthError("Admin sign-in required.", 401, "UNAUTHORIZED");
  }
  try {
    const res = await apiClient.get<{ profile: ServerAdminProfile }>("/admin/profile", {
      accessToken: token,
    });
    return res.profile;
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.status === 401) clearAdminAuthSession();
      throw new AdminAuthError(
        err.message || "Unable to load Admin profile.",
        err.status || 503,
        err.code
      );
    }
    throw new AdminAuthError(
      err instanceof Error ? err.message : "Unable to load Admin profile.",
      500,
      "PROFILE_LOAD_FAILED"
    );
  }
}

export async function updateAdminProfileWithApi(patch: {
  name?: string;
  phone?: string;
  city?: string;
}): Promise<ServerAdminProfile> {
  const token = readStoredAdminAuthSession()?.accessToken;
  if (!token) {
    throw new AdminAuthError("Admin sign-in required.", 401, "UNAUTHORIZED");
  }
  try {
    const res = await apiClient.patch<{ profile: ServerAdminProfile }>("/admin/profile", patch, {
      accessToken: token,
    });
    return res.profile;
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.status === 401) clearAdminAuthSession();
      throw new AdminAuthError(
        err.message || "Unable to update Admin profile.",
        err.status || 503,
        err.code
      );
    }
    throw new AdminAuthError(
      err instanceof Error ? err.message : "Unable to update Admin profile.",
      500,
      "PROFILE_UPDATE_FAILED"
    );
  }
}

export async function updateAdminPasswordWithApi(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const token = readStoredAdminAuthSession()?.accessToken;
  if (!token) {
    throw new AdminAuthError("Admin sign-in required.", 401, "UNAUTHORIZED");
  }
  try {
    await apiClient.patch(
      "/auth/password",
      { currentPassword, newPassword },
      { accessToken: token }
    );
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.status === 401) clearAdminAuthSession();
      throw new AdminAuthError(
        err.message || "Unable to update Admin password.",
        err.status || 503,
        err.code
      );
    }
    throw new AdminAuthError(
      err instanceof Error ? err.message : "Unable to update Admin password.",
      500,
      "PASSWORD_UPDATE_FAILED"
    );
  }
}

export function isAdminAuthSessionExpired(
  session: Pick<StoredAdminAuthSession, "expiresAt">
): boolean {
  if (typeof session.expiresAt !== "number" || !Number.isFinite(session.expiresAt)) {
    return false;
  }
  const expiresAtMs = session.expiresAt < 1e12 ? session.expiresAt * 1000 : session.expiresAt;
  return expiresAtMs <= Date.now();
}

export function readStoredAdminAuthSession(): StoredAdminAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ADMIN_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAdminAuthSession>;
    if (
      !parsed ||
      typeof parsed.accessToken !== "string" ||
      !parsed.accessToken ||
      typeof parsed.userId !== "string" ||
      !parsed.userId
    ) {
      return null;
    }
    const session: StoredAdminAuthSession = {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === "string" ? parsed.refreshToken : null,
      expiresAt: typeof parsed.expiresAt === "number" ? parsed.expiresAt : null,
      expiresIn: typeof parsed.expiresIn === "number" ? parsed.expiresIn : null,
      userId: parsed.userId,
      email: typeof parsed.email === "string" ? parsed.email : "",
    };
    if (isAdminAuthSessionExpired(session)) {
      window.localStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function saveStoredAdminAuthSession(session: StoredAdminAuthSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ADMIN_AUTH_STORAGE_KEY, JSON.stringify(session));
  // Remove legacy client-side demo flag whenever real auth succeeds.
  window.sessionStorage.removeItem(LEGACY_ADMIN_SESSION_KEY);
  // Keep backend-v2 adapter session aligned after verified backend Admin auth.
  window.localStorage.setItem(
    SHARED_BACKEND_SESSION_KEY,
    JSON.stringify({
      access_token: session.accessToken,
      refresh_token: session.refreshToken ?? "",
      expires_at: session.expiresAt ?? undefined,
      user: { id: session.userId, email: session.email },
    })
  );
}

export function clearAdminAuthSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
  window.sessionStorage.removeItem(LEGACY_ADMIN_SESSION_KEY);
  window.localStorage.removeItem(SHARED_BACKEND_SESSION_KEY);
}

function isVerifiedActiveAdmin(
  access: AuthAccessPayload | null | undefined,
  expectedUserId: string
): access is AuthAccessPayload {
  return Boolean(
    access &&
      access.role === "admin" &&
      access.active === true &&
      access.userId === expectedUserId
  );
}

export async function loginAdminWithApi(
  email: string,
  password: string
): Promise<StoredAdminAuthSession> {
  const normalizedEmail = email.trim();
  if (!normalizedEmail || !password) {
    throw new AdminAuthError("Enter both email and password.", 400, "MISSING_CREDENTIALS");
  }

  let data: AuthLoginResponse;
  try {
    data = await apiClient.post<AuthLoginResponse>(
      "/auth/login",
      { email: normalizedEmail, password },
      { accessToken: null }
    );
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.isNetworkError || err.status >= 500) {
        throw new AdminAuthError(
          "Unable to reach the authentication server. Please try again.",
          err.status || 503,
          err.code
        );
      }
      if (err.code === "ACCOUNT_INACTIVE") {
        throw new AdminAuthError(
          "This Admin account has been deactivated. Contact a system administrator.",
          403,
          err.code
        );
      }
      throw new AdminAuthError(err.message || "Invalid email or password.", err.status, err.code);
    }
    throw new AdminAuthError("Unable to sign in. Please try again.", 500, "LOGIN_FAILED");
  }

  const accessToken = data.session?.accessToken;
  if (!accessToken || !data.user?.id) {
    throw new AdminAuthError("Authentication did not return a valid session.", 401, "INVALID_SESSION");
  }

  if (!isVerifiedActiveAdmin(data.access, data.user.id)) {
    // Revoke the non-admin token best-effort and ensure no Admin session persists.
    await apiClient
      .post("/auth/logout", undefined, { accessToken })
      .catch(() => undefined);
    clearAdminAuthSession();
    throw new AdminAuthError(
      "This account does not have active Admin access.",
      403,
      "INSUFFICIENT_PERMISSIONS"
    );
  }

  const stored: StoredAdminAuthSession = {
    accessToken,
    refreshToken: data.session?.refreshToken ?? null,
    expiresAt: data.session?.expiresAt ?? null,
    expiresIn: data.session?.expiresIn ?? null,
    userId: data.user.id,
    email: data.user.email ?? normalizedEmail,
  };

  saveStoredAdminAuthSession(stored);
  return stored;
}

export async function verifyAdminSessionWithApi(): Promise<{
  session: StoredAdminAuthSession;
  user: AuthUserPayload;
  access: AuthAccessPayload;
} | null> {
  const stored = readStoredAdminAuthSession();
  if (!stored) {
    clearAdminAuthSession();
    return null;
  }

  try {
    const data = await apiClient.get<AuthMeResponse>("/auth/me", {
      accessToken: stored.accessToken,
    });
    if (!data?.user?.id || !isVerifiedActiveAdmin(data.access, data.user.id)) {
      clearAdminAuthSession();
      return null;
    }
    if (data.user.id !== stored.userId) {
      clearAdminAuthSession();
      return null;
    }
    return { session: stored, user: data.user, access: data.access };
  } catch (err) {
    if (err instanceof ApiClientError && (err.isNetworkError || err.status >= 500)) {
      throw new AdminAuthError(
        "Unable to verify Admin session right now. Please try again.",
        err.status || 503,
        err.code
      );
    }
    clearAdminAuthSession();
    return null;
  }
}

export async function logoutAdminWithApi(): Promise<void> {
  const stored = readStoredAdminAuthSession();
  if (stored?.accessToken) {
    await apiClient
      .post("/auth/logout", undefined, { accessToken: stored.accessToken })
      .catch(() => undefined);
  }
  clearAdminAuthSession();
}
