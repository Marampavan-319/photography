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
  accessContext?: {
    role: string | null;
    active: boolean;
  };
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
    return {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === "string" ? parsed.refreshToken : null,
      expiresAt: typeof parsed.expiresAt === "number" ? parsed.expiresAt : null,
      expiresIn: typeof parsed.expiresIn === "number" ? parsed.expiresIn : null,
      userId: parsed.userId,
      email: typeof parsed.email === "string" ? parsed.email : "",
    };
  } catch {
    return null;
  }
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

  if (loginRes.accessContext && loginRes.accessContext.role !== "ambassador") {
    void apiClient
      .post("/auth/logout", undefined, { accessToken })
      .catch(() => {});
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
      .catch(() => {});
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
}): Promise<ServerAmbassadorProfile> {
  const validation = validateCustomerProfilePatch(input);
  if (!validation.ok) {
    throw new ApiClientError({
      message: validation.error,
      status: 422,
      code: "VALIDATION_ERROR",
    });
  }
  const res = await apiClient.patch<{ profile: ServerAmbassadorProfile }>(
    "/ambassadors/me",
    validation.payload,
    { accessToken: requireAmbassadorToken() }
  );
  return res.profile;
}

export async function fetchAmbassadorReferralsFromApi(
  page = 1,
  limit = 50
): Promise<ServerAmbassadorReferralsPage> {
  return apiClient.get<ServerAmbassadorReferralsPage>(
    `/ambassadors/me/referrals?page=${page}&limit=${limit}`,
    { accessToken: requireAmbassadorToken() }
  );
}
