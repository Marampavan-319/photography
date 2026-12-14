import {
  listManufacturerCustomers,
  listManufacturerOrders,
  readApprovedAmbassadors,
  type ManufacturerCustomer,
  type ManufacturerOrder,
} from "@/lib/portal-data";

export type AmbassadorAccount = {
  id: string;
  name: string;
  email: string;
  password: string;
  referralCode: string;
};

export type AmbassadorSession = {
  ambassadorId: string;
  email: string;
  name: string;
  referralCode: string;
  signedInAt: string;
};

export type AmbassadorNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
};

export type AmbassadorWorkspace = {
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
    signedInAt: new Date().toISOString(),
  };
}

export function getAmbassadorSession(): AmbassadorSession | null {
  const raw = window.localStorage.getItem(AMBASSADOR_SESSION_KEY);
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as AmbassadorSession;
    const account = getAmbassadorAccounts().find(
      (item) => item.id === session.ambassadorId && item.email.toLowerCase() === session.email.toLowerCase()
    );
    return account ? session : null;
  } catch {
    return null;
  }
}

export function getAmbassadorWorkspace(ambassadorId: string): AmbassadorWorkspace {
  const account = getAmbassadorAccounts().find((item) => item.id === ambassadorId);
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

  const existingNotificationIds = new Set(notifications.map((item) => item.id));
  const mergedNotifications = [
    ...generated.filter((item) => !existingNotificationIds.has(item.id)),
    ...notifications,
  ].slice(0, 100);

  const workspace: AmbassadorWorkspace = {
    ambassadorId,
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
