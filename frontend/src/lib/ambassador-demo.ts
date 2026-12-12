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

export type AmbassadorWorkspace = {
  ambassadorId: string;
  customers: ManufacturerCustomer[];
  orders: ManufacturerOrder[];
  commissions: unknown[];
  notifications: unknown[];
};

export const AMBASSADOR_SESSION_KEY = "mp_ambassador_session_v1";
export const AMBASSADOR_ACCOUNTS: AmbassadorAccount[] = [
  {
    id: "AMB-0001",
    name: "Pavan Divyesh",
    email: "pavandivyesh143@gmail.com",
    password: "Pavan@1092",
    referralCode: "PAVAN-0001",
  },
  {
    id: "AMB-0002",
    name: "Demo Ambassador Two",
    email: "ambassador.two@demo.local",
    password: "DemoAmb@2026",
    referralCode: "AMB-TWO-0002",
  },
  {
    id: "AMB-0003",
    name: "Demo Ambassador Three",
    email: "ambassador.three@demo.local",
    password: "DemoAmb@2026",
    referralCode: "AMB-THREE-0003",
  },
  {
    id: "AMB-0004",
    name: "Meera Kapoor",
    email: "meera.kapoor@demo.mindfulphoto.in",
    password: "DemoAmb@2026",
    referralCode: "MP-DEMO-004",
  },
];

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
      // Recreate an invalid demo workspace below.
    }
  }

  const referralCode = account.referralCode;
  const customers = listManufacturerCustomers().filter((customer) => customer.referredBy === referralCode);
  const orders = listManufacturerOrders().filter((order) => order.referralCode === referralCode);
  const workspace: AmbassadorWorkspace = {
    ambassadorId,
    customers,
    orders,
    commissions: saved?.commissions ?? [],
    notifications: saved?.notifications ?? [],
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
