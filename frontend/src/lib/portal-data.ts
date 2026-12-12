import type { CustomerOrder, CustomerProfile } from "@/types/store";

export const AMBASSADOR_APPLICATIONS_KEY = "mp_ambassador_applications_v1";
export const APPROVED_AMBASSADORS_KEY = "mp_approved_ambassadors_v1";
export const PAUSED_PRODUCTS_KEY = "mp_paused_products_v1";
export const CUSTOMER_PROFILE_PREFIX = "mp_customer_profile_v1:";
export const CUSTOMER_ORDERS_PREFIX = "mp_orders_v1:";

export type ApplicationStatus = "Pending" | "Approved" | "Rejected";

export type SharedAmbassadorApplication = {
  id: string;
  name: string;
  email: string;
  phone: string;
  social: string;
  about: string;
  submittedAt: string;
  status: ApplicationStatus;
  ambassadorAccountId?: string;
  referralCode?: string;
  temporaryPassword?: string;
};

export type ApprovedAmbassador = {
  id: string;
  name: string;
  email: string;
  password: string;
  referralCode: string;
  approvedAt: string;
  applicationId: string;
  active?: boolean;
};

export type ManufacturerCustomer = CustomerProfile & {
  orderCount: number;
  totalSpend: number;
};

export type ManufacturerOrder = CustomerOrder & {
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  referralCode?: string;
};

function parseArray<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

export function readApplications(): SharedAmbassadorApplication[] {
  if (typeof window === "undefined") return [];
  return parseArray<SharedAmbassadorApplication>(
    window.localStorage.getItem(AMBASSADOR_APPLICATIONS_KEY)
  );
}

export function writeApplications(applications: SharedAmbassadorApplication[]): void {
  window.localStorage.setItem(AMBASSADOR_APPLICATIONS_KEY, JSON.stringify(applications));
  window.dispatchEvent(new Event("mp-portal-data-updated"));
}

export function readApprovedAmbassadors(): ApprovedAmbassador[] {
  if (typeof window === "undefined") return [];
  return parseArray<ApprovedAmbassador>(
    window.localStorage.getItem(APPROVED_AMBASSADORS_KEY)
  );
}

export function listManufacturerCustomers(): ManufacturerCustomer[] {
  if (typeof window === "undefined") return [];
  const customers: ManufacturerCustomer[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(CUSTOMER_PROFILE_PREFIX)) continue;
    try {
      const profile = JSON.parse(window.localStorage.getItem(key) || "null") as CustomerProfile | null;
      if (!profile?.email) continue;
      const email = profile.email.trim().toLowerCase();
      if (seen.has(email)) continue;
      seen.add(email);
      const orders = parseArray<CustomerOrder>(
        window.localStorage.getItem(`${CUSTOMER_ORDERS_PREFIX}${encodeURIComponent(email)}`)
      );
      customers.push({
        ...profile,
        orderCount: orders.length,
        totalSpend: orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0),
      });
    } catch {
      // Ignore malformed browser-demo records.
    }
  }

  return customers.sort((a, b) => a.name.localeCompare(b.name));
}

export function listManufacturerOrders(): ManufacturerOrder[] {
  if (typeof window === "undefined") return [];
  const orders: ManufacturerOrder[] = [];

  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(CUSTOMER_ORDERS_PREFIX)) continue;
    const encodedEmail = key.slice(CUSTOMER_ORDERS_PREFIX.length);
    const email = decodeURIComponent(encodedEmail);
    const profileKey = `${CUSTOMER_PROFILE_PREFIX}${encodedEmail}`;
    let profile: CustomerProfile | null = null;
    try {
      profile = JSON.parse(window.localStorage.getItem(profileKey) || "null") as CustomerProfile | null;
    } catch {
      profile = null;
    }
    const customerOrders = parseArray<CustomerOrder>(window.localStorage.getItem(key));
    customerOrders.forEach((order) => orders.push({
      ...order,
      customerEmail: email,
      customerName: profile?.name || email,
      customerPhone: profile?.phone || "",
      referralCode: profile?.referredBy,
    }));
  }

  return orders.sort((a, b) => b.id.localeCompare(a.id));
}

export const MANUFACTURER_ORDER_STAGES: CustomerOrder["status"][] = [
  "Order Placed",
  "Order Confirmed",
  "Manufacturer Processing",
  "Production",
  "Quality Check",
  "Packaging",
  "Dispatch",
  "Delivery",
];

export function getManufacturerOrderById(idOrNumber: string): ManufacturerOrder | null {
  const decoded = decodeURIComponent(idOrNumber);
  return (
    listManufacturerOrders().find(
      (ord) => ord.id === decoded || ord.orderNumber === decoded
    ) ?? null
  );
}

function stepManufacturerOrder(
  order: ManufacturerOrder,
  delta: 1 | -1
): CustomerOrder | null {
  const currentIndex = Math.max(
    0,
    Math.min(MANUFACTURER_ORDER_STAGES.length - 1, order.stageIndex)
  );
  const nextIndex = currentIndex + delta;
  if (nextIndex < 0 || nextIndex >= MANUFACTURER_ORDER_STAGES.length) {
    return null;
  }
  const key = `${CUSTOMER_ORDERS_PREFIX}${encodeURIComponent(order.customerEmail)}`;
  const stored = parseArray<CustomerOrder>(window.localStorage.getItem(key));
  let updatedOrder: CustomerOrder | null = null;
  const nowIso = new Date().toISOString();
  const updated = stored.map((item) => {
    if (item.id !== order.id) return item;
    const nextHistory: Record<number, string> = { ...(item.stageHistory ?? {}) };
    if (delta === 1) {
      nextHistory[nextIndex] = nowIso;
    } else {
      delete nextHistory[currentIndex];
    }
    updatedOrder = {
      ...item,
      stageIndex: nextIndex,
      status: MANUFACTURER_ORDER_STAGES[nextIndex],
      stageHistory: nextHistory,
    };
    return updatedOrder;
  });
  if (!updatedOrder) return null;
  window.localStorage.setItem(key, JSON.stringify(updated));
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return updatedOrder;
}

export function advanceManufacturerOrder(order: ManufacturerOrder): CustomerOrder | null {
  return stepManufacturerOrder(order, 1);
}

export function revertManufacturerOrder(order: ManufacturerOrder): CustomerOrder | null {
  return stepManufacturerOrder(order, -1);
}

export function approveAmbassadorApplication(applicationId: string): {
  application: SharedAmbassadorApplication | null;
  account: ApprovedAmbassador | null;
} {
  const applications = readApplications();
  const target = applications.find((item) => item.id === applicationId);
  if (!target || target.status !== "Pending") return { application: null, account: null };

  const existingAccounts = readApprovedAmbassadors();
  const existing = existingAccounts.find(
    (item) => item.email.toLowerCase() === target.email.toLowerCase()
  );
  if (existing) {
    const approved = { ...target, status: "Approved" as const, ambassadorAccountId: existing.id, referralCode: existing.referralCode };
    writeApplications(applications.map((item) => item.id === applicationId ? approved : item));
    return { application: approved, account: existing };
  }

  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  const id = `AMB-${Date.now().toString().slice(-6)}`;
  const account: ApprovedAmbassador = {
    id,
    name: target.name,
    email: target.email.trim().toLowerCase(),
    password: `MP-${suffix}-2026`,
    referralCode: `MP-${suffix}`,
    approvedAt: new Date().toISOString(),
    applicationId,
  };
  window.localStorage.setItem(
    APPROVED_AMBASSADORS_KEY,
    JSON.stringify([...existingAccounts, account])
  );
  const approved = {
    ...target,
    status: "Approved" as const,
    ambassadorAccountId: account.id,
    referralCode: account.referralCode,
    temporaryPassword: account.password,
  };
  writeApplications(applications.map((item) => item.id === applicationId ? approved : item));
  return { application: approved, account };
}

export function rejectAmbassadorApplication(applicationId: string): void {
  const applications = readApplications();
  writeApplications(applications.map((item) =>
    item.id === applicationId && item.status === "Pending"
      ? { ...item, status: "Rejected" }
      : item
  ));
}


export function setAmbassadorAccountStatus(ambassadorId: string, active: boolean): void {
  const accounts = readApprovedAmbassadors().map((account) =>
    account.id === ambassadorId ? { ...account, active } : account
  );
  window.localStorage.setItem(APPROVED_AMBASSADORS_KEY, JSON.stringify(accounts));
  window.dispatchEvent(new Event("mp-portal-data-updated"));
}

export function isProductPaused(productId: string): boolean {
  if (typeof window === "undefined") return false;
  return parseArray<string>(window.localStorage.getItem(PAUSED_PRODUCTS_KEY)).includes(productId);
}


// Demo inventory is initialized once per browser. Replace browser storage with a
// shared inventory service when the application moves to a central backend.
export const PRODUCT_STOCK_KEY = "mp_product_stock_v1";
export const STOCK_MOVEMENTS_KEY = "mp_stock_movements_v1";

export type ProductStock = Record<string, number>;

export type StockMovement = {
  id: string;
  productId: string;
  change: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  createdAt: string;
};

const DEMO_PRODUCT_STOCK: ProductStock = {
  "mp-albums-01": 24,
  "mp-frames-01": 40,
  "mp-calendars-01": 28,
  "mp-polaroids-01": 60,
  "mp-mini-01": 22,
  "mp-journal-01": 15,
  "combo-family-collection": 18,
  "combo-dads-little-princess": 18,
  "combo-moms-little-prince": 18,
  "combo-memory-starter": 20,
  "combo-friends-forever": 18,
  "combo-teachers-memories": 16,
  "combo-timeless-memories": 14,
  "combo-department-chronicles": 12,
  "combo-signature-collection": 10,
  "combo-my-gang": 18,
};

export function readProductStock(): ProductStock {
  if (typeof window === "undefined") return { ...DEMO_PRODUCT_STOCK };

  const stored = window.localStorage.getItem(PRODUCT_STOCK_KEY);
  if (!stored) {
    window.localStorage.setItem(PRODUCT_STOCK_KEY, JSON.stringify(DEMO_PRODUCT_STOCK));
    return { ...DEMO_PRODUCT_STOCK };
  }

  try {
    const parsed = JSON.parse(stored) as Record<string, unknown>;
    const stock: ProductStock = { ...DEMO_PRODUCT_STOCK };
    Object.entries(parsed).forEach(([productId, quantity]) => {
      if (Number.isInteger(quantity) && Number(quantity) >= 0) {
        stock[productId] = Number(quantity);
      }
    });
    return stock;
  } catch {
    window.localStorage.setItem(PRODUCT_STOCK_KEY, JSON.stringify(DEMO_PRODUCT_STOCK));
    return { ...DEMO_PRODUCT_STOCK };
  }
}

export function listStockMovements(): StockMovement[] {
  if (typeof window === "undefined") return [];
  return parseArray<StockMovement>(
    window.localStorage.getItem(STOCK_MOVEMENTS_KEY)
  );
}

export function adjustProductStock(
  productId: string,
  change: number,
  reason = "Manual stock adjustment"
): { ok: true; stock: ProductStock; movement: StockMovement } | { ok: false; error: string } {
  if (typeof window === "undefined") {
    return { ok: false, error: "Inventory is not available in this environment." };
  }
  if (!Number.isInteger(change) || change === 0) {
    return { ok: false, error: "Enter a whole number greater than zero." };
  }

  const stock = readProductStock();
  const previousQuantity = stock[productId] ?? 0;
  const newQuantity = previousQuantity + change;
  if (newQuantity < 0) {
    return { ok: false, error: "Stock cannot be reduced below zero." };
  }

  const movement: StockMovement = {
    id: `stock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId,
    change,
    previousQuantity,
    newQuantity,
    reason: reason.trim() || "Manual stock adjustment",
    createdAt: new Date().toISOString(),
  };

  stock[productId] = newQuantity;
  const movements = listStockMovements();
  window.localStorage.setItem(PRODUCT_STOCK_KEY, JSON.stringify(stock));
  window.localStorage.setItem(
    STOCK_MOVEMENTS_KEY,
    JSON.stringify([movement, ...movements].slice(0, 100))
  );
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true, stock, movement };
}

export function isProductOutOfStock(productId: string): boolean {
  return readProductStock()[productId] <= 0;
}
