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
  DEFAULT_AMBASSADOR_PROFILE,
  ORDER_STAGES,
  getProductById,
  resolveProductPrice,
} from "@/data/catalogue";
import { apiClient, ApiClientError } from "@/lib/apiClient";
import {
  clearStoredCustomerAuthSession,
  formatAuthApiError,
  loginCustomerAccount,
  logoutCustomerAccount,
  readStoredCustomerAuthSession,
  registerCustomerAccount,
  writeStoredCustomerAuthSession,
} from "@/lib/customerAuth";
import {
  fetchSavedCartFromApi,
  formatCartApiError,
  isUnauthorizedCartError,
  MAX_SERVER_ITEM_QUANTITY,
  MAX_SERVER_TOTAL_CART_QUANTITY,
  saveCartToApi,
  serializeCartItemsForServer,
  type ServerCartItemInput,
} from "@/lib/customerCart";
import {
  clearSignedPhotoUrlCache,
  deleteUnattachedCustomerPhotos,
} from "@/lib/photoUpload";
import {
  fetchCustomerProfileFromApi,
  fetchCustomerStateFromApi,
  mapServerCustomerProfile,
  saveCustomerStateToApi,
  updateCustomerProfileOnApi,
  validateCustomerProfilePatch,
} from "@/lib/customerProfile";
import {
  checkoutSinglePhotoOrderOnApi,
  checkoutV2OrderOnApi,
  createSupportTicketOnApi,
  fetchCustomerNotificationsFromApi,
  fetchCustomerOrdersFromApi,
  fetchMyApplicationsFromApi,
  fetchPublicV2InventoryFromApi,
  fetchPublishedCatalogueFromApi,
  fetchPublishedReviewsFromApi,
  fetchSupportTicketsFromApi,
  mapServerCatalogueRecordToProduct,
  submitAmbassadorApplicationOnApi,
  submitCustomerReviewOnApi,
  type ServerPublicV2InventoryRecord,
} from "@/lib/customerPortalApi";
import { buildV2CheckoutLines, resolveV2InventorySku, selectCheckoutRoute } from "@/lib/v2Sku";
import {
  APPROVED_AMBASSADORS_KEY,
  listManufacturerCustomers,
  readApprovedAmbassadors,
  readManufacturerAccounts,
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

const PENDING_REFERRAL_KEY = "mp_pending_referral_v1";
const REFERRAL_CODE_FORMAT = /^[A-Z0-9_-]{3,64}$/;

function normalizeReferralCode(input: string): string {
  const value = input.trim();
  if (!value) return "";

  try {
    const parsed = new URL(value);
    const referralFromUrl = parsed.searchParams.get("ref");
    if (referralFromUrl) return referralFromUrl.trim().toUpperCase();
  } catch {
    // Also accept a query fragment such as ?ref=CODE without a full URL.
  }

  const queryMatch = value.match(/[?&]ref=([^&#]+)/i);
  if (queryMatch?.[1]) {
    try {
      return decodeURIComponent(queryMatch[1].replace(/\+/g, " ")).trim().toUpperCase();
    } catch {
      return queryMatch[1].trim().toUpperCase();
    }
  }

  return value.toUpperCase();
}

function normalizeValidReferralCode(input: string | undefined | null): string | undefined {
  if (!input) return undefined;
  const normalized = normalizeReferralCode(input);
  return REFERRAL_CODE_FORMAT.test(normalized) ? normalized : undefined;
}

function readPendingReferralCode(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return normalizeValidReferralCode(window.localStorage.getItem(PENDING_REFERRAL_KEY));
  } catch {
    return undefined;
  }
}

function writePendingReferralCode(code: string | undefined): void {
  if (typeof window === "undefined") return;
  try {
    if (code) {
      window.localStorage.setItem(PENDING_REFERRAL_KEY, code);
    } else {
      window.localStorage.removeItem(PENDING_REFERRAL_KEY);
    }
  } catch {
    // Ignore storage errors
  }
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

export interface ServerCatalogueEntry {
  stock: number;
  paused: boolean;
  price: number;
  product: Product;
}

export interface ServerProductAvailability {
  loading: boolean;
  available: boolean;
  paused: boolean;
  stock: number;
  unavailableReason?: string;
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
  serverCatalogue: Record<string, ServerCatalogueEntry>;
  inventoryStatus: "loading" | "ready" | "error";
  getServerProductAvailability: (productId: string) => ServerProductAvailability;
  v2Inventory: Record<string, ServerPublicV2InventoryRecord>;
  v2InventoryStatus: "loading" | "ready" | "error";
  getServerV2SkuAvailability: (sku: string | null) => ServerProductAvailability;
  wishlistIds: string[];
  cart: CartItem[];
  addresses: SavedAddress[];
  orders: CustomerOrder[];
  ordersStatus: "idle" | "loading" | "ready" | "error";
  ordersError: string | null;
  refreshOrders: () => Promise<void>;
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
  updateProfile: (
    updated: Partial<CustomerProfile>
  ) => Promise<{ ok: boolean; error?: string }>;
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
  }) => Promise<CustomerOrder | null>;
  advanceOrderStage: (orderId: string) => void;
  addReview: (review: {
    productId: string;
    productName: string;
    author: string;
    city?: string;
    rating: number;
    comment: string;
  }) => Promise<{ ok: boolean; error?: string; published?: boolean }>;
  addSupportTicket: (ticket: {
    name: string;
    email: string;
    subject: string;
    orderId?: string;
    message: string;
  }) => Promise<{ ok: boolean; ticket?: SupportTicket; error?: string }>;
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

const PUBLIC_HYDRATE_STAMP_KEY = "mp_public_hydrated_at_v1";
const CUSTOMER_HYDRATE_STAMP_KEY = "mp_customer_hydrated_v1";
const CHECKOUT_REQUEST_ID_KEY = "mp_checkout_request_id_v1";
const CATALOGUE_CACHE_KEY = "mp_catalogue_cache_v1";
const V2_INVENTORY_CACHE_KEY = "mp_v2_inventory_cache_v1";
const REVIEWS_CACHE_KEY = "mp_reviews_cache_v1";
const PUBLIC_HYDRATE_TTL_MS = 120_000;
const CUSTOMER_HYDRATE_TTL_MS = 60_000;

function readSessionStamp(key: string): { userId?: string; at: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string; at?: number };
    return typeof parsed?.at === "number" ? { userId: parsed.userId, at: parsed.at } : null;
  } catch {
    return null;
  }
}

function writeSessionStamp(key: string, stamp: { userId?: string; at: number }): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(stamp));
  } catch {}
}

function clearSessionStamp(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {}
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
  const [serverCatalogue, setServerCatalogue] = useState<Record<string, ServerCatalogueEntry>>({});
  const [inventoryStatus, setInventoryStatus] = useState<"loading" | "ready" | "error">("loading");
  const [v2Inventory, setV2Inventory] = useState<Record<string, ServerPublicV2InventoryRecord>>({});
  const [v2InventoryStatus, setV2InventoryStatus] = useState<"loading" | "ready" | "error">("loading");
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const cartRef = useRef<CartItem[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [ordersStatus, setOrdersStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const cartSyncSeqRef = useRef(0);
  const cartMutationSeqRef = useRef(0);
  const profileMutationSeqRef = useRef(0);
  const profileUpdateChainRef = useRef<Promise<void>>(Promise.resolve());
  const cartSyncInFlightRef = useRef(false);
  const pendingCartSyncRef = useRef<{ seq: number; items: ServerCartItemInput[] } | null>(null);
  const authSyncSeqRef = useRef(0);
  const inFlightCheckoutRef = useRef(false);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    apiClient.setAccessTokenProvider(
      () => readStoredCustomerAuthSession()?.session.accessToken ?? null
    );
    return () => {
      apiClient.setAccessTokenProvider(null);
    };
  }, []);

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
    const loadedCart = readLS<CartItem[]>(accountStorageKey(STORAGE_KEYS.CART, normalizedEmail), []);
    cartRef.current = loadedCart;
    setCart(loadedCart);
    setAddresses(
      readLS<SavedAddress[]>(accountStorageKey(STORAGE_KEYS.ADDRESSES, normalizedEmail), [])
    );
    setOrders(
      readLS<CustomerOrder[]>(accountStorageKey(STORAGE_KEYS.ORDERS, normalizedEmail), [])
    );
    setOrdersStatus(normalizedEmail ? "ready" : "idle");
    setOrdersError(null);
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

  const hydrateAuthenticatedCustomerData = useCallback(
    async (sessionEmail: string, userId: string, fallbackName = ""): Promise<CustomerProfile | null> => {
      const seq = ++authSyncSeqRef.current;
      const cartMutationSeqAtStart = cartMutationSeqRef.current;
      const profileMutationSeqAtStart = profileMutationSeqRef.current;
      setOrdersStatus("loading");
      setOrdersError(null);
      try {
        let ordersFetchError: string | null = null;
        const [
          serverProfile,
          serverState,
          serverCart,
          serverOrders,
          serverTickets,
          serverApps,
          serverNotifs,
        ] = await Promise.all([
          fetchCustomerProfileFromApi(),
          fetchCustomerStateFromApi().catch(() => null),
          fetchSavedCartFromApi().catch(() => null),
          fetchCustomerOrdersFromApi(sessionEmail, fallbackName, userId).catch((err) => {
            ordersFetchError =
              err instanceof Error && err.message.trim()
                ? err.message
                : "Unable to load your order history right now.";
            return null;
          }),
          fetchSupportTicketsFromApi(fallbackName, sessionEmail).catch(() => null),
          fetchMyApplicationsFromApi(sessionEmail).catch(() => null),
          fetchCustomerNotificationsFromApi(sessionEmail).catch(() => null),
        ]);

        if (seq !== authSyncSeqRef.current) {
          return null;
        }

        const baseProfile = createProfileForEmail(sessionEmail);
        const existingLocalProfile = readLS<CustomerProfile | null>(
          accountStorageKey(STORAGE_KEYS.PROFILE, sessionEmail),
          null
        );
        const preservedReferral =
          normalizeValidReferralCode(existingLocalProfile?.referredBy) ??
          readPendingReferralCode();
        const mappedProfile = mapServerCustomerProfile(serverProfile, {
          ...baseProfile,
          id: userId,
          ...(preservedReferral ? { referredBy: preservedReferral } : {}),
        });
        if (profileMutationSeqRef.current === profileMutationSeqAtStart) {
          setProfile(mappedProfile);
          writeLS(accountStorageKey(STORAGE_KEYS.PROFILE, sessionEmail), mappedProfile);
          upsertCustomerRecord(mappedProfile);
          if (mappedProfile.referredBy) {
            writePendingReferralCode(undefined);
          }
        }

        if (serverState) {
          setWishlistIds(serverState.wishlist);
          setAddresses(serverState.addresses);
          writeLS(accountStorageKey(STORAGE_KEYS.WISHLIST, sessionEmail), serverState.wishlist);
          writeLS(accountStorageKey(STORAGE_KEYS.ADDRESSES, sessionEmail), serverState.addresses);
        }
        if (serverCart && cartMutationSeqRef.current === cartMutationSeqAtStart) {
          cartRef.current = serverCart;
          setCart(serverCart);
          writeLS(accountStorageKey(STORAGE_KEYS.CART, sessionEmail), serverCart);
        }
        if (serverOrders) {
          setOrders(serverOrders);
          writeLS(accountStorageKey(STORAGE_KEYS.ORDERS, sessionEmail), serverOrders);
          setOrdersStatus("ready");
          setOrdersError(null);
        } else {
          setOrdersStatus("error");
          setOrdersError(
            ordersFetchError || "Unable to load your order history right now."
          );
        }
        if (serverTickets) {
          setTickets(serverTickets);
          writeLS(accountStorageKey(STORAGE_KEYS.TICKETS, sessionEmail), serverTickets);
        }
        if (serverApps) {
          setAmbassadorApplications(serverApps);
          writeLS(STORAGE_KEYS.AMB_APPLICATIONS, serverApps);
        }
        if (serverNotifs) {
          setCustomerNotifications(serverNotifs);
          writeLS(STORAGE_KEYS.NOTIFICATIONS, serverNotifs);
        }

        if (serverOrders) {
          writeSessionStamp(CUSTOMER_HYDRATE_STAMP_KEY, {
            userId,
            at: Date.now(),
          });
        }

        return mappedProfile;
      } catch (err) {
        if (seq !== authSyncSeqRef.current) {
          return null;
        }
        if (
          err instanceof ApiClientError &&
          (err.status === 401 || err.code === "UNAUTHORIZED")
        ) {
          clearStoredCustomerAuthSession();
          window.localStorage.removeItem(STORAGE_KEYS.SESSION);
          setAccountEmail(null);
          setIsLoggedIn(false);
          loadCustomerData(null);
        } else {
          setOrdersStatus("error");
          setOrdersError(
            err instanceof Error && err.message.trim()
              ? err.message
              : "Unable to load your order history right now."
          );
        }
        return null;
      }
    },
    [loadCustomerData, upsertCustomerRecord]
  );

  const refreshOrders = useCallback(async () => {
    const storedAuth = readStoredCustomerAuthSession();
    if (!storedAuth || !accountEmail) return;
    setOrdersStatus("loading");
    setOrdersError(null);
    try {
      const serverOrders = await fetchCustomerOrdersFromApi(
        accountEmail,
        profile.name,
        storedAuth.user.id
      );
      setOrders(serverOrders);
      writeLS(accountStorageKey(STORAGE_KEYS.ORDERS, accountEmail), serverOrders);
      setOrdersStatus("ready");
    } catch (err) {
      setOrdersStatus("error");
      setOrdersError(
        err instanceof Error && err.message.trim()
          ? err.message
          : "Unable to load your order history right now."
      );
    }
  }, [accountEmail, profile.name]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      removeDemoAccountsFromStorage();

      const referralFromUrl = normalizeValidReferralCode(
        new URLSearchParams(window.location.search).get("ref")
      );
      const storedAuth = readStoredCustomerAuthSession();
      const savedEmail = storedAuth?.user.email ?? readLS<string | null>(STORAGE_KEYS.SESSION, null);
      const sessionEmail =
        typeof savedEmail === "string" && savedEmail.includes("@")
          ? savedEmail.trim().toLowerCase()
          : null;

      if (referralFromUrl) {
        const existingAccountProfile = sessionEmail
          ? readLS<CustomerProfile | null>(
              accountStorageKey(STORAGE_KEYS.PROFILE, sessionEmail),
              null
            )
          : null;
        if (!normalizeValidReferralCode(existingAccountProfile?.referredBy)) {
          writePendingReferralCode(referralFromUrl);
        }
      }

      setAccountEmail(sessionEmail);
      setIsLoggedIn(Boolean(sessionEmail && storedAuth));
      loadCustomerData(sessionEmail);

      if (sessionEmail && storedAuth) {
        const existingAccountProfile = readLS<CustomerProfile>(
          accountStorageKey(STORAGE_KEYS.PROFILE, sessionEmail),
          createProfileForEmail(sessionEmail)
        );
        const alreadyAccepted = normalizeValidReferralCode(existingAccountProfile.referredBy);
        const pendingReferral = readPendingReferralCode();
        if (!alreadyAccepted && pendingReferral) {
          const updatedProfile: CustomerProfile = {
            ...existingAccountProfile,
            referredBy: pendingReferral,
          };
          setProfile(updatedProfile);
          writeLS(accountStorageKey(STORAGE_KEYS.PROFILE, sessionEmail), updatedProfile);
          writePendingReferralCode(undefined);
        } else if (alreadyAccepted && pendingReferral) {
          writePendingReferralCode(undefined);
        }
      }

      const now = Date.now();
      const publicStamp = readSessionStamp(PUBLIC_HYDRATE_STAMP_KEY);
      const cachedCatalogue = readLS<Record<string, ServerCatalogueEntry> | null>(CATALOGUE_CACHE_KEY, null);
      const cachedV2Inventory = readLS<Record<string, ServerPublicV2InventoryRecord> | null>(V2_INVENTORY_CACHE_KEY, null);
      const cachedReviews = readLS<ProductReview[] | null>(REVIEWS_CACHE_KEY, null);
      const hasFreshPublicCache =
        Boolean(publicStamp && now - publicStamp.at < PUBLIC_HYDRATE_TTL_MS && cachedCatalogue);

      if (hasFreshPublicCache && cachedCatalogue) {
        setServerCatalogue(cachedCatalogue);
        setInventoryStatus("ready");
        if (cachedV2Inventory) {
          setV2Inventory(cachedV2Inventory);
          setV2InventoryStatus("ready");
        } else {
          void fetchPublicV2InventoryFromApi()
            .then((items) => {
              const map: Record<string, ServerPublicV2InventoryRecord> = {};
              for (const item of items) {
                map[item.sku] = item;
              }
              setV2Inventory(map);
              setV2InventoryStatus("ready");
              writeLS(V2_INVENTORY_CACHE_KEY, map);
            })
            .catch(() => {
              setV2InventoryStatus("error");
            });
        }
        if (cachedReviews && cachedReviews.length > 0) {
          setReviews(cachedReviews);
        }
      } else {
        void Promise.all([
          fetchPublishedCatalogueFromApi(50)
            .then((items) => {
              const map: Record<string, ServerCatalogueEntry> = {};
              for (const item of items) {
                map[item.id] = {
                  stock: item.stock,
                  paused: item.paused,
                  price: item.price,
                  product: mapServerCatalogueRecordToProduct(item),
                };
              }
              setServerCatalogue(map);
              setInventoryStatus("ready");
              writeLS(CATALOGUE_CACHE_KEY, map);
            })
            .catch(() => {
              if (cachedCatalogue) {
                setServerCatalogue(cachedCatalogue);
                setInventoryStatus("ready");
              } else {
                setInventoryStatus("error");
              }
            }),
          fetchPublicV2InventoryFromApi()
            .then((items) => {
              const map: Record<string, ServerPublicV2InventoryRecord> = {};
              for (const item of items) {
                map[item.sku] = item;
              }
              setV2Inventory(map);
              setV2InventoryStatus("ready");
              writeLS(V2_INVENTORY_CACHE_KEY, map);
            })
            .catch(() => {
              if (cachedV2Inventory) {
                setV2Inventory(cachedV2Inventory);
                setV2InventoryStatus("ready");
              } else {
                setV2InventoryStatus("error");
              }
            }),
          fetchPublishedReviewsFromApi()
            .then((publicReviews) => {
              if (publicReviews.length > 0) {
                setReviews(publicReviews);
                writeLS(REVIEWS_CACHE_KEY, publicReviews);
              }
            })
            .catch(() => {
              // Keep existing local fallback if backend is offline
            }),
        ]).then(() => {
          writeSessionStamp(PUBLIC_HYDRATE_STAMP_KEY, { at: Date.now() });
        });
      }

      if (storedAuth && sessionEmail) {
        const customerStamp = readSessionStamp(CUSTOMER_HYDRATE_STAMP_KEY);
        const hasFreshCustomerCache = Boolean(
          customerStamp &&
            customerStamp.userId === storedAuth.user.id &&
            now - customerStamp.at < CUSTOMER_HYDRATE_TTL_MS
        );
        if (!hasFreshCustomerCache) {
          void hydrateAuthenticatedCustomerData(sessionEmail, storedAuth.user.id);
        }
      }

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

      setIsAmbassadorLoggedIn(readLS<boolean>(STORAGE_KEYS.AMB_SESSION, false));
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
      }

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
        readLS<CustomerOrder[]>(accountStorageKey(STORAGE_KEYS.ORDERS, accountEmail), [])
      );
      setTickets(
        readLS<SupportTicket[]>(accountStorageKey(STORAGE_KEYS.TICKETS, accountEmail), [])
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

  const syncCartWithServer = useCallback(
    (nextCart: CartItem[]) => {
      cartMutationSeqRef.current += 1;
      if (!readStoredCustomerAuthSession()) return;
      const serialized = serializeCartItemsForServer(nextCart);
      if (!serialized.ok) {
        showToast(serialized.error, "error");
        return;
      }
      const seq = ++cartSyncSeqRef.current;
      pendingCartSyncRef.current = { seq, items: serialized.items };
      if (cartSyncInFlightRef.current) return;

      cartSyncInFlightRef.current = true;
      void (async () => {
        try {
          while (pendingCartSyncRef.current) {
            const job = pendingCartSyncRef.current;
            pendingCartSyncRef.current = null;
            try {
              await saveCartToApi(job.items);
            } catch (err) {
              if (job.seq === cartSyncSeqRef.current) {
                if (isUnauthorizedCartError(err)) {
                  clearStoredCustomerAuthSession();
                  setIsLoggedIn(false);
                  setAccountEmail(null);
                }
                showToast(formatCartApiError(err, "sync"), "error");
              }
            }
          }
        } finally {
          cartSyncInFlightRef.current = false;
        }
      })();
    },
    [showToast]
  );

  const syncStateWithServer = useCallback(
    (input: { addresses?: SavedAddress[]; wishlist?: string[] }) => {
      if (!readStoredCustomerAuthSession()) return;
      void saveCustomerStateToApi(input).catch((err) => {
        if (
          err instanceof ApiClientError &&
          (err.status === 401 || err.code === "UNAUTHORIZED")
        ) {
          clearStoredCustomerAuthSession();
          setIsLoggedIn(false);
          setAccountEmail(null);
        }
      });
    },
    []
  );

  const login = useCallback(
    async (emailInput: string, password: string) => {
      const email = emailInput.trim().toLowerCase();
      if (!email || !email.includes("@") || !password) {
        return { ok: false, error: "Enter your registered email and password." };
      }
      try {
        const stored = await loginCustomerAccount(email, password);
        cartSyncSeqRef.current += 1;
        cartMutationSeqRef.current += 1;
        profileMutationSeqRef.current += 1;
        pendingCartSyncRef.current = null;
        writeStoredCustomerAuthSession(stored);
        const resolvedEmail = (stored.user.email || email).trim().toLowerCase();
        setAccountEmail(resolvedEmail);
        setIsLoggedIn(true);
        writeLS(STORAGE_KEYS.SESSION, resolvedEmail);
        loadCustomerData(resolvedEmail);

        const nextProfile = await hydrateAuthenticatedCustomerData(
          resolvedEmail,
          stored.user.id
        );

        showToast(`Welcome back${nextProfile?.name ? ", " + nextProfile.name : ""}.`);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: formatAuthApiError(
            err,
            "The email or password is incorrect. Please try again."
          ),
        };
      }
    },
    [loadCustomerData, showToast, upsertCustomerRecord]
  );

  const loginDemo = useCallback(() => {
    showToast("Demo customer sign-in has been removed. Register through the website to create an account.", "info");
  }, [showToast]);

  const registerCustomer = useCallback(
    async (data: {
      name: string;
      email: string;
      phone: string;
      password: string;
      referralCode?: string;
    }) => {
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
          error: "Password must be at least 8 characters.",
        };
      }

      try {
        const result = await registerCustomerAccount(email, data.password, {
          name,
          phone,
        });

        const explicitReferral = normalizeValidReferralCode(data.referralCode);
        const pendingReferral = explicitReferral ?? readPendingReferralCode();

        if (result.requiresEmailConfirmation || !result.session) {
          if (pendingReferral) {
            writePendingReferralCode(pendingReferral);
          }
          const infoMessage =
            result.message ||
            "Account created. Please verify your email address before signing in.";
          showToast(infoMessage, "info");
          return {
            ok: true,
            requiresEmailConfirmation: true,
            message: infoMessage,
          };
        }

        writeStoredCustomerAuthSession({
          user: result.user,
          session: result.session,
        });
        const resolvedEmail = (result.user.email || email).trim().toLowerCase();
        setAccountEmail(resolvedEmail);
        setIsLoggedIn(true);
        writeLS(STORAGE_KEYS.SESSION, resolvedEmail);
        loadCustomerData(resolvedEmail);

        const nextProfile: CustomerProfile = {
          ...createProfileForEmail(resolvedEmail),
          id: result.user.id,
          name,
          phone,
          ...(pendingReferral ? { referredBy: pendingReferral } : {}),
        };
        setProfile(nextProfile);
        writeLS(accountStorageKey(STORAGE_KEYS.PROFILE, resolvedEmail), nextProfile);
        upsertCustomerRecord(nextProfile);
        if (pendingReferral) {
          writePendingReferralCode(undefined);
        }
        showToast(`Account created! Welcome, ${name}.`);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: formatAuthApiError(err, "Unable to complete registration."),
        };
      }
    },
    [loadCustomerData, showToast, upsertCustomerRecord]
  );

  const logout = useCallback(() => {
    authSyncSeqRef.current += 1;
    cartSyncSeqRef.current += 1;
    cartMutationSeqRef.current += 1;
    profileMutationSeqRef.current += 1;
    pendingCartSyncRef.current = null;
    clearSessionStamp(CUSTOMER_HYDRATE_STAMP_KEY);
    clearSessionStamp(CHECKOUT_REQUEST_ID_KEY);
    clearSignedPhotoUrlCache();
    void logoutCustomerAccount();
    clearStoredCustomerAuthSession();
    setIsLoggedIn(false);
    setAccountEmail(null);
    window.localStorage.removeItem(STORAGE_KEYS.SESSION);
    loadCustomerData(null);
    showToast("You have been logged out.", "info");
  }, [loadCustomerData, showToast]);

  const getServerProductAvailability = useCallback(
    (productId: string): ServerProductAvailability => {
      if (inventoryStatus === "loading") {
        return { loading: true, available: false, paused: false, stock: 0 };
      }
      if (inventoryStatus === "error") {
        return {
          loading: false,
          available: false,
          paused: false,
          stock: 0,
          unavailableReason: "Live inventory could not be verified from server.",
        };
      }
      const entry = serverCatalogue[productId];
      if (!entry) {
        return {
          loading: false,
          available: false,
          paused: false,
          stock: 0,
          unavailableReason: "This item is not currently available in the server catalogue.",
        };
      }
      if (entry.paused) {
        return {
          loading: false,
          available: false,
          paused: true,
          stock: 0,
          unavailableReason: "This product is temporarily unavailable.",
        };
      }
      return {
        loading: false,
        available: entry.stock > 0,
        paused: false,
        stock: entry.stock,
      };
    },
    [inventoryStatus, serverCatalogue]
  );

  const getServerV2SkuAvailability = useCallback(
    (sku: string | null): ServerProductAvailability => {
      if (v2InventoryStatus === "loading") {
        return { loading: true, available: false, paused: false, stock: 0 };
      }
      if (v2InventoryStatus === "error") {
        return {
          loading: false,
          available: false,
          paused: false,
          stock: 0,
          unavailableReason: "Live inventory could not be verified from server.",
        };
      }
      if (!sku) {
        return {
          loading: false,
          available: false,
          paused: false,
          stock: 0,
          unavailableReason: "This variant is not currently available in the server inventory.",
        };
      }
      const entry = v2Inventory[sku];
      if (!entry) {
        return {
          loading: false,
          available: false,
          paused: true,
          stock: 0,
          unavailableReason: "This combo variant is temporarily unavailable.",
        };
      }
      if (!entry.active) {
        return {
          loading: false,
          available: false,
          paused: true,
          stock: 0,
          unavailableReason: "This combo variant is temporarily unavailable.",
        };
      }
      return {
        loading: false,
        available: entry.stock > 0,
        paused: false,
        stock: entry.stock,
      };
    },
    [v2Inventory, v2InventoryStatus]
  );

  const updateProfile = useCallback(
    async (
      updated: Partial<CustomerProfile>
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!readStoredCustomerAuthSession()) {
        const error = "Please sign in to update your profile.";
        showToast(error, "error");
        return { ok: false, error };
      }

      const validation = validateCustomerProfilePatch({
        name: updated.name,
        phone: updated.phone,
        city: updated.city,
      });
      if (!validation.ok) {
        showToast(validation.error, "error");
        return { ok: false, error: validation.error };
      }

      const seq = ++profileMutationSeqRef.current;

      const runUpdate = async (): Promise<{ ok: boolean; error?: string }> => {
        try {
          const serverProfile = await updateCustomerProfileOnApi(validation.payload);
          if (seq !== profileMutationSeqRef.current) {
            // A newer update superseded this request; keep newer state if already applied.
            return { ok: true };
          }
          setProfile((prev) => {
            const mapped = mapServerCustomerProfile(serverProfile, prev);
            writeLS(
              accountStorageKey(STORAGE_KEYS.PROFILE, accountEmail || mapped.email),
              mapped
            );
            upsertCustomerRecord(mapped);
            return mapped;
          });
          clearSessionStamp(CUSTOMER_HYDRATE_STAMP_KEY);
          showToast("Profile details updated.");
          return { ok: true };
        } catch (err) {
          if (
            err instanceof ApiClientError &&
            (err.status === 401 || err.code === "UNAUTHORIZED")
          ) {
            clearStoredCustomerAuthSession();
            setIsLoggedIn(false);
            setAccountEmail(null);
          }
          const error =
            err instanceof Error && err.message.trim()
              ? err.message
              : "Unable to save profile update to server.";
          if (seq === profileMutationSeqRef.current) {
            showToast(error, "error");
          }
          return { ok: false, error };
        }
      };

      const chained = profileUpdateChainRef.current.then(runUpdate, runUpdate);
      profileUpdateChainRef.current = chained.then(
        () => undefined,
        () => undefined
      );
      return chained;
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
            "No approved Ambassador account found for this email. Apply through the Ambassador application form.",
        };
      }

      if (approvedAmb.status === "Inactive") {
        return {
          ok: false,
          error:
            "This Ambassador account is currently Inactive. Please contact the Manufacturer Team.",
        };
      }

      if (!authenticateAmbassador(trimmedEmail, password)) {
        return { ok: false, error: "Invalid email address or password." };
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
    showToast("Demo Ambassador sign-in has been removed. Apply and wait for approval to sign in.", "info");
  }, [showToast]);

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

      if (readStoredCustomerAuthSession()) {
        void submitAmbassadorApplicationOnApi({
          fullName: data.fullName,
          phone: data.phone,
          socialLinks: data.socialLinks,
          reason: data.reason,
          experience: data.experience,
        }).catch((err) => {
          showToast(
            err instanceof Error
              ? err.message
              : "Unable to submit ambassador application to server.",
            "error"
          );
        });
      }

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
        syncStateWithServer({ wishlist: next });
        showToast(
          exists
            ? `Removed ${prod?.name ?? "item"} from Wishlist.`
            : `Saved ${prod?.name ?? "item"} to Wishlist.`,
          exists ? "info" : "success"
        );
        return next;
      });
    },
    [accountEmail, showToast, syncStateWithServer]
  );

  const removeFromWishlist = useCallback(
    (productId: string) => {
      const prod = getProductById(productId);
      setWishlistIds((prev) => {
        const next = prev.filter((id) => id !== productId);
        writeLS(accountStorageKey(STORAGE_KEYS.WISHLIST, accountEmail), next);
        syncStateWithServer({ wishlist: next });
        return next;
      });
      showToast(`Removed ${prod?.name ?? "item"} from Wishlist.`, "info");
    },
    [accountEmail, showToast, syncStateWithServer]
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
      if (inventoryStatus === "loading") {
        const error = "Checking live product availability. Please try again in a moment.";
        showToast(error, "info");
        return { ok: false, error };
      }
      if (inventoryStatus === "error") {
        const error = "Unable to verify live inventory right now. Please try again.";
        showToast(error, "error");
        return { ok: false, error };
      }
      const serverEntry = serverCatalogue[product.id];
      if (!serverEntry || serverEntry.paused) {
        const error = "This product is not currently available for order.";
        showToast(error, "error");
        return { ok: false, error };
      }
      const availableStock = serverEntry.stock;
      const alreadyInCart = cart
        .filter((item) => !item.isCombo && item.productId === product.id)
        .reduce((total, item) => total + item.qty, 0);
      if (availableStock <= 0) {
        const error = "This product is currently out of stock.";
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
        syncCartWithServer(next);
        return next;
      });

      showToast(
        usesDriveLink
          ? `Added ${product.name} with your Google Drive link to Shopping Cart.`
          : `Added ${product.name} with your photo${requiredPhotoCount > 1 ? "s" : ""} to Shopping Cart.`
      );
      return { ok: true };
    },
    [accountEmail, cart, getServerV2SkuAvailability, showToast, syncCartWithServer]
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
      const comboSku = resolveV2InventorySku({
        productId: option.id,
        options: upgradeSelected ? { Upgrade: "true" } : {},
        isCombo: true,
        comboSlug: combo.slug,
      });
      const skuAvailability = getServerV2SkuAvailability(comboSku);
      if (skuAvailability.loading) {
        const error = "Checking live server inventory. Please wait a moment and try again.";
        showToast(error, "info");
        return { ok: false, error };
      }
      if (skuAvailability.paused) {
        const error =
          skuAvailability.unavailableReason ||
          "This combo variant is temporarily unavailable. Please choose another option.";
        showToast(error, "error");
        return { ok: false, error };
      }
      const availableStock = skuAvailability.stock;
      const alreadyInCart = cart.filter((item) => item.isCombo && item.comboSlug === combo.slug && item.comboOptionId === option.id).reduce((sum, item) => sum + item.qty, 0);
      if (!skuAvailability.available || availableStock <= 0 || alreadyInCart + qty > availableStock) {
        const error =
          skuAvailability.unavailableReason ||
          (availableStock <= 0
            ? "This combo variant is currently out of stock."
            : `Only ${Math.max(0, availableStock - alreadyInCart)} bundle(s) remain available for this variant.`);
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
        syncCartWithServer(next);
        return next;
      });

      showToast(`Added ${displayTitle} with all required photos to Cart.`);
      return { ok: true };
    },
    [accountEmail, cart, getServerV2SkuAvailability, showToast, syncCartWithServer]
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
    const prev = cartRef.current;
    const target = prev.find((item) => item.cartItemId === cartItemId);
    if (!target) return;
    if (delta > 0) {
      const totalQty = prev.reduce((sum, item) => sum + item.qty, 0);
      if (target.qty + delta > MAX_SERVER_ITEM_QUANTITY) {
        showToast(`Maximum quantity per item is ${MAX_SERVER_ITEM_QUANTITY}.`, "error");
        return;
      }
      if (totalQty + delta > MAX_SERVER_TOTAL_CART_QUANTITY) {
        showToast(`Total cart quantity cannot exceed ${MAX_SERVER_TOTAL_CART_QUANTITY}.`, "error");
        return;
      }
    }
    const next = prev.map((item) => {
      if (item.cartItemId !== cartItemId) return item;
      const nextQty = Math.max(1, Math.min(MAX_SERVER_ITEM_QUANTITY, item.qty + delta));
      return { ...item, qty: nextQty };
    });
    cartRef.current = next;
    setCart(next);
    writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), next);
    syncCartWithServer(next);
  }, [accountEmail, showToast, syncCartWithServer]);

  const removeFromCart = useCallback(
    (cartItemId: string) => {
      const prev = cartRef.current;
      const target = prev.find((i) => i.cartItemId === cartItemId);
      const next = prev.filter((i) => i.cartItemId !== cartItemId);
      cartRef.current = next;
      setCart(next);
      writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), next);
      syncCartWithServer(next);
      if (target) {
        const collectPaths = (item: CartItem): string[] => {
          const paths: string[] = [];
          if (item.uploadedPhoto?.storagePath) paths.push(item.uploadedPhoto.storagePath);
          for (const g of item.uploadedPhotos ?? []) {
            for (const p of g.photos) {
              if (p.storagePath) paths.push(p.storagePath);
            }
          }
          return paths;
        };
        const remainingPaths = new Set(next.flatMap(collectPaths));
        const orphanPaths = collectPaths(target).filter((p) => !remainingPaths.has(p));
        if (orphanPaths.length > 0) {
          void deleteUnattachedCustomerPhotos(orphanPaths);
        }
        showToast(`Removed ${target.name} from cart.`, "info");
      }
    },
    [accountEmail, showToast, syncCartWithServer]
  );

  const clearCart = useCallback(() => {
    const prev = cartRef.current;
    const paths: string[] = [];
    for (const item of prev) {
      if (item.uploadedPhoto?.storagePath) paths.push(item.uploadedPhoto.storagePath);
      for (const g of item.uploadedPhotos ?? []) {
        for (const p of g.photos) {
          if (p.storagePath) paths.push(p.storagePath);
        }
      }
    }
    cartRef.current = [];
    setCart([]);
    writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), []);
    syncCartWithServer([]);
    if (paths.length > 0) {
      void deleteUnattachedCustomerPhotos(paths);
    }
  }, [accountEmail, syncCartWithServer]);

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
        syncStateWithServer({ addresses: next });
        return next;
      });
      showToast("Delivery address added.");
    },
    [accountEmail, showToast, syncStateWithServer]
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
        syncStateWithServer({ addresses: next });
        return next;
      });
      showToast("Address updated.");
    },
    [accountEmail, showToast, syncStateWithServer]
  );

  const deleteAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => {
        const filtered = prev.filter((a) => a.id !== id);
        if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {
          filtered[0] = { ...filtered[0], isDefault: true };
        }
        writeLS(accountStorageKey(STORAGE_KEYS.ADDRESSES, accountEmail), filtered);
        syncStateWithServer({ addresses: filtered });
        return filtered;
      });
      showToast("Address removed.", "info");
    },
    [accountEmail, showToast, syncStateWithServer]
  );

  const setDefaultAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => {
        const next = prev.map((a) => ({ ...a, isDefault: a.id === id }));
        writeLS(accountStorageKey(STORAGE_KEYS.ADDRESSES, accountEmail), next);
        syncStateWithServer({ addresses: next });
        return next;
      });
      showToast("Default delivery address updated.");
    },
    [accountEmail, showToast, syncStateWithServer]
  );

  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);
  const wishlistCount = wishlistIds.length;
  const cartSubtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const cartGst = Math.round(cartSubtotal * 0.12);
  const cartTotal = cartSubtotal + cartGst;

  const placeOrder = useCallback(
    async (params: {
      customerName: string;
      customerEmail: string;
      customerPhone: string;
      deliveryAddress: string;
      deliveryNotes?: string;
      paymentMethod: string;
    }): Promise<CustomerOrder | null> => {
      if (inFlightCheckoutRef.current) {
        return null;
      }

      const storedSession = readStoredCustomerAuthSession();
      if (!storedSession) {
        showToast("Please sign in to place your order.", "error");
        return null;
      }

      if (cart.length === 0) {
        showToast("Your cart is empty.", "error");
        return null;
      }

      const checkoutReferralCode = normalizeValidReferralCode(profile.referredBy);
      const v2Lines = checkoutReferralCode ? null : buildV2CheckoutLines(cart);
      const route = selectCheckoutRoute({
        hasReferralCode: Boolean(checkoutReferralCode),
        canBuildV2Lines: v2Lines !== null,
      });

      const allSinglePhotoStorageItems = cart.every(
        (item) =>
          !item.isCombo &&
          !item.googleDriveLink &&
          typeof item.uploadedPhoto?.storagePath === "string" &&
          item.uploadedPhoto.storagePath.length > 0
      );

      if (route === "v1" && !allSinglePhotoStorageItems) {
        showToast(
          "Multi-photo, combo, and Google Drive checkout are not yet supported on the server.",
          "error"
        );
        return null;
      }

      const fingerprint = JSON.stringify({
        userId: storedSession.user.id,
        route,
        items: cart.map((item) => ({
          productId: item.productId,
          qty: item.qty,
          photoPath: item.uploadedPhoto?.storagePath,
          options: item.options ?? {},
        })),
      });

      let requestId = "";
      try {
        const raw = window.sessionStorage.getItem(CHECKOUT_REQUEST_ID_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { fingerprint?: string; requestId?: string };
          if (parsed.fingerprint === fingerprint && typeof parsed.requestId === "string" && parsed.requestId) {
            requestId = parsed.requestId;
          }
        }
      } catch {}

      if (!requestId) {
        requestId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        try {
          window.sessionStorage.setItem(
            CHECKOUT_REQUEST_ID_KEY,
            JSON.stringify({ fingerprint, requestId })
          );
        } catch {}
      }

      inFlightCheckoutRef.current = true;
      try {
        const serverOrder =
          route === "v2" && v2Lines
            ? await checkoutV2OrderOnApi({
                requestId,
                customerName: params.customerName || profile.name,
                customerEmail: params.customerEmail || profile.email,
                customerPhone: params.customerPhone || profile.phone,
                deliveryAddress: params.deliveryAddress,
                deliveryNotes: params.deliveryNotes,
                customerId: storedSession.user.id,
                lines: v2Lines,
              })
            : await checkoutSinglePhotoOrderOnApi({
                requestId,
                customerName: params.customerName || profile.name,
                customerEmail: params.customerEmail || profile.email,
                customerPhone: params.customerPhone || profile.phone,
                deliveryAddress: params.deliveryAddress,
                deliveryNotes: params.deliveryNotes,
                referralCode: checkoutReferralCode,
                customerId: storedSession.user.id,
                items: cart.map((item) => ({
                  productId: item.productId,
                  qty: item.qty,
                  photoPath: item.uploadedPhoto!.storagePath!,
                  options: item.options ?? {},
                })),
              });
        clearSessionStamp(CHECKOUT_REQUEST_ID_KEY);
        setOrders((prev) => {
          const next = [serverOrder, ...prev.filter((o) => o.id !== serverOrder.id)];
          writeLS(accountStorageKey(STORAGE_KEYS.ORDERS, accountEmail), next);
          return next;
        });
        setOrdersStatus("ready");
        setOrdersError(null);
        cartRef.current = [];
        setCart([]);
        writeLS(accountStorageKey(STORAGE_KEYS.CART, accountEmail), []);
        syncCartWithServer([]);
        clearSessionStamp(PUBLIC_HYDRATE_STAMP_KEY);
        clearSessionStamp(CUSTOMER_HYDRATE_STAMP_KEY);
        showToast(`Order #${serverOrder.orderNumber} placed!`);
        return serverOrder;
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : "Unable to complete checkout with server.",
          "error"
        );
        return null;
      } finally {
        inFlightCheckoutRef.current = false;
      }
    },
    [accountEmail, cart, profile.email, profile.name, profile.phone, profile.referredBy, showToast, syncCartWithServer]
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
    async (review: {
      productId: string;
      productName: string;
      author: string;
      city?: string;
      rating: number;
      comment: string;
    }): Promise<{ ok: boolean; error?: string; published?: boolean }> => {
      if (!readStoredCustomerAuthSession()) {
        const error = "Please sign in to submit a product review.";
        showToast(error, "error");
        return { ok: false, error };
      }
      const trimmedComment = review.comment.trim();
      if (trimmedComment.length < 3 || trimmedComment.length > 2000) {
        const error = "Review comment must be between 3 and 2000 characters.";
        showToast(error, "error");
        return { ok: false, error };
      }
      if (!Number.isInteger(review.rating) || review.rating < 1 || review.rating > 5) {
        const error = "Rating must be a whole number between 1 and 5.";
        showToast(error, "error");
        return { ok: false, error };
      }
      try {
        await submitCustomerReviewOnApi({
          productId: review.productId,
          rating: review.rating,
          comment: trimmedComment,
        });
        showToast(
          "Review submitted! It will appear once verified and published.",
          "success"
        );
        return { ok: true, published: false };
      } catch (err) {
        if (
          err instanceof ApiClientError &&
          (err.status === 401 || err.code === "UNAUTHORIZED")
        ) {
          clearStoredCustomerAuthSession();
          setIsLoggedIn(false);
          setAccountEmail(null);
        }
        const error =
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to publish review on server (delivered order required).";
        showToast(error, "error");
        return { ok: false, error };
      }
    },
    [showToast]
  );

  const addSupportTicket = useCallback(
    async (ticket: {
      name: string;
      email: string;
      subject: string;
      orderId?: string;
      message: string;
    }): Promise<{ ok: boolean; ticket?: SupportTicket; error?: string }> => {
      if (!readStoredCustomerAuthSession()) {
        const error = "Please sign in to submit a support request.";
        showToast(error, "error");
        return { ok: false, error };
      }
      const trimmedSubject = ticket.subject.trim();
      const trimmedMessage = ticket.message.trim();
      if (trimmedSubject.length < 2 || trimmedSubject.length > 150) {
        const error = "Subject must be between 2 and 150 characters.";
        showToast(error, "error");
        return { ok: false, error };
      }
      if (trimmedMessage.length < 5 || trimmedMessage.length > 3000) {
        const error = "Message must be between 5 and 3000 characters.";
        showToast(error, "error");
        return { ok: false, error };
      }
      try {
        const serverTicket = await createSupportTicketOnApi({
          subject: trimmedSubject,
          message: trimmedMessage,
        });
        const savedTicket: SupportTicket = {
          id: serverTicket.id,
          name: ticket.name.trim() || profile.name,
          email: ticket.email.trim() || profile.email,
          subject: serverTicket.subject,
          orderId: ticket.orderId?.trim() || undefined,
          message: serverTicket.message,
          createdAt: serverTicket.createdAt
            ? new Date(serverTicket.createdAt).toLocaleString("en-IN", {
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })
            : "",
          status: serverTicket.status,
        };
        setTickets((prev) => {
          const next = [
            savedTicket,
            ...prev.filter((item) => item.id !== savedTicket.id),
          ];
          writeLS(accountStorageKey(STORAGE_KEYS.TICKETS, accountEmail), next);
          return next;
        });
        showToast(
          `Support ticket #${savedTicket.id} received. Studio Care will reply shortly.`
        );
        return { ok: true, ticket: savedTicket };
      } catch (err) {
        if (
          err instanceof ApiClientError &&
          (err.status === 401 || err.code === "UNAUTHORIZED")
        ) {
          clearStoredCustomerAuthSession();
          setIsLoggedIn(false);
          setAccountEmail(null);
        }
        const error =
          err instanceof Error && err.message.trim()
            ? err.message
            : "Unable to save support ticket on server.";
        showToast(error, "error");
        return { ok: false, error };
      }
    },
    [accountEmail, profile.email, profile.name, showToast]
  );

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
        serverCatalogue,
        inventoryStatus,
        getServerProductAvailability,
        v2Inventory,
        v2InventoryStatus,
        getServerV2SkuAvailability,
        wishlistIds,
        cart,
        addresses,
        orders,
        ordersStatus,
        ordersError,
        refreshOrders,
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
