import { ApiClientError, apiClient } from "@/lib/apiClient";
import { AMBASSADOR_SESSION_KEY, type AmbassadorSession } from "@/lib/ambassador-demo";
import { validateCustomerProfilePatch } from "@/lib/customerProfile";

export const AMBASSADOR_AUTH_STORAGE_KEY = "mp_ambassador_auth_v1";

export interface StoredAmbassadorAuthSession {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number | null;
  expiresIn: number | null;
  userId: string;
  email: string;
}

export interface ServerAmbassadorProfile {
  userId: string;
  email: string;
  name: string;
  phone: string;
  city: string;
  profileActive: boolean;
  ambassadorActive: boolean;
  referralCode: string;
  applicationId: string;
  createdAt: string;
  social: string;
  experience: string;
  socialLinks?: Record<string, string> | null;
  bio?: string | null;
  college?: string | null;
  pincode?: string | null;
}

export interface ServerAmbassadorReferralItem {
  orderId: string;
  createdAt: string;
}

export interface ServerAmbassadorReferralsPage {
  items: ServerAmbassadorReferralItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ServerAmbassadorNotificationItem {
  id: string;
  type: "approved" | "rejected";
  title: string;
  message: string;
  applicationId: string;
  status: "Approved" | "Rejected";
  createdAt: string;
  persisted: false;
}

export interface ServerAmbassadorNotificationsPage {
  items: ServerAmbassadorNotificationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  synthesized: boolean;
  persistentReadStateSupported: boolean;
}

interface LoginApiResponse {
  user: {
    id: string;
    email: string | null;
  };
  session: {
    accessToken: string;
    refreshToken: string | null;
    expiresAt: number | null;
    expiresIn: number | null;
  } | null;
  access?: {
    role: string | null;
    active: boolean;
  } | null;
}

export function isAmbassadorAuthSessionExpired(
  session: Pick<StoredAmbassadorAuthSession, "expiresAt">
): boolean {
  if (typeof session.expiresAt !== "number" || !Number.isFinite(session.expiresAt)) {
    return false;
  }
  const expiresAtMs = session.expiresAt < 1e12 ? session.expiresAt * 1000 : session.expiresAt;
  return expiresAtMs <= Date.now();
}

export function readStoredAmbassadorAuthSession(): StoredAmbassadorAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AMBASSADOR_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAmbassadorAuthSession>;
    if (!parsed || typeof parsed.accessToken !== "string" || !parsed.accessToken || typeof parsed.userId !== "string") {
      return null;
    }
    const session: StoredAmbassadorAuthSession = {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === "string" ? parsed.refreshToken : null,
      expiresAt: typeof parsed.expiresAt === "number" ? parsed.expiresAt : null,
      expiresIn: typeof parsed.expiresIn === "number" ? parsed.expiresIn : null,
      userId: parsed.userId,
      email: typeof parsed.email === "string" ? parsed.email : "",
    };
    if (isAmbassadorAuthSessionExpired(session)) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function isMatchingAmbassadorSession(
  storedAuth: StoredAmbassadorAuthSession | null,
  uiSession: AmbassadorSession | null
): uiSession is AmbassadorSession {
  if (!storedAuth || !uiSession) return false;
  if (uiSession.ambassadorId !== storedAuth.userId) return false;
  if (
    storedAuth.email &&
    uiSession.email &&
    storedAuth.email.toLowerCase() !== uiSession.email.toLowerCase()
  ) {
    return false;
  }
  return true;
}

export function writeStoredAmbassadorAuthSession(session: StoredAmbassadorAuthSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AMBASSADOR_AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredAmbassadorAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AMBASSADOR_AUTH_STORAGE_KEY);
    window.localStorage.removeItem(AMBASSADOR_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

function requireAmbassadorToken(): string {
  const auth = readStoredAmbassadorAuthSession();
  if (!auth?.accessToken) {
    throw new ApiClientError({
      message: "Ambassador authentication required.",
      status: 401,
      code: "UNAUTHORIZED",
    });
  }
  return auth.accessToken;
}

export function mapServerAmbassadorToUiSession(
  profile: ServerAmbassadorProfile
): AmbassadorSession {
  return {
    ambassadorId: profile.userId,
    email: profile.email,
    name: profile.name || profile.email.split("@")[0] || "Ambassador",
    referralCode: profile.referralCode,
    signedInAt: new Date().toISOString(),
  };
}

export async function loginAmbassadorWithApi(
  email: string,
  password: string
): Promise<{ auth: StoredAmbassadorAuthSession; profile: ServerAmbassadorProfile }> {
  const loginRes = await apiClient.post<LoginApiResponse>(
    "/auth/login",
    { email: email.trim().toLowerCase(), password },
    { accessToken: null }
  );

  if (!loginRes.session?.accessToken) {
    throw new ApiClientError({
      message: "Unable to establish an authenticated session.",
      status: 401,
      code: "UNAUTHORIZED",
    });
  }

  const accessToken = loginRes.session.accessToken;

  if (
    !loginRes.access ||
    loginRes.access.role !== "ambassador" ||
    loginRes.access.active !== true
  ) {
    void apiClient
      .post("/auth/logout", undefined, { accessToken })
      .catch(() => { });
    throw new ApiClientError({
      message: "This account does not have active Ambassador portal access.",
      status: 403,
      code: "INSUFFICIENT_PERMISSIONS",
    });
  }

  try {
    const meRes = await apiClient.get<{ profile: ServerAmbassadorProfile }>(
      "/ambassadors/me",
      { accessToken }
    );

    const auth: StoredAmbassadorAuthSession = {
      accessToken,
      refreshToken: loginRes.session.refreshToken ?? null,
      expiresAt: loginRes.session.expiresAt ?? null,
      expiresIn: loginRes.session.expiresIn ?? null,
      userId: loginRes.user.id,
      email: (loginRes.user.email || email).trim().toLowerCase(),
    };
    writeStoredAmbassadorAuthSession(auth);
    return { auth, profile: meRes.profile };
  } catch (err) {
    void apiClient
      .post("/auth/logout", undefined, { accessToken })
      .catch(() => { });
    throw err;
  }
}

export async function requestAmbassadorPasswordReset(email: string): Promise<void> {
  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}/ambassador/auth`
      : undefined;
  await apiClient.post(
    "/auth/forgot-password",
    {
      email: email.trim().toLowerCase(),
      ...(redirectTo ? { redirectTo } : {}),
    },
    { accessToken: null }
  );
}

export async function logoutAmbassadorWithApi(): Promise<void> {
  const current = readStoredAmbassadorAuthSession();
  clearStoredAmbassadorAuthSession();
  if (!current?.accessToken) return;
  try {
    await apiClient.post("/auth/logout", undefined, {
      accessToken: current.accessToken,
    });
  } catch {
    // Local session is already cleared regardless of network/rate-limit errors
  }
}

export async function fetchAmbassadorProfileFromApi(): Promise<ServerAmbassadorProfile> {
  const res = await apiClient.get<{ profile: ServerAmbassadorProfile }>(
    "/ambassadors/me",
    { accessToken: requireAmbassadorToken() }
  );
  return res.profile;
}

export async function updateAmbassadorProfileOnApi(input: {
  name?: string;
  phone?: string;
  city?: string;
  socialLinks?: Record<string, string> | null;
  bio?: string | null;
  college?: string | null;
  pincode?: string | null;
}): Promise<ServerAmbassadorProfile> {
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined || input.phone !== undefined || input.city !== undefined) {
    const validation = validateCustomerProfilePatch({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.city !== undefined ? { city: input.city } : {}),
    });
    if (!validation.ok) {
      throw new ApiClientError({
        message: validation.error,
        status: 422,
        code: "VALIDATION_ERROR",
      });
    }
    Object.assign(payload, validation.payload);
  }
  if (input.socialLinks !== undefined) payload.socialLinks = input.socialLinks;
  if (input.bio !== undefined) payload.bio = input.bio;
  if (input.college !== undefined) payload.college = input.college;
  if (input.pincode !== undefined) payload.pincode = input.pincode;

  if (Object.keys(payload).length === 0) {
    throw new ApiClientError({
      message: "At least one profile field must be provided for update.",
      status: 422,
      code: "VALIDATION_ERROR",
    });
  }

  const res = await apiClient.patch<{ profile: ServerAmbassadorProfile }>(
    "/ambassadors/me",
    payload,
    { accessToken: requireAmbassadorToken() }
  );
  return res.profile;
}

export async function fetchAmbassadorReferralsFromApi(
  page = 1,
  limit = 50,
  filters?: { from?: string; to?: string }
): Promise<ServerAmbassadorReferralsPage> {
  return apiClient.get<ServerAmbassadorReferralsPage>("/ambassadors/me/referrals", {
    accessToken: requireAmbassadorToken(),
    query: {
      page,
      limit,
      ...(filters?.from ? { from: filters.from } : {}),
      ...(filters?.to ? { to: filters.to } : {}),
    },
  });
}

export async function fetchAmbassadorNotificationsFromApi(
  page = 1,
  limit = 20
): Promise<ServerAmbassadorNotificationsPage> {
  return apiClient.get<ServerAmbassadorNotificationsPage>("/notifications", {
    accessToken: requireAmbassadorToken(),
    query: { page, limit },
  });
}
