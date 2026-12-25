import { backendBusinessPosts,backendBusinessNotifications,backendBusinessAudit,backendMarkNotificationsRead,backendPublishCampusPost,backendAmbassadorExtras,backendAdminPayouts, resolveBackendAdminPayout, backendSetAccountActive, backendAmbassadorDirectory, backendCustomerDirectory, backendApplications, backendTickets, backendUpdateSupport, backendSetManufacturerActive, backendInventory, backendMovements, backendStockUpdate, backendManufacturers, backendCreateManufacturer, backendOrders, backendProfile, currentBackendRole, backendUpdateOrder } from "@/lib/backend-v2";

import type { CustomerOrder, CustomerProfile, SupportTicket } from "@/types/store";

import { CATEGORIES, PRODUCTS } from "@/data/catalogue";

import { COMBO_COLLECTIONS } from "@/data/combos";



export const AMBASSADOR_APPLICATIONS_KEY = "mp_ambassador_applications_v1";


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


export type ManufacturerAccount = {

  id: string;

  name: string;

  email: string;

  phone: string;

  password: string;

  active: boolean;

  createdAt: string;

};



export function readManufacturerAccounts():ManufacturerAccount[]{return backendManufacturers()}

export async function createManufacturerAccount(input:{name:string;email:string;phone?:string;password:string}):Promise<{ok:boolean;error?:string;account?:ManufacturerAccount;temporaryPassword?:string}>{

 try{const account=await backendCreateManufacturer(input);return {ok:true,account:{...account,password:""},temporaryPassword:input.password};}catch(e){return {ok:false,error:(e as Error).message}}

}

export async function setManufacturerAccountStatus(manufacturerId:string,active:boolean):Promise<{ok:boolean;error?:string}>{try{await backendSetManufacturerActive(manufacturerId,active);return {ok:true}}catch(e){return {ok:false,error:(e as Error).message}}}

export function getManufacturerSession():ManufacturerAccount|null{ const p=backendProfile();return currentBackendRole()==="manufacturer"&&p?{id:p.id,name:p.name,email:p.email,phone:p.phone,password:"",active:true,createdAt:p.registeredAt||""}:null }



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



function isDemoAccount(value: { id?: unknown; email?: unknown }): boolean {

  const id = String(value.id || "").toUpperCase();

  const email = String(value.email || "").trim().toLowerCase();

  return email.endsWith("@mindful.demo") || /^(CUST|AMB|MFG|ADMIN|APP)-DEMO-/.test(id);

}



/** Remove retired browser credential/session keys, never the Supabase session. */
export function cleanupLegacyAuthenticationStorage(): void {
  if (typeof window === "undefined") return;
  // Remove obsolete account/credential stores only; never touch the real backend session,
  // carts, orders, photos, application submissions, or other customer data.
  const storage = window.localStorage;
  const retiredKeys = [
    "mp_customer_credentials_v1", "mp_customer_session_v2", "mp_backend_session_v2",
    "mp_manufacturer_accounts_v1", "mp_manufacturer_session_v1",
    "mp_manufacturer_auth_digest_v1", "mp_ambassador_session_v1",
    "mp_approved_ambassadors_v1", "mindful_admin_authenticated"
  ];
  retiredKeys.forEach(key => storage.removeItem(key));

  const marker = "mp_local_account_cleanup_v4";
  if (storage.getItem(marker) === "done") return;

  // Keep only cached profiles with database-shaped IDs; they never authorize login.
  const isDatabaseProfile = (value: Record<string, unknown>) =>
    typeof value.id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.id) &&
    !isDemoAccount(value);
  const stripCredentials = (value: Record<string, unknown>) => {
    const clean = { ...value };
    for (const field of ["password", "passwordHash", "passwordDigest", "temporaryPassword", "credentials"]) delete clean[field];
    return clean;
  };
  for (const key of ["mp_customers_v1", "mp_ambassadors_v1"]) {
    const raw = storage.getItem(key);
    if (raw !== null) storage.setItem(key, JSON.stringify(parseArray<Record<string, unknown>>(raw).filter(isDatabaseProfile).map(stripCredentials)));
  }
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (!key || !(key === "mp_customer_profile_v1" || key.startsWith(CUSTOMER_PROFILE_PREFIX) || key === "mp_ambassador_profile_v1")) continue;
    try {
      const value = JSON.parse(storage.getItem(key) || "null");
      if (value && isDatabaseProfile(value)) storage.setItem(key, JSON.stringify(stripCredentials(value)));
      else storage.removeItem(key);
    } catch { storage.removeItem(key); }
  }
  const applications = storage.getItem(AMBASSADOR_APPLICATIONS_KEY);
  if (applications !== null) storage.setItem(AMBASSADOR_APPLICATIONS_KEY, JSON.stringify(parseArray<Record<string, unknown>>(applications).map(stripCredentials)));
  // Old admin profile contains a prototype identity; the authenticated profile supplies identity.
  storage.removeItem("mindful_admin_profile");
  storage.setItem(marker, "done");
}

export function readApplications(): SharedAmbassadorApplication[] {
 return backendApplications().map(a=>({id:a.id,name:a.fullName,email:a.email,phone:a.phone,college:a.college,pincode:a.pincode,social:a.socialLinks,about:a.reason,submittedAt:a.submittedAt,status:a.status,reviewedAt:a.reviewedAt,reviewNotes:a.reviewNotes}));
}





// Local approved-account records are retired. Real ambassador directory/provisioning
// must be supplied by the authorized backend, not browser storage.
export function readApprovedAmbassadors(): ApprovedAmbassador[] { return backendAmbassadorDirectory().map(a=>({...a,password:"",username:a.username||a.email.split("@")[0]})); }

export function updateAmbassadorPassword(_ambassadorId: string, _password: string): { ok: boolean; error?: string } {
  return { ok: false, error: "Password resets require secure backend account management." };
}

export function createAdminAmbassadorAccount(_input: { name: string; email: string; phone?: string; college?: string; password: string }): { ok: boolean; error?: string; account?: ApprovedAmbassador } {
  return { ok: false, error: "Ambassador account creation requires backend provisioning. No local account was created." };
}

export function listManufacturerCustomers(): ManufacturerCustomer[] {
 return backendCustomerDirectory().map(profile=>{
  const orders=backendOrders().filter(order=>order.customerId===profile.id);
  return {...profile,orderCount:orders.length,totalSpend:orders.filter(o=>o.paymentStatus==="Confirmed").reduce((sum,o)=>sum+(Number(o.total)||0),0)};
 }).sort((a,b)=>a.name.localeCompare(b.name));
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

export type AmbassadorPayout = { id: string; ambassadorId: string; ambassadorName: string; referralCode: string; amount: number; status: "Requested" | "Processing" | "Paid" | "Rejected"; requestedAt: string; processedAt?: string; transactionReference?: string; note?: string };

export type AmbassadorCommissionRow = { order: ManufacturerOrder; commission: number; status: "Pending" | "Earned" | "Reversed" };

export type AmbassadorCommissionSummary = { rows: AmbassadorCommissionRow[]; totalCommission: number; pendingCommission: number; earnedCommission: number; paidCommission: number; requestedCommission: number; availableBalance: number; payouts: AmbassadorPayout[] };

export function getAmbassadorCommissionSummary(ambassadorId: string, referralCode: string): AmbassadorCommissionSummary {

  const rows = listManufacturerOrders().filter(order => order.referralCode === referralCode).map(order => {

    const reversed = order.paymentStatus === "Refunded";

    const earned = !reversed && order.paymentStatus === "Confirmed" && order.status === "Delivered";

    return { order, commission: reversed ? 0 : Math.round((Number(order.total) || 0) * AMBASSADOR_COMMISSION_RATE), status: reversed ? "Reversed" as const : earned ? "Earned" as const : "Pending" as const };

  });

  const payouts = listAmbassadorPayouts().filter(item => item.ambassadorId === ambassadorId);

  const totalCommission = rows.reduce((sum, row) => sum + row.commission, 0);

  const pendingCommission = rows.filter(row => row.status === "Pending").reduce((sum, row) => sum + row.commission, 0);

  const earnedCommission = rows.filter(row => row.status === "Earned").reduce((sum, row) => sum + row.commission, 0);

  const paidCommission = payouts.filter(item => item.status === "Paid").reduce((sum, item) => sum + item.amount, 0);

  const requestedCommission = payouts.filter(item => item.status === "Requested").reduce((sum, item) => sum + item.amount, 0);

  return { rows, totalCommission, pendingCommission, earnedCommission, paidCommission, requestedCommission, availableBalance: Math.max(0, earnedCommission - paidCommission - requestedCommission), payouts };

}

export function requestAmbassadorPayout(_a:string,_n:string,_r:string):{ok:boolean;error?:string;payout?:AmbassadorPayout}{return {ok:false,error:"Use authenticated Ambassador payout API."};}
export function listAmbassadorPayouts(): AmbassadorPayout[] { return currentBackendRole()==="admin"?backendAdminPayouts().map(row=>({...row,status:({requested:"Requested",processing:"Processing",paid:"Paid",rejected:"Rejected"} as const)[row.status],processedAt:row.processedAt??undefined,transactionReference:row.reference??undefined})):[]; }

export async function markAmbassadorPayoutPaid(payoutId:string,transactionReference:string,_actor:"Admin"="Admin"):Promise<{ok:boolean;error?:string}>{try{await resolveBackendAdminPayout(payoutId,"paid",transactionReference);return {ok:true};}catch(e){return {ok:false,error:(e as Error).message};}}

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
  _applicationId: string,
  _actor = "Admin",
  _options?: { name?: string; email?: string; username?: string; password?: string; referralCode?: string }
): { application: SharedAmbassadorApplication | null; account: ApprovedAmbassador | null; error?: string } {
  return { application: null, account: null, error: "Approval requires secure backend ambassador provisioning. The application has not been changed." };
}

export function rejectAmbassadorApplication(_applicationId:string,_reviewNotes?:string,_actor="Admin"):{ok:boolean;error?:string}{
 return {ok:false,error:"Application rejection requires a verified backend operation. No changes were saved."};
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



export function recordPortalActivity(_entry:Omit<PortalActivity,"id"|"createdAt">):void{/* immutable database triggers record events */}
export function listPortalActivity():PortalActivity[]{return backendBusinessAudit().map(r=>({id:r.id,actor:backendManufacturers().find(m=>m.id===r.actor_id)?.name||backendCustomerDirectory().find(c=>c.id===r.actor_id)?.name||backendAmbassadorDirectory().find(a=>a.id===r.actor_id)?.name||r.actor_role,portal:r.actor_role,action:r.action,recordId:r.record_id,details:r.details,createdAt:r.created_at}));}
export async function setCustomerAccountStatus(email:string,active:boolean):Promise<{ok:boolean;error?:string}>{
 try{const customer=backendCustomerDirectory().find(p=>p.email.toLowerCase()===email.trim().toLowerCase());if(!customer)throw Error("Customer not found.");await backendSetAccountActive("customer",customer.id,active);return {ok:true};}catch(error){return {ok:false,error:(error as Error).message};}
}

export async function setAmbassadorAccountStatus(id:string,active:boolean):Promise<{ok:boolean;error?:string}>{
 try{await backendSetAccountActive("ambassador",id,active);return {ok:true};}catch(error){return {ok:false,error:(error as Error).message};}
}

export async function updateManufacturerOrderStage(orderId:string,targetStage:CustomerOrder["status"],reason?:string,_actor:"Admin"|"Manufacturer"="Admin"):Promise<{ok:boolean;error?:string;order?:CustomerOrder}>{

  try{const order=listManufacturerOrders().find(o=>o.id===orderId);if(!order)throw Error("Order not found"); const result=await backendUpdateOrder(orderId,order.stageIndex,MANUFACTURER_ORDER_STAGES.indexOf(targetStage),reason);return {ok:true,order:result}}catch(e){return {ok:false,error:(e as Error).message}}

}

export function isProductPaused(productId:string):boolean{
 const inventory=backendInventory();
 const exact=inventory.find(r=>r.sku===productId);
 if(exact)return !exact.active;
 const rows=inventory.filter(r=>r.product_id===productId||r.sku.startsWith(productId+"-"));
 return rows.length>0&&rows.every(r=>!r.active);
}

export function backendPausedIds():string[]{const rows=backendInventory();return [...rows.filter(r=>!r.active).map(r=>r.sku),...new Set(rows.map(r=>r.product_id).filter(id=>rows.filter(r=>r.product_id===id).every(r=>!r.active)))];}



export const PRODUCT_STOCK_KEY = "mp_product_stock_v1";

export const STOCK_MOVEMENTS_KEY = "mp_stock_movements_v1";



export type ProductStock = Record<string, number>;



export function comboOptionStockKey(comboSlug: string, optionId: string, upgraded = false): string {
  return `combo-${comboSlug}-${optionId}${upgraded ? "-upgrade" : ""}`;
}
export function cartItemStockKey(item: {productId:string; options?:Record<string,string>; isCombo?:boolean; comboSlug?:string; comboOptionId?:string}):string {
  return item.isCombo&&item.comboSlug&&item.comboOptionId
    ? comboOptionStockKey(item.comboSlug,item.comboOptionId,Boolean(item.options?.Upgrade))
    : productVariantStockKey(item.productId,item.options);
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

export function readProductStock():ProductStock{return Object.fromEntries(backendInventory().map(r=>[r.sku,r.stock]));}

export function listStockMovements():StockMovement[]{return backendMovements();}

export async function adjustProductStock(productId:string,change:number,reason="",_actor="Manufacturer"):Promise<{ok:true;stock:ProductStock;movement:StockMovement}|{ok:false;error:string}>{

 try{const movement=await backendStockUpdate(productId,change,reason,null);if(!movement)throw Error("Stock history unavailable");return {ok:true,stock:readProductStock(),movement};}catch(e){return {ok:false,error:(e as Error).message}}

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
 return backendAmbassadorDirectory().map(a=>({id:a.id,name:a.name,email:a.email,phone:a.phone,college:a.college,pincode:a.pincode,referralCode:a.referralCode,active:a.active}));
}

export function updateAmbassadorCollege(_id:string,_college:string):{ok:boolean;error?:string}{
 return {ok:false,error:"Staff college changes require an authorized backend update."};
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



export function listAdminPosts():AdminPost[]{return backendBusinessPosts();}
export function readPostNotifications():CollegePostNotification[]{const p=backendProfile();return p?listPostNotificationsForAmbassador(p.id):[];}
export async function publishAdminPost(input:{postType?:AdminPostType;title?:string;caption?:string;images?:AdminPostImage[];college:string;ambassadorIds?:string[];createdBy?:string}):Promise<{ok:boolean;error?:string;post?:AdminPost;notificationCount?:number}>{
 try{
  const images=input.images||[],caption=(input.caption||"").trim(),college=input.college.trim(),postType=input.postType||(images.length?"gallery":"text");
  if(!college||(!images.length&&!caption&&!input.title))return {ok:false,error:"Choose a college and enter content."};
  const title=(input.title||caption.split(/\r?\n/)[0]||college+" Gallery Post").trim().slice(0,160);
  const result=await backendPublishCampusPost({postType,title,caption,college,images,ambassadorIds:input.ambassadorIds});
  const post=backendBusinessPosts().find(p=>p.id===result.id);if(!post)return {ok:false,error:"Post saved; refresh to see it."};
  return {ok:true,post,notificationCount:result.notificationCount};
 }catch(e){return {ok:false,error:(e as Error).message};}
}
export function getAmbassadorCollegeById(id:string){if(currentBackendRole()==="ambassador"&&backendProfile()?.id===id)return backendAmbassadorExtras().college;return listAmbassadorsWithCollege().find(a=>a.id===id)?.college||"";}
export function listPublishedPostsForAmbassador(id:string):AdminPost[]{return currentBackendRole()==="ambassador"&&backendProfile()?.id===id?backendBusinessPosts():[];}
export function getPublishedPostForAmbassador(postId:string,id:string):AdminPost|null{return listPublishedPostsForAmbassador(id).find(p=>p.id===decodeURIComponent(postId))||null;}
export function listPostNotificationsForAmbassador(id:string):CollegePostNotification[]{
 if(currentBackendRole()!=="ambassador"||backendProfile()?.id!==id)return [];
 return backendBusinessNotifications().filter(n=>n.post_id).flatMap(n=>{const p=backendBusinessPosts().find(p=>p.id===n.post_id);return p?[{id:n.id,postId:p.id,postType:p.postType,ambassadorId:id,college:p.college,title:n.title,message:n.message,excerpt:p.caption,thumbnailUrl:p.images[0]?.url||"",postedAt:n.created_at,read:!!n.read_at}]:[];});
}
export function markPostNotificationRead(id:string,notificationId?:string){if(currentBackendRole()==="ambassador"&&backendProfile()?.id===id)void backendMarkNotificationsRead(notificationId).catch(()=>{});}
