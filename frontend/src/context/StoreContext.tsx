"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  DEFAULT_AMBASSADORS,
  DEFAULT_AMBASSADOR_APPLICATIONS,
  DEFAULT_AMBASSADOR_PROFILE,
  DEFAULT_CUSTOMERS,
  DEFAULT_REVIEWS,
  DEMO_CUSTOMER_PROFILE,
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
  readProductStock,
  comboOptionStockKey,
  productVariantStockKey,
  recordPortalActivity,
} from "@/lib/portal-data";
import { seedDemoDataset } from "@/lib/demo-seed";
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
import {
  DEFAULT_MFG_AUTH_DIGEST,
  DEFAULT_MFG_STUDIO_EMAIL,
  hashManufacturerSecret,
} from "@/lib/cryptoAuth";
import { setApiAccessTokenProvider } from "@/lib/apiClient";
import {
  clearStoredCustomerAuthSession,
  formatAuthApiError,
  hasRawStoredCustomerAuthSession,
  isAuthSessionExpired,
  loginCustomerAccount,
  readStoredCustomerAuthSession,
  registerCustomerAccount,
  type StoredCustomerAuthSession,
  writeStoredCustomerAuthSession,
} from "@/lib/customerAuth";
import {
  fetchCustomerProfileFromApi,
  formatProfileLoadError,
  isUnauthorizedProfileError,
  mapServerCustomerProfile,
} from "@/lib/customerProfile";
import {
  fetchSavedCartFromApi,
  formatCartApiError,
  isUnauthorizedCartError,
  MAX_SERVER_CART_ITEMS,
  MAX_SERVER_ITEM_QUANTITY,
  MAX_SERVER_TOTAL_CART_QUANTITY,
  saveCartToApi,
  serializeCartItemsForServer,
} from "@/lib/customerCart";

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
  profileLoading: boolean;
  profileError: string | null;
  profileRevision: number;
  refreshCustomerProfile: () => Promise<void>;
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
  cartLoading: boolean;
  cartSyncing: boolean;
  cartError: string | null;
  refreshCustomerCart: () => Promise<void>;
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
  login: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginDemo: () => void;
  registerCustomer: (data: {
    name: string;
    email: string;
    phone: string;
    password: string;
    referralCode?: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    requiresEmailConfirmation?: boolean;
    message?: string;
  }>;
  logout: () => void;
  updateProfile: (updated: Partial<CustomerProfile>) => void;
  loginAmbassador: (
    email: string,
    password: string
  ) => { ok: boolean; error?: string };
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
  }) => CustomerOrder | null;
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
  }) => SupportTicket;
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
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileRevision, setProfileRevision] = useState(0);
  const [customers, setCustomers] = useState<CustomerProfile[]>(DEFAULT_CUSTOMERS);
  const [isAmbassadorLoggedIn, setIsAmbassadorLoggedIn] = useState(false);
  const [ambassadorProfile, setAmbassadorProfile] = useState<AmbassadorProfile>(
    DEFAULT_AMBASSADOR_PROFILE
  );
  const [ambassadors, setAmbassadors] = useState<AmbassadorProfile[]>(
    DEFAULT_AMBASSADORS
  );
  const [ambassadorApplications, setAmbassadorApplications] = useState<
    AmbassadorApplication[]
  >(DEFAULT_AMBASSADOR_APPLICATIONS);
  const [customerNotifications, setCustomerNotifications] = useState<
    CustomerNotification[]
  >([]);
  const [isManufacturerLoggedIn, setIsManufacturerLoggedIn] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartSyncing, setCartSyncing] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>(DEFAULT_REVIEWS);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const authSessionRef = useRef<StoredCustomerAuthSession | null>(null);
  const profileRef = useRef<CustomerProfile>(EMPTY_CUSTOMER_PROFILE);
  const accountEmailRef = useRef<string | null>(accountEmail);
  const cartRef = useRef<CartItem[]>(cart);
  const cartMutationVersionRef = useRef(0);
  const inFlightCartSyncRef = useRef(false);
  const pendingCartSyncRef = useRef<{
    items: CartItem[];
    version: number;
    userId: string;
    email: string | null;
  } | null>(null);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    accountEmailRef.current = accountEmail;
  }, [accountEmail]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    setApiAccessTokenProvider(() => {
      const active = authSessionRef.current;
      if (!active?.session?.accessToken) {
        return null;
      }
      if (isAuthSessionExpired(active.session)) {
        return null;
      }
      return active.session.accessToken;
    });

    return () => {
      setApiAccessTokenProvider(null);
    };
  }, []);

  const loadCustomerData = useCallback((email: string | null) => {
    const normalizedEmail = email?.trim().toLowerCase() || null;
    const loadedProfile = normalizedEmail
      ? readLS<CustomerProfile>(
          accountStorageKey(STORAGE_KEYS.PROFILE, normalizedEmail),
          normalizedEmail === DEMO_CUSTOMER_PROFILE.email.toLowerCase()
            ? DEMO_CUSTOMER_PROFILE
            : createProfileForEmail(normalizedEmail)
        )
      : EMPTY_CUSTOMER_PROFILE;
    profileRef.current = loadedProfile;
    setProfile(loadedProfile);
    setWishlistIds(
      readLS<string[]>(accountStorageKey(STORAGE_KEYS.WISHLIST, normalizedEmail), [])
    );
    const loadedCart = readLS<CartItem[]>(
      accountStorageKey(STORAGE_KEYS.CART, normalizedEmail),
      []
    );
    cartRef.current = loadedCart;
    setCart(loadedCart);
    setAddresses(
      readLS<SavedAddress[]>(accountStorageKey(STORAGE_KEYS.ADDRESSES, normalizedEmail), [])
    );
    setOrders(
      readLS<CustomerOrder[]>(accountStorageKey(STORAGE_KEYS.ORDERS, normalizedEmail), [])
    );
    setTickets(
      readLS<SupportTicket[]>(accountStorageKey(STORAGE_KEYS.TICKETS, normalizedEmail), [])
    );
  }, []);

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

  const refreshCustomerProfile = useCallback(async () => {
    const activeAuth = authSessionRef.current;
    if (
      !activeAuth ||
      !activeAuth.session?.accessToken ||
      isAuthSessionExpired(activeAuth.session)
    ) {
      return;
    }

    setProfileLoading(true);
    setProfileError(null);
    try {
      const serverRecord = await fetchCustomerProfileFromApi();
      if (authSessionRef.current?.user.id !== activeAuth.user.id) {
        return;
      }

      const merged = mapServerCustomerProfile(serverRecord, profileRef.current);
      profileRef.current = merged;
      setProfile(merged);

      const targetEmail = merged.email || activeAuth.user.email || null;
      if (targetEmail) {
        writeLS(accountStorageKey(STORAGE_KEYS.PROFILE, targetEmail), merged);
        if (
          merged.email &&
          merged.email !== activeAuth.user.email?.trim().toLowerCase()
        ) {
          writeLS(STORAGE_KEYS.SESSION, merged.email);
          setAccountEmail(merged.email);
        }
      }
      upsertCustomerRecord(merged);
      setProfileRevision((prev) => prev + 1);
    } catch (err) {
      if (authSessionRef.current?.user.id !== activeAuth.user.id) {
        return;
      }
      if (isUnauthorizedProfileError(err)) {
        authSessionRef.current = null;
        clearStoredCustomerAuthSession();
        window.localStorage.removeItem(STORAGE_KEYS.SESSION);
        setIsLoggedIn(false);
        setAccountEmail(null);
        loadCustomerData(null);
        setProfileRevision((prev) => prev + 1);
      }
      setProfileError(formatProfileLoadError(err));
    } finally {
      setProfileLoading(false);
    }
  }, [loadCustomerData, upsertCustomerRecord]);

  const flushCartSyncQueue = useCallback(async () => {
    if (inFlightCartSyncRef.current) {
      return;
    }

    inFlightCartSyncRef.current = true;
    setCartSyncing(true);
    try {
      while (pendingCartSyncRef.current) {
        const task = pendingCartSyncRef.current;
        pendingCartSyncRef.current = null;

        const activeAuth = authSessionRef.current;
        if (
          !activeAuth ||
          activeAuth.user.id !== task.userId ||
          !activeAuth.session?.accessToken ||
          isAuthSessionExpired(activeAuth.session)
        ) {
          continue;
        }

        const serialized = serializeCartItemsForServer(task.items);
        if (!serialized.ok) {
          setCartError(serialized.error);
          continue;
        }

        try {
          const serverItems = await saveCartToApi(serialized.items);
          if (
            authSessionRef.current?.user.id === task.userId &&
            cartMutationVersionRef.current === task.version
          ) {
            cartRef.current = serverItems;
            setCart(serverItems);
            writeLS(
              accountStorageKey(STORAGE_KEYS.CART, task.email),
              serverItems
            );
            setCartError(null);
          }
        } catch (err) {
          if (authSessionRef.current?.user.id !== task.userId) {
            continue;
          }
          if (isUnauthorizedCartError(err)) {
            authSessionRef.current = null;
            pendingCartSyncRef.current = null;
            clearStoredCustomerAuthSession();
            window.localStorage.removeItem(STORAGE_KEYS.SESSION);
            accountEmailRef.current = null;
            setIsLoggedIn(false);
            setAccountEmail(null);
            loadCustomerData(null);
            setCartError(formatCartApiError(err, "save"));
            break;
          }
          setCartError(formatCartApiError(err, "save"));
        }
      }
    } finally {
      inFlightCartSyncRef.current = false;
      setCartSyncing(false);
    }
  }, [loadCustomerData]);

  const commitCartUpdate = useCallback(
    (nextItems: CartItem[], emailOverride?: string | null) => {
      const targetEmail =
        emailOverride !== undefined ? emailOverride : accountEmailRef.current;
      cartRef.current = nextItems;
      const version = (cartMutationVersionRef.current += 1);
      setCart(nextItems);
      writeLS(accountStorageKey(STORAGE_KEYS.CART, targetEmail), nextItems);
      setCartError(null);

      const activeAuth = authSessionRef.current;
      if (
        activeAuth &&
        activeAuth.session?.accessToken &&
        !isAuthSessionExpired(activeAuth.session)
      ) {
        pendingCartSyncRef.current = {
          items: nextItems,
          version,
          userId: activeAuth.user.id,
          email: targetEmail,
        };
        void flushCartSyncQueue();
      }
    },
    [flushCartSyncQueue]
  );

  const refreshCustomerCart = useCallback(async () => {
    const activeAuth = authSessionRef.current;
    if (
      !activeAuth ||
      !activeAuth.session?.accessToken ||
      isAuthSessionExpired(activeAuth.session)
    ) {
      return;
    }
    if (inFlightCartSyncRef.current || pendingCartSyncRef.current) {
      return;
    }

    const startVersion = cartMutationVersionRef.current;
    setCartLoading(true);
    setCartError(null);
    try {
      const serverItems = await fetchSavedCartFromApi();
      if (
        authSessionRef.current?.user.id !== activeAuth.user.id ||
        cartMutationVersionRef.current !== startVersion
      ) {
        return;
      }

      cartRef.current = serverItems;
      setCart(serverItems);
      writeLS(
        accountStorageKey(
          STORAGE_KEYS.CART,
          accountEmailRef.current ?? activeAuth.user.email ?? null
        ),
        serverItems
      );
    } catch (err) {
      if (
        authSessionRef.current?.user.id !== activeAuth.user.id ||
        cartMutationVersionRef.current !== startVersion
      ) {
        return;
      }
      if (isUnauthorizedCartError(err)) {
        authSessionRef.current = null;
        pendingCartSyncRef.current = null;
        clearStoredCustomerAuthSession();
        window.localStorage.removeItem(STORAGE_KEYS.SESSION);
        accountEmailRef.current = null;
        setIsLoggedIn(false);
        setAccountEmail(null);
        loadCustomerData(null);
      }
      setCartError(formatCartApiError(err, "load"));
    } finally {
      setCartLoading(false);
    }
  }, [loadCustomerData]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      seedDemoDataset();
      const referralFromUrl = new URLSearchParams(window.location.search).get("ref");
      if (referralFromUrl) window.localStorage.setItem("mp_pending_referral_v1", referralFromUrl.trim());
      const hadStoredAuthRecord = hasRawStoredCustomerAuthSession();
      const storedAuth = readStoredCustomerAuthSession();
      if (storedAuth) {
        authSessionRef.current = storedAuth;
      } else if (hadStoredAuthRecord) {
        authSessionRef.current = null;
        window.localStorage.removeItem(STORAGE_KEYS.SESSION);
      }

      const savedEmail = readLS<string | null>(STORAGE_KEYS.SESSION, null);
      const authEmail = storedAuth?.user.email?.trim().toLowerCase() ?? null;
      const sessionEmail =
        authEmail ??
        (typeof savedEmail === "string" && savedEmail.includes("@")
          ? savedEmail.trim().toLowerCase()
          : null);

      setAccountEmail(sessionEmail);
      setIsLoggedIn(Boolean(sessionEmail));
      loadCustomerData(sessionEmail);
      if (storedAuth && sessionEmail) {
        const nextInitialProfile: CustomerProfile = {
          ...profileRef.current,
          id: storedAuth.user.id,
          email: sessionEmail,
        };
        profileRef.current = nextInitialProfile;
        setProfile(nextInitialProfile);
      }

      const storedDirectory = readLS<CustomerProfile[]>(
        STORAGE_KEYS.CUSTOMERS,
        DEFAULT_CUSTOMERS
      );
      const perAccountProfiles = listManufacturerCustomers();
      const mergedCustomers = [...storedDirectory];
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

      setIsAmbassadorLoggedIn(readLS<boolean>(STORAGE_KEYS.AMB_SESSION, false));
      setAmbassadorProfile(
        readLS<AmbassadorProfile>(STORAGE_KEYS.AMB_PROFILE, DEFAULT_AMBASSADOR_PROFILE)
      );

      const storedAmbassadors = readLS<AmbassadorProfile[]>(
        STORAGE_KEYS.AMBASSADORS,
        DEFAULT_AMBASSADORS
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
        DEFAULT_AMBASSADOR_APPLICATIONS
      );
      setAmbassadorApplications(
        Array.isArray(rawApps)
          ? rawApps.map(normalizeApplicationRecord)
          : DEFAULT_AMBASSADOR_APPLICATIONS
      );
      setCustomerNotifications(
        readLS<CustomerNotification[]>(STORAGE_KEYS.NOTIFICATIONS, [])
      );
      setIsManufacturerLoggedIn(readLS<boolean>(STORAGE_KEYS.MFG_SESSION, false));
      setReviews(readLS<ProductReview[]>(STORAGE_KEYS.REVIEWS, DEFAULT_REVIEWS));
      setHydrated(true);
      if (storedAuth) {
        void refreshCustomerProfile();
        void refreshCustomerCart();
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadCustomerData, refreshCustomerCart, refreshCustomerProfile]);

  useEffect(() => {
    const refreshCustomerData = () => {
      if (accountEmail) {
        const storedProfile = readLS<CustomerProfile>(
          accountStorageKey(STORAGE_KEYS.PROFILE, accountEmail),
          EMPTY_CUSTOMER_PROFILE
        );
        if (storedProfile.status === "Inactive") {
          setIsLoggedIn(false);
          setAccountEmail(null);
          window.localStorage.removeItem(STORAGE_KEYS.SESSION);
          loadCustomerData(null);
          return;
        }
        setProfile(storedProfile);
        setOrders(readLS<CustomerOrder[]>(accountStorageKey(STORAGE_KEYS.ORDERS, accountEmail), []));
      }
      setTickets(readLS<SupportTicket[]>(accountStorageKey(STORAGE_KEYS.TICKETS, accountEmail), []));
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
        DEFAULT_AMBASSADOR_APPLICATIONS
      );
      setAmbassadorApplications(
        Array.isArray(rawApps) ? rawApps.map(normalizeApplicationRecord) : DEFAULT_AMBASSADOR_APPLICATIONS
      );
      setCustomerNotifications(
        readLS<CustomerNotification[]>(STORAGE_KEYS.NOTIFICATIONS, [])
      );

      const stored = readLS<AmbassadorProfile[]>(
        STORAGE_KEYS.AMBASSADORS,
        DEFAULT_AMBASSADORS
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

  const login = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        return { ok: false, error: "Please enter a valid email address." };
      }
      if (!password) {
        return {
          ok: false,
          error: "Password is required.",
        };
      }

      const existingDir = customers.find(
        (c) => c.email.toLowerCase() === trimmedEmail
      );
      if (existingDir && existingDir.status === "Inactive") {
        return {
          ok: false,
          error:
            "This customer account is currently inactive. Please contact Bengaluru Studio Support.",
        };
      }

      let authSession: StoredCustomerAuthSession;
      try {
        authSession = await loginCustomerAccount(trimmedEmail, password);
      } catch (err) {
        return {
          ok: false,
          error: formatAuthApiError(err, "Unable to sign in."),
        };
      }

      const resolvedEmail = (
        authSession.user.email ?? trimmedEmail
      )
        .trim()
        .toLowerCase();

      authSessionRef.current = authSession;
      writeStoredCustomerAuthSession(authSession);

      setAccountEmail(resolvedEmail);
      accountEmailRef.current = resolvedEmail;
      setIsLoggedIn(true);
      writeLS(STORAGE_KEYS.SESSION, resolvedEmail);
      loadCustomerData(resolvedEmail);
      pendingCartSyncRef.current = null;
      cartMutationVersionRef.current += 1;
      setCartError(null);
      setCartLoading(false);

      const fallbackProfile =
        existingDir ??
        (resolvedEmail === DEMO_CUSTOMER_PROFILE.email.toLowerCase()
          ? DEMO_CUSTOMER_PROFILE
          : createProfileForEmail(resolvedEmail));

      const accountProfile = readLS<CustomerProfile>(
        accountStorageKey(STORAGE_KEYS.PROFILE, resolvedEmail),
        fallbackProfile
      );
      const resolvedProfile: CustomerProfile = {
        ...accountProfile,
        id: authSession.user.id,
        email: resolvedEmail,
        status: existingDir?.status ?? accountProfile.status ?? "Active",
        registeredAt:
          accountProfile.registeredAt ??
          existingDir?.registeredAt ??
          authSession.user.createdAt ??
          new Date().toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
      };
      writeLS(
        accountStorageKey(STORAGE_KEYS.PROFILE, resolvedEmail),
        resolvedProfile
      );
      profileRef.current = resolvedProfile;
      setProfile(resolvedProfile);
      setProfileError(null);
      upsertCustomerRecord(resolvedProfile);
      void refreshCustomerProfile();
      void refreshCustomerCart();
      showToast(`Welcome back, ${resolvedProfile.name}!`);
      return { ok: true };
    },
    [customers, loadCustomerData, refreshCustomerCart, refreshCustomerProfile, showToast, upsertCustomerRecord]
  );

  const loginDemo = useCallback(() => {
    const email = DEMO_CUSTOMER_PROFILE.email.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      showToast(
        "Demo customer login is unavailable. Please sign in with a customer account.",
        "info"
      );
      return;
    }

    const existingDemo = customers.find(
      (c) => c.email.toLowerCase() === email
    );
    if (existingDemo && existingDemo.status === "Inactive") {
      showToast(
        "Demo customer account was deactivated by Manufacturer Team. Reactivate in Customer Management or sign in with another account.",
        "error"
      );
      return;
    }

    authSessionRef.current = null;
    pendingCartSyncRef.current = null;
    cartMutationVersionRef.current += 1;
    clearStoredCustomerAuthSession();
    setProfileError(null);
    setProfileLoading(false);
    setCartError(null);
    setCartLoading(false);
    setAccountEmail(email);
    accountEmailRef.current = email;
    setIsLoggedIn(true);
    writeLS(STORAGE_KEYS.SESSION, email);
    loadCustomerData(email);
    const demoProfile = readLS<CustomerProfile>(
      accountStorageKey(STORAGE_KEYS.PROFILE, email),
      existingDemo ?? DEMO_CUSTOMER_PROFILE
    );
    const resolvedDemo: CustomerProfile = {
      ...demoProfile,
      status: existingDemo?.status ?? demoProfile.status ?? "Active",
      registeredAt:
        demoProfile.registeredAt ??
        existingDemo?.registeredAt ??
        DEMO_CUSTOMER_PROFILE.registeredAt,
    };
    writeLS(accountStorageKey(STORAGE_KEYS.PROFILE, email), resolvedDemo);
    profileRef.current = resolvedDemo;
    setProfile(resolvedDemo);
    upsertCustomerRecord(resolvedDemo);
    showToast(`Signed in as ${resolvedDemo.name} (Demo Customer)`);
  }, [customers, loadCustomerData, showToast, upsertCustomerRecord]);

  const registerCustomer = useCallback(
    async (data: {
      name: string;
      email: string;
      phone: string;
      password: string;
      referralCode?: string;
    }): Promise<{
      ok: boolean;
      error?: string;
      requiresEmailConfirmation?: boolean;
      message?: string;
    }> => {
      const name = data.name.trim();
      const email = data.email.trim().toLowerCase();
      const phone = data.phone.trim();
      if (name.length < 2) {
        return { ok: false, error: "Please enter your full name." };
      }
      if (!email.includes("@")) {
        return { ok: false, error: "Please enter a valid email address." };
      }
      if (phone.length < 7) {
        return { ok: false, error: "Please enter a valid phone number." };
      }
      if (data.password.length < 8) {
        return {
          ok: false,
          error: "Password must be at least 8 characters long.",
        };
      }

      const pendingReferral = window.localStorage.getItem("mp_pending_referral_v1") || "";
      const referralInput = (data.referralCode || "").trim() || pendingReferral.trim();
      const enteredReferral = normalizeReferralCode(referralInput);
      const referringAmbassador = enteredReferral
        ? readApprovedAmbassadors().find(
            (account) =>
              account.active !== false &&
              account.referralCode.trim().toLowerCase() === enteredReferral.toLowerCase()
          )
        : undefined;
      if (enteredReferral && !referringAmbassador) {
        return {
          ok: false,
          error: "This referral code is invalid or inactive. Please check the code with your Ambassador.",
        };
      }

      let registerResult;
      try {
        registerResult = await registerCustomerAccount(email, data.password);
      } catch (err) {
        return {
          ok: false,
          error: formatAuthApiError(
            err,
            "Unable to complete registration with the provided details."
          ),
        };
      }

      const resolvedEmail = (
        registerResult.user.email ?? email
      )
        .trim()
        .toLowerCase();

      const today = new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const nextProfile: CustomerProfile = {
        id: registerResult.user.id,
        name,
        email: resolvedEmail,
        phone,
        city: "Bengaluru, Karnataka",
        status: "Active",
        registeredAt: today,
        referredBy: referringAmbassador?.referralCode,
      };
      writeLS(accountStorageKey(STORAGE_KEYS.PROFILE, resolvedEmail), nextProfile);
      upsertCustomerRecord(nextProfile);
      if (pendingReferral) window.localStorage.removeItem("mp_pending_referral_v1");

      if (registerResult.requiresEmailConfirmation || !registerResult.session) {
        authSessionRef.current = null;
        clearStoredCustomerAuthSession();
        const confirmationMessage =
          registerResult.message ||
          "Registration successful. Please check your email to confirm your account.";
        showToast(confirmationMessage, "info");
        return {
          ok: true,
          requiresEmailConfirmation: true,
          message: confirmationMessage,
        };
      }

      const activeAuthSession: StoredCustomerAuthSession = {
        user: registerResult.user,
        session: registerResult.session,
      };
      authSessionRef.current = activeAuthSession;
      writeStoredCustomerAuthSession(activeAuthSession);

      setAccountEmail(resolvedEmail);
      accountEmailRef.current = resolvedEmail;
      setIsLoggedIn(true);
      writeLS(STORAGE_KEYS.SESSION, resolvedEmail);
      loadCustomerData(resolvedEmail);
      pendingCartSyncRef.current = null;
      cartMutationVersionRef.current += 1;
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      setProfileError(null);
      setCartError(null);
      void refreshCustomerProfile();
      void refreshCustomerCart();
      recordPortalActivity({ actor: "Customer", portal: "Customer", action: "Customer registered", recordId: nextProfile.id, details: `${nextProfile.email} created a customer account.` });
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      showToast(`Account created! Welcome, ${name}.`);
      return { ok: true, requiresEmailConfirmation: false };
    },
    [loadCustomerData, refreshCustomerCart, refreshCustomerProfile, showToast, upsertCustomerRecord]
  );

  const logout = useCallback(() => {
    authSessionRef.current = null;
    pendingCartSyncRef.current = null;
    cartMutationVersionRef.current += 1;
    clearStoredCustomerAuthSession();
    setProfileError(null);
    setProfileLoading(false);
    setCartError(null);
    setCartLoading(false);
    setProfileRevision((prev) => prev + 1);
    setIsLoggedIn(false);
    setAccountEmail(null);
    accountEmailRef.current = null;
    window.localStorage.removeItem(STORAGE_KEYS.SESSION);
    loadCustomerData(null);
    showToast("You have been logged out.", "info");
  }, [loadCustomerData, showToast]);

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

  const loginAmbassador = useCallback(
    (email: string, password: string) => {
      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        return { ok: false, error: "Please enter a valid partner email address." };
      }
      if (!password || password.trim().length < 4) {
        return {
          ok: false,
          error: "Password must be at least 4 characters.",
        };
      }

      const approvedAmb = ambassadors.find(
        (a) => a.email.toLowerCase() === trimmedEmail
      );
      if (!approvedAmb) {
        const pendingApp = ambassadorApplications.find(
          (ap) => ap.email.toLowerCase() === trimmedEmail && ap.status === "Pending"
        );
        if (pendingApp) {
          return {
            ok: false,
            error:
              "Your Ambassador application is still Pending review by the Manufacturer Team. Access is granted once approved.",
          };
        }
        const rejectedApp = ambassadorApplications.find(
          (ap) => ap.email.toLowerCase() === trimmedEmail && ap.status === "Rejected"
        );
        if (rejectedApp) {
          return {
            ok: false,
            error:
              "Your Ambassador application was not approved. Please check your Customer Profile for review notes.",
          };
        }
        return {
          ok: false,
          error:
            "No approved Ambassador account found for this email. Apply via Apply Ambassador or use Demo Ambassador Login.",
        };
      }

      if (approvedAmb.status === "Inactive") {
        return {
          ok: false,
          error:
            "This Ambassador account is currently Inactive. Please contact the Manufacturer Team.",
        };
      }

      setIsAmbassadorLoggedIn(true);
      writeLS(STORAGE_KEYS.AMB_SESSION, true);
      setAmbassadorProfile(approvedAmb);
      writeLS(STORAGE_KEYS.AMB_PROFILE, approvedAmb);
      showToast(`Signed in to Ambassador Portal as ${approvedAmb.name}.`);
      return { ok: true };
    },
    [ambassadorApplications, ambassadors, showToast]
  );

  const loginAmbassadorDemo = useCallback(() => {
    const existingDemo = ambassadors.find(
      (a) => a.email.toLowerCase() === DEFAULT_AMBASSADOR_PROFILE.email
    );
    if (existingDemo && existingDemo.status === "Inactive") {
      showToast(
        "Demo Ambassador account is currently Inactive. Reactivate in Manufacturer Ambassador Management.",
        "error"
      );
      return;
    }
    const resolved = existingDemo ?? DEFAULT_AMBASSADOR_PROFILE;
    setIsAmbassadorLoggedIn(true);
    writeLS(STORAGE_KEYS.AMB_SESSION, true);
    setAmbassadorProfile(resolved);
    writeLS(STORAGE_KEYS.AMB_PROFILE, resolved);
    showToast(`Signed in as ${resolved.name} (Ambassador)`);
  }, [ambassadors, showToast]);

  const logoutAmbassador = useCallback(() => {
    setIsAmbassadorLoggedIn(false);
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
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const normalized = email.trim().toLowerCase();
      if (normalized !== DEFAULT_MFG_STUDIO_EMAIL) {
        return {
          ok: false,
          error: `Unrecognized studio account. Sign in with ${DEFAULT_MFG_STUDIO_EMAIL}.`,
        };
      }
      if (!password.trim()) {
        return {
          ok: false,
          error: "Enter your Manufacturer Team password.",
        };
      }
      const hashed = await hashManufacturerSecret(normalized, password);
      if (!hashed.ok) {
        return { ok: false, error: hashed.error };
      }
      const storedDigest = readLS<string>(
        STORAGE_KEYS.MFG_AUTH_DIGEST,
        DEFAULT_MFG_AUTH_DIGEST
      );
      if (hashed.digest !== storedDigest) {
        return {
          ok: false,
          error: "Invalid studio password. Use Demo Sign In if you need demo access.",
        };
      }
      setIsManufacturerLoggedIn(true);
      writeLS(STORAGE_KEYS.MFG_SESSION, true);
      showToast("Authorized as Manufacturer Team.");
      return { ok: true };
    },
    [showToast]
  );

  const loginManufacturerDemo = useCallback(() => {
    setIsManufacturerLoggedIn(true);
    writeLS(STORAGE_KEYS.MFG_SESSION, true);
    showToast("Signed in as Manufacturer Team (Bengaluru Lab).");
  }, [showToast]);

  const logoutManufacturer = useCallback(() => {
    setIsManufacturerLoggedIn(false);
    writeLS(STORAGE_KEYS.MFG_SESSION, false);
    showToast("Signed out of Manufacturer Team.", "info");
  }, [showToast]);

  const resetManufacturerPassword = useCallback(
    async (params: {
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
    }): Promise<{ ok: boolean; error?: string; message?: string }> => {
      if (!isManufacturerLoggedIn) {
        return {
          ok: false,
          error:
            "Manufacturer Team authorization is required before updating account security settings.",
        };
      }
      if (!params.currentPassword.trim()) {
        return { ok: false, error: "Current Password is required." };
      }
      if (!params.newPassword.trim()) {
        return { ok: false, error: "New Password cannot be empty." };
      }
      if (params.newPassword.length < 8) {
        return {
          ok: false,
          error: "New Password must be at least 8 characters long.",
        };
      }
      if (!params.confirmPassword.trim()) {
        return { ok: false, error: "Please confirm your New Password." };
      }
      if (params.newPassword !== params.confirmPassword) {
        return {
          ok: false,
          error: "New Password and Confirm New Password do not match.",
        };
      }
      if (params.newPassword === params.currentPassword) {
        return {
          ok: false,
          error: "New Password must be different from your Current Password.",
        };
      }

      const currHash = await hashManufacturerSecret(
        DEFAULT_MFG_STUDIO_EMAIL,
        params.currentPassword
      );
      if (!currHash.ok) {
        return { ok: false, error: currHash.error };
      }
      const storedDigest = readLS<string>(
        STORAGE_KEYS.MFG_AUTH_DIGEST,
        DEFAULT_MFG_AUTH_DIGEST
      );
      if (currHash.digest !== storedDigest) {
        return {
          ok: false,
          error: "Current Password is incorrect.",
        };
      }

      const nextHash = await hashManufacturerSecret(
        DEFAULT_MFG_STUDIO_EMAIL,
        params.newPassword
      );
      if (!nextHash.ok) {
        return { ok: false, error: nextHash.error };
      }

      writeLS(STORAGE_KEYS.MFG_AUTH_DIGEST, nextHash.digest);
      const msg =
        "Manufacturer password digest updated locally via Web Crypto SHA-256 (no plain-text password stored). Demo note: Without a backend authentication server, this update applies only to this browser session's LocalStorage verification.";
      showToast("Manufacturer demo password digest updated.");
      return { ok: true, message: msg };
    },
    [isManufacturerLoggedIn, showToast]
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
        "Ambassador application submitted to the Manufacturer Team for review."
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

      const prevCart = cartRef.current;
      const existingIndex = prevCart.findIndex((item) => {
        if (item.productId !== product.id || item.meta !== meta) return false;
        if (usesDriveLink) {
          return item.googleDriveLink === validatedDriveLink;
        }
        if (requiredPhotoCount > 1) {
          return (
            (item.uploadedPhotos?.[0]?.photos.length ?? 0) ===
              providedGroupPhotos.length &&
            (primaryPhoto?.storagePath
              ? item.uploadedPhoto?.storagePath === primaryPhoto.storagePath
              : item.uploadedPhoto?.dataUrl === primaryPhoto?.dataUrl)
          );
        }
        return primaryPhoto?.storagePath
          ? item.uploadedPhoto?.storagePath === primaryPhoto.storagePath
          : item.uploadedPhoto?.dataUrl === primaryPhoto?.dataUrl;
      });

      const currentTotalQty = prevCart.reduce((sum, item) => sum + item.qty, 0);
      if (currentTotalQty + qty > MAX_SERVER_TOTAL_CART_QUANTITY) {
        const error = `Total cart quantity cannot exceed ${MAX_SERVER_TOTAL_CART_QUANTITY}.`;
        showToast(error, "error");
        return { ok: false, error };
      }

      if (existingIndex === -1 && prevCart.length >= MAX_SERVER_CART_ITEMS) {
        const error = `Your shopping cart cannot hold more than ${MAX_SERVER_CART_ITEMS} distinct items.`;
        showToast(error, "error");
        return { ok: false, error };
      }

      if (
        existingIndex > -1 &&
        prevCart[existingIndex].qty + qty > MAX_SERVER_ITEM_QUANTITY
      ) {
        const error = `Quantity per item cannot exceed ${MAX_SERVER_ITEM_QUANTITY}.`;
        showToast(error, "error");
        return { ok: false, error };
      }

      if (qty > MAX_SERVER_ITEM_QUANTITY) {
        const error = `Quantity per item cannot exceed ${MAX_SERVER_ITEM_QUANTITY}.`;
        showToast(error, "error");
        return { ok: false, error };
      }

      let next: CartItem[];
      if (existingIndex > -1) {
        next = prevCart.map((item, idx) =>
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
        next = [newItem, ...prevCart];
      }
      commitCartUpdate(next);

      showToast(
        usesDriveLink
          ? `Added ${product.name} with your Google Drive link to Shopping Cart.`
          : `Added ${product.name} with your photo${requiredPhotoCount > 1 ? "s" : ""} to Shopping Cart.`
      );
      return { ok: true };
    },
    [cart, commitCartUpdate, showToast]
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

      const prevCart = cartRef.current;
      const currentTotalQty = prevCart.reduce((sum, item) => sum + item.qty, 0);
      if (prevCart.length >= MAX_SERVER_CART_ITEMS) {
        const error = `Your shopping cart cannot hold more than ${MAX_SERVER_CART_ITEMS} distinct items.`;
        showToast(error, "error");
        return { ok: false, error };
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_SERVER_ITEM_QUANTITY) {
        const error = `Quantity per item must be between 1 and ${MAX_SERVER_ITEM_QUANTITY}.`;
        showToast(error, "error");
        return { ok: false, error };
      }
      if (currentTotalQty + qty > MAX_SERVER_TOTAL_CART_QUANTITY) {
        const error = `Total cart quantity cannot exceed ${MAX_SERVER_TOTAL_CART_QUANTITY}.`;
        showToast(error, "error");
        return { ok: false, error };
      }

      const firstPhoto = uploadedPhotos.find((g) => g.photos.length > 0)?.photos[0];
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
      commitCartUpdate([newItem, ...prevCart]);

      showToast(`Added ${displayTitle} with all required photos to Cart.`);
      return { ok: true };
    },
    [cart, commitCartUpdate, showToast]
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

  const updateCartQty = useCallback(
    (cartItemId: string, delta: number) => {
      const prevCart = cartRef.current;
      const targetItem = prevCart.find((item) => item.cartItemId === cartItemId);
      if (!targetItem) {
        return;
      }

      const nextQty = Math.max(1, targetItem.qty + delta);
      if (nextQty === targetItem.qty) {
        return;
      }

      if (nextQty > MAX_SERVER_ITEM_QUANTITY) {
        showToast(
          `Quantity per item cannot exceed ${MAX_SERVER_ITEM_QUANTITY}.`,
          "error"
        );
        return;
      }

      const nextTotalQty = prevCart.reduce(
        (sum, item) => sum + (item.cartItemId === cartItemId ? nextQty : item.qty),
        0
      );
      if (nextTotalQty > MAX_SERVER_TOTAL_CART_QUANTITY) {
        showToast(
          `Total cart quantity cannot exceed ${MAX_SERVER_TOTAL_CART_QUANTITY}.`,
          "error"
        );
        return;
      }

      const next = prevCart.map((item) =>
        item.cartItemId === cartItemId ? { ...item, qty: nextQty } : item
      );
      commitCartUpdate(next);
    },
    [commitCartUpdate, showToast]
  );

  const removeFromCart = useCallback(
    (cartItemId: string) => {
      const prevCart = cartRef.current;
      const target = prevCart.find((i) => i.cartItemId === cartItemId);
      const next = prevCart.filter((i) => i.cartItemId !== cartItemId);
      commitCartUpdate(next);
      if (target) {
        showToast(`Removed ${target.name} from cart.`, "info");
      }
    },
    [commitCartUpdate, showToast]
  );

  const clearCart = useCallback(() => {
    commitCartUpdate([]);
  }, [commitCartUpdate]);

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

  const placeOrder = useCallback(
    (params: {
      customerName: string;
      customerEmail: string;
      customerPhone: string;
      deliveryAddress: string;
      deliveryNotes?: string;
      paymentMethod: string;
    }): CustomerOrder | null => {
      const code = Math.floor(1000 + Math.random() * 9000);
      const today = new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const comboQuantities = new Map<string, number>();
      const productQuantities = new Map<string, number>();
      for (const item of cart) {
        if (item.isCombo && item.comboSlug && item.comboOptionId) {
          const stockKey = comboOptionStockKey(item.comboSlug, item.comboOptionId);
          comboQuantities.set(stockKey, (comboQuantities.get(stockKey) ?? 0) + item.qty);
        } else {
          const stockKey = productVariantStockKey(item.productId, item.options ?? {});
          productQuantities.set(stockKey, (productQuantities.get(stockKey) ?? 0) + item.qty);
        }
      }
      const currentStock = readProductStock();
      if (cart.some((item) => !item.isCombo && isProductPaused(item.productId))) {
        showToast("A product in your cart has been paused. Please remove it or choose another product.", "error");
        return null;
      }
      for (const [stockKey, requested] of productQuantities) {
        const available = currentStock[stockKey] ?? 0;
        if (isProductPaused(stockKey) || requested > available) {
          const message = isProductPaused(stockKey)
            ? "A product variant in your cart has been paused. Please remove it or choose another variant."
            : "A product variant in your cart now has only " + available + " unit(s) available. Update your cart before confirming.";
          showToast(message, "error");
          return null;
        }
      }
      for (const [stockKey, requested] of comboQuantities) {
        const available = currentStock[stockKey] ?? 0;
        if (isProductPaused(stockKey) || requested > available) {
          const message = isProductPaused(stockKey)
            ? "A combo variant in your cart has been paused. Please remove it or choose another variant."
            : "A combo variant in your cart now has only " + available + " bundle(s) available. Update your cart before confirming.";
          showToast(message, "error");
          return null;
        }
      }

      const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
      const gst = Math.round(subtotal * 0.12);
      const total = subtotal + gst;

      const newOrder: CustomerOrder = {
        id: "ord-" + Date.now(),
        orderNumber: `MP-2026-${code}`,
        customerId: profile.id,
        customerEmail: params.customerEmail || profile.email,
        customerName: params.customerName || profile.name,
        date: today,
        status: ORDER_STAGES[1], // Order Confirmed
        stageIndex: 1,
        stageHistory: {
          0: new Date().toISOString(),
          1: new Date().toISOString(),
        },
        items: cart.map((c) => ({
          productId: c.productId,
          name: c.name,
          category: c.category,
          img: c.img,
          qty: c.qty,
          price: c.price,
          meta: c.meta,
          options: c.options,
          monogram: c.monogram,
          isCombo: c.isCombo,
          comboSlug: c.comboSlug,
          comboOptionId: c.comboOptionId,
          uploadedPhoto: c.uploadedPhoto,
          uploadedPhotos: c.uploadedPhotos,
          googleDriveLink: c.googleDriveLink,
          priceNote: c.priceNote,
        })),
        subtotal,
        gst,
        total,
        paymentMethod: params.paymentMethod,
        deliveryAddress: params.deliveryAddress,
        deliveryNotes: params.deliveryNotes,
        estimatedDispatch: "4–5 business days · Insured Courier",
        referralCode: profile.referredBy,
      };

      for (const [stockKey, requested] of productQuantities) {
        adjustProductStock(stockKey, -requested, "Customer order " + newOrder.orderNumber, "Customer");
      }
      for (const [stockKey, requested] of comboQuantities) {
        adjustProductStock(stockKey, -requested, "Customer order " + newOrder.orderNumber, "Customer");
      }

      setOrders((prev) => {
        const next = [newOrder, ...prev];
        writeLS(accountStorageKey(STORAGE_KEYS.ORDERS, accountEmail), next);
        return next;
      });
      commitCartUpdate([]);
      recordPortalActivity({ actor: "Customer", portal: "Customer", action: "Order placed", recordId: newOrder.id, details: `${newOrder.orderNumber} placed by ${newOrder.customerEmail || newOrder.customerName}.` });
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      showToast(`Order #${newOrder.orderNumber} confirmed!`);
      return newOrder;
    },
    [accountEmail, cart, commitCartUpdate, profile.email, profile.id, profile.name, profile.referredBy, showToast]
  );

  const advanceOrderStage = useCallback(
    (orderId: string) => {
      setOrders((prev) => {
        const next = prev.map((ord) => {
          if (ord.id !== orderId) return ord;
          const nextIdx = Math.min(ORDER_STAGES.length - 1, ord.stageIndex + 1);
          return {
            ...ord,
            stageIndex: nextIdx,
            status: ORDER_STAGES[nextIdx],
          };
        });
        writeLS(accountStorageKey(STORAGE_KEYS.ORDERS, accountEmail), next);
        return next;
      });
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      showToast("Order tracking stage updated.");
    },
    [accountEmail, showToast]
  );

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

  const addSupportTicket = useCallback(
    (ticket: {
      name: string;
      email: string;
      subject: string;
      orderId?: string;
      message: string;
    }): SupportTicket => {
      const newTicket: SupportTicket = {
        id: "SUP-" + Math.floor(1000 + Math.random() * 9000),
        name: ticket.name.trim(),
        email: ticket.email.trim(),
        subject: ticket.subject.trim(),
        orderId: ticket.orderId?.trim() || undefined,
        message: ticket.message.trim(),
        createdAt: new Date().toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
        status: "Received",
      };
      setTickets((prev) => {
        const next = [newTicket, ...prev];
        writeLS(accountStorageKey(STORAGE_KEYS.TICKETS, accountEmail), next);
        return next;
      });
      recordPortalActivity({ actor: "Customer", portal: "Customer", action: "Support ticket created", recordId: newTicket.id, details: `Support request submitted: ${newTicket.subject}.` });
      window.dispatchEvent(new Event("mp-portal-data-updated"));
      showToast(`Support ticket #${newTicket.id} received. Studio Care will reply shortly.`);
      return newTicket;
    },
    [accountEmail, showToast]
  );

  return (
    <StoreContext.Provider
      value={{
        hydrated,
        isLoggedIn,
        profile,
        profileLoading,
        profileError,
        profileRevision,
        refreshCustomerProfile,
        customers,
        isAmbassadorLoggedIn,
        ambassadorProfile,
        ambassadors,
        ambassadorApplications,
        customerNotifications,
        isManufacturerLoggedIn,
        manufacturerEmail: DEFAULT_MFG_STUDIO_EMAIL,
        wishlistIds,
        cart,
        cartLoading,
        cartSyncing,
        cartError,
        refreshCustomerCart,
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
