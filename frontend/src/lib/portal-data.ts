import { backendTickets, backendUpdateSupport, backendSetManufacturerActive, backendInventory, backendMovements, backendStockUpdate, backendManufacturers, backendCreateManufacturer, backendOrders, backendProfile, currentBackendRole, backendUpdateOrder } from "@/lib/backend-v2";

import type { CustomerOrder, CustomerProfile, SupportTicket } from "@/types/store";

import { CATEGORIES, PRODUCTS } from "@/data/catalogue";

import { COMBO_COLLECTIONS } from "@/data/combos";



export const AMBASSADOR_APPLICATIONS_KEY = "mp_ambassador_applications_v1";

export const APPROVED_AMBASSADORS_KEY = "mp_approved_ambassadors_v1";

export const PAUSED_PRODUCTS_KEY = "mp_paused_products_v1";

export const CUSTOMER_PROFILE_PREFIX = "mp_customer_profile_v1:";

export const CUSTOMER_ORDERS_PREFIX = "mp_orders_v1:";

export const CUSTOMER_SUPPORT_PREFIX = "mp_support_tickets_v1:";

export const ADMIN_POSTS_KEY = "mp_admin_posts_v1";

export const AMBASSADOR_POST_NOTIFICATIONS_KEY = "mp_ambassador_post_notifications_v1";



export const DEFAULT_COLLEGES: string[] = [

  "Christ University, Bengaluru",

  "Mount Carmel College, Bengaluru",

  "St. Joseph's University, Bengaluru",

  "BMS College of Engineering, Bengaluru",

  "RV College of Engineering, Bengaluru",

  "PES University, Bengaluru",

  "Jain University, Bengaluru",

  "Manipal Institute of Technology",

];



export type ApplicationStatus = "Pending" | "Approved" | "Rejected";



export type SharedAmbassadorApplication = {

  id: string;

  name: string;

  email: string;

  phone: string;

  college?: string;

  pincode?: string;

  isCustomCollege?: boolean;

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
  username?: string;
  password: string;

  referralCode: string;

  college?: string;

  pincode?: string;

  approvedAt: string;

  applicationId: string;

  active?: boolean;

};



export type GalleryImageAsset = {

  id: string;

  title: string;

  category: string;

  url: string;

};



export type AdminPostImage = {

  id: string;

  url: string;

  title: string;

  source?: string;

};



export type AdminPostStatus = "Published" | "Draft";

export type AdminPostType = "gallery" | "text";



export type AdminPost = {

  id: string;

  postType?: AdminPostType;

  title: string;

  caption?: string;

  images: AdminPostImage[];

  college: string;

  ambassadorIds: string[];

  ambassadorNames: string[];

  status: AdminPostStatus;

  createdAt: string;

  publishedAt?: string;

  createdBy: string;

};



export type CollegePostNotification = {

  id: string;

  postId: string;

  postType?: AdminPostType;

  ambassadorId: string;

  college: string;

  title: string;

  message: string;

  excerpt?: string;

  thumbnailUrl: string;

  postedAt: string;

  read: boolean;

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

      college: typeof raw.college === "string" && raw.college.trim() ? raw.college.trim() : undefined,

      pincode: typeof raw.pincode === "string" && raw.pincode.trim() ? raw.pincode.trim() : undefined,

      isCustomCollege: Boolean(raw.isCustomCollege),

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

export function createAdminAmbassadorAccount(input: { name: string; email: string; phone?: string; college?: string }): { ok: boolean; error?: string; account?: ApprovedAmbassador; temporaryPassword?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Ambassador accounts are unavailable." };

  const name = input.name.trim();

  const email = input.email.trim().toLowerCase();

  const phone = (input.phone || "").trim();

  const college = (input.college || "").trim();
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

    college: college || undefined,

    approvedAt: new Date().toISOString(),

    applicationId: "ADMIN-CREATED",

    active: true,

  };

  window.localStorage.setItem(APPROVED_AMBASSADORS_KEY, JSON.stringify([...accounts, account]));

  const profiles = parseArray<Record<string, unknown>>(window.localStorage.getItem("mp_ambassadors_v1"));

  window.localStorage.setItem("mp_ambassadors_v1", JSON.stringify([{

    id: account.id, name, email, phone, college, city: "", social: "", bio: "",

    referralCode, status: "Active", tier: "2% commission", registeredAt: account.approvedAt,

  }, ...profiles]));

  recordPortalActivity({

    actor: "Admin", portal: "Admin", action: "Ambassador account created",

    recordId: account.id, details: name + (college ? " (" + college + ")" : "") + " added with referral code " + referralCode + ".",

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



export function listManufacturerOrders(): ManufacturerOrder[] { return currentBackendRole()==="admin"||currentBackendRole()==="manufacturer"?backendOrders():[]; }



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

export function markAmbassadorPayoutPaid(payoutId: string, transactionReference: string, actor: "Admin" = "Admin"): { ok: boolean; error?: string } {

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

export async function updateManufacturerOrderPaymentStatus(orderId:string,paymentStatus:NonNullable<CustomerOrder["paymentStatus"]>,_actor:"Admin"="Admin"):Promise<{ok:boolean;error?:string}>{

 try{await backendUpdateOrder(orderId,0,0,undefined,paymentStatus);return {ok:true}}catch(e){return {ok:false,error:(e as Error).message}}

}

export function listManufacturerSupportTickets():ManufacturerSupportTicket[]{return currentBackendRole()==="admin"||currentBackendRole()==="manufacturer"?backendTickets():[];}
export async function updateManufacturerSupportTicket(ticketId:string,status:SupportTicket["status"]):Promise<{ok:boolean;error?:string}>{try{await backendUpdateSupport(ticketId,status);return {ok:true}}catch(e){return {ok:false,error:(e as Error).message}}}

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



export async function advanceManufacturerOrder(order: ManufacturerOrder): Promise<CustomerOrder | null> {

  const currentIndex = MANUFACTURER_ORDER_STAGES.indexOf(order.status);

  const targetStage = MANUFACTURER_ORDER_STAGES[currentIndex + 1];

  if (!targetStage) return null;

  const result = await updateManufacturerOrderStage(order.id, targetStage, undefined, "Manufacturer");

  return result.order ?? null;

}



export async function revertManufacturerOrder(order: ManufacturerOrder, reason?: string): Promise<CustomerOrder | null> {

  const currentIndex = MANUFACTURER_ORDER_STAGES.indexOf(order.status);

  const targetStage = MANUFACTURER_ORDER_STAGES[currentIndex - 1];

  if (!targetStage) return null;

  const result = await updateManufacturerOrderStage(order.id, targetStage, reason, "Manufacturer");

  return result.order ?? null;

}



export function approveAmbassadorApplication(
  applicationId: string,
  actor = "Admin",
  options?: { name?: string; email?: string; username?: string; password?: string; referralCode?: string }
): {
  application: SharedAmbassadorApplication | null;

  account: ApprovedAmbassador | null;
  error?: string;
} {

  const applications = readApplications();

  const target = applications.find((item) => item.id === applicationId);
  if (!target || target.status !== "Pending") return { application: null, account: null };

  const existingAccounts = readApprovedAmbassadors();
  const existing = existingAccounts.find(
    (item) => item.email.toLowerCase() === target.email.toLowerCase()
  );

  if (existing) {

    const reactivated: ApprovedAmbassador = {

      ...existing,
      active: true,
      college: existing.college || target.college?.trim() || undefined,
      pincode: existing.pincode || target.pincode?.trim() || undefined,

    };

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

      actor,

      portal: actor === "Admin" ? "Admin" : "Manufacturer",

      action: "Ambassador application approved",

      recordId: applicationId,
      details: `${target.name} approved; existing referral identity ${existing.referralCode} reactivated.`,
    });

    window.dispatchEvent(new Event("mp-portal-data-updated"));

    return { application: approved, account: reactivated };

  }



  let referralCode = options?.referralCode?.trim() || "";
  if (!referralCode) {
    do {
      referralCode = `MP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    } while (existingAccounts.some((item) => item.referralCode.trim().toUpperCase() === referralCode));
  }
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();

  const id = `AMB-${Date.now().toString().slice(-6)}`;
  const account: ApprovedAmbassador = {
    id,
    name: target.name,
    email: target.email.trim().toLowerCase(),
    password: `MP-${suffix}-2026`,
    referralCode: `MP-${suffix}`,
    college: target.college?.trim() || undefined,

    pincode: target.pincode?.trim() || undefined,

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

    college: target.college?.trim() || "",

    pincode: target.pincode?.trim() || "",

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

export function updateAmbassadorPassword(
  ambassadorId: string,
  password: string
): { ok: boolean; error?: string } {
  if (typeof window === "undefined") return { ok: false, error: "Browser storage is unavailable." };
  if (
    password.length < 10 ||
    /\s/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/\d/.test(password) ||
    !/[^A-Za-z0-9]/.test(password)
  ) {
    return {
      ok: false,
      error: "Password must be at least 10 characters and include uppercase, lowercase, a number and a symbol, with no spaces.",
    };
  }
  const accounts = readApprovedAmbassadors();
  const target = accounts.find((account) => account.id === ambassadorId);
  if (!target) return { ok: false, error: "Ambassador account not found." };
  window.localStorage.setItem(
    APPROVED_AMBASSADORS_KEY,
    JSON.stringify(
      accounts.map((account) =>
        account.id === ambassadorId ? { ...account, password } : account
      )
    )
  );
  recordPortalActivity({
    actor: "Admin",
    portal: "Admin",
    action: "Ambassador credentials reset",
    recordId: ambassadorId,
    details: `${target.name} (${target.email}) password reset by Admin.`,
  });
  window.dispatchEvent(new Event("mp-portal-data-updated"));
  return { ok: true };
}

export function removeDemoAccountsFromStorage(): void {
  if (typeof window === "undefined") return;

  const resetKey = "mp_empty_launch_reset_v3";
  if (window.localStorage.getItem(resetKey) === "done") return;

  const exactKeys = [
    "mp_customers_v1",
    "mp_customer_credentials_v1",
    "mp_customer_session_v2",
    "mp_customer_notifications_v1",
    "mp_ambassadors_v1",
    APPROVED_AMBASSADORS_KEY,
    AMBASSADOR_APPLICATIONS_KEY,
    "mp_ambassador_session_v1",
    "mp_ambassador_profile_v1",
    "mp_ambassador_payouts_v1",
    "mp_orders_v1",
    "mp_reviews_v1",
    "mp_support_tickets_v1",
    "mp_wishlist_v1",
    "mp_cart_v1",
    "mp_addresses_v1",
    "mp_pending_referral_v1",
    "mp_admin_activity_v1",
    "mp_ambassador_post_notifications_v1",
  ];

  exactKeys.forEach((key) => window.localStorage.removeItem(key));

  const accountScopedPrefixes = [
    "mp_customer_profile_v1",
    "mp_orders_v1",
    "mp_support_tickets_v1",
    "mp_ambassador_workspace_v1:",
  ];
  for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
    const key = window.localStorage.key(index);
    if (key && accountScopedPrefixes.some((prefix) => key.startsWith(prefix))) {
      window.localStorage.removeItem(key);
    }
  }

  window.localStorage.setItem(resetKey, "done");
  window.dispatchEvent(new Event("mp-portal-data-updated"));
}



export function rejectAmbassadorApplication(applicationId: string, reviewNotes?: string, actor = "Admin"): void {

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

    actor,

    portal: actor === "Admin" ? "Admin" : "Manufacturer",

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



export async function updateManufacturerOrderStage(orderId:string,targetStage:CustomerOrder["status"],reason?:string,_actor:"Admin"|"Manufacturer"="Admin"):Promise<{ok:boolean;error?:string;order?:CustomerOrder}>{

  try{const order=listManufacturerOrders().find(o=>o.id===orderId);if(!order)throw Error("Order not found"); const result=await backendUpdateOrder(orderId,order.stageIndex,MANUFACTURER_ORDER_STAGES.indexOf(targetStage),reason);return {ok:true,order:result}}catch(e){return {ok:false,error:(e as Error).message}}

}

export function isProductPaused(productId:string):boolean{const rows=backendInventory().filter(r=>r.sku===productId||r.product_id===productId||r.sku.startsWith(productId+"-"));return rows.length>0&&rows.every(r=>!r.active);}

export function backendPausedIds():string[]{const rows=backendInventory();return [...rows.filter(r=>!r.active).map(r=>r.sku),...new Set(rows.map(r=>r.product_id).filter(id=>rows.filter(r=>r.product_id===id).every(r=>!r.active)))];}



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



export function readProductStock():ProductStock{return Object.fromEntries(backendInventory().map(r=>[r.sku,r.stock]));}

export function listStockMovements():StockMovement[]{return backendMovements();}

export async function adjustProductStock(productId:string,change:number,reason="",_actor="Manufacturer"):Promise<{ok:true;stock:ProductStock;movement:StockMovement}|{ok:false;error:string}>{

 try{const movement=await backendStockUpdate(productId,change,reason,null);if(!movement)throw Error("Stock history unavailable");return {ok:true,stock:readProductStock(),movement};}catch(e){return {ok:false,error:(e as Error).message}}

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



export function getStudioGalleryImages(): GalleryImageAsset[] {

  const seen = new Set<string>();

  const assets: GalleryImageAsset[] = [];



  function pushAsset(id: string, title: string, category: string, url: string) {

    if (!url || seen.has(url)) return;

    seen.add(url);

    assets.push({ id, title, category, url });

  }



  pushAsset("gallery-hero", "Heirloom Albums & Walnut Frames Showcase", "Studio Highlights", "/images/hero_studio.jpg");

  pushAsset("gallery-catalogue-cover", "Mindful Memories Complete Collection", "Studio Highlights", "/images/catalogue/catalogue_showcase.jpg");

  pushAsset("gallery-customer-portal", "Customer Memory Keepsake Showcase", "Studio Highlights", "/images/portal_customer.jpg");

  pushAsset("gallery-ambassador-portal", "Campus & Event Showcase Table", "Studio Highlights", "/images/portal_ambassador.jpg");

  pushAsset("gallery-family-hero", "Family Collection Portrait Showcase", "Studio Highlights", "/images/catalogue/family_hero.jpg");

  pushAsset("gallery-teacher-hero", "Teacher's Appreciation Keepsakes", "Studio Highlights", "/images/catalogue/teacher_hero.jpg");

  pushAsset("gallery-timeless-hero", "Timeless Memories Family Reading", "Studio Highlights", "/images/catalogue/timeless_hero.jpg");



  CATEGORIES.forEach((cat) => {

    pushAsset(`gallery-cat-${cat.name}`, `${cat.name} Collection`, cat.name, cat.img);

  });



  PRODUCTS.forEach((product) => {

    product.gallery.forEach((imgUrl, idx) => {

      pushAsset(

        `gallery-${product.id}-${idx}`,

        `${product.name}${idx > 0 ? ` · View ${idx + 1}` : ""}`,

        product.category,

        imgUrl

      );

    });

  });



  COMBO_COLLECTIONS.forEach((combo) => {

    combo.options.forEach((opt) => {

      pushAsset(

        `gallery-combo-${opt.id}`,

        `${combo.name} — ${opt.tierLabel}`,

        "Combo Collection",

        opt.img

      );

    });

  });



  return assets;

}



export type AmbassadorDirectoryEntry = {

  id: string;

  name: string;

  email: string;

  phone: string;

  college: string;

  pincode: string;

  referralCode: string;

  active: boolean;

};



export function listAmbassadorsWithCollege(): AmbassadorDirectoryEntry[] {

  if (typeof window === "undefined") return [];

  const accounts = readApprovedAmbassadors();

  const profiles = parseArray<Record<string, unknown>>(

    window.localStorage.getItem("mp_ambassadors_v1")

  );

  return accounts.map((acc) => {

    const profile = profiles.find(

      (item) =>

        item.id === acc.id ||

        String(item.email || "").toLowerCase() === acc.email.toLowerCase()

    );

    const college = String(acc.college || profile?.college || "").trim();

    const pincode = String(acc.pincode || profile?.pincode || "").trim();

    return {

      id: acc.id,

      name: String(profile?.name || acc.name),

      email: acc.email,

      phone: String(profile?.phone || ""),

      college,

      pincode,

      referralCode: acc.referralCode,

      active: acc.active !== false,

    };

  });

}



export function updateAmbassadorCollege(

  ambassadorId: string,

  college: string

): { ok: boolean; error?: string } {

  if (typeof window === "undefined") {

    return { ok: false, error: "Storage is unavailable." };

  }

  const cleanCollege = college.trim();

  if (!cleanCollege) {

    return { ok: false, error: "Select or enter a college name." };

  }

  const accounts = readApprovedAmbassadors();

  const target = accounts.find((a) => a.id === ambassadorId);

  if (!target) {

    return { ok: false, error: "Ambassador account not found." };

  }



  const nextAccounts = accounts.map((a) =>

    a.id === ambassadorId ? { ...a, college: cleanCollege } : a

  );

  window.localStorage.setItem(APPROVED_AMBASSADORS_KEY, JSON.stringify(nextAccounts));



  const profiles = parseArray<Record<string, unknown>>(

    window.localStorage.getItem("mp_ambassadors_v1")

  );

  const exists = profiles.some(

    (p) =>

      p.id === ambassadorId ||

      String(p.email || "").toLowerCase() === target.email.toLowerCase()

  );

  const nextProfiles = exists

    ? profiles.map((p) =>

        p.id === ambassadorId ||

        String(p.email || "").toLowerCase() === target.email.toLowerCase()

          ? { ...p, college: cleanCollege }

          : p

      )

    : [

        {

          id: target.id,

          name: target.name,

          email: target.email,

          college: cleanCollege,

          referralCode: target.referralCode,

          status: target.active === false ? "Inactive" : "Active",

        },

        ...profiles,

      ];

  window.localStorage.setItem("mp_ambassadors_v1", JSON.stringify(nextProfiles));



  recordPortalActivity({

    actor: "Admin",

    portal: "Admin",

    action: "Ambassador college updated",

    recordId: ambassadorId,

    details: `${target.name} assigned to ${cleanCollege}.`,

  });

  window.dispatchEvent(new Event("mp-portal-data-updated"));

  return { ok: true };

}



export function listAvailableColleges(): string[] {

  const collegeMap = new Map<string, string>();

  function addCollege(name?: string) {

    const clean = (name || "").trim();

    if (!clean) return;

    const key = clean.toLowerCase();

    if (!collegeMap.has(key)) {

      collegeMap.set(key, clean);

    }

  }



  DEFAULT_COLLEGES.forEach(addCollege);

  if (typeof window !== "undefined") {

    listAmbassadorsWithCollege().forEach((a) => addCollege(a.college));

    readApplications()

      .filter((app) => app.status === "Approved")

      .forEach((app) => addCollege(app.college));

    listAdminPosts().forEach((post) => addCollege(post.college));

  }



  return Array.from(collegeMap.values());

}



export function listAmbassadorsByCollege(

  college: string

): AmbassadorDirectoryEntry[] {

  const target = college.trim().toLowerCase();

  if (!target) return [];

  return listAmbassadorsWithCollege().filter(

    (amb) => amb.active && amb.college.trim().toLowerCase() === target

  );

}



export function listAdminPosts(): AdminPost[] {

  if (typeof window === "undefined") return [];

  return parseArray<AdminPost>(window.localStorage.getItem(ADMIN_POSTS_KEY)).sort(

    (a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt)

  );

}



export function readPostNotifications(): CollegePostNotification[] {

  if (typeof window === "undefined") return [];

  return parseArray<CollegePostNotification>(

    window.localStorage.getItem(AMBASSADOR_POST_NOTIFICATIONS_KEY)

  );

}



export function publishAdminPost(input: {

  postType?: AdminPostType;

  title?: string;

  caption?: string;

  images?: AdminPostImage[];

  college: string;

  ambassadorIds?: string[];

  createdBy?: string;

}): { ok: boolean; error?: string; post?: AdminPost; notificationCount?: number } {

  if (typeof window === "undefined") {

    return { ok: false, error: "Storage unavailable in this environment." };

  }



  const images = Array.isArray(input.images) ? input.images : [];

  const postType: AdminPostType =

    input.postType ?? (images.length > 0 ? "gallery" : "text");

  const cleanTitle = (input.title || "").trim();

  const cleanCaption = (input.caption || "").trim();

  const college = input.college.trim();



  if (images.length === 0 && !cleanCaption && !cleanTitle) {

    return {

      ok: false,

      error: "Please enter post text or select at least one gallery image.",

    };

  }

  if (!college) {

    return { ok: false, error: "Please select a college before publishing." };

  }



  // Enforce strict automatic college matching: retrieve all active approved ambassadors for the selected college.

  const eligibleInCollege = listAmbassadorsByCollege(college);

  const selectedIds = input.ambassadorIds?.length

    ? Array.from(new Set(input.ambassadorIds))

    : eligibleInCollege.map((amb) => amb.id);

  const selectedRecipients = eligibleInCollege.filter((amb) =>

    selectedIds.includes(amb.id)

  );



  if (selectedRecipients.length === 0) {

    return {

      ok: false,

      error: `No active approved ambassadors are registered under ${college}.`,

    };

  }



  const now = new Date().toISOString();

  const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const firstLine = cleanCaption.split(/\r?\n/)[0]?.trim() || "";

  const derivedFromText =

    firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine;

  const resolvedTitle =

    cleanTitle ||

    derivedFromText ||

    (postType === "gallery"

      ? `${college} Gallery Post`

      : `${college} Announcement`);



  const newPost: AdminPost = {

    id: postId,

    postType,

    title: resolvedTitle,

    caption: cleanCaption || undefined,

    images,

    college,

    ambassadorIds: selectedRecipients.map((a) => a.id),

    ambassadorNames: selectedRecipients.map((a) => a.name),

    status: "Published",

    createdAt: now,

    publishedAt: now,

    createdBy: input.createdBy || "Admin",

  };



  const existingPosts = listAdminPosts();

  window.localStorage.setItem(

    ADMIN_POSTS_KEY,

    JSON.stringify([newPost, ...existingPosts])

  );



  // Deduplicate notifications strictly per (postId, ambassadorId).

  const existingNotifications = readPostNotifications();

  const existingKeySet = new Set(

    existingNotifications.map((n) => `${n.postId}::${n.ambassadorId}`)

  );



  const summaryMessage =

    postType === "gallery"

      ? `${newPost.title} for ${college} · ${newPost.images.length} photo${

          newPost.images.length === 1 ? "" : "s"

        } shared.${cleanCaption ? ` ${cleanCaption}` : ""}`

      : `${newPost.title} for ${college}: ${cleanCaption.slice(0, 140)}${

          cleanCaption.length > 140 ? "..." : ""

        }`;



  const createdNotifications: CollegePostNotification[] = [];

  selectedRecipients.forEach((amb) => {

    const dedupKey = `${newPost.id}::${amb.id}`;

    if (existingKeySet.has(dedupKey)) return;

    existingKeySet.add(dedupKey);

    createdNotifications.push({

      id: `postnotif-${newPost.id}-${amb.id}`,

      postId: newPost.id,

      postType,

      ambassadorId: amb.id,

      college,

      title: "New Post Available",

      message: summaryMessage,

      excerpt: cleanCaption || undefined,

      thumbnailUrl: newPost.images[0]?.url || "",

      postedAt: now,

      read: false,

    });

  });



  window.localStorage.setItem(

    AMBASSADOR_POST_NOTIFICATIONS_KEY,

    JSON.stringify([...createdNotifications, ...existingNotifications])

  );



  recordPortalActivity({

    actor: "Admin",

    portal: "Admin",

    action: `${postType === "gallery" ? "Gallery" : "Text"} post published`,

    recordId: newPost.id,

    details: `Published ${postType} post "${newPost.title}"${

      postType === "gallery" ? ` (${newPost.images.length} image(s))` : ""

    } to ${selectedRecipients.length} active ambassador(s) at ${college}.`,

  });



  window.dispatchEvent(new Event("mp-portal-data-updated"));

  return {

    ok: true,

    post: newPost,

    notificationCount: createdNotifications.length,

  };

}



export function getAmbassadorCollegeById(ambassadorId: string): string {

  const entry = listAmbassadorsWithCollege().find((a) => a.id === ambassadorId);

  return entry?.college || "";

}



export function listPublishedPostsForAmbassador(ambassadorId: string): AdminPost[] {

  const college = getAmbassadorCollegeById(ambassadorId).trim().toLowerCase();

  if (!college) return [];

  return listAdminPosts().filter(

    (post) =>

      post.status === "Published" &&

      post.ambassadorIds.includes(ambassadorId) &&

      post.college.trim().toLowerCase() === college

  );

}



export function getPublishedPostForAmbassador(

  postId: string,

  ambassadorId: string

): AdminPost | null {

  return (

    listPublishedPostsForAmbassador(ambassadorId).find(

      (post) => post.id === decodeURIComponent(postId)

    ) ?? null

  );

}



export function listPostNotificationsForAmbassador(

  ambassadorId: string

): CollegePostNotification[] {

  const college = getAmbassadorCollegeById(ambassadorId).trim().toLowerCase();

  if (!college) return [];

  const allowedPostIds = new Set(

    listPublishedPostsForAmbassador(ambassadorId).map((p) => p.id)

  );

  return readPostNotifications().filter(

    (n) =>

      n.ambassadorId === ambassadorId &&

      n.college.trim().toLowerCase() === college &&

      allowedPostIds.has(n.postId)

  );

}



export function markPostNotificationRead(

  ambassadorId: string,

  notificationId?: string

): void {

  if (typeof window === "undefined") return;

  const current = readPostNotifications();

  let changed = false;

  const next = current.map((n) => {

    if (n.ambassadorId !== ambassadorId) return n;

    if (!notificationId || n.id === notificationId) {

      if (!n.read) changed = true;

      return { ...n, read: true };

    }

    return n;

  });

  if (changed) {

    window.localStorage.setItem(

      AMBASSADOR_POST_NOTIFICATIONS_KEY,

      JSON.stringify(next)

    );

  }

}
