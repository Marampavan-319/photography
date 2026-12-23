"use client";



import { backendTickets, backendCreateSupport, refreshBackendTickets, backendLoadCart, backendSaveCart, refreshBackendInventory, backendAmbassadorCode, backendSignIn, backendRegister, backendSignOut, backendProfile, backendOrders, restoreBackend, refreshBackendOrders, uploadBackendPhoto, backendCheckout, currentBackendRole } from "@/lib/backend-v2";

import React, {

  createContext,

  useCallback,

  useContext,

  useEffect,

  useState,

} from "react";

import {

  DEFAULT_AMBASSADOR_PROFILE,

  ORDER_STAGES,

  getProductById,

  resolveProductPrice,

} from "@/data/catalogue";

import {

  APPROVED_AMBASSADORS_KEY,

  adjustProductStock,

  isProductPaused,

  listManufacturerCustomers,

  readApprovedAmbassadors,

  readManufacturerAccounts,

  readProductStock,

  comboOptionStockKey,

  productVariantStockKey,

  recordPortalActivity,

  removeDemoAccountsFromStorage,

} from "@/lib/portal-data";

import { authenticateAmbassador } from "@/lib/ambassador-demo";

import {

  comboRequirementUsesDriveLink,

  requiresGoogleDriveLink,

  resolveProductRequiredPhotoCount,

  validateGoogleDriveLink,

} from "@/lib/driveLink";

import type {

  AmbassadorApplication,

  AmbassadorProfile,

  ApplicationStatus,

  CartItem,

  ComboCollection,

  ComboOption,

  CustomerNotification,

  CustomerOrder,

  CustomerProfile,

  Product,

  ProductReview,

  SavedAddress,

  SupportTicket,

  UploadedCustomerPhoto,

  UploadedPhotoGroup,

} from "@/types/store";



const STORAGE_KEYS = {

  SESSION: "mp_customer_session_v2",

  PROFILE: "mp_customer_profile_v1",

  CUSTOMERS: "mp_customers_v1",

  AMB_SESSION: "mp_ambassador_session_v1",

  AMB_PROFILE: "mp_ambassador_profile_v1",

  AMBASSADORS: "mp_ambassadors_v1",

  AMB_APPLICATIONS: "mp_ambassador_applications_v1",

  NOTIFICATIONS: "mp_customer_notifications_v1",

  MFG_SESSION: "mp_manufacturer_session_v1",

  MFG_AUTH_DIGEST: "mp_manufacturer_auth_digest_v1",

  WISHLIST: "mp_wishlist_v1",

  CART: "mp_cart_v1",

  ADDRESSES: "mp_addresses_v1",

  ORDERS: "mp_orders_v1",

  REVIEWS: "mp_reviews_v1",

  TICKETS: "mp_support_tickets_v1",

} as const;



const EMPTY_CUSTOMER_PROFILE: CustomerProfile = {

  id: "guest",

  name: "",

  email: "",

  phone: "",

  city: "",

  status: "Active",

  registeredAt: "",

};



function normalizeReferralCode(input: string): string {

  const value = input.trim();

  if (!value) return "";



  try {

    const parsed = new URL(value);

    const referralFromUrl = parsed.searchParams.get("ref");

    if (referralFromUrl) return referralFromUrl.trim();

  } catch {

    // Also accept a query fragment such as ?ref=CODE without a full URL.

  }



  const queryMatch = value.match(/[?&]ref=([^&#]+)/i);

  if (queryMatch?.[1]) {

    try {

      return decodeURIComponent(queryMatch[1].replace(/\+/g, " ")).trim();

    } catch {

      return queryMatch[1].trim();

    }

  }



  return value;

}



function accountStorageKey(key: string, email: string | null): string {

  const account = email ? encodeURIComponent(email.trim().toLowerCase()) : "guest";

  return `${key}:${account}`;

}



function createProfileForEmail(email: string): CustomerProfile {

  const normalizedEmail = email.trim().toLowerCase();

  const name = normalizedEmail

    .split("@")[0]

    .replace(/[._-]+/g, " ")

    .replace(/\b\w/g, (letter) => letter.toUpperCase());



  const today = new Date().toLocaleDateString("en-GB", {

    day: "2-digit",

    month: "short",

    year: "numeric",

  });



  return {

    id: `cust-${encodeURIComponent(normalizedEmail)}`,

    name,

    email: normalizedEmail,

    phone: "",

    city: "",

    status: "Active",

    registeredAt: today,

  };

}



function normalizeApplicationRecord(raw: unknown): AmbassadorApplication {

  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const rawStatus = typeof r.status === "string" ? r.status : "Pending";

  const status: Exclude<ApplicationStatus, "Not Applied"> =

    rawStatus === "Approved" || rawStatus === "Rejected" ? rawStatus : "Pending";

  return {

    id: typeof r.id === "string" ? r.id : `app-${Date.now()}`,

    customerId: typeof r.customerId === "string" ? r.customerId : "cust-external",

    fullName:

      (typeof r.fullName === "string" && r.fullName) ||

      (typeof r.name === "string" && r.name) ||

      "Applicant",

    email: typeof r.email === "string" ? r.email.toLowerCase() : "",

    phone: typeof r.phone === "string" ? r.phone : "",

    avatarUrl: typeof r.avatarUrl === "string" ? r.avatarUrl : undefined,

    socialLinks:

      (typeof r.socialLinks === "string" && r.socialLinks) ||

      (typeof r.social === "string" && r.social) ||

      "",

    reason:

      (typeof r.reason === "string" && r.reason) ||

      (typeof r.about === "string" && r.about) ||

      "",

    experience: typeof r.experience === "string" ? r.experience : undefined,

    status,

    submittedAt: typeof r.submittedAt === "string" ? r.submittedAt : "08 Dec 2026",

    reviewedAt: typeof r.reviewedAt === "string" ? r.reviewedAt : undefined,

    reviewNotes: typeof r.reviewNotes === "string" ? r.reviewNotes : undefined,

  };

}



interface ToastState {

  id: number;

  message: string;

  tone: "success" | "error" | "info";

}



interface StoreContextValue {

  hydrated: boolean;

  isLoggedIn: boolean;

  profile: CustomerProfile;

  customers: CustomerProfile[];

  isAmbassadorLoggedIn: boolean;

  ambassadorProfile: AmbassadorProfile;

  ambassadors: AmbassadorProfile[];

  ambassadorApplications: AmbassadorApplication[];

  customerNotifications: CustomerNotification[];

  isManufacturerLoggedIn: boolean;

  manufacturerEmail: string;

  wishlistIds: string[];

  cart: CartItem[];

  addresses: SavedAddress[];

  orders: CustomerOrder[];

  reviews: ProductReview[];

  tickets: SupportTicket[];

  toast: ToastState | null;

  cartCount: number;

  wishlistCount: number;

  cartSubtotal: number;

  cartGst: number;

  cartTotal: number;

  showToast: (message: string, tone?: "success" | "error" | "info") => void;

  dismissToast: () => void;

  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;

  loginDemo: () => void;

  registerCustomer: (data: {

    name: string;

    email: string;

    phone: string;

    password: string;

    referralCode?: string;

  }) => Promise<{ ok: boolean; error?: string }>;

  logout: () => void;

  updateProfile: (updated: Partial<CustomerProfile>) => void;

  loginAmbassador: (

    email: string,

    password: string

  ) => Promise<{ ok: boolean; error?: string }>;

  loginAmbassadorDemo: () => void;

  logoutAmbassador: () => void;

  updateAmbassadorProfile: (updated: Partial<AmbassadorProfile>) => void;

  loginManufacturer: (

    email: string,

    password: string

  ) => Promise<{ ok: boolean; error?: string }>;

  loginManufacturerDemo: () => void;

  logoutManufacturer: () => void;

  resetManufacturerPassword: (params: {

    currentPassword: string;

    newPassword: string;

    confirmPassword: string;

  }) => Promise<{ ok: boolean; error?: string; message?: string }>;

  toggleCustomerStatus: (customerId: string) => {

    ok: boolean;

    error?: string;

  };

  toggleAmbassadorStatus: (ambassadorId: string) => {

    ok: boolean;

    error?: string;

  };

  submitAmbassadorApplication: (data: {

    fullName: string;

    email: string;

    phone: string;

    college?: string;

    pincode?: string;

    isCustomCollege?: boolean;

    avatarUrl?: string;

    socialLinks: string;

    reason: string;

    experience?: string;

  }) => {

    ok: boolean;

    error?: string;

    application?: AmbassadorApplication;

  };

  reviewAmbassadorApplication: (

    applicationId: string,

    decision: "Approved" | "Rejected",

    reviewNotes?: string

  ) => { ok: boolean; error?: string };

  getCustomerApplicationStatus: (email: string) => {

    status: ApplicationStatus;

    latest?: AmbassadorApplication;

    history: AmbassadorApplication[];

  };

  markNotificationsReadForEmail: (email: string) => void;

  isWishlisted: (productId: string) => boolean;

  toggleWishlist: (productId: string) => void;

  removeFromWishlist: (productId: string) => void;

  moveWishlistToCart: (

    productId: string,

    options?: Record<string, string>,

    monogram?: string,

    uploadedPhoto?: UploadedCustomerPhoto,

    googleDriveLink?: string,

    uploadedPhotos?: UploadedPhotoGroup[]

  ) => { ok: boolean; error?: string };

  addToCart: (

    product: Product,

    qty?: number,

    options?: Record<string, string>,

    monogram?: string,

    uploadedPhoto?: UploadedCustomerPhoto,

    googleDriveLink?: string,

    uploadedPhotos?: UploadedPhotoGroup[]

  ) => { ok: boolean; error?: string };

  addComboToCart: (params: {

    combo: ComboCollection;

    option: ComboOption;

    upgradeSelected?: boolean;

    uploadedPhotos: UploadedPhotoGroup[];

    qty?: number;

  }) => { ok: boolean; error?: string };

  updateCartQty: (cartItemId: string, delta: number) => void;

  removeFromCart: (cartItemId: string) => void;

  clearCart: () => void;

  addAddress: (addr: Omit<SavedAddress, "id">) => void;

  updateAddress: (id: string, addr: Partial<SavedAddress>) => void;

  deleteAddress: (id: string) => void;

  setDefaultAddress: (id: string) => void;

  placeOrder: (params: {

    customerName: string;

    customerEmail: string;

    customerPhone: string;

    deliveryAddress: string;

    deliveryNotes?: string;

    paymentMethod: string;

  }) => Promise<CustomerOrder | null>;

  advanceOrderStage: (orderId: string) => void;

  addReview: (review: {

    productId: string;

    productName: string;

    author: string;

    city?: string;

    rating: number;

    comment: string;

  }) => void;

  addSupportTicket: (ticket: {

    name: string;

    email: string;

    subject: string;

    orderId?: string;

    message: string;

  }) => Promise<SupportTicket>;

}



const StoreContext = createContext<StoreContextValue | undefined>(undefined);



function readLS<T>(key: string, fallback: T): T {

  if (typeof window === "undefined") return fallback;

  try {

    const raw = window.localStorage.getItem(key);

    if (!raw) return fallback;

    return JSON.parse(raw) as T;

  } catch {

    return fallback;

  }

}



function writeLS<T>(key: string, value: T): void {

  if (typeof window === "undefined") return;

  try {

    window.localStorage.setItem(key, JSON.stringify(value));

  } catch {

    // Ignore storage quota errors in restricted browsing modes

  }

}



export function StoreProvider({ children }: { children: React.ReactNode }) {

  const [hydrated, setHydrated] = useState(false);

  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [accountEmail, setAccountEmail] = useState<string | null>(null);

  const [profile, setProfile] = useState<CustomerProfile>(EMPTY_CUSTOMER_PROFILE);

  const [customers, setCustomers] = useState<CustomerProfile[]>([]);

  const [isAmbassadorLoggedIn, setIsAmbassadorLoggedIn] = useState(false);

  const [ambassadorProfile, setAmbassadorProfile] = useState<AmbassadorProfile>(

    DEFAULT_AMBASSADOR_PROFILE

  );

  const [ambassadors, setAmbassadors] = useState<AmbassadorProfile[]>([]);

  const [ambassadorApplications, setAmbassadorApplications] = useState<AmbassadorApplication[]>([]);

  const [customerNotifications, setCustomerNotifications] = useState<

    CustomerNotification[]

  >([]);

  const [isManufacturerLoggedIn, setIsManufacturerLoggedIn] = useState(false);

  const [manufacturerEmail, setManufacturerEmail] = useState("");

  const [wishlistIds, setWishlistIds] = useState<string[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);

  const [orders, setOrders] = useState<CustomerOrder[]>([]);

  const [reviews, setReviews] = useState<ProductReview[]>([]);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [toast, setToast] = useState<ToastState | null>(null);



  const loadCustomerData = useCallback((email: string | null) => {

    const normalizedEmail = email?.trim().toLowerCase() || null;

    setProfile(

      normalizedEmail

        ? readLS<CustomerProfile>(

            accountStorageKey(STORAGE_KEYS.PROFILE, normalizedEmail),

            createProfileForEmail(normalizedEmail)

          )

        : EMPTY_CUSTOMER_PROFILE

    );

    setWishlistIds(

      readLS<string[]>(accountStorageKey(STORAGE_KEYS.WISHLIST, normalizedEmail), [])

    );

    if(normalizedEmail&&currentBackendRole()==="customer"){void backendLoadCart().then(lines=>setCart(lines)).catch(()=>showToast("Could not load your saved cart.","error"));}else setCart(readLS<CartItem[]>(accountStorageKey(STORAGE_KEYS.CART, normalizedEmail), []));

    setAddresses(

      readLS<SavedAddress[]>(accountStorageKey(STORAGE_KEYS.ADDRESSES, normalizedEmail), [])

    );

    setOrders(

      currentBackendRole()==="customer" ? backendOrders() : []

    );

    setTickets(

      currentBackendRole()==="customer"?backendTickets():[]

    );

  }, []);



  useEffect(() => {

    const id = window.setTimeout(() => {

      removeDemoAccountsFromStorage();



      void restoreBackend().then(r=>{

        if(r==="customer"){const p=backendProfile();if(p){setAccountEmail(p.email);loadCustomerData(p.email);setProfile(p);setOrders(backendOrders());setIsLoggedIn(true);}}

      }).catch(e=>showToast((e as Error).message,"error"));

      const referralFromUrl = new URLSearchParams(window.location.search).get("ref");

      if (referralFromUrl) window.localStorage.setItem("mp_pending_referral_v1", referralFromUrl.trim());

      const storedDirectory = readLS<CustomerProfile[]>(

        STORAGE_KEYS.CUSTOMERS,

        []

      );

      const perAccountProfiles = listManufacturerCustomers();

      const mergedCustomers = storedDirectory.filter((customer) => !customer.email.toLowerCase().endsWith("@mindful.demo"));

      perAccountProfiles.forEach((p) => {

        const idx = mergedCustomers.findIndex(

          (existing) => existing.email.toLowerCase() === p.email.toLowerCase()

        );

        if (idx === -1) {

          mergedCustomers.push({

            id: p.id,

            name: p.name,

            email: p.email,

            phone: p.phone,

            city: p.city,

            avatarUrl: p.avatarUrl,

            referredBy: p.referredBy,

            status: p.status || "Active",

            registeredAt: p.registeredAt || "08 Dec 2026",

          });

        }

      });

      setCustomers(mergedCustomers);

      writeLS(STORAGE_KEYS.CUSTOMERS, mergedCustomers);



      setIsAmbassadorLoggedIn(currentBackendRole()==="ambassador");

      setAmbassadorProfile(

        readLS<AmbassadorProfile>(STORAGE_KEYS.AMB_PROFILE, DEFAULT_AMBASSADOR_PROFILE)

      );



      const storedAmbassadors = readLS<AmbassadorProfile[]>(

        STORAGE_KEYS.AMBASSADORS,

        []

      );

      const approvedFromPortalData = readApprovedAmbassadors();

      const mergedAmbassadors = [...storedAmbassadors];

      approvedFromPortalData.forEach((a) => {

        const exists = mergedAmbassadors.some(

          (m) => m.email.toLowerCase() === a.email.toLowerCase()

        );

        if (!exists) {

          mergedAmbassadors.push({

            id: a.id,

            name: a.name,

            email: a.email.toLowerCase(),

            phone: "+91 98450 00000",

            city: "Bengaluru, Karnataka",

            social: "@mindfulpartner",

            bio: "Approved Mindful Photography Partner.",

            referralCode: a.referralCode,

            tier: "Commission rate not configured",

            status: a.active === false ? "Inactive" : "Active",

            registeredAt: "01 Dec 2026",

            referredCustomersCount: 0,

            referredOrdersCount: 0,

            totalCommissionEarned: 0,

          });

        }

      });

      setAmbassadors(mergedAmbassadors);



      const rawApps = readLS<unknown[]>(

        STORAGE_KEYS.AMB_APPLICATIONS,

        []

      );

      setAmbassadorApplications(

        Array.isArray(rawApps)

          ? rawApps.map(normalizeApplicationRecord)

          : []

      );

      setCustomerNotifications(

        readLS<CustomerNotification[]>(STORAGE_KEYS.NOTIFICATIONS, [])

      );

      const manufacturerSession = readLS<{ email?: string } | boolean>(STORAGE_KEYS.MFG_SESSION, false);

      setIsManufacturerLoggedIn(Boolean(manufacturerSession));

      setManufacturerEmail(typeof manufacturerSession === "object" && manufacturerSession?.email ? manufacturerSession.email : "");

      setReviews(readLS<ProductReview[]>(STORAGE_KEYS.REVIEWS, []));

      setHydrated(true);

    }, 0);

    return () => window.clearTimeout(id);

  }, [loadCustomerData]);



  useEffect(() => {

    const refreshCustomerData = () => {

      if(currentBackendRole()==="customer" && backendProfile()) setProfile(backendProfile()!);



      // Keep every customer-owned feature in sync when another portal or tab

      // changes the browser-side records.

      setWishlistIds(

        readLS<string[]>(accountStorageKey(STORAGE_KEYS.WISHLIST, accountEmail), [])

      );

      setCart(

        readLS<CartItem[]>(accountStorageKey(STORAGE_KEYS.CART, accountEmail), [])

      );

      setAddresses(

        readLS<SavedAddress[]>(accountStorageKey(STORAGE_KEYS.ADDRESSES, accountEmail), [])

      );

      setOrders(

        currentBackendRole()==="customer" ? backendOrders() : []

      );

      setTickets(

        currentBackendRole()==="customer"?backendTickets():[]

      );

      setReviews(readLS<ProductReview[]>(STORAGE_KEYS.REVIEWS, []));

    };

    window.addEventListener("mp-portal-data-updated", refreshCustomerData);

    window.addEventListener("storage", refreshCustomerData);

    return () => {

      window.removeEventListener("mp-portal-data-updated", refreshCustomerData);

      window.removeEventListener("storage", refreshCustomerData);

    };

  }, [accountEmail, loadCustomerData]);



  useEffect(() => {

    const refreshSharedAccounts = () => {

      const rawApps = readLS<unknown[]>(

        STORAGE_KEYS.AMB_APPLICATIONS,

        []

      );

      setAmbassadorApplications(

        Array.isArray(rawApps) ? rawApps.map(normalizeApplicationRecord) : []

      );

      setCustomerNotifications(

        readLS<CustomerNotification[]>(STORAGE_KEYS.NOTIFICATIONS, [])

      );



      const stored = readLS<AmbassadorProfile[]>(

        STORAGE_KEYS.AMBASSADORS,

        []

      );

      const merged = [...stored];

      readApprovedAmbassadors().forEach((account) => {

        const existingIndex = merged.findIndex(

          (item) => item.id === account.id || item.email.toLowerCase() === account.email.toLowerCase()

        );

        const current = existingIndex >= 0 ? merged[existingIndex] : undefined;

        const nextProfile: AmbassadorProfile = {

          id: account.id,

          name: account.name,

          email: account.email.toLowerCase(),

          phone: current?.phone || "",

          city: current?.city || "",

          social: current?.social || "",

          bio: current?.bio || "Approved Mindful Photography Partner.",

          referralCode: account.referralCode,

          tier: current?.tier || "Commission rate not configured",

          status: account.active === false ? "Inactive" : "Active",

          registeredAt: current?.registeredAt || account.approvedAt,

          referredCustomersCount: current?.referredCustomersCount || 0,

          referredOrdersCount: current?.referredOrdersCount || 0,

          totalCommissionEarned: current?.totalCommissionEarned || 0,

        };

        if (existingIndex >= 0) merged[existingIndex] = { ...current, ...nextProfile };

        else merged.push(nextProfile);

      });

      setAmbassadors(merged);

    };



    window.addEventListener("mp-portal-data-updated", refreshSharedAccounts);

    window.addEventListener("storage", refreshSharedAccounts);

    return () => {

      window.removeEventListener("mp-portal-data-updated", refreshSharedAccounts);

      window.removeEventListener("storage", refreshSharedAccounts);

    };

  }, []);



  const showToast = useCallback(

    (message: string, tone: "success" | "error" | "info" = "success") => {

      const id = Date.now();

      setToast({ id, message, tone });

      window.setTimeout(() => {

        setToast((prev) => (prev && prev.id === id ? null : prev));

      }, 3600);

    },

    []

  );



  const dismissToast = useCallback(() => setToast(null), []);



  const upsertCustomerRecord = useCallback((cust: CustomerProfile) => {

    setCustomers((prev) => {

      const idx = prev.findIndex(

        (c) =>

          c.id === cust.id ||

          c.email.toLowerCase() === cust.email.toLowerCase()

      );

      const next =

        idx > -1

          ? prev.map((c, i) => (i === idx ? { ...c, ...cust } : c))

          : [cust, ...prev];

      writeLS(STORAGE_KEYS.CUSTOMERS, next);

      return next;

    });

  }, []);



  const login = useCallback(async (email: string,password: string) => {

    try { const p=await backendSignIn(email,password,"customer"); setAccountEmail(p.email); loadCustomerData(p.email); setProfile(p); setOrders(backendOrders()); setIsLoggedIn(true); return {ok:true}; }

    catch(e){return {ok:false,error:(e as Error).message};}

  },[loadCustomerData]);

  const loginDemo=useCallback(()=>showToast("Sign in with your registered account.","info"),[showToast]);

  const registerCustomer=useCallback(async(data:{name:string;email:string;phone:string;password:string;referralCode?:string})=>{

    try { if(data.referralCode) return {ok:false,error:"Referral registration is not enabled in the staged backend."}; const p=await backendRegister(data.email,data.password,data.name,data.phone); setAccountEmail(p.email); loadCustomerData(p.email);setProfile(p);setOrders(backendOrders());setIsLoggedIn(true);return {ok:true};}

    catch(e){return {ok:false,error:(e as Error).message};}

  },[loadCustomerData]);

  const logout=useCallback(()=>{void backendSignOut();setIsLoggedIn(false);setAccountEmail(null);loadCustomerData(null);},[loadCustomerData]);



  const updateProfile = useCallback(

    (updated: Partial<CustomerProfile>) => {

      setProfile((prev) => {

        const next = { ...prev, ...updated };

        writeLS(

          accountStorageKey(STORAGE_KEYS.PROFILE, accountEmail || next.email),

          next

        );

        upsertCustomerRecord(next);

        return next;

      });

      recordPortalActivity({ actor: "Customer", portal: "Customer", action: "Customer profile updated", recordId: accountEmail || "customer", details: `${accountEmail || "Customer"} updated profile details.` });

      window.dispatchEvent(new Event("mp-portal-data-updated"));

      showToast("Profile details updated.");

    },

    [accountEmail, showToast, upsertCustomerRecord]

  );



  const loginAmbassador=useCallback(async(email:string,password:string)=>{

    try{const p=await backendSignIn(email,password,"ambassador");setIsAmbassadorLoggedIn(true);setAmbassadorProfile({...DEFAULT_AMBASSADOR_PROFILE,...p,referralCode:backendAmbassadorCode(),status:"Active"});return {ok:true};}

    catch(e){return {ok:false,error:(e as Error).message};}

  },[]);

  const loginAmbassadorDemo = useCallback(() => {

    showToast("Demo Ambassador sign-in has been removed. Apply and wait for approval to sign in.", "info");

  }, [showToast]);



  const logoutAmbassador = useCallback(() => {

    setIsAmbassadorLoggedIn(false);void backendSignOut();

    writeLS(STORAGE_KEYS.AMB_SESSION, false);

    showToast("Signed out of Ambassador Portal.", "info");

  }, [showToast]);



  const updateAmbassadorProfile = useCallback(

    (updated: Partial<AmbassadorProfile>) => {

      setAmbassadorProfile((prev) => {

        const next = { ...prev, ...updated };

        writeLS(STORAGE_KEYS.AMB_PROFILE, next);

        setAmbassadors((list) => {

          const updatedList = list.map((a) =>

            a.id === next.id || a.email.toLowerCase() === next.email.toLowerCase()

              ? { ...a, ...next }

              : a

          );

          writeLS(STORAGE_KEYS.AMBASSADORS, updatedList);

          return updatedList;

        });

        return next;

      });

      showToast("Ambassador profile updated.");

    },

    [showToast]

  );



  const loginManufacturer = useCallback(

    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {

      const normalizedEmail = email.trim().toLowerCase();

      const account = readManufacturerAccounts().find((item) => item.email.trim().toLowerCase() === normalizedEmail);

      if (!account || account.password !== password) return { ok: false, error: "Invalid manufacturer email or password." };

      if (!account.active) return { ok: false, error: "This manufacturer account is inactive. Contact the administrator." };

      setIsManufacturerLoggedIn(true);

      setManufacturerEmail(account.email);

      writeLS(STORAGE_KEYS.MFG_SESSION, { email: account.email, authenticatedAt: new Date().toISOString() });

      showToast("Welcome to the Manufacturer Portal.", "success");

      return { ok: true };

    },

    [showToast]

  );



  const loginManufacturerDemo = useCallback(() => {

    showToast("Use the seeded Manufacturer test account credentials to sign in.", "info");

  }, [showToast]);



  const logoutManufacturer = useCallback(() => {

    setIsManufacturerLoggedIn(false);

    setManufacturerEmail("");

    writeLS(STORAGE_KEYS.MFG_SESSION, false);

    showToast("Signed out of Manufacturer Team.", "info");

  }, [showToast]);



  const resetManufacturerPassword = useCallback(

    async (params: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<{ ok: boolean; error?: string; message?: string }> => {

      if (params.newPassword.length < 10 || /\\s/.test(params.newPassword) || !/[A-Z]/.test(params.newPassword) || !/[a-z]/.test(params.newPassword) || !/\\d/.test(params.newPassword) || !/[^A-Za-z0-9]/.test(params.newPassword)) return { ok: false, error: "Password must be at least 10 characters and include uppercase, lowercase, number and symbol, with no spaces." };

      if (params.newPassword !== params.confirmPassword) return { ok: false, error: "New password and confirmation do not match." };

      const accounts = readManufacturerAccounts();

      const index = accounts.findIndex((item) => item.email.toLowerCase() === manufacturerEmail.toLowerCase());

      if (index < 0 || accounts[index].password !== params.currentPassword) return { ok: false, error: "Current password is incorrect." };

      const updated = accounts.map((item, i) => i === index ? { ...item, password: params.newPassword } : item);

      window.localStorage.setItem("mp_manufacturer_accounts_v1", JSON.stringify(updated));

      return { ok: true, message: "Password updated successfully." };

    },

    [manufacturerEmail]

  );



  const toggleCustomerStatus = useCallback(

    (customerId: string): { ok: boolean; error?: string } => {

      if (!isManufacturerLoggedIn) {

        const err = "Manufacturer Team authorization required to change account status.";

        showToast(err, "error");

        return { ok: false, error: err };

      }

      const found = customers.find((c) => c.id === customerId);

      if (!found) {

        return { ok: false, error: "Customer not found." };

      }

      const nextStatus: "Active" | "Inactive" =

        found.status === "Active" ? "Inactive" : "Active";

      const targetEmail = found.email;

      setCustomers((prev) => {

        const next = prev.map((c) =>

          c.id === customerId ? { ...c, status: nextStatus } : c

        );

        writeLS(STORAGE_KEYS.CUSTOMERS, next);

        return next;

      });

      if (targetEmail) {

        const storedPerAcc = readLS<CustomerProfile | null>(

          accountStorageKey(STORAGE_KEYS.PROFILE, targetEmail),

          null

        );

        if (storedPerAcc) {

          writeLS(accountStorageKey(STORAGE_KEYS.PROFILE, targetEmail), {

            ...storedPerAcc,

            status: nextStatus,

          });

        }

      }

      if (

        targetEmail &&

        profile.email.toLowerCase() === targetEmail.toLowerCase()

      ) {

        setProfile((prev) => {

          const updated = { ...prev, status: nextStatus };

          writeLS(

            accountStorageKey(STORAGE_KEYS.PROFILE, accountEmail || targetEmail),

            updated

          );

          return updated;

        });

        if (nextStatus === "Inactive") {

          setIsLoggedIn(false);

          setAccountEmail(null);

          window.localStorage.removeItem(STORAGE_KEYS.SESSION);

          loadCustomerData(null);

        }

      }

      recordPortalActivity({ actor: "Manufacturer", portal: "Manufacturer", action: nextStatus === "Active" ? "Customer reactivated" : "Customer deactivated", recordId: customerId, details: `Customer account ${targetEmail || customerId} marked ${nextStatus}.` });

      window.dispatchEvent(new Event("mp-portal-data-updated"));

      showToast(`Customer account marked ${nextStatus}.`);

      return { ok: true };

    },

    [accountEmail, customers, isManufacturerLoggedIn, loadCustomerData, profile.email, showToast]

  );



  const toggleAmbassadorStatus = useCallback(

    (ambassadorId: string): { ok: boolean; error?: string } => {

      if (!isManufacturerLoggedIn) {

        const err = "Manufacturer Team authorization required to change ambassador status.";

        showToast(err, "error");

        return { ok: false, error: err };

      }

      const found = ambassadors.find((a) => a.id === ambassadorId);

      if (!found) {

        return { ok: false, error: "Ambassador not found." };

      }

      const nextStatus: "Active" | "Inactive" =

        found.status === "Active" ? "Inactive" : "Active";

      const targetEmail = found.email;

      setAmbassadors((prev) => {

        const next = prev.map((a) =>

          a.id === ambassadorId ? { ...a, status: nextStatus } : a

        );

        writeLS(STORAGE_KEYS.AMBASSADORS, next);

        return next;

      });

      const approvedAccounts = readApprovedAmbassadors().map((account) =>

        account.id === ambassadorId ? { ...account, active: nextStatus === "Active" } : account

      );

      window.localStorage.setItem(APPROVED_AMBASSADORS_KEY, JSON.stringify(approvedAccounts));

      if (

        targetEmail &&

        ambassadorProfile.email.toLowerCase() === targetEmail.toLowerCase()

      ) {

        setAmbassadorProfile((prev) => {

          const updated = { ...prev, status: nextStatus };

          writeLS(STORAGE_KEYS.AMB_PROFILE, updated);

          return updated;

        });

        if (nextStatus === "Inactive") {

          setIsAmbassadorLoggedIn(false);

          writeLS(STORAGE_KEYS.AMB_SESSION, false);

        }

      }

      recordPortalActivity({ actor: "Manufacturer", portal: "Manufacturer", action: nextStatus === "Active" ? "Ambassador reactivated" : "Ambassador deactivated", recordId: ambassadorId, details: `Ambassador account marked ${nextStatus}.` });

      window.dispatchEvent(new Event("mp-portal-data-updated"));

      showToast(`Ambassador account marked ${nextStatus}.`);

      return { ok: true };

    },

    [ambassadorProfile.email, ambassadors, isManufacturerLoggedIn, showToast]

  );



  const submitAmbassadorApplication = useCallback(

    (data: {

      fullName: string;

      email: string;

      phone: string;

      college?: string;

      pincode?: string;

      isCustomCollege?: boolean;

      avatarUrl?: string;

      socialLinks: string;

      reason: string;

      experience?: string;

    }): {

      ok: boolean;

      error?: string;

      application?: AmbassadorApplication;

    } => {

      const email = data.email.trim().toLowerCase();

      const collegeName = (data.college || "").trim();

      const pincode = (data.pincode || "").trim();

      if (data.fullName.trim().length < 2) {

        return { ok: false, error: "Please enter your full name." };

      }

      if (!email.includes("@")) {

        return { ok: false, error: "Please enter a valid email address." };

      }

      if (data.phone.trim().length < 7) {

        return { ok: false, error: "Please enter a valid phone number." };

      }

      if (!collegeName || collegeName.toLowerCase() === "other") {

        return { ok: false, error: "Please select or enter your college name." };

      }

      if (!/^\d{6}$/.test(pincode)) {

        return { ok: false, error: "Please enter a valid 6-digit numeric pincode." };

      }

      if (!data.socialLinks.trim()) {

        return { ok: false, error: "Please include your social media link(s)." };

      }

      if (data.reason.trim().length < 10) {

        return {

          ok: false,

          error: "Please share your reason for becoming an Ambassador.",

        };

      }



      const hasPending = ambassadorApplications.some(

        (a) => a.email.toLowerCase() === email && a.status === "Pending"

      );

      if (hasPending) {

        return {

          ok: false,

          error:

            "You already have a Pending Ambassador application under review.",

        };

      }



      const alreadyApproved = ambassadors.some(

        (a) => a.email.toLowerCase() === email && a.status === "Active"

      );

      if (alreadyApproved) {

        return {

          ok: false,

          error: "Your account is already an approved Mindful Photography Ambassador.",

        };

      }



      const today = new Date().toLocaleDateString("en-GB", {

        day: "2-digit",

        month: "short",

        year: "numeric",

      });



      const app: AmbassadorApplication = {

        id: "app-" + Date.now(),

        customerId: profile.id,

        fullName: data.fullName.trim(),

        email,

        phone: data.phone.trim(),

        college: collegeName,

        pincode,

        isCustomCollege: Boolean(data.isCustomCollege),

        avatarUrl: data.avatarUrl || profile.avatarUrl,

        socialLinks: data.socialLinks.trim(),

        reason: data.reason.trim(),

        experience: data.experience?.trim() || undefined,

        status: "Pending",

        submittedAt: today,

      };



      setAmbassadorApplications((prev) => {

        const next = [app, ...prev];

        writeLS(STORAGE_KEYS.AMB_APPLICATIONS, next);

        return next;

      });



      recordPortalActivity({

        actor: "Customer",

        portal: "Customer",

        action: "Ambassador application submitted",

        recordId: app.id,

        details: `${app.fullName} submitted an application (${collegeName}${app.isCustomCollege ? " - Custom college" : ""}, Pincode: ${pincode}).`,

      });

      window.dispatchEvent(new Event("mp-portal-data-updated"));

      showToast(

        "Ambassador application submitted to the Admin Team for review."

      );

      return { ok: true, application: app };

    },

    [ambassadorApplications, ambassadors, profile.avatarUrl, profile.id, showToast]

  );



  const reviewAmbassadorApplication = useCallback(

    (

      applicationId: string,

      decision: "Approved" | "Rejected",

      reviewNotes?: string

    ): { ok: boolean; error?: string } => {

      if (!isManufacturerLoggedIn) {

        const err =

          "Manufacturer Team authorization required to review applications.";

        showToast(err, "error");

        return { ok: false, error: err };

      }



      const target = ambassadorApplications.find((a) => a.id === applicationId);

      if (!target) {

        return { ok: false, error: "Application not found." };

      }



      const today = new Date().toLocaleDateString("en-GB", {

        day: "2-digit",

        month: "short",

        year: "numeric",

      });

      const notes = reviewNotes?.trim() || undefined;



      setAmbassadorApplications((prev) => {

        const next = prev.map((a) =>

          a.id === applicationId

            ? { ...a, status: decision, reviewedAt: today, reviewNotes: notes }

            : a

        );

        writeLS(STORAGE_KEYS.AMB_APPLICATIONS, next);

        return next;

      });



      if (decision === "Approved") {

        const firstToken =

          target.fullName

            .split(/\s+/)[0]

            .replace(/[^A-Za-z0-9]/g, "")

            .toUpperCase() || "PARTNER";

        const newAmb: AmbassadorProfile = {

          id: "amb-" + Date.now(),

          name: target.fullName,

          email: target.email.toLowerCase(),

          phone: target.phone,

          city: "Bengaluru, Karnataka",

          college: target.college,

          pincode: target.pincode,

          social: target.socialLinks,

          bio: target.reason,

          referralCode: `${firstToken}-MP10`,

          tier: "Commission rate not configured",

          avatarUrl: target.avatarUrl,

          status: "Active",

          registeredAt: today,

          referredCustomersCount: 0,

          referredOrdersCount: 0,

          totalCommissionEarned: 0,

        };



        setAmbassadors((prev) => {

          const existsIdx = prev.findIndex(

            (a) => a.email.toLowerCase() === target.email.toLowerCase()

          );

          const next =

            existsIdx > -1

              ? prev.map((a, i) =>

                  i === existsIdx ? { ...a, ...newAmb, id: a.id, status: "Active" as const } : a

                )

              : [newAmb, ...prev];

          writeLS(STORAGE_KEYS.AMBASSADORS, next);

          return next;

        });



        const existingPortalAmbs = readApprovedAmbassadors();

        const emailLower = target.email.toLowerCase();

        if (!existingPortalAmbs.some((a) => a.email.toLowerCase() === emailLower)) {

          writeLS(APPROVED_AMBASSADORS_KEY, [

            ...existingPortalAmbs,

            {

              id: newAmb.id,

              name: newAmb.name,

              email: emailLower,

              password: `MP-${firstToken}-2026`,

              referralCode: newAmb.referralCode,

              college: target.college,

              pincode: target.pincode,

              approvedAt: new Date().toISOString(),

              applicationId: target.id,

              active: true,

            },

          ]);

        }



        const notif: CustomerNotification = {

          id: "notif-" + Date.now(),

          recipientEmail: target.email.toLowerCase(),

          title: "Ambassador Application Approved",

          message: `Congratulations ${target.fullName}! The Manufacturer Team approved your Ambassador application. Your referral code is ${newAmb.referralCode}, and your Customer account & orders remain intact.`,

          type: "approved",

          createdAt: today,

          read: false,

        };

        setCustomerNotifications((prev) => {

          const next = [notif, ...prev];

          writeLS(STORAGE_KEYS.NOTIFICATIONS, next);

          return next;

        });



        showToast(`Approved ${target.fullName} as a Mindful Photography Ambassador.`);

      } else {

        const notif: CustomerNotification = {

          id: "notif-" + Date.now(),

          recipientEmail: target.email.toLowerCase(),

          title: "Ambassador Application Update",

          message: notes

            ? `Your Ambassador application was not approved at this time. Studio note: ${notes}`

            : "Your Ambassador application was not approved at this time. Your Customer account remains active.",

          type: "rejected",

          createdAt: today,

          read: false,

        };

        setCustomerNotifications((prev) => {

          const next = [notif, ...prev];

          writeLS(STORAGE_KEYS.NOTIFICATIONS, next);

          return next;

        });

        showToast(`Application for ${target.fullName} marked Rejected.`, "info");

      }



      recordPortalActivity({ actor: "Manufacturer", portal: "Manufacturer", action: decision === "Approved" ? "Ambassador application approved" : "Ambassador application rejected", recordId: applicationId, details: `${target.fullName} application ${decision.toLowerCase()}.${notes ? ` Review note: ${notes}` : ""}` });

      window.dispatchEvent(new Event("mp-portal-data-updated"));

      return { ok: true };

    },

    [ambassadorApplications, isManufacturerLoggedIn, showToast]

  );



  const getCustomerApplicationStatus = useCallback(

    (email: string) => {

      const normalized = email.trim().toLowerCase();

      const history = ambassadorApplications.filter(

        (a) => a.email.toLowerCase() === normalized

      );

      const isActiveAmb = ambassadors.some(

        (a) => a.email.toLowerCase() === normalized && a.status === "Active"

      );

      if (isActiveAmb) {

        const approvedLatest =

          history.find((h) => h.status === "Approved") ?? history[0];

        return {

          status: "Approved" as ApplicationStatus,

          latest: approvedLatest,

          history,

        };

      }

      if (history.length === 0) {

        return { status: "Not Applied" as ApplicationStatus, history: [] };

      }

      return {

        status: history[0].status as ApplicationStatus,

        latest: history[0],

        history,

      };

    },

    [ambassadorApplications, ambassadors]

  );



  const markNotificationsReadForEmail = useCallback((email: string) => {

    const normalized = email.trim().toLowerCase();

    setCustomerNotifications((prev) => {

      const next = prev.map((n) =>

        n.recipientEmail.toLowerCase() === normalized ? { ...n, read: true } : n

      );

      writeLS(STORAGE_KEYS.NOTIFICATIONS, next);

      return next;

    });

  }, []);



  const isWishlisted = useCallback(

    (productId: string) => wishlistIds.includes(productId),

    [wishlistIds]

  );



  const toggleWishlist = useCallback(

    (productId: string) => {

      const prod = getProductById(productId);

      setWishlistIds((prev) => {

        const exists = prev.includes(productId);

        const next = exists

          ? prev.filter((id) => id !== productId)

          : [productId, ...prev];

        writeLS(accountStorageKey(STORAGE_KEYS.WISHLIST, accountEmail), next);

        showToast(

          exists

            ? `Removed ${prod?.name ?? "item"} from Wishlist.`

            : `Saved ${prod?.name ?? "item"} to Wishlist.`,

          exists ? "info" : "success"

        );

        return next;

      });

    },

    [accountEmail, showToast]

  );



  const removeFromWishlist = useCallback(

    (productId: string) => {

      const prod = getProductById(productId);

      setWishlistIds((prev) => {

        const next = prev.filter((id) => id !== productId);

        writeLS(accountStorageKey(STORAGE_KEYS.WISHLIST, accountEmail), next);

        return next;

      });

      showToast(`Removed ${prod?.name ?? "item"} from Wishlist.`, "info");

    },

    [accountEmail, showToast]

  );



  const addToCart = useCallback(

    (

      product: Product,

      qty = 1,

      options?: Record<string, string>,

      monogram?: string,

      uploadedPhoto?: UploadedCustomerPhoto,

      googleDriveLink?: string,

      uploadedPhotos?: UploadedPhotoGroup[]

    ): { ok: boolean; error?: string } => {

      const resolvedOptions: Record<string, string> = options ? { ...options } : {};

      if (!options) {

        product.optionGroups.forEach((grp) => {

          resolvedOptions[grp.label] = grp.choices[0];

        });

      }

      const stockKey = productVariantStockKey(product.id, resolvedOptions);

      if (isProductPaused(product.id) || isProductPaused(stockKey)) {

        const error = "This product variant is temporarily unavailable. Please choose another option.";

        showToast(error, "error");

        return { ok: false, error };

      }



      // Inventory is tracked independently for each exact option combination.

      const availableStock = readProductStock()[stockKey] ?? 0;

      const alreadyInCart = cart

        .filter((item) =>

          !item.isCombo &&

          item.productId === product.id &&

          productVariantStockKey(item.productId, item.options ?? {}) === stockKey

        )

        .reduce((total, item) => total + item.qty, 0);

      if (availableStock <= 0) {

        const error = "This product variant is currently out of stock.";

        showToast(error, "error");

        return { ok: false, error };

      }

      if (!Number.isInteger(qty) || qty < 1 || alreadyInCart + qty > availableStock) {

        const remaining = Math.max(0, availableStock - alreadyInCart);

        const error = remaining > 0

          ? "Only " + remaining + " more unit(s) of this variant can be added to your cart."

          : "You already have the available stock quantity for this variant in your cart.";

        showToast(error, "error");

        return { ok: false, error };

      }



      const usesDriveLink = requiresGoogleDriveLink(product.category);

      const requiredPhotoCount = resolveProductRequiredPhotoCount(

        product,

        resolvedOptions

      );

      let validatedDriveLink: string | undefined;

      const providedGroupPhotos = uploadedPhotos?.[0]?.photos ?? [];

      const primaryPhoto = providedGroupPhotos[0] ?? uploadedPhoto;



      if (usesDriveLink) {

        const linkValidation = validateGoogleDriveLink(googleDriveLink || "");

        if (!linkValidation.ok) {

          showToast(linkValidation.error, "error");

          return { ok: false, error: linkValidation.error };

        }

        validatedDriveLink = linkValidation.url;

      } else if (requiredPhotoCount > 1) {

        if (providedGroupPhotos.length < requiredPhotoCount) {

          const error = `Please upload all ${requiredPhotoCount} required photos (${providedGroupPhotos.length}/${requiredPhotoCount} uploaded).`;

          showToast(error, "error");

          return { ok: false, error };

        }

      } else if (!primaryPhoto || !primaryPhoto.dataUrl) {

        const error =

          "Please upload your photo before adding this product to cart.";

        showToast(error, "error");

        return { ok: false, error };

      }



      const priceInfo = resolveProductPrice(

        product,

        resolvedOptions["Size"],

        resolvedOptions["Photo Capacity"]

      );

      if (priceInfo.priceOnRequest) {

        const error =

          "This keepsake is priced on request. Please contact our studio for custom pricing.";

        showToast(error, "info");

        return { ok: false, error };

      }



      const cleanMonogram = monogram?.trim() || "";

      const metaParts = Object.values(resolvedOptions);

      if (cleanMonogram) {

        metaParts.push(`Monogram ("${cleanMonogram}")`);

      }

      const meta = metaParts.join(" · ");



      setCart((prev) => {

        const existingIndex = prev.findIndex((item) => {

          if (item.productId !== product.id || item.meta !== meta) return false;

          if (usesDriveLink) {

            return item.googleDriveLink === validatedDriveLink;

          }

          if (requiredPhotoCount > 1) {

            return (

              (item.uploadedPhotos?.[0]?.photos.length ?? 0) ===

                providedGroupPhotos.length &&

              item.uploadedPhoto?.dataUrl === primaryPhoto?.dataUrl

            );

          }

          return item.uploadedPhoto?.dataUrl === primaryPhoto?.dataUrl;

        });

        let next: CartItem[];

        if (existingIndex > -1) {

          next = prev.map((item, idx) =>

            idx === existingIndex ? { ...item, qty: item.qty + qty } : item

          );

        } else {

          const newItem: CartItem = {

            cartItemId: `${product.id}-${Date.now()}-${Math.random()

              .toString(36)

              .slice(2, 6)}`,

            productId: product.id,

            name: product.name,

            category: product.category,

            price: priceInfo.price,

            qty,

            img: product.img,

            meta,

            options: resolvedOptions,

            monogram: cleanMonogram || undefined,

            uploadedPhoto: usesDriveLink ? undefined : primaryPhoto,

            uploadedPhotos: usesDriveLink ? undefined : uploadedPhotos,

            googleDriveLink: validatedDriveLink,

          };

          next = [newItem, ...prev];

        }

        writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), next);

        return next;

      });



      showToast(

        usesDriveLink

          ? `Added ${product.name} with your Google Drive link to Shopping Cart.`

          : `Added ${product.name} with your photo${requiredPhotoCount > 1 ? "s" : ""} to Shopping Cart.`

      );

      return { ok: true };

    },

    [accountEmail, cart, showToast]

  );



  const addComboToCart = useCallback(

    ({

      combo,

      option,

      upgradeSelected = false,

      uploadedPhotos,

      qty = 1,

    }: {

      combo: ComboCollection;

      option: ComboOption;

      upgradeSelected?: boolean;

      uploadedPhotos: UploadedPhotoGroup[];

      qty?: number;

    }): { ok: boolean; error?: string } => {

      const comboStockKey = comboOptionStockKey(combo.slug, option.id);

      if (isProductPaused(comboStockKey)) {

        const error = "This combo variant is temporarily unavailable. Please choose another option.";

        showToast(error, "error");

        return { ok: false, error };

      }

      const availableStock = readProductStock()[comboStockKey] ?? 0;

      const alreadyInCart = cart.filter((item) => item.isCombo && item.comboSlug === combo.slug && item.comboOptionId === option.id).reduce((sum, item) => sum + item.qty, 0);

      if (availableStock <= 0 || alreadyInCart + qty > availableStock) {

        const error = availableStock <= 0

          ? "This combo variant is currently out of stock."

          : `Only ${Math.max(0, availableStock - alreadyInCart)} bundle(s) remain available for this variant.`;

        showToast(error, "error");

        return { ok: false, error };

      }

      if (option.priceOnRequest) {

        const error =

          "This combo is priced on request. Please contact our studio for custom pricing.";

        showToast(error, "info");

        return { ok: false, error };

      }



      for (const req of option.photoRequirements) {

        const group = uploadedPhotos.find((g) => g.groupId === req.id);

        if (comboRequirementUsesDriveLink(req)) {

          const validation = validateGoogleDriveLink(group?.googleDriveLink || "");

          if (!validation.ok) {

            const error = `${req.label}: ${validation.error}`;

            showToast(error, "error");

            return { ok: false, error };

          }

        } else {

          const count = group?.photos.length ?? 0;

          const minReq = req.minRequiredCount ?? req.requiredCount;

          if (count < minReq || count > req.requiredCount) {

            const error = `Please upload at least ${minReq} photo${

              minReq > 1 ? "s" : ""

            } for ${req.label} (${count}/${minReq} uploaded).`;

            showToast(error, "error");

            return { ok: false, error };

          }

        }

      }



      const extra =

        upgradeSelected && option.upgradeOption ? option.upgradeOption.extraPrice : 0;

      const unitPrice = option.price + extra;

      const includedSummary = option.includedItems

        .map((item) => `${item.qty} ${item.name}`.trim())

        .join(" + ");

      const meta =

        upgradeSelected && option.upgradeOption

          ? `${includedSummary} · ${option.upgradeOption.label}`

          : includedSummary;



      const displayTitle =

        option.comboTitle && option.comboTitle !== option.tierLabel

          ? `${combo.name} — ${option.tierLabel} (${option.comboTitle})`

          : `${combo.name} — ${option.tierLabel}`;



      const firstPhoto = uploadedPhotos.find((g) => g.photos.length > 0)?.photos[0];



      setCart((prev) => {

        const newItem: CartItem = {

          cartItemId: `combo-${option.id}-${Date.now()}-${Math.random()

            .toString(36)

            .slice(2, 6)}`,

          productId: option.id,

          name: displayTitle,

          category: "Combo Collection",

          price: unitPrice,

          qty,

          img: option.img,

          meta,

          options: {

            Combo: option.tierLabel,

            Edition: option.comboTitle,

            ...(upgradeSelected && option.upgradeOption

              ? { Upgrade: option.upgradeOption.label }

              : {}),

          },

          uploadedPhoto: firstPhoto,

          uploadedPhotos,

          isCombo: true,

          comboSlug: combo.slug,

          comboOptionId: option.id,

          priceNote: option.extraNote,

        };

        const next = [newItem, ...prev];

        writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), next);

        return next;

      });



      showToast(`Added ${displayTitle} with all required photos to Cart.`);

      return { ok: true };

    },

    [accountEmail, cart, showToast]

  );



  const moveWishlistToCart = useCallback(

    (

      productId: string,

      options?: Record<string, string>,

      monogram?: string,

      uploadedPhoto?: UploadedCustomerPhoto,

      googleDriveLink?: string,

      uploadedPhotos?: UploadedPhotoGroup[]

    ): { ok: boolean; error?: string } => {

      const product = getProductById(productId);

      if (!product) return { ok: false, error: "Product not found." };

      const res = addToCart(product, 1, options, monogram, uploadedPhoto, googleDriveLink, uploadedPhotos);

      if (!res.ok) return res;

      setWishlistIds((prev) => {

        const next = prev.filter((id) => id !== productId);

        writeLS(accountStorageKey(STORAGE_KEYS.WISHLIST, accountEmail), next);

        return next;

      });

      showToast(`Moved ${product.name} to your Shopping Cart.`);

      return { ok: true };

    },

    [accountEmail, addToCart, showToast]

  );



  const updateCartQty = useCallback((cartItemId: string, delta: number) => {

    setCart((prev) => {

      const next = prev.map((item) => {

        if (item.cartItemId !== cartItemId) return item;

        const nextQty = Math.max(1, item.qty + delta);

        return { ...item, qty: nextQty };

      });

      writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), next);

      return next;

    });

  }, [accountEmail]);



  const removeFromCart = useCallback(

    (cartItemId: string) => {

      setCart((prev) => {

        const target = prev.find((i) => i.cartItemId === cartItemId);

        const next = prev.filter((i) => i.cartItemId !== cartItemId);

        writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), next);

        if (target) {

          showToast(`Removed ${target.name} from cart.`, "info");

        }

        return next;

      });

    },

    [accountEmail, showToast]

  );



  const clearCart = useCallback(() => {

    setCart([]);

    writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), []);

  }, [accountEmail]);



  const addAddress = useCallback(

    (addr: Omit<SavedAddress, "id">) => {

      setAddresses((prev) => {

        const base = addr.isDefault

          ? prev.map((a) => ({ ...a, isDefault: false }))

          : prev;

        const next: SavedAddress[] = [

          ...base,

          { ...addr, id: "addr-" + Date.now() },

        ];

        writeLS(accountStorageKey(STORAGE_KEYS.ADDRESSES, accountEmail), next);

        return next;

      });

      showToast("Delivery address added.");

    },

    [accountEmail, showToast]

  );



  const updateAddress = useCallback(

    (id: string, addr: Partial<SavedAddress>) => {

      setAddresses((prev) => {

        const next = prev.map((a) => {

          if (addr.isDefault) {

            return a.id === id ? { ...a, ...addr, isDefault: true } : { ...a, isDefault: false };

          }

          return a.id === id ? { ...a, ...addr } : a;

        });

        writeLS(accountStorageKey(STORAGE_KEYS.ADDRESSES, accountEmail), next);

        return next;

      });

      showToast("Address updated.");

    },

    [accountEmail, showToast]

  );



  const deleteAddress = useCallback(

    (id: string) => {

      setAddresses((prev) => {

        const filtered = prev.filter((a) => a.id !== id);

        if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {

          filtered[0] = { ...filtered[0], isDefault: true };

        }

        writeLS(accountStorageKey(STORAGE_KEYS.ADDRESSES, accountEmail), filtered);

        return filtered;

      });

      showToast("Address removed.", "info");

    },

    [accountEmail, showToast]

  );



  const setDefaultAddress = useCallback(

    (id: string) => {

      setAddresses((prev) => {

        const next = prev.map((a) => ({ ...a, isDefault: a.id === id }));

        writeLS(accountStorageKey(STORAGE_KEYS.ADDRESSES, accountEmail), next);

        return next;

      });

      showToast("Default delivery address updated.");

    },

    [accountEmail, showToast]

  );



  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);

  const wishlistCount = wishlistIds.length;

  const cartSubtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  const cartGst = Math.round(cartSubtotal * 0.12);

  const cartTotal = cartSubtotal + cartGst;



  const placeOrder = useCallback(async(params:{customerName:string;customerEmail:string;customerPhone:string;deliveryAddress:string;deliveryNotes?:string;paymentMethod:string}):Promise<CustomerOrder|null>=>{

    try{

      if(currentBackendRole()!=="customer")throw Error("Please sign in as a customer.");

      if(!cart.length)throw Error("Your cart is empty.");

      const lines=await Promise.all(cart.map(async item=>{

        const photos=[...(item.uploadedPhoto?[item.uploadedPhoto]:[]),...(item.uploadedPhotos||[]).flatMap(group=>group.photos)];

        const links=[item.googleDriveLink,...(item.uploadedPhotos||[]).map(g=>g.googleDriveLink)].filter(Boolean);

        if(links.length>1)throw Error("Multiple Drive links require a separately verified checkout.");

        return {sku:item.isCombo&&item.comboSlug&&item.comboOptionId?comboOptionStockKey(item.comboSlug,item.comboOptionId)+(item.options.Upgrade?"-upgrade":""):productVariantStockKey(item.productId,item.options),qty:item.qty,photos:await Promise.all(photos.map(photo=>photo.backendPath?Promise.resolve(photo.backendPath):uploadBackendPhoto(photo.dataUrl))),googleDriveLink:links[0],monogram:item.monogram};

      }));

      const pendingKey="mp_pending_checkout_"+profile.id+"_"+cart.map(c=>c.cartItemId+":"+c.qty).join("|");

      const requestId=sessionStorage.getItem(pendingKey)||crypto.randomUUID(); sessionStorage.setItem(pendingKey,requestId);

      const order=await backendCheckout(requestId,params,lines);sessionStorage.removeItem(pendingKey);

      setOrders(backendOrders());setCart([]);await backendSaveCart([]);showToast("Order confirmed!");return order;

    }catch(e){showToast((e as Error).message,"error");return null;}

  },[cart,accountEmail,showToast,profile.id]);

  useEffect(()=>{void refreshBackendInventory().catch(()=>{});const id=window.setInterval(()=>{if(currentBackendRole()){void refreshBackendOrders().catch(()=>{});void refreshBackendTickets().catch(()=>{});}void refreshBackendInventory().catch(()=>{});},5000);return()=>window.clearInterval(id);},[]);

  const advanceOrderStage=useCallback((_orderId:string)=>showToast("Only authorized staff may advance orders.","info"),[showToast]);



  const addReview = useCallback(

    (review: {

      productId: string;

      productName: string;

      author: string;

      city?: string;

      rating: number;

      comment: string;

    }) => {

      const today = new Date().toLocaleDateString("en-GB", {

        day: "2-digit",

        month: "short",

        year: "numeric",

      });

      const newRev: ProductReview = {

        id: "rev-" + Date.now(),

        productId: review.productId,

        productName: review.productName,

        author: review.author.trim() || profile.name,

        city: review.city || "Bengaluru",

        rating: review.rating,

        comment: review.comment.trim(),

        date: today,

        verified: orders.some((order) => order.items.some((item) => item.productId === review.productId)),

      };

      setReviews((prev) => {

        const next = [newRev, ...prev];

        writeLS(STORAGE_KEYS.REVIEWS, next);

        return next;

      });

      recordPortalActivity({ actor: "Customer", portal: "Customer", action: "Product review submitted", recordId: newRev.id, details: `Review submitted for ${newRev.productName}.` });

      window.dispatchEvent(new Event("mp-portal-data-updated"));

      showToast(newRev.verified ? "Thank you! Your verified-order review has been published." : "Review submitted. It is not marked as a verified order yet.", newRev.verified ? "success" : "info");

    },

    [orders, profile.name, showToast]

  );



  const addSupportTicket=useCallback(async(ticket:{name:string;email:string;subject:string;orderId?:string;message:string}):Promise<SupportTicket>=>{
    if(currentBackendRole()!=="customer")throw Error("Sign in as a customer to submit a support request.");
    const saved=await backendCreateSupport(ticket);setTickets(backendTickets());showToast("Support request submitted.");return saved;
  },[showToast]);



  return (

    <StoreContext.Provider

      value={{

        hydrated,

        isLoggedIn,

        profile,

        customers,

        isAmbassadorLoggedIn,

        ambassadorProfile,

        ambassadors,

        ambassadorApplications,

        customerNotifications,

        isManufacturerLoggedIn,

        manufacturerEmail,

        wishlistIds,

        cart,

        addresses,

        orders,

        reviews,

        tickets,

        toast,

        cartCount,

        wishlistCount,

        cartSubtotal,

        cartGst,

        cartTotal,

        showToast,

        dismissToast,

        login,

        loginDemo,

        registerCustomer,

        logout,

        updateProfile,

        loginAmbassador,

        loginAmbassadorDemo,

        logoutAmbassador,

        updateAmbassadorProfile,

        loginManufacturer,

        loginManufacturerDemo,

        logoutManufacturer,

        resetManufacturerPassword,

        toggleCustomerStatus,

        toggleAmbassadorStatus,

        submitAmbassadorApplication,

        reviewAmbassadorApplication,

        getCustomerApplicationStatus,

        markNotificationsReadForEmail,

        isWishlisted,

        toggleWishlist,

        removeFromWishlist,

        moveWishlistToCart,

        addToCart,

        addComboToCart,

        updateCartQty,

        removeFromCart,

        clearCart,

        addAddress,

        updateAddress,

        deleteAddress,

        setDefaultAddress,

        placeOrder,

        advanceOrderStage,

        addReview,

        addSupportTicket,

      }}

    >

      {children}

    </StoreContext.Provider>

  );

}



export function useStore() {

  const ctx = useContext(StoreContext);

  if (!ctx) {

    throw new Error("useStore must be used inside a StoreProvider");

  }

  return ctx;

}
