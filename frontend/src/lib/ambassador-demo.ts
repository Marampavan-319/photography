import { backendProfile, currentBackendRole, backendAmbassadorCode } from "@/lib/backend-v2";
import {
  listManufacturerCustomers,
  listManufacturerOrders,
  listPostNotificationsForAmbassador,
  markPostNotificationRead,
  readApprovedAmbassadors,
  type ManufacturerCustomer,
  type ManufacturerOrder,
} from "@/lib/portal-data";

export type AmbassadorAccount = {
  id: string;
  name: string;
  email: string;
  username?: string;
  password: string;
  referralCode: string;
  college?: string;
  pincode?: string;
};

export type AmbassadorSession = {
  ambassadorId: string;
  email: string;
  name: string;
  referralCode: string;
  college?: string;
  signedInAt: string;
};

export type AmbassadorNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  kind?: "post" | "system";
  postId?: string;
  postType?: "gallery" | "text";
  excerpt?: string;
  college?: string;
  thumbnailUrl?: string;
  postedAt?: string;
};

export type AmbassadorProfileRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  college?: string;
  pincode?: string;
  social: string;
  bio: string;
  referralCode: string;
};

export type AmbassadorWorkspace = {
  profile: AmbassadorProfileRecord;
  ambassadorId: string;
  customers: ManufacturerCustomer[];
  orders: ManufacturerOrder[];
  commissions: unknown[];
  notifications: AmbassadorNotification[];
};

export const AMBASSADOR_SESSION_KEY = "mp_ambassador_session_v1";
export const AMBASSADOR_ACCOUNTS: AmbassadorAccount[] = [];

export function getAmbassadorAccounts(): AmbassadorAccount[] {
  const approved = typeof window === "undefined" ? [] : readApprovedAmbassadors();
  const merged = [...AMBASSADOR_ACCOUNTS];
  approved.filter((account) => account.active !== false).forEach((account) => {
    if (!merged.some((item) => item.id === account.id || item.email.toLowerCase() === account.email.toLowerCase())) {
      merged.push({
        id: account.id,
        name: account.name,
        email: account.email,
        password: account.password,
        referralCode: account.referralCode,
        college: account.college,
        pincode: account.pincode,
      });
    }
  });
  return merged;
}

export function authenticateAmbassador(email: string, password: string): AmbassadorAccount | null {
  const normalizedEmail = email.trim().toLowerCase();
  return getAmbassadorAccounts().find(
    (account) => account.email.toLowerCase() === normalizedEmail && account.password === password
  ) ?? null;
}

export function createAmbassadorSession(account: AmbassadorAccount): AmbassadorSession {
  return {
    ambassadorId: account.id,
    email: account.email,
    name: account.name,
    referralCode: account.referralCode,
    college: account.college,
    signedInAt: new Date().toISOString(),
  };
}

export function getAmbassadorSession(): AmbassadorSession | null {
  const raw = window.localStorage.getItem(AMBASSADOR_SESSION_KEY);
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as AmbassadorSession;
    if (
      !session ||
      typeof session.ambassadorId !== "string" ||
      typeof session.email !== "string" ||
      typeof session.referralCode !== "string"
    ) {
      return null;
    }

    const authRaw = window.localStorage.getItem("mp_ambassador_auth_v1");
    if (authRaw) {
      const auth = JSON.parse(authRaw) as {
        accessToken?: unknown;
        userId?: unknown;
        expiresAt?: unknown;
      };
      if (
        typeof auth?.accessToken === "string" &&
        auth.accessToken.length > 0 &&
        auth.userId === session.ambassadorId
      ) {
        if (typeof auth.expiresAt === "number" && Number.isFinite(auth.expiresAt)) {
          const expiresAtMs = auth.expiresAt < 1e12 ? auth.expiresAt * 1000 : auth.expiresAt;
          if (expiresAtMs <= Date.now()) {
            return null;
          }
        }
        return session;
      }
    }

    const account = getAmbassadorAccounts().find(
      (item) => item.id === session.ambassadorId && item.email.toLowerCase() === session.email.toLowerCase()
    );
    return account ? session : null;
  } catch {
    return null;
  }
}

export function getAmbassadorProfile(ambassadorId: string): AmbassadorProfileRecord | null {
  const account = getAmbassadorAccounts().find((item) => item.id === ambassadorId);
  if (!account) return null;
  let profiles: Array<Record<string, unknown>> = [];
  try {
    profiles = JSON.parse(window.localStorage.getItem("mp_ambassadors_v1") || "[]") as Array<Record<string, unknown>>;
  } catch {
    profiles = [];
  }
  const saved = profiles.find((item) => item.id === account.id || String(item.email || "").toLowerCase() === account.email.toLowerCase());
  return {
    id: account.id,
    name: String(saved?.name || account.name),
    email: account.email,
    phone: String(saved?.phone || ""),
    city: String(saved?.city || ""),
    college: String(account.college || saved?.college || ""),
    pincode: String(account.pincode || saved?.pincode || ""),
    social: String(saved?.social || ""),
    bio: String(saved?.bio || ""),
    referralCode: account.referralCode,
  };
}

export function updateAmbassadorAccountProfile(
  ambassadorId: string,
  updates: Pick<AmbassadorProfileRecord, "name" | "phone" | "city" | "social" | "bio">
): { ok: boolean; error?: string } {
  const current = getAmbassadorProfile(ambassadorId);
  if (!current) return { ok: false, error: "Ambassador account not found." };
  const name = updates.name.trim();
  if (name.length < 2) return { ok: false, error: "Enter a name with at least two characters." };
  if (updates.phone.trim() && updates.phone.trim().length < 7) {
    return { ok: false, error: "Enter a valid phone number." };
  }
  const next = { ...current, ...updates, name, phone: updates.phone.trim(), city: updates.city.trim(), social: updates.social.trim(), bio: updates.bio.trim() };
  const profiles = (() => {
    try { return JSON.parse(window.localStorage.getItem("mp_ambassadors_v1") || "[]") as Array<Record<string, unknown>>; }
    catch { return []; }
  })();
  const exists = profiles.some((item) => item.id === ambassadorId || String(item.email || "").toLowerCase() === current.email.toLowerCase());
  const updatedProfiles = exists
    ? profiles.map((item) => item.id === ambassadorId || String(item.email || "").toLowerCase() === current.email.toLowerCase() ? { ...item, ...next } : item)
    : [{ ...next, status: "Active", tier: "Commission rate not configured", registeredAt: new Date().toISOString() }, ...profiles];
  window.localStorage.setItem("mp_ambassadors_v1", JSON.stringify(updatedProfiles));

  const approved = readApprovedAmbassadors().map((item) =>
    item.id === ambassadorId ? { ...item, name } : item
  );
  window.localStorage.setItem("mp_approved_ambassadors_v1", JSON.stringify(approved));

  const session = getAmbassadorSession();
  if (session?.ambassadorId === ambassadorId) {
    window.localStorage.setItem(AMBASSADOR_SESSION_KEY, JSON.stringify({ ...session, name }));
  }
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}

export function getAmbassadorWorkspace(
  ambassadorId: string,
  fallbackSession?: AmbassadorSession
): AmbassadorWorkspace {
  const foundAccount = getAmbassadorAccounts().find((item) => item.id === ambassadorId);
  const account = foundAccount ?? (fallbackSession
    ? {
        id: fallbackSession.ambassadorId,
        name: fallbackSession.name,
        email: fallbackSession.email,
        referralCode: fallbackSession.referralCode,
        college: fallbackSession.college,
      }
    : null);
  if (!account) throw new Error("Unknown Ambassador account");

  const key = `mp_ambassador_workspace_v1:${ambassadorId}`;
  const raw = window.localStorage.getItem(key);
  let saved: AmbassadorWorkspace | null = null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as AmbassadorWorkspace;
      if (parsed.ambassadorId === ambassadorId) saved = parsed;
    } catch {
      // Ignore malformed legacy workspace data.
    }
  }

  const referralCode = account.referralCode;
  const profile = getAmbassadorProfile(ambassadorId) || {
    id: account.id, name: account.name, email: account.email, phone: "", city: "", social: "", bio: "", referralCode,
  };
  const customers = listManufacturerCustomers().filter((customer) => customer.referredBy === referralCode);
  const orders = listManufacturerOrders().filter((order) => order.referralCode === referralCode);
  const previousCustomers = saved?.customers ?? [];
  const previousOrders = saved?.orders ?? [];
  const notifications = saved?.notifications ?? [];
  const generated: AmbassadorNotification[] = [];

  customers.forEach((customer) => {
    if (!previousCustomers.some((item) => item.email.toLowerCase() === customer.email.toLowerCase())) {
      generated.push({
        id: `customer-${customer.email.toLowerCase()}`,
        title: "New referred customer",
        message: `${customer.name} registered using your referral identity.`,
        createdAt: new Date().toISOString(),
        read: false,
      });
    }
  });

  orders.forEach((order) => {
    const previous = previousOrders.find((item) => item.id === order.id);
    if (!previous) {
      generated.push({
        id: `order-${order.id}-created`,
        title: "New referred order",
        message: `Order ${order.orderNumber} was placed by a customer referred by you.`,
        createdAt: new Date().toISOString(),
        read: false,
      });
    } else if (previous.status !== order.status) {
      generated.push({
        id: `order-${order.id}-${order.status}`,
        title: "Referred order updated",
        message: `Order ${order.orderNumber} moved to ${order.status}.`,
        createdAt: new Date().toISOString(),
        read: false,
      });
    }
  });

  const postNotifications: AmbassadorNotification[] = listPostNotificationsForAmbassador(
    ambassadorId
  ).map((n) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    createdAt: n.postedAt,
    postedAt: n.postedAt,
    read: n.read,
    kind: "post" as const,
    postId: n.postId,
    postType: n.postType ?? (n.thumbnailUrl ? "gallery" : "text"),
    excerpt: n.excerpt,
    college: n.college,
    thumbnailUrl: n.thumbnailUrl,
  }));

  const allowedPostNotifIds = new Set(postNotifications.map((n) => n.id));
  const systemNotifications = notifications.filter(
    (item) => item.kind !== "post" && !item.postId
  );

  const existingNotificationIds = new Set(
    systemNotifications.map((item) => item.id)
  );
  const mergedNotifications = [
    ...postNotifications.map((pn) => {
      const prev = notifications.find((n) => n.id === pn.id);
      return prev?.read ? { ...pn, read: true } : pn;
    }),
    ...generated.filter((item) => !existingNotificationIds.has(item.id)),
    ...systemNotifications.filter((item) => !allowedPostNotifIds.has(item.id)),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);

  const workspace: AmbassadorWorkspace = {
    ambassadorId,
    profile,
    customers,
    orders,
    commissions: saved?.commissions ?? [],
    notifications: mergedNotifications,
  };
  window.localStorage.setItem(key, JSON.stringify(workspace));
  return workspace;
}

export function saveAmbassadorWorkspace(workspace: AmbassadorWorkspace): void {
  window.localStorage.setItem(
    `mp_ambassador_workspace_v1:${workspace.ambassadorId}`,
    JSON.stringify(workspace)
  );
}

export function markAmbassadorNotificationRead(
  ambassadorId: string,
  notificationId?: string
): AmbassadorWorkspace {
  markPostNotificationRead(ambassadorId, notificationId);
  const workspace = getAmbassadorWorkspace(ambassadorId);
  const updatedWorkspace: AmbassadorWorkspace = {
    ...workspace,
    notifications: workspace.notifications.map((notification) =>
      !notificationId || notification.id === notificationId
        ? { ...notification, read: true }
        : notification
    ),
  };
  saveAmbassadorWorkspace(updatedWorkspace);
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return updatedWorkspace;
}
