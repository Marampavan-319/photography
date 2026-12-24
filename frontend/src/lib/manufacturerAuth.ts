import { ApiClientError, apiClient } from "@/lib/apiClient";

export const MANUFACTURER_AUTH_STORAGE_KEY = "mp_manufacturer_auth_v1";
const LEGACY_MANUFACTURER_SESSION_KEY = "mp_manufacturer_session_v1";
const SHARED_BACKEND_SESSION_KEY = "mp_backend_session_v2";

export interface StoredManufacturerAuthSession {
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

export class ManufacturerAuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 403, code = "MANUFACTURER_AUTH_ERROR") {
    super(message);
    this.name = "ManufacturerAuthError";
    this.status = status;
    this.code = code;
  }
}

export function isManufacturerAuthSessionExpired(
  session: Pick<StoredManufacturerAuthSession, "expiresAt">
): boolean {
  if (typeof session.expiresAt !== "number" || !Number.isFinite(session.expiresAt)) {
    return false;
  }
  const expiresAtMs = session.expiresAt < 1e12 ? session.expiresAt * 1000 : session.expiresAt;
  return expiresAtMs <= Date.now();
}

export function readStoredManufacturerAuthSession(): StoredManufacturerAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MANUFACTURER_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredManufacturerAuthSession>;
    if (
      !parsed ||
      typeof parsed.accessToken !== "string" ||
      !parsed.accessToken ||
      typeof parsed.userId !== "string" ||
      !parsed.userId
    ) {
      return null;
    }
    const session: StoredManufacturerAuthSession = {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === "string" ? parsed.refreshToken : null,
      expiresAt: typeof parsed.expiresAt === "number" ? parsed.expiresAt : null,
      expiresIn: typeof parsed.expiresIn === "number" ? parsed.expiresIn : null,
      userId: parsed.userId,
      email: typeof parsed.email === "string" ? parsed.email : "",
    };
    if (isManufacturerAuthSessionExpired(session)) {
      window.localStorage.removeItem(MANUFACTURER_AUTH_STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function saveStoredManufacturerAuthSession(session: StoredManufacturerAuthSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MANUFACTURER_AUTH_STORAGE_KEY, JSON.stringify(session));
  window.localStorage.removeItem(LEGACY_MANUFACTURER_SESSION_KEY);
  // Keep backend-v2 adapter session aligned after verified backend Manufacturer auth.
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

export function clearManufacturerAuthSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(MANUFACTURER_AUTH_STORAGE_KEY);
  window.localStorage.removeItem(LEGACY_MANUFACTURER_SESSION_KEY);
  window.localStorage.removeItem(SHARED_BACKEND_SESSION_KEY);
}

function isVerifiedActiveManufacturer(
  access: AuthAccessPayload | null | undefined,
  expectedUserId: string
): access is AuthAccessPayload {
  return Boolean(
    access &&
      access.role === "manufacturer" &&
      access.active === true &&
      access.userId === expectedUserId
  );
}

export async function loginManufacturerWithApi(
  email: string,
  password: string
): Promise<StoredManufacturerAuthSession> {
  const normalizedEmail = email.trim();
  if (!normalizedEmail || !password) {
    throw new ManufacturerAuthError("Enter both email and password.", 400, "MISSING_CREDENTIALS");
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
        throw new ManufacturerAuthError(
          "Unable to reach the authentication server. Please try again.",
          err.status || 503,
          err.code
        );
      }
      if (err.code === "ACCOUNT_INACTIVE") {
        throw new ManufacturerAuthError(
          "This Manufacturer account has been deactivated. Contact an administrator.",
          403,
          err.code
        );
      }
      throw new ManufacturerAuthError(
        err.message || "Invalid email or password.",
        err.status,
        err.code
      );
    }
    throw new ManufacturerAuthError("Unable to sign in. Please try again.", 500, "LOGIN_FAILED");
  }

  const accessToken = data.session?.accessToken;
  if (!accessToken || !data.user?.id) {
    throw new ManufacturerAuthError(
      "Authentication did not return a valid session.",
      401,
      "INVALID_SESSION"
    );
  }

  if (!isVerifiedActiveManufacturer(data.access, data.user.id)) {
    // Revoke the wrong-role token best-effort and clear any stored Manufacturer session.
    await apiClient
      .post("/auth/logout", undefined, { accessToken })
      .catch(() => undefined);
    clearManufacturerAuthSession();
    throw new ManufacturerAuthError(
      "This account does not have active Manufacturer access.",
      403,
      "INSUFFICIENT_PERMISSIONS"
    );
  }

  const stored: StoredManufacturerAuthSession = {
    accessToken,
    refreshToken: data.session?.refreshToken ?? null,
    expiresAt: data.session?.expiresAt ?? null,
    expiresIn: data.session?.expiresIn ?? null,
    userId: data.user.id,
    email: data.user.email ?? normalizedEmail,
  };

  saveStoredManufacturerAuthSession(stored);
  return stored;
}

export async function verifyManufacturerSessionWithApi(): Promise<{
  session: StoredManufacturerAuthSession;
  user: AuthUserPayload;
  access: AuthAccessPayload;
} | null> {
  const stored = readStoredManufacturerAuthSession();
  if (!stored) {
    clearManufacturerAuthSession();
    return null;
  }

  try {
    const data = await apiClient.get<AuthMeResponse>("/auth/me", {
      accessToken: stored.accessToken,
    });
    if (
      !data?.user?.id ||
      !isVerifiedActiveManufacturer(data.access, data.user.id) ||
      data.user.id !== stored.userId
    ) {
      clearManufacturerAuthSession();
      return null;
    }
    return { session: stored, user: data.user, access: data.access };
  } catch (err) {
    if (err instanceof ApiClientError && (err.isNetworkError || err.status >= 500)) {
      throw new ManufacturerAuthError(
        "Unable to verify Manufacturer session right now. Please try again.",
        err.status || 503,
        err.code
      );
    }
    clearManufacturerAuthSession();
    return null;
  }
}

export async function logoutManufacturerWithApi(): Promise<void> {
  const stored = readStoredManufacturerAuthSession();
  if (stored?.accessToken) {
    await apiClient
      .post("/auth/logout", undefined, { accessToken: stored.accessToken })
      .catch(() => undefined);
  }
  clearManufacturerAuthSession();
}

export interface ServerManufacturerProfile {
  userId: string;
  email: string | null;
  name: string;
  phone: string | null;
  city: string | null;
  role: "admin" | "manufacturer" | null;
  active: boolean;
}

export interface ServerManufacturerDashboard {
  assignedOrders: {
    total: number;
    byStage: Record<number, number>;
  };
  support: {
    total: number;
    open: number;
  };
}

export async function fetchManufacturerProfileWithApi(): Promise<ServerManufacturerProfile> {
  const stored = readStoredManufacturerAuthSession();
  if (!stored) {
    clearManufacturerAuthSession();
    throw new ManufacturerAuthError("Manufacturer sign-in required.", 401, "UNAUTHORIZED");
  }

  try {
    const res = await apiClient.get<{ profile: ServerManufacturerProfile }>(
      "/manufacturer/profile",
      { accessToken: stored.accessToken }
    );
    return res.profile;
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.status === 401) {
        clearManufacturerAuthSession();
      }
      throw new ManufacturerAuthError(
        err.message || "Unable to load manufacturer profile.",
        err.status || 503,
        err.code
      );
    }
    throw new ManufacturerAuthError("Unable to load manufacturer profile.", 503, "FETCH_FAILED");
  }
}

export async function fetchManufacturerDashboardWithApi(): Promise<ServerManufacturerDashboard> {
  const stored = readStoredManufacturerAuthSession();
  if (!stored) {
    clearManufacturerAuthSession();
    throw new ManufacturerAuthError("Manufacturer sign-in required.", 401, "UNAUTHORIZED");
  }

  try {
    return await apiClient.get<ServerManufacturerDashboard>("/manufacturer/dashboard", {
      accessToken: stored.accessToken,
    });
  } catch (err) {
    if (err instanceof ApiClientError) {
      if (err.status === 401) {
        clearManufacturerAuthSession();
      }
      throw new ManufacturerAuthError(
        err.message || "Unable to load manufacturer dashboard.",
        err.status || 503,
        err.code
      );
    }
    throw new ManufacturerAuthError("Unable to load manufacturer dashboard.", 503, "FETCH_FAILED");
  }
}
