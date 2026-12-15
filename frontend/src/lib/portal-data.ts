import type { CustomerOrder, CustomerProfile, SupportTicket } from "@/types/store";

export const AMBASSADOR_APPLICATIONS_KEY = "mp_ambassador_applications_v1";
export const APPROVED_AMBASSADORS_KEY = "mp_approved_ambassadors_v1";
export const PAUSED_PRODUCTS_KEY = "mp_paused_products_v1";
export const CUSTOMER_PROFILE_PREFIX = "mp_customer_profile_v1:";
export const CUSTOMER_ORDERS_PREFIX = "mp_orders_v1:";
export const CUSTOMER_SUPPORT_PREFIX = "mp_support_tickets_v1:";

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
  reviewedAt?: string;
  reviewNotes?: string;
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

export const MANUFACTURER_ACCOUNTS_KEY = "mp_manufacturer_accounts_v1";
export const MANUFACTURER_SESSION_KEY = "mp_manufacturer_session_v1";
export type ManufacturerAccount = {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  active: boolean;
  createdAt: string;
};

/**
 * Demo seed accounts live in source code. Browser storage is only an override
 * layer for accounts created or activated/deactivated from the Admin UI.
 * This keeps the demo database-free while all portals use one shared reader.
 */
export const DEMO_MANUFACTURER_ACCOUNTS: ManufacturerAccount[] = [
  {
    id: "MFG-DEMO",
    name: "Mindful Photography Bindery & Print Lab",
    email: "manufacturer@test.com",
    phone: "",
    password: "Test@123",
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

export function readManufacturerAccounts(): ManufacturerAccount[] {
  if (typeof window === "undefined") return DEMO_MANUFACTURER_ACCOUNTS;
  const overrides = parseArray<ManufacturerAccount>(
    window.localStorage.getItem(MANUFACTURER_ACCOUNTS_KEY)
  );
  const overrideById = new Map(overrides.map(account => [account.id, account]));
  const seeded = DEMO_MANUFACTURER_ACCOUNTS.map(account => overrideById.get(account.id) || account);
  const seededIds = new Set(DEMO_MANUFACTURER_ACCOUNTS.map(account => account.id));
  const newlyCreated = overrides.filter(account => !seededIds.has(account.id));
  return [...seeded, ...newlyCreated];
}
export function createManufacturerAccount(input: { name: string; email: string; phone?: string }): { ok: boolean; error?: string; account?: ManufacturerAccount; temporaryPassword?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Manufacturer accounts are unavailable in this environment." };
  const name = String(input.name || "").trim();
  const email = String(input.email || "").trim().toLowerCase();
  const phone = String(input.phone || "").trim();
  if (name.length < 2) return { ok: false, error: "Enter a manufacturer name with at least two characters." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid work email address." };
  if (phone && phone.replace(/\D/g, "").length < 7) return { ok: false, error: "Enter a valid phone number." };
  let accounts: ManufacturerAccount[];
  try {
    accounts = readManufacturerAccounts();
    if (accounts.some(item => item.email.trim().toLowerCase() === email)) return { ok: false, error: "A manufacturer account already exists for this email." };
    const temporaryPassword = "MF-" + Math.random().toString(36).slice(2, 10).toUpperCase() + "-2026";
    const account: ManufacturerAccount = {
      id: "MFG-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 5).toUpperCase(),
      name, email, phone, password: temporaryPassword, active: true,
      createdAt: new Date().toISOString(),
    };
    window.localStorage.setItem(MANUFACTURER_ACCOUNTS_KEY, JSON.stringify([...accounts, account]));
    recordPortalActivity({ actor: "Admin", portal: "Admin", action: "Manufacturer account created", recordId: account.id, details: name + " added as an active manufacturer." });
    window.dispatchEvent(new Event("mp-portal-data-updated"));
    return { ok: true, account, temporaryPassword };
  } catch {
    return { ok: false, error: "The account could not be saved in this browser. Check browser storage permissions and try again." };
  }
}
export function setManufacturerAccountStatus(manufacturerId: string, active: boolean): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Manufacturer accounts are unavailable." };
  const accounts = readManufacturerAccounts();
  if (!accounts.some(item => item.id === manufacturerId)) return { ok: false, error: "Manufacturer account not found." };
  window.localStorage.setItem(MANUFACTURER_ACCOUNTS_KEY, JSON.stringify(accounts.map(item => item.id === manufacturerId ? { ...item, active } : item)));
  try {
    const session = JSON.parse(window.localStorage.getItem(MANUFACTURER_SESSION_KEY) || "null") as { manufacturerId?: string } | null;
    if (!active && session?.manufacturerId === manufacturerId) window.localStorage.removeItem(MANUFACTURER_SESSION_KEY);
  } catch { /* malformed session will be rejected by the portal guard */ }
  recordPortalActivity({ actor: "Admin", portal: "Admin", action: active ? "Manufacturer reactivated" : "Manufacturer deactivated", recordId: manufacturerId, details: "Manufacturer portal access " + (active ? "restored" : "disabled") + ". Operational and audit records retained." });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}
export function verifyManufacturerAccount(email: string, password: string): ManufacturerAccount | null {
  const normalized = email.trim().toLowerCase();
  return readManufacturerAccounts().find(item => item.email.toLowerCase() === normalized && item.password === password && item.active) || null;
}
export function getManufacturerSession(): ManufacturerAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const session = JSON.parse(window.localStorage.getItem(MANUFACTURER_SESSION_KEY) || "null") as { manufacturerId?: string } | null;
    if (!session?.manufacturerId) return null;
    return readManufacturerAccounts().find(item => item.id === session.manufacturerId && item.active) || null;
  } catch { return null; }
}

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

export type ManufacturerSupportTicket = SupportTicket & {
  customerEmail: string;
  customerName: string;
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
  return parseArray<Record<string, unknown>>(
    window.localStorage.getItem(AMBASSADOR_APPLICATIONS_KEY)
  ).map((raw, index) => {
    const status = raw.status === "Approved" || raw.status === "Rejected" ? raw.status : "Pending";
    return {
      id: typeof raw.id === "string" ? raw.id : `application-${index}`,
      name: typeof raw.name === "string" ? raw.name : typeof raw.fullName === "string" ? raw.fullName : "Applicant",
      email: typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "",
      phone: typeof raw.phone === "string" ? raw.phone : "",
      social: typeof raw.social === "string" ? raw.social : typeof raw.socialLinks === "string" ? raw.socialLinks : "",
      about: typeof raw.about === "string" ? raw.about : typeof raw.reason === "string" ? raw.reason : "",
      submittedAt: typeof raw.submittedAt === "string" ? raw.submittedAt : "",
      status,
      ambassadorAccountId: typeof raw.ambassadorAccountId === "string" ? raw.ambassadorAccountId : undefined,
      referralCode: typeof raw.referralCode === "string" ? raw.referralCode : undefined,
      temporaryPassword: typeof raw.temporaryPassword === "string" ? raw.temporaryPassword : undefined,
      reviewNotes: typeof raw.reviewNotes === "string" ? raw.reviewNotes : undefined,
    };
  });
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

export function createAdminAmbassadorAccount(input: { name: string; email: string; phone?: string }): { ok: boolean; error?: string; account?: ApprovedAmbassador; temporaryPassword?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Ambassador accounts are unavailable." };
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = (input.phone || "").trim();
  if (name.length < 2) return { ok: false, error: "Enter a name with at least two characters." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  if (phone && phone.length < 7) return { ok: false, error: "Enter a valid phone number." };
  const accounts = readApprovedAmbassadors();
  if (accounts.some(item => item.email.trim().toLowerCase() === email)) return { ok: false, error: "An Ambassador account already exists for this email." };
  const applications = readApplications();
  if (applications.some(item => item.email === email && item.status === "Pending")) return { ok: false, error: "This email has a pending Ambassador application. Review that application instead." };
  let referralCode = "";
  do { referralCode = "MP-" + Math.random().toString(36).slice(2, 7).toUpperCase(); }
  while (accounts.some(item => item.referralCode === referralCode));
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  const temporaryPassword = "MP-" + suffix + "-2026";
  const account: ApprovedAmbassador = {
    id: "AMB-" + Date.now().toString().slice(-6),
    name,
    email,
    password: temporaryPassword,
    referralCode,
    approvedAt: new Date().toISOString(),
    applicationId: "ADMIN-CREATED",
    active: true,
  };
  window.localStorage.setItem(APPROVED_AMBASSADORS_KEY, JSON.stringify([...accounts, account]));
  const profiles = parseArray<Record<string, unknown>>(window.localStorage.getItem("mp_ambassadors_v1"));
  window.localStorage.setItem("mp_ambassadors_v1", JSON.stringify([{
    id: account.id, name, email, phone, city: "", social: "", bio: "",
    referralCode, status: "Active", tier: "2% commission", registeredAt: account.approvedAt,
  }, ...profiles]));
  recordPortalActivity({
    actor: "Admin", portal: "Admin", action: "Ambassador account created",
    recordId: account.id, details: name + " added with referral code " + referralCode + ".",
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true, account, temporaryPassword };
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
      // Ignore malformed legacy records.
    }
  }

  return customers.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Counts the customer-uploaded source photos attached to an order.
 * Reads the same order-item photo groups used by the Manufacturer workflow.
 */
export function countOrderUploadedPhotos(order: Pick<CustomerOrder, "items">): number {
  return order.items.reduce((total, item) => {
    const singlePhotoCount = item.uploadedPhoto ? 1 : 0;
    const groupedPhotoCount = (item.uploadedPhotos ?? []).reduce(
      (groupTotal, group) => groupTotal + (Array.isArray(group.photos) ? group.photos.length : 0),
      0
    );
    return total + singlePhotoCount + groupedPhotoCount;
  }, 0);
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
      referralCode: order.referralCode || profile?.referredBy,
    }));
  }

  return orders.sort((a, b) => b.id.localeCompare(a.id));
}

export const AMBASSADOR_COMMISSION_RATE = 0.02;
export const AMBASSADOR_PAYOUTS_KEY = "mp_ambassador_payouts_v1";
export type AmbassadorPayout = { id: string; ambassadorId: string; ambassadorName: string; referralCode: string; amount: number; status: "Requested" | "Paid" | "Rejected"; requestedAt: string; processedAt?: string; transactionReference?: string; note?: string };
export type AmbassadorCommissionRow = { order: ManufacturerOrder; commission: number; status: "Pending" | "Earned" | "Reversed" };
export type AmbassadorCommissionSummary = { rows: AmbassadorCommissionRow[]; totalCommission: number; pendingCommission: number; earnedCommission: number; paidCommission: number; requestedCommission: number; availableBalance: number; payouts: AmbassadorPayout[] };
function readAmbassadorPayouts(): AmbassadorPayout[] {
  if (typeof window === "undefined") return [];
  return parseArray<AmbassadorPayout>(window.localStorage.getItem(AMBASSADOR_PAYOUTS_KEY));
}
export function getAmbassadorCommissionSummary(ambassadorId: string, referralCode: string): AmbassadorCommissionSummary {
  const rows = listManufacturerOrders().filter(order => order.referralCode === referralCode).map(order => {
    const reversed = order.paymentStatus === "Refunded";
    const earned = !reversed && order.paymentStatus === "Confirmed" && order.status === "Delivered";
    return { order, commission: reversed ? 0 : Math.round((Number(order.total) || 0) * AMBASSADOR_COMMISSION_RATE), status: reversed ? "Reversed" as const : earned ? "Earned" as const : "Pending" as const };
  });
  const payouts = readAmbassadorPayouts().filter(item => item.ambassadorId === ambassadorId);
  const totalCommission = rows.reduce((sum, row) => sum + row.commission, 0);
  const pendingCommission = rows.filter(row => row.status === "Pending").reduce((sum, row) => sum + row.commission, 0);
  const earnedCommission = rows.filter(row => row.status === "Earned").reduce((sum, row) => sum + row.commission, 0);
  const paidCommission = payouts.filter(item => item.status === "Paid").reduce((sum, item) => sum + item.amount, 0);
  const requestedCommission = payouts.filter(item => item.status === "Requested").reduce((sum, item) => sum + item.amount, 0);
  return { rows, totalCommission, pendingCommission, earnedCommission, paidCommission, requestedCommission, availableBalance: Math.max(0, earnedCommission - paidCommission - requestedCommission), payouts };
}
export function requestAmbassadorPayout(ambassadorId: string, ambassadorName: string, referralCode: string): { ok: boolean; error?: string; payout?: AmbassadorPayout } {
  if (typeof window === "undefined") return { ok: false, error: "Payouts are unavailable." };
  const summary = getAmbassadorCommissionSummary(ambassadorId, referralCode);
  if (summary.availableBalance <= 0) return { ok: false, error: "There is no available commission balance to request." };
  const payout: AmbassadorPayout = { id: "PAY-" + Date.now(), ambassadorId, ambassadorName, referralCode, amount: summary.availableBalance, status: "Requested", requestedAt: new Date().toISOString() };
  window.localStorage.setItem(AMBASSADOR_PAYOUTS_KEY, JSON.stringify([payout, ...readAmbassadorPayouts()]));
  recordPortalActivity({ actor: ambassadorName, portal: "Ambassador", action: "Payout requested", recordId: payout.id, details: "Requested " + payout.amount + " INR against referral code " + referralCode + "." });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true, payout };
}
export function listAmbassadorPayouts(): AmbassadorPayout[] { return readAmbassadorPayouts().sort((a,b) => b.requestedAt.localeCompare(a.requestedAt)); }
export function markAmbassadorPayoutPaid(payoutId: string, transactionReference: string, actor: "Admin" | "Manufacturer" = "Manufacturer"): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Payout records are unavailable." };
  if (!transactionReference.trim()) return { ok: false, error: "Enter the bank or UPI transaction reference before marking paid." };
  const payouts = readAmbassadorPayouts();
  const target = payouts.find(item => item.id === payoutId);
  if (!target || target.status !== "Requested") return { ok: false, error: "This payout is no longer awaiting payment." };
  const currentCommission = getAmbassadorCommissionSummary(target.ambassadorId, target.referralCode);
  const otherCommitted = payouts
    .filter(item => item.ambassadorId === target.ambassadorId && item.id !== payoutId && (item.status === "Paid" || item.status === "Requested"))
    .reduce((sum, item) => sum + item.amount, 0);
  if (target.amount > Math.max(0, currentCommission.earnedCommission - otherCommitted)) {
    return { ok: false, error: "This payout exceeds the Ambassador's currently eligible commission. Recheck refunded or changed orders before paying." };
  }
  const updated = payouts.map(item => item.id === payoutId ? { ...item, status: "Paid" as const, processedAt: new Date().toISOString(), transactionReference: transactionReference.trim() } : item);
  window.localStorage.setItem(AMBASSADOR_PAYOUTS_KEY, JSON.stringify(updated));
  recordPortalActivity({ actor, portal: actor, action: "Ambassador payout marked paid", recordId: payoutId, details: target.ambassadorName + ": " + target.amount + " INR. Reference: " + transactionReference.trim() + "." });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}
export function updateManufacturerOrderPaymentStatus(orderId: string, paymentStatus: NonNullable<CustomerOrder["paymentStatus"]>, actor: "Admin" = "Admin"): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Order records are unavailable." };
  const order = listManufacturerOrders().find(item => item.id === orderId || item.orderNumber === orderId);
  if (!order) return { ok: false, error: "Order not found." };
  const key = CUSTOMER_ORDERS_PREFIX + encodeURIComponent(order.customerEmail);
  const stored = parseArray<CustomerOrder>(window.localStorage.getItem(key));
  if (!stored.some(item => item.id === order.id)) return { ok: false, error: "Order record could not be updated." };
  const updated = stored.map(item => item.id === order.id ? { ...item, paymentStatus, paymentConfirmedAt: paymentStatus === "Confirmed" ? new Date().toISOString() : undefined } : item);
  window.localStorage.setItem(key, JSON.stringify(updated));
  recordPortalActivity({ actor, portal: actor, action: "Customer payment status updated", recordId: order.id, details: order.orderNumber + ": payment marked " + paymentStatus + "." });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}
export function listManufacturerSupportTickets(): ManufacturerSupportTicket[] {
  if (typeof window === "undefined") return [];
  const tickets: ManufacturerSupportTicket[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(CUSTOMER_SUPPORT_PREFIX)) continue;
    const encodedEmail = key.slice(CUSTOMER_SUPPORT_PREFIX.length);
    const email = decodeURIComponent(encodedEmail);
    const profileKey = `${CUSTOMER_PROFILE_PREFIX}${encodedEmail}`;
    let profile: CustomerProfile | null = null;
    try {
      profile = JSON.parse(window.localStorage.getItem(profileKey) || "null") as CustomerProfile | null;
    } catch {
      profile = null;
    }
    parseArray<SupportTicket>(window.localStorage.getItem(key)).forEach((ticket) => {
      tickets.push({
        ...ticket,
        customerEmail: email,
        customerName: profile?.name || ticket.name,
      });
    });
  }
  return tickets.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function updateManufacturerSupportTicket(
  ticketId: string,
  status: SupportTicket["status"]
): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Support records are unavailable." };
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith(CUSTOMER_SUPPORT_PREFIX)) continue;
    const tickets = parseArray<SupportTicket>(window.localStorage.getItem(key));
    if (!tickets.some((ticket) => ticket.id === ticketId)) continue;
    const updated = tickets.map((ticket) => ticket.id === ticketId ? { ...ticket, status } : ticket);
    window.localStorage.setItem(key, JSON.stringify(updated));
    recordPortalActivity({
      actor: "Manufacturer",
      portal: "Manufacturer",
      action: "Support ticket updated",
      recordId: ticketId,
      details: `Support ticket status changed to ${status}.`,
    });
    window.dispatchEvent(new Event("mp-portal-data-updated"));
    return { ok: true };
  }
  return { ok: false, error: "Support ticket not found." };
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
  "Delivered",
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
  delta: 1 | -1,
  reason?: string
): CustomerOrder | null {
  if (delta === -1 && !reason?.trim()) return null;
  if (delta === -1 && (order.status === "Delivered" || order.stageIndex >= MANUFACTURER_ORDER_STAGES.length - 1)) return null;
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
  recordPortalActivity({
    actor: "Manufacturer",
    portal: "Manufacturer",
    action: delta === 1 ? "Order stage advanced" : "Order stage reverted",
    recordId: order.id,
    details: `${order.orderNumber}: ${order.status} → ${updatedOrder.status}.${reason?.trim() ? ` Reason: ${reason.trim()}` : ""}`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return updatedOrder;
}

export function advanceManufacturerOrder(order: ManufacturerOrder): CustomerOrder | null {
  return stepManufacturerOrder(order, 1);
}

export function revertManufacturerOrder(order: ManufacturerOrder, reason?: string): CustomerOrder | null {
  return stepManufacturerOrder(order, -1, reason);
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
    const reactivated = { ...existing, active: true };
    window.localStorage.setItem(
      APPROVED_AMBASSADORS_KEY,
      JSON.stringify(existingAccounts.map((item) => item.id === existing.id ? reactivated : item))
    );
    const approved = { ...target, status: "Approved" as const, ambassadorAccountId: existing.id, referralCode: existing.referralCode };
    writeApplications(applications.map((item) => item.id === applicationId ? approved : item));
    const notificationKey = "mp_customer_notifications_v1";
    const notifications = parseArray<Record<string, unknown>>(window.localStorage.getItem(notificationKey));
    window.localStorage.setItem(notificationKey, JSON.stringify([{
      id: `notif-${Date.now()}`,
      recipientEmail: target.email.toLowerCase(),
      title: "Ambassador Application Approved",
      message: `Your application was approved. Your referral code is ${existing.referralCode}.`,
      type: "approved",
      createdAt: new Date().toISOString(),
      read: false,
    }, ...notifications]));
    recordPortalActivity({
      actor: "Manufacturer",
      portal: "Manufacturer",
      action: "Ambassador application approved",
      recordId: applicationId,
      details: `${target.name} approved; existing referral identity ${existing.referralCode} reactivated.`,
    });
    window.dispatchEvent(new Event("mp-portal-data-updated"));
    return { application: approved, account: reactivated };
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

  const profiles = parseArray<Record<string, unknown>>(window.localStorage.getItem("mp_ambassadors_v1"));
  const existingProfile = profiles.find((profile) => String(profile.email || "").toLowerCase() === target.email.toLowerCase());
  const profile = {
    id: account.id,
    name: target.name,
    email: account.email,
    phone: target.phone,
    city: "",
    social: target.social,
    bio: target.about,
    referralCode: account.referralCode,
    tier: "Pending commission configuration",
    status: "Active",
    registeredAt: new Date().toISOString(),
    referredCustomersCount: 0,
    referredOrdersCount: 0,
    totalCommissionEarned: 0,
  };
  const nextProfiles = existingProfile
    ? profiles.map((item) => item === existingProfile ? { ...item, ...profile } : item)
    : [profile, ...profiles];
  window.localStorage.setItem("mp_ambassadors_v1", JSON.stringify(nextProfiles));

  const notificationKey = "mp_customer_notifications_v1";
  const notifications = parseArray<Record<string, unknown>>(window.localStorage.getItem(notificationKey));
  window.localStorage.setItem(notificationKey, JSON.stringify([{
    id: `notif-${Date.now()}`,
    recipientEmail: target.email.toLowerCase(),
    title: "Ambassador Application Approved",
    message: `Your application was approved. Your referral code is ${account.referralCode}.`,
    type: "approved",
    createdAt: new Date().toISOString(),
    read: false,
  }, ...notifications]));

  recordPortalActivity({
    actor: "Manufacturer",
    portal: "Manufacturer",
    action: "Ambassador application approved",
    recordId: applicationId,
    details: `${target.name} approved and referral identity ${account.referralCode} assigned.`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { application: approved, account };
}

export function rejectAmbassadorApplication(applicationId: string, reviewNotes?: string): void {
  const applications = readApplications();
  const target = applications.find((item) => item.id === applicationId && item.status === "Pending");
  if (!target) return;
  writeApplications(applications.map((item) =>
    item.id === applicationId
      ? { ...item, status: "Rejected", reviewNotes: reviewNotes?.trim() || undefined, reviewedAt: new Date().toISOString() }
      : item
  ));
  const notificationKey = "mp_customer_notifications_v1";
  const notifications = parseArray<Record<string, unknown>>(window.localStorage.getItem(notificationKey));
  window.localStorage.setItem(notificationKey, JSON.stringify([{
    id: `notif-${Date.now()}`,
    recipientEmail: target.email.toLowerCase(),
    title: "Ambassador Application Update",
    message: reviewNotes?.trim() || "Your Ambassador application was not approved at this time.",
    type: "rejected",
    createdAt: new Date().toISOString(),
    read: false,
  }, ...notifications]));
  recordPortalActivity({
    actor: "Manufacturer",
    portal: "Manufacturer",
    action: "Ambassador application rejected",
    recordId: applicationId,
    details: `${target.name} application rejected.${reviewNotes?.trim() ? ` Reason: ${reviewNotes.trim()}` : ""}`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
}


export const ADMIN_ACTIVITY_KEY = "mp_admin_activity_v1";
export type PortalActivity = {
  id: string;
  actor: string;
  portal: string;
  action: string;
  recordId: string;
  details: string;
  createdAt: string;
};

function readActivity(): PortalActivity[] {
  if (typeof window === "undefined") return [];
  return parseArray<PortalActivity>(window.localStorage.getItem(ADMIN_ACTIVITY_KEY));
}

export function recordPortalActivity(entry: Omit<PortalActivity, "id" | "createdAt">): void {
  if (typeof window === "undefined") return;
  const record: PortalActivity = {
    ...entry,
    id: `activity-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  window.localStorage.setItem(ADMIN_ACTIVITY_KEY, JSON.stringify([record, ...readActivity()].slice(0, 500)));
}

export function listPortalActivity(): PortalActivity[] {
  return readActivity();
}

export function setCustomerAccountStatus(email: string, active: boolean): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Customer records are unavailable." };
  const normalized = email.trim().toLowerCase();
  if (!normalized) return { ok: false, error: "A customer email is required." };
  const key = `${CUSTOMER_PROFILE_PREFIX}${encodeURIComponent(normalized)}`;
  let profile: CustomerProfile | null = null;
  try {
    profile = JSON.parse(window.localStorage.getItem(key) || "null") as CustomerProfile | null;
  } catch {
    profile = null;
  }
  if (!profile) return { ok: false, error: "Customer record not found." };
  const status = active ? "Active" : "Inactive";
  window.localStorage.setItem(key, JSON.stringify({ ...profile, status }));
  const directory = parseArray<CustomerProfile>(window.localStorage.getItem("mp_customers_v1"));
  const updatedDirectory = directory.map((customer) =>
    customer.email.toLowerCase() === normalized ? { ...customer, status } : customer
  );
  window.localStorage.setItem("mp_customers_v1", JSON.stringify(updatedDirectory));
  if (!active) {
    const session = window.localStorage.getItem("mp_customer_session_v2");
    if (session?.toLowerCase() === normalized) window.localStorage.removeItem("mp_customer_session_v2");
  }
  recordPortalActivity({
    actor: "Admin",
    portal: "Admin",
    action: active ? "Customer reactivated" : "Customer deactivated",
    recordId: profile.id,
    details: `${profile.email} account marked ${status}. Customer order and payment history retained.`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}

export function setAmbassadorAccountStatus(ambassadorId: string, active: boolean): void {
  if (typeof window === "undefined") return;
  const accounts = readApprovedAmbassadors().map((account) =>
    account.id === ambassadorId ? { ...account, active } : account
  );
  window.localStorage.setItem(APPROVED_AMBASSADORS_KEY, JSON.stringify(accounts));
  const profiles = parseArray<Record<string, unknown>>(window.localStorage.getItem("mp_ambassadors_v1"));
  const updatedProfiles = profiles.map((profile) =>
    profile.id === ambassadorId ? { ...profile, status: active ? "Active" : "Inactive" } : profile
  );
  window.localStorage.setItem("mp_ambassadors_v1", JSON.stringify(updatedProfiles));
  if (!active) {
    try {
      const session = JSON.parse(window.localStorage.getItem("mp_ambassador_session_v1") || "null") as { ambassadorId?: string } | null;
      if (session?.ambassadorId === ambassadorId) window.localStorage.removeItem("mp_ambassador_session_v1");
    } catch {
      // Leave malformed session cleanup to the login guard.
    }
  }
  recordPortalActivity({
    actor: "Admin",
    portal: "Admin",
    action: active ? "Ambassador reactivated" : "Ambassador deactivated",
    recordId: ambassadorId,
    details: `Ambassador access marked ${active ? "Active" : "Inactive"}. Referral and commission history retained.`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
}

export function updateManufacturerOrderStage(
  orderId: string,
  targetStage: CustomerOrder["status"],
  reason?: string,
  actor: "Admin" | "Manufacturer" = "Admin"
): { ok: boolean; error?: string; order?: CustomerOrder } {
  if (typeof window === "undefined") return { ok: false, error: "Order records are unavailable." };
  const order = listManufacturerOrders().find((item) => item.id === orderId || item.orderNumber === orderId);
  if (!order) return { ok: false, error: "Order not found." };
  const currentIndex = MANUFACTURER_ORDER_STAGES.indexOf(order.status);
  const nextIndex = MANUFACTURER_ORDER_STAGES.indexOf(targetStage);
  if (currentIndex < 0 || nextIndex < 0) return { ok: false, error: "Invalid order stage." };
  if (order.status === "Delivered" && nextIndex < currentIndex) {
    return { ok: false, error: "A delivered order cannot be moved back to an earlier stage." };
  }
  if (Math.abs(nextIndex - currentIndex) !== 1) {
    return { ok: false, error: "Orders must move one stage at a time." };
  }
  if (nextIndex < currentIndex && !reason?.trim()) {
    return { ok: false, error: "A reason is required when reverting an order." };
  }
  const key = `${CUSTOMER_ORDERS_PREFIX}${encodeURIComponent(order.customerEmail)}`;
  const stored = parseArray<CustomerOrder>(window.localStorage.getItem(key));
  let updatedOrder: CustomerOrder | undefined;
  const now = new Date().toISOString();
  const updated = stored.map((item) => {
    if (item.id !== order.id) return item;
    const stageHistory = { ...(item.stageHistory ?? {}) };
    if (nextIndex < currentIndex) delete stageHistory[currentIndex];
    else stageHistory[nextIndex] = now;
    updatedOrder = { ...item, status: targetStage, stageIndex: nextIndex, stageHistory };
    return updatedOrder;
  });
  if (!updatedOrder) return { ok: false, error: "Order could not be updated." };
  window.localStorage.setItem(key, JSON.stringify(updated));
  recordPortalActivity({
    actor,
    portal: actor,
    action: nextIndex < currentIndex ? "Order stage reverted" : "Order stage advanced",
    recordId: order.id,
    details: `${order.orderNumber}: ${order.status} → ${targetStage}.${reason?.trim() ? ` Reason: ${reason.trim()}` : ""}`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true, order: updatedOrder };
}

export function isProductPaused(productId: string): boolean {
  if (typeof window === "undefined") return false;
  return parseArray<string>(window.localStorage.getItem(PAUSED_PRODUCTS_KEY)).includes(productId);
}


// Inventory starts empty until real stock records are supplied by the shared data layer.
export const PRODUCT_STOCK_KEY = "mp_product_stock_v1";
export const STOCK_MOVEMENTS_KEY = "mp_stock_movements_v1";

export type ProductStock = Record<string, number>;

export function comboOptionStockKey(comboSlug: string, optionId: string): string {
  return `combo-${comboSlug}-${optionId}`;
}

/** Stable inventory key for one exact standalone-product option combination. */
export function productVariantStockKey(
  productId: string,
  options: Record<string, string> = {}
): string {
  const entries = Object.entries(options).filter(([, value]) => Boolean(value)).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return productId;
  const variant = entries.map(([label, value]) => `${encodeURIComponent(label)}=${encodeURIComponent(value)}`).join("&");
  return `product-${productId}-${variant}`;
}

/** Returns one inventory key for every selectable combination on a product. */
export function productVariantStockKeys(
  productId: string,
  optionGroups: Array<{ label: string; choices: string[] }>
): string[] {
  if (!optionGroups.length) return [productId];
  let combinations: Record<string, string>[] = [{}];
  for (const group of optionGroups) {
    combinations = combinations.flatMap((current) =>
      group.choices.map((choice) => ({ ...current, [group.label]: choice }))
    );
  }
  return combinations.map((options) => productVariantStockKey(productId, options));
}

export function isComboOptionPaused(comboSlug: string, optionId: string): boolean {
  return isProductPaused(comboOptionStockKey(comboSlug, optionId));
}

export type StockMovement = {
  id: string;
  productId: string;
  change: number;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  actor?: string;
  createdAt: string;
};

// Browser-local inventory store shared by Manufacturer, Customer and Admin portal views.
// This survives reloads in the same browser; a backend/database is still required for cross-device production data.
let productStockState: ProductStock = {};
let stockMovementsState: StockMovement[] = [];
function hydrateInventory(): void {
  if (typeof window === "undefined") return;
  try {
    const rawStock = window.localStorage.getItem(PRODUCT_STOCK_KEY);
    const parsedStock = rawStock ? JSON.parse(rawStock) as ProductStock : {};
    productStockState = parsedStock && typeof parsedStock === "object" && !Array.isArray(parsedStock) ? parsedStock : {};
    stockMovementsState = parseArray<StockMovement>(window.localStorage.getItem(STOCK_MOVEMENTS_KEY));
  } catch {
    productStockState = {};
    stockMovementsState = [];
  }
}

export function readProductStock(): ProductStock {
  hydrateInventory();
  return typeof window === "undefined" ? {} : { ...productStockState };
}

export function listStockMovements(): StockMovement[] {
  hydrateInventory();
  return typeof window === "undefined" ? [] : [...stockMovementsState];
}

export function adjustProductStock(
  productId: string,
  change: number,
  reason = "",
  actor = "Manufacturer"
): { ok: true; stock: ProductStock; movement: StockMovement } | { ok: false; error: string } {
  if (typeof window === "undefined") {
    return { ok: false, error: "Inventory is not available in this environment." };
  }
  if (!Number.isInteger(change) || change === 0) {
    return { ok: false, error: "Enter a whole number greater than zero." };
  }
  if (change < 0 && !reason.trim()) {
    return { ok: false, error: "A reason is required when removing stock." };
  }

  hydrateInventory();
  const stock = { ...productStockState };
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
    reason: reason.trim() || "New stock received",
    actor,
    createdAt: new Date().toISOString(),
  };

  stock[productId] = newQuantity;
  productStockState = stock;
  stockMovementsState = [movement, ...stockMovementsState].slice(0, 100);
  window.localStorage.setItem(PRODUCT_STOCK_KEY, JSON.stringify(productStockState));
  window.localStorage.setItem(STOCK_MOVEMENTS_KEY, JSON.stringify(stockMovementsState));
  recordPortalActivity({
    actor,
    portal: actor === "Customer" ? "Customer" : "Manufacturer",
    action: change > 0 ? "Stock added" : "Stock removed",
    recordId: productId,
    details: `${Math.abs(change)} unit(s). Reason: ${movement.reason}. Balance: ${newQuantity}.`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true, stock: { ...productStockState }, movement };
}

export function setCatalogStockForTesting(
  productIds: string[],
  comboOptionKeys: string[],
  quantity = 10,
  actor = "Manufacturer"
): { ok: true; stock: ProductStock; movements: StockMovement[] } | { ok: false; error: string } {
  if (typeof window === "undefined") {
    return { ok: false, error: "Inventory is not available in this environment." };
  }
  if (!Number.isInteger(quantity) || quantity < 0) {
    return { ok: false, error: "Testing stock must be a whole number zero or greater." };
  }

  hydrateInventory();
  const stock = { ...productStockState };
  const keys = [...new Set([...productIds, ...comboOptionKeys])];
  const now = new Date().toISOString();
  const movements = keys
    .filter((key) => (stock[key] ?? 0) !== quantity)
    .map((key): StockMovement => {
      const previousQuantity = stock[key] ?? 0;
      stock[key] = quantity;
      return {
        id: `stock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        productId: key,
        change: quantity - previousQuantity,
        previousQuantity,
        newQuantity: quantity,
        reason: `Testing inventory set to ${quantity}`,
        actor,
        createdAt: now,
      };
    });

  productStockState = stock;
  stockMovementsState = [...movements, ...stockMovementsState].slice(0, 100);
  window.localStorage.setItem(PRODUCT_STOCK_KEY, JSON.stringify(productStockState));
  window.localStorage.setItem(STOCK_MOVEMENTS_KEY, JSON.stringify(stockMovementsState));
  recordPortalActivity({
    actor,
    portal: "Manufacturer",
    action: "Testing catalogue stock initialized",
    recordId: "catalogue-inventory",
    details: `Set ${keys.length} standalone product and combo-option stock records to ${quantity}.`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true, stock: { ...productStockState }, movements };
}

export function isProductOutOfStock(productId: string): boolean {
  return (readProductStock()[productId] ?? 0) <= 0;
}
