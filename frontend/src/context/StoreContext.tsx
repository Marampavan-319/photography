"use client";



import { refreshBackendColleges, backendQuote, installBackendSessionSync, refreshAmbassadorPage, hydratePartnerPortal, backendSetAccountActive, verifyBackendAccountStatus, backendAmbassadorDirectory, backendTickets, backendCreateSupport, refreshBackendTickets, refreshCustomerAvatar, refreshBackendApplications, backendLoadCartCount, backendLoadCart, backendSaveCart, backendLoadCustomerState, backendSaveCustomerState, backendLoadReviews, backendSubmitReview, refreshBackendBusiness, backendBusinessNotifications, backendMarkNotificationsRead, flushBackendCustomerState, flushBackendCart, backendCartPhotoPath, refreshBackendInventory, backendAmbassadorCode, backendSignIn, backendSignInAmbassador, backendRegister, backendSignOut, backendProfile, backendUpdateProfile, backendAmbassadorExtras, backendUpdateAmbassadorExtras, backendApplications, backendSubmitApplication, backendSaveAvatar, backendOrders, restoreBackend, refreshBackendOrders, backendCheckout, currentBackendRole } from "@/lib/backend-v2";

import { usePathname } from "next/navigation";
import { repriceCart, currentCartPrice, resolveProductSubmissionRule, resolveComboSubmissionRequirements } from "@/lib/catalogue-pricing";
import { serializeGuestCart, restoreGuestCart, mergeGuestCheckoutCart } from "@/lib/guest-cart-storage";
import { getCartPhoto, replaceCartPhotoAt, type CartPhotoTarget } from "@/lib/cart-photo-selection";
import { customerPageResources, isPartnerRoute, CUSTOMER_POLL_MS, customerPollingDue, type CustomerDataResource } from "@/lib/customer-page-data";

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


  getProductById,

  resolveProductPrice,

} from "@/data/catalogue";

import {


  isProductPaused,

  listManufacturerCustomers,

  readProductStock,

  comboOptionStockKey,
  cartItemStockKey,

  productVariantStockKey,


  cleanupLegacyAuthenticationStorage,

} from "@/lib/portal-data";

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

  PROFILE: "mp_customer_profile_v1",

  AMB_APPLICATIONS: "mp_ambassador_applications_v1",

  NOTIFICATIONS: "mp_customer_notifications_v1",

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



interface ToastState {

  id: number;

  message: string;

  tone: "success" | "error" | "info";

}



interface StoreContextValue {

  hydrated: boolean;
  sessionReady: boolean;
  customerDataStatus: Record<CustomerDataResource, "idle"|"loading"|"ready"|"error">;
  loadCustomerResource: (resource: CustomerDataResource) => Promise<void>;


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
  directCheckoutItem: CartItem | null;
  pendingCartCheckout: boolean;
  stageGuestCheckout: () => boolean;

  addresses: SavedAddress[];

  orders: CustomerOrder[];

  reviews: ProductReview[];

  tickets: SupportTicket[];

  toast: ToastState | null;

  cartCount: number;

  wishlistCount: number;

  cartSubtotal: number;


  cartTotal: number;

  showToast: (message: string, tone?: "success" | "error" | "info") => void;

  dismissToast: () => void;

  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;

  registerCustomer: (data: {

    name: string;

    email: string;

    phone: string;

    password: string;

    referralCode?: string;

  }) => Promise<{ ok: boolean; error?: string }>;

  logout: () => void;

  updateProfile: (updated: Partial<CustomerProfile>) => Promise<{ok:boolean;error?:string}>;

  loginAmbassador: (

    email: string,

    password: string

  ) => Promise<{ ok: boolean; error?: string }>;

  logoutAmbassador: () => void;

  updateAmbassadorProfile: (updated: Partial<AmbassadorProfile>) => Promise<{ok:boolean;error?:string}>;

  loginManufacturer: (

    email: string,

    password: string

  ) => Promise<{ ok: boolean; error?: string }>;

  logoutManufacturer: () => void;

  resetManufacturerPassword: (params: {

    currentPassword: string;

    newPassword: string;

    confirmPassword: string;

  }) => Promise<{ ok: boolean; error?: string; message?: string }>;

  toggleCustomerStatus: (customerId: string) => Promise<{

    ok: boolean;

    error?: string;

  }>;

  toggleAmbassadorStatus: (ambassadorId: string) => Promise<{

    ok: boolean;

    error?: string;

  }>;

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

  }) => Promise<{

    ok: boolean;

    error?: string;

    application?: AmbassadorApplication;

  }>;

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

    uploadedPhotos?: UploadedPhotoGroup[],
    sourceWishlistKey?: string

  ) => { ok: boolean; error?: string };

  addToCart: (

    product: Product,

    qty?: number,

    options?: Record<string, string>,

    monogram?: string,

    uploadedPhoto?: UploadedCustomerPhoto,

    googleDriveLink?: string,

    uploadedPhotos?: UploadedPhotoGroup[],
    buyNow?: boolean

  ) => { ok: boolean; error?: string };

  addComboToCart: (params: {

    combo: ComboCollection;

    option: ComboOption;

    upgradeSelected?: boolean;

    uploadedPhotos: UploadedPhotoGroup[];

    qty?: number;
    buyNow?: boolean;

  }) => { ok: boolean; error?: string };

  updateCartQty: (cartItemId: string, delta: number) => void;
  replaceCartPhoto: (target: CartPhotoTarget, photo: UploadedCustomerPhoto) => Promise<{ok:true}|{ok:false; error:string}>;

  removeFromCart: (cartItemId: string) => void;

  clearCart: () => void;

  addAddress: (addr: Omit<SavedAddress, "id">) => Promise<string|null>;

  updateAddress: (id: string, addr: Partial<SavedAddress>) => Promise<boolean>;

  deleteAddress: (id: string) => Promise<boolean>;

  setDefaultAddress: (id: string) => Promise<boolean>;

  placeOrder: (params: {

    customerName: string;

    customerEmail: string;

    customerPhone: string;

    deliveryAddress: string;

    deliveryNotes?: string;

    paymentMethod: string;

  }, buyNow?: boolean) => Promise<CustomerOrder | null>;

  advanceOrderStage: (orderId: string) => void;

  addReview: (review: {

    productId: string;

    productName: string;

    author: string;

    city?: string;

    rating: number;

    comment: string;

  }) => Promise<void>;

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



function loadGuestCart(): CartItem[] {
  const key=accountStorageKey(STORAGE_KEYS.CART,null);
  const raw=readLS<unknown>(key,[]);
  const restored=restoreGuestCart(raw);
  const sanitized=serializeGuestCart(restored);
  // Migrate existing guest carts once: keep selections but discard cached prices and sensitive remnants.
  if(JSON.stringify(raw)!==JSON.stringify(sanitized))writeLS(key,sanitized);
  return restored;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {

  const pathname = usePathname() || "/";
  useEffect(()=>{if(pathname==="/apply-ambassador"||(pathname.startsWith("/admin/")&&!/^\/admin\/(login|dashboard)\/?$/.test(pathname)))void refreshBackendColleges().catch(()=>{});},[pathname]);
  const [hydrated, setHydrated] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [customerDataStatus, setCustomerDataStatus] = useState<Record<CustomerDataResource,"idle"|"loading"|"ready"|"error">>({inventory:"idle",orders:"idle",tickets:"idle",applications:"idle",avatar:"idle",cart:"idle"});
  const resourceEpoch=useRef(0);
  const resourceRequests=useRef(new Map<CustomerDataResource,Promise<void>>());
  const [remoteCartCount,setRemoteCartCount]=useState(0);
  const cartCountOwner=useRef<string|null>(null);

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
  // Buy Now stays separate from the saved cart and in memory only.
  const [directCheckout, setDirectCheckout] = useState<{item: CartItem; owner: string | null} | null>(null);
  const directCheckoutItem = directCheckout && (directCheckout.owner === null || (isLoggedIn && directCheckout.owner === profile.id)) ? directCheckout.item : null;
  // Stage the whole guest cart only when checkout is requested; personal photos
  // and Drive links remain in memory until a customer owns the saved cart.
  const pendingCartRef=useRef<{items:CartItem[];owner:string|null}|null>(null);
  const [pendingCartCheckout,setPendingCartCheckout]=useState(false);
  const clearPendingCart=useCallback(()=>{pendingCartRef.current=null;setPendingCartCheckout(false);},[]);
  const cartCurrent=useRef<CartItem[]>([]);
  const stageGuestCheckout=useCallback(()=>{
    if(currentBackendRole()==="customer"||!cartCurrent.current.length)return false;
    pendingCartRef.current={items:[...cartCurrent.current],owner:null};
    setPendingCartCheckout(true);setDirectCheckout(null);return true;
  },[]);
  const cartCheckout=useRef(false);
  const cartRevision=useRef(0);
  const cartLoadRef = useRef<{owner:string;status:"loading"|"ready"|"failed"}|null>(null);

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);

  const [orders, setOrders] = useState<CustomerOrder[]>([]);

  const [reviews, setReviews] = useState<ProductReview[]>([]);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [toast, setToast] = useState<ToastState | null>(null);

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







  const stateLocal=useRef<{owner:string;status:"loading"|"ready"|"error";wishlist:string[];addresses:SavedAddress[];revision:number}|null>(null);
  const cartDirty=useRef(false);
  const loadCustomerState=useCallback(async(owner:string,email:string,force=false)=>{
    const old=stateLocal.current;
    if(old?.owner===owner&&(old.status==="loading"||(!force&&old.status==="ready")))return;
    if(force&&old?.owner===owner&&old.status==="ready")await flushBackendCustomerState().catch(()=>{});
    const epoch=resourceEpoch.current,attempt={owner,status:"loading" as "loading"|"ready"|"error",wishlist:old?.owner===owner?old.wishlist:[],addresses:old?.owner===owner?old.addresses:[],revision:0};
    stateLocal.current=attempt;
    try{
      const server=await backendLoadCustomerState();
      if(resourceEpoch.current!==epoch||stateLocal.current!==attempt||backendProfile()?.id!==owner)return;
      const wk=accountStorageKey(STORAGE_KEYS.WISHLIST,email),ak=accountStorageKey(STORAGE_KEYS.ADDRESSES,email);
      const localWish=readLS<string[]>(wk,[]),localAddresses=readLS<SavedAddress[]>(ak,[]);
      const wishlist=[...new Set([...server.wishlist,...(Array.isArray(localWish)?localWish.filter(x=>typeof x==="string"):[])])];
      const addresses=[...server.addresses,...(Array.isArray(localAddresses)?localAddresses.filter(x=>x&&typeof x.id==="string"&&!server.addresses.some(a=>a.id===x.id)):[])];
      if(addresses.filter(a=>a.isDefault).length>1){const first=addresses.findIndex(a=>a.isDefault);addresses.forEach((a,i)=>{addresses[i]={...a,isDefault:i===first};});}
      const needsMerge=JSON.stringify(wishlist)!==JSON.stringify(server.wishlist)||JSON.stringify(addresses)!==JSON.stringify(server.addresses);
      if(needsMerge)await backendSaveCustomerState({wishlist,addresses});
      if(resourceEpoch.current!==epoch||stateLocal.current!==attempt||backendProfile()?.id!==owner)return;
      window.localStorage.removeItem(wk);window.localStorage.removeItem(ak);
      attempt.status="ready";attempt.wishlist=wishlist;attempt.addresses=addresses;setWishlistIds(wishlist);setAddresses(addresses);
    }catch{if(stateLocal.current===attempt)attempt.status="error";}
  },[]);
  useEffect(()=>{const sync=()=>{if(document.visibilityState==="hidden"||currentBackendRole()!=="customer")return;const p=backendProfile();if(p){void loadCustomerState(p.id,p.email.toLowerCase(),true);void refreshBackendBusiness(true).catch(()=>{});}};window.addEventListener("focus",sync);document.addEventListener("visibilitychange",sync);return()=>{window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync);};},[loadCustomerState]);
  const loadCustomerCart = useCallback(async(owner:string):Promise<void> => {
    const previous=cartLoadRef.current;
    if(previous?.owner===owner&&previous.status==="loading")return;
    if(previous?.owner===owner&&previous.status==="ready"){
      if(cartDirty.current){await backendSaveCart(cartCurrent.current);cartDirty.current=false;}
      return;
    }
    const attempt:{owner:string;status:"loading"|"ready"|"failed"}={owner,status:"loading"};cartLoadRef.current=attempt;
    try{
      const lines=await backendLoadCart();
      if(cartLoadRef.current!==attempt||currentBackendRole()!=="customer"||backendProfile()?.id!==owner)return;
      const key=accountStorageKey(STORAGE_KEYS.CART,backendProfile()!.email.toLowerCase());
      const local=readLS<CartItem[]|null>(key,null);
      // Merge only previously absent legacy items. The server wins conflicts.
      const merged=[...lines,...(Array.isArray(local)?local.filter(item=>item&&typeof item.cartItemId==="string"&&!lines.some(remote=>remote.cartItemId===item.cartItemId)):[])];
      const pending=pendingCartRef.current;
      let next=merged;
      if(pending?.owner===owner){
        await refreshBackendInventory();
        if(cartLoadRef.current!==attempt||backendProfile()?.id!==owner||pendingCartRef.current!==pending)return;
        // Keep the account's existing cart and every configured guest item.
        // Checkout still validates live quantities, prices and photo requirements.
        next=mergeGuestCheckoutCart(merged,pending.items).map(item=>{
          const price=currentCartPrice(item);
          return Number.isFinite(price)?{...item,price}:item;
        });
      }
      // A failed save remains retryable, and repeated saves never duplicate a cart ID.
      if(next.length!==lines.length)await backendSaveCart(next);
      if(cartLoadRef.current===attempt&&backendProfile()?.id===owner){
        cartCurrent.current=repriceCart(next);setCart(cartCurrent.current);
        if(pending?.owner===owner&&pendingCartRef.current===pending){
          const ids=new Set(pending.items.map(item=>item.cartItemId));
          const remaining=loadGuestCart().filter(item=>!ids.has(item.cartItemId));
          writeLS(accountStorageKey(STORAGE_KEYS.CART,null),serializeGuestCart(remaining));
          clearPendingCart();
        }
        window.localStorage.removeItem(key);window.localStorage.removeItem(key+":pending");attempt.status="ready";cartDirty.current=false;
      }
    }catch(error){if(cartLoadRef.current===attempt&&backendProfile()?.id===owner){attempt.status="failed";throw error;}}
  },[clearPendingCart]);

  const loadCustomerData=useCallback((email:string|null)=>{
    const normalizedEmail=email?.trim().toLowerCase()||null,customer=backendProfile();
    if(normalizedEmail&&currentBackendRole()==="customer"&&customer?.email.toLowerCase()===normalizedEmail){
      setProfile(customer);
      if(stateLocal.current?.owner!==customer.id){setWishlistIds([]);setAddresses([]);}
      void loadCustomerState(customer.id,normalizedEmail);void refreshBackendBusiness().catch(()=>{});
      if(cartLoadRef.current?.owner!==customer.id){cartLoadRef.current=null;cartDirty.current=false;cartCurrent.current=[];setCart([]);}
    }else{
      stateLocal.current=null;setProfile(EMPTY_CUSTOMER_PROFILE);setWishlistIds(readLS<string[]>(accountStorageKey(STORAGE_KEYS.WISHLIST,null),[]));setAddresses([]);
      cartLoadRef.current=null;cartDirty.current=false;cartCurrent.current=loadGuestCart();setCart(cartCurrent.current);
    }
    setOrders(currentBackendRole()==="customer"?backendOrders():[]);
    setTickets(currentBackendRole()==="customer"?backendTickets():[]);
  },[loadCustomerState]);

  useEffect(() => {

    const id = window.setTimeout(() => {

      cleanupLegacyAuthenticationStorage();



      void restoreBackend().then(r=>{

        if(r==="customer"){const p=backendProfile();if(p){setAccountEmail(p.email);loadCustomerData(p.email);setProfile(p);setOrders(backendOrders());setIsLoggedIn(true);}}
        if(r===null&&!isPartnerRoute(window.location.pathname))loadCustomerData(null);
        if(r==="manufacturer"){setIsManufacturerLoggedIn(true);setManufacturerEmail(backendProfile()?.email || "");}
        if(r==="ambassador"){const p=backendProfile();if(p){setIsAmbassadorLoggedIn(true);setAmbassadorProfile({...DEFAULT_AMBASSADOR_PROFILE,...p,...backendAmbassadorExtras(),referralCode:backendAmbassadorCode(),status:"Active"});}}

      }).catch(e=>showToast((e as Error).message,"error")).finally(()=>setSessionReady(true));

      const referralFromUrl = new URLSearchParams(window.location.search).get("ref");

      if (referralFromUrl) window.localStorage.setItem("mp_pending_referral_v1", referralFromUrl.trim());

      setCustomers(listManufacturerCustomers());

      setIsAmbassadorLoggedIn(currentBackendRole()==="ambassador");

      setAmbassadorProfile(

        DEFAULT_AMBASSADOR_PROFILE

      );



      setAmbassadors(backendAmbassadorDirectory().map(a=>({...DEFAULT_AMBASSADOR_PROFILE,...a,status:a.active?"Active":"Inactive",registeredAt:a.approvedAt})));

      setAmbassadorApplications(backendApplications());

      setCustomerNotifications(

        backendBusinessNotifications().filter(n=>n.recipient_role==="customer").map(n=>({id:n.id,recipientEmail:backendProfile()?.email||"",title:n.title,message:n.message,type:"info" as const,createdAt:n.created_at,read:!!n.read_at}))

      );

      setIsManufacturerLoggedIn(currentBackendRole() === "manufacturer");
      setManufacturerEmail(currentBackendRole() === "manufacturer" ? backendProfile()?.email || "" : "");

      setHydrated(true);

    }, 0);

    return () => window.clearTimeout(id);

  }, [loadCustomerData, showToast]);



  // Requests are scoped to the visible page, never the entire customer account.
  const loadCustomerResource=useCallback((resource:CustomerDataResource):Promise<void>=>{
    const existing=resourceRequests.current.get(resource);
    if(existing)return existing;
    const owner=backendProfile()?.id,epoch=resourceEpoch.current;
    if(resource!=="inventory"&&(currentBackendRole()!=="customer"||!owner))return Promise.resolve();
    setCustomerDataStatus(old=>old[resource]==="ready"?old:({...old,[resource]:"loading"}));
    const work=(async()=>{
      try{
        switch(resource){
          case "inventory":await refreshBackendInventory();break;
          case "orders":await refreshBackendOrders();break;
          case "tickets":await refreshBackendTickets();break;
          case "applications":await refreshBackendApplications();break;
          case "avatar":await refreshCustomerAvatar();break;
          case "cart":await loadCustomerCart(owner!);break;
        }
        if(resourceEpoch.current===epoch)setCustomerDataStatus(old=>({...old,[resource]:"ready"}));
      }catch(error){
        if(resourceEpoch.current===epoch)setCustomerDataStatus(old=>old[resource]==="ready"?old:({...old,[resource]:"error"}));
        throw error;
      }
    })();
    resourceRequests.current.set(resource,work);
    void work.finally(()=>{if(resourceRequests.current.get(resource)===work)resourceRequests.current.delete(resource);}).catch(()=>{});
    return work;
  },[loadCustomerCart]);

  useEffect(()=>{
    if(!sessionReady||isPartnerRoute(pathname))return;
    const resources=customerPageResources(pathname,isLoggedIn);
    let active = true;
    queueMicrotask(() => { if (active) for (const resource of resources) void loadCustomerResource(resource).catch(()=>{}); });
    // The header needs only a count, not signed photo URLs or full cart hydration.
    if(!resources.includes("cart")&&isLoggedIn&&currentBackendRole()==="customer"&&cartLoadRef.current?.status!=="ready"&&cartCountOwner.current!==backendProfile()?.id){
      const epoch=resourceEpoch.current,owner=backendProfile()?.id;
      cartCountOwner.current=owner??null;
      void backendLoadCartCount().then(count=>{
        if(resourceEpoch.current===epoch&&backendProfile()?.id===owner)setRemoteCartCount(count);
      }).catch(()=>{if(resourceEpoch.current===epoch)cartCountOwner.current=null;});
    }
    return () => { active = false; };
  },[pathname,isLoggedIn,accountEmail,sessionReady,loadCustomerResource]);

  useEffect(() => {

    const refreshCustomerData = (event: Event) => {

      if(currentBackendRole()==="customer" && backendProfile()) setProfile(backendProfile()!);



      // Keep every customer-owned feature in sync when another portal or tab

      // changes the browser-side records.

      if(currentBackendRole()!=="customer")setWishlistIds(readLS<string[]>(accountStorageKey(STORAGE_KEYS.WISHLIST,null),[]));

      // Backend refreshes must not replace a server-restored cart with stale
      // local storage. Still allow actual cart changes from another tab.
      if(currentBackendRole()!=="customer" && event instanceof StorageEvent &&
         (event.key===null||event.key===accountStorageKey(STORAGE_KEYS.CART,null))){
        cartCurrent.current=loadGuestCart();
        setCart(cartCurrent.current);
      }

      if(event.type==="mp-portal-data-updated" && cartCurrent.current.some(item=>!Object.is(item.price,currentCartPrice(item)))) { cartCurrent.current=repriceCart(cartCurrent.current);setCart(cartCurrent.current); }
      if(currentBackendRole()!=="customer")setAddresses([]);

      setOrders(

        currentBackendRole()==="customer" ? backendOrders() : []

      );

      setTickets(

        currentBackendRole()==="customer"?backendTickets():[]

      );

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
      setCustomers(listManufacturerCustomers());



      setAmbassadorApplications(backendApplications());

      setCustomerNotifications(

        backendBusinessNotifications().filter(n=>n.recipient_role==="customer").map(n=>({id:n.id,recipientEmail:backendProfile()?.email||"",title:n.title,message:n.message,type:"info" as const,createdAt:n.created_at,read:!!n.read_at}))

      );



      setAmbassadors(backendAmbassadorDirectory().map(a=>({...DEFAULT_AMBASSADOR_PROFILE,...a,status:a.active?"Active":"Inactive",registeredAt:a.approvedAt})));

    };

    window.addEventListener("mp-portal-data-updated", refreshSharedAccounts);

    window.addEventListener("storage", refreshSharedAccounts);

    return () => {

      window.removeEventListener("mp-portal-data-updated", refreshSharedAccounts);

      window.removeEventListener("storage", refreshSharedAccounts);

    };

  }, []);



  const dismissToast = useCallback(() => setToast(null), []);





  const commitCart=useCallback((change:(previous:CartItem[])=>CartItem[])=>{
    if(cartCheckout.current)return Promise.resolve(false);
    const next=change(cartCurrent.current);cartCurrent.current=next;setCart(next);
    const owner=backendProfile()?.id;
    if(currentBackendRole()!=="customer"||!owner){
      // Guest persistence contains selection identifiers only, never prices or uploaded personal data.
      writeLS(accountStorageKey(STORAGE_KEYS.CART,null),serializeGuestCart(next));return Promise.resolve(true);
    }
    const revision=++cartRevision.current,epoch=resourceEpoch.current;cartDirty.current=true;
    return backendSaveCart(next).then(()=>{const same=resourceEpoch.current===epoch&&backendProfile()?.id===owner;if(same&&cartRevision.current===revision)cartDirty.current=false;return same;}).catch(()=>{if(resourceEpoch.current===epoch&&cartRevision.current===revision)showToast("Cart changes not saved. Retry before leaving this page.","error");return false;});
  },[showToast]);

  const commitState=useCallback(async(...args: [field:"wishlist",change:(prev:string[])=>string[]] | [field:"addresses",change:(prev:SavedAddress[])=>SavedAddress[]])=>{
    const [field,change]=args;
    const owner=backendProfile()?.id,email=backendProfile()?.email.toLowerCase();
    if(currentBackendRole()!=="customer"||!owner||!email){
      if(field==="wishlist"){setWishlistIds(prev=>{const next=change(prev);writeLS(accountStorageKey(STORAGE_KEYS.WISHLIST,null),next);return next;});return true;}
      showToast("Sign in to save delivery addresses.","info");return false;
    }
    const state=stateLocal.current;
    if(!state||state.owner!==owner||state.status!=="ready"){void loadCustomerState(owner,email).catch(()=>{});showToast("Your saved details are loading. Please retry.","info");return false;}
    const revision=++state.revision;
    if(field==="wishlist"){
      const previous=state.wishlist,next=change(previous);
      state.wishlist=next;setWishlistIds(next);
      try{await backendSaveCustomerState({wishlist:next});return true;}catch{
        if(stateLocal.current===state&&state.revision===revision){state.wishlist=previous;setWishlistIds(previous);showToast("Could not save your changes. Please retry.","error");}
        return false;
      }
    }
    const previous=state.addresses,next=change(previous);
    state.addresses=next;setAddresses(next);
    try{await backendSaveCustomerState({addresses:next});return true;}catch{
      if(stateLocal.current===state&&state.revision===revision){state.addresses=previous;setAddresses(previous);showToast("Could not save your changes. Please retry.","error");}
      return false;
    }
  },[loadCustomerState,showToast]);

  const ensureCustomerCartReady = useCallback(()=>{
    if(cartCheckout.current){showToast("Checkout is in progress.","info");return false;}
    if(currentBackendRole()!=="customer")return true;
    const owner=backendProfile()?.id;
    if(!owner)return false;
    const load=cartLoadRef.current;
    if(load?.owner===owner&&load.status==="ready")return true;
    void loadCustomerResource("cart").catch(()=>{});
    showToast("Your saved cart is loading. Please try again shortly.","info");
    return false;
  },[loadCustomerResource,showToast]);

  const login = useCallback(async (email: string,password: string) => {

    try { const p=await backendSignIn(email,password,"customer"); setAccountEmail(p.email); loadCustomerData(p.email); setProfile(p); setDirectCheckout(draft=>draft && (draft.owner===null||draft.owner===p.id)?{...draft,owner:p.id}:null); if(pendingCartRef.current?.owner===null)pendingCartRef.current={...pendingCartRef.current,owner:p.id}; setOrders(backendOrders()); setIsLoggedIn(true);setSessionReady(true); return {ok:true}; }

    catch(e){return {ok:false,error:(e as Error).message};}

  },[loadCustomerData]);

  const registerCustomer=useCallback(async(data:{name:string;email:string;phone:string;password:string;referralCode?:string})=>{

    try { const referral=normalizeReferralCode(data.referralCode??""); const p=await backendRegister(data.email,data.password,data.name,data.phone,referral); window.localStorage.removeItem("mp_pending_referral_v1"); setAccountEmail(p.email); loadCustomerData(p.email);setProfile(p);setDirectCheckout(draft=>draft && (draft.owner===null||draft.owner===p.id)?{...draft,owner:p.id}:null);if(pendingCartRef.current?.owner===null)pendingCartRef.current={...pendingCartRef.current,owner:p.id};setOrders(backendOrders());setIsLoggedIn(true);setSessionReady(true);return {ok:true};}

    catch(e){return {ok:false,error:(e as Error).message};}

  },[loadCustomerData]);

  const logout=useCallback(()=>{void Promise.allSettled([flushBackendCart(),flushBackendCustomerState()]).then(()=>backendSignOut()).then(()=>{setIsLoggedIn(false);setAccountEmail(null);loadCustomerData(null);});},[loadCustomerData]);



  const updateProfile = useCallback(async (updated: Partial<CustomerProfile>): Promise<{ok:boolean;error?:string}> => {
    try {
      if(currentBackendRole()!=="customer")throw Error("Customer sign-in required.");
      if(updated.email!==undefined&&updated.email.trim().toLowerCase()!==backendProfile()?.email.toLowerCase())throw Error("Email changes require verified authentication.");
      const next=await backendUpdateProfile(updated);
      setProfile(next);
      showToast("Profile details saved to your account.");
      return {ok:true};
    } catch(error){return {ok:false,error:(error as Error).message};}
  },[showToast]);

  const loginAmbassador=useCallback(async(email:string,password:string)=>{

    try{const p=await backendSignInAmbassador(email,password);setIsAmbassadorLoggedIn(true);setAmbassadorProfile({...DEFAULT_AMBASSADOR_PROFILE,...p,...backendAmbassadorExtras(),referralCode:backendAmbassadorCode(),status:"Active"});return {ok:true};}

    catch(e){return {ok:false,error:(e as Error).message};}

  },[]);





  const logoutAmbassador = useCallback(() => {

    setIsAmbassadorLoggedIn(false);void backendSignOut();

    showToast("Signed out of Ambassador Portal.", "info");

  }, [showToast]);



  const updateAmbassadorProfile = useCallback(async (updated: Partial<AmbassadorProfile>): Promise<{ok:boolean;error?:string}> => {
    try {
      if(currentBackendRole()!=="ambassador")throw Error("Ambassador sign-in required.");
      const p=await backendUpdateProfile(updated);
      const extras=await backendUpdateAmbassadorExtras(updated);
      setAmbassadorProfile(prev=>({...prev,...p,...extras,referralCode:backendAmbassadorCode()}));
      return {ok:true};
    } catch(error){return {ok:false,error:(error as Error).message};}
  },[]);

  const loginManufacturer = useCallback(async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const p = await backendSignIn(email, password, "manufacturer");
      setIsManufacturerLoggedIn(true);
      setManufacturerEmail(p.email);
      return { ok: true };
    } catch (error) { return { ok: false, error: (error as Error).message }; }
  }, []);



  const logoutManufacturer = useCallback(() => {
    void backendSignOut();
    setIsManufacturerLoggedIn(false);
    setManufacturerEmail("");
    showToast("Signed out of Manufacturer Team.", "info");
  }, [showToast]);

  const resetManufacturerPassword = useCallback(async (_params: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<{ ok: boolean; error?: string; message?: string }> => {
    return { ok: false, error: "Password changes require secure backend account management." };
  }, []);

  const toggleCustomerStatus = useCallback(async (id:string):Promise<{ok:boolean;error?:string}>=>{
    try{const p=customers.find(c=>c.id===id);if(!p)throw Error("Customer not found.");await backendSetAccountActive("customer",id,p.status!=="Active");return {ok:true};}catch(error){return {ok:false,error:(error as Error).message};}
  },[customers]);

  const toggleAmbassadorStatus = useCallback(async (id:string):Promise<{ok:boolean;error?:string}>=>{
    try{const p=ambassadors.find(a=>a.id===id);if(!p)throw Error("Ambassador not found.");await backendSetAccountActive("ambassador",id,p.status!=="Active");return {ok:true};}catch(error){return {ok:false,error:(error as Error).message};}
  },[ambassadors]);

  const submitAmbassadorApplication = useCallback(async (data: {
    fullName:string;email:string;phone:string;college?:string;pincode?:string;isCustomCollege?:boolean;avatarUrl?:string;socialLinks:string;reason:string;experience?:string;
  }):Promise<{ok:boolean;error?:string;application?:AmbassadorApplication}> => {
    try{
      const p=backendProfile(),college=data.college?.trim()||"",pincode=data.pincode?.trim()||"";
      if(currentBackendRole()!=="customer"||!p||p.email.toLowerCase()!==data.email.trim().toLowerCase())throw Error("Use your signed-in customer email.");
      if(data.fullName.trim().length<2||data.phone.trim().length<7||!college||!/^\d{6}$/.test(pincode)||!data.socialLinks.trim()||data.reason.trim().length<10)throw Error("Check all required application details.");
      if(data.avatarUrl?.startsWith("data:")){const avatarUrl=await backendSaveAvatar(data.avatarUrl);setProfile(old=>({...old,avatarUrl}));}
      const app=await backendSubmitApplication({...data,college,pincode});
      setAmbassadorApplications(backendApplications());
      showToast("Ambassador application submitted to the Admin Team for review.");
      return {ok:true,application:app};
    }catch(error){return {ok:false,error:(error as Error).message};}
  },[showToast]);

  const reviewAmbassadorApplication = useCallback(
    (_applicationId:string,_decision:"Approved"|"Rejected",_reviewNotes?:string):{ok:boolean;error?:string}=>({ok:false,error:"Application review requires a verified backend operation. No changes were saved."}),[]
  );



  const getCustomerApplicationStatus = useCallback(

    (email: string) => {

      const normalized = email.trim().toLowerCase();

      const history = ambassadorApplications.filter(

        (a) => a.email.toLowerCase() === normalized

      );

      const isActiveAmb = currentBackendRole()==="ambassador" && backendProfile()?.email.toLowerCase()===normalized;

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

    [ambassadorApplications]

  );



  const markNotificationsReadForEmail=useCallback((email:string)=>{if(currentBackendRole()==="customer"&&backendProfile()?.email.toLowerCase()===email.trim().toLowerCase())void backendMarkNotificationsRead().catch(()=>{});},[]);



  const isWishlisted=useCallback((productId:string)=>wishlistIds.includes(productId),[wishlistIds]);
  const toggleWishlist = useCallback(

    (productId: string) => {

      commitState("wishlist",(prev:string[])=>prev.includes(productId)?prev.filter(id=>id!==productId):[productId,...prev]);

    },

    [commitState]

  );



  const removeFromWishlist = useCallback(

    (productId: string) => {

      const prod = getProductById(productId);

      commitState("wishlist",(prev:string[])=>prev.filter(id=>id!==productId));

      showToast(`Removed ${prod?.name ?? "item"} from Wishlist.`, "info");

    },

    [showToast, commitState]

  );



  const addToCart = useCallback(

    (

      product: Product,

      qty = 1,

      options?: Record<string, string>,

      monogram?: string,

      uploadedPhoto?: UploadedCustomerPhoto,

      googleDriveLink?: string,

      uploadedPhotos?: UploadedPhotoGroup[],
      buyNow = false

    ): { ok: boolean; error?: string } => {

      if(!ensureCustomerCartReady())return {ok:false,error:"Your saved cart is loading. Please try again shortly."};
      const cart=cartCurrent.current;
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

      const alreadyInCart = buyNow ? 0 : cart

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



      const submissionRule=resolveProductSubmissionRule(product,resolvedOptions);if(!submissionRule){const error='Product submission rules unavailable. Please refresh.';showToast(error,'error');return {ok:false,error};}
      const usesDriveLink = requiresGoogleDriveLink(product,resolvedOptions);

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

      if (!Number.isFinite(priceInfo.price)) { const error="Current price is unavailable. Please retry.";showToast(error,"error");return {ok:false,error}; }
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



      const newItem: CartItem = {
        cartItemId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

      if (buyNow) {
        clearPendingCart();
        setDirectCheckout({item: newItem, owner: currentBackendRole() === "customer" ? backendProfile()?.id ?? null : null});
        return { ok: true };
      }


      commitCart((prev) => {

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


          next = [newItem, ...prev];

        }



        return next;

      });



      showToast(

        usesDriveLink

          ? `Added ${product.name} with your Google Drive link to Shopping Cart.`

          : `Added ${product.name} with your photo${requiredPhotoCount > 1 ? "s" : ""} to Shopping Cart.`

      );

      return { ok: true };

    },

    [showToast, ensureCustomerCartReady, commitCart, clearPendingCart]

  );



  const addComboToCart = useCallback(

    ({

      combo,

      option,

      upgradeSelected = false,

      uploadedPhotos,

      qty = 1,
      buyNow = false,

    }: {

      combo: ComboCollection;

      option: ComboOption;

      upgradeSelected?: boolean;

      uploadedPhotos: UploadedPhotoGroup[];

      qty?: number;
      buyNow?: boolean;

    }): { ok: boolean; error?: string } => {

      if(!ensureCustomerCartReady())return {ok:false,error:"Your saved cart is loading. Please try again shortly."};
      const cart=cartCurrent.current;
      const comboStockKey = comboOptionStockKey(combo.slug, option.id, Boolean(upgradeSelected && option.upgradeOption));
      if (!Number.isInteger(qty) || qty < 1) return {ok:false,error:"Select a valid bundle quantity."};

      if (isProductPaused(comboStockKey)) {

        const error = "This combo variant is temporarily unavailable. Please choose another option.";

        showToast(error, "error");

        return { ok: false, error };

      }

      const availableStock = readProductStock()[comboStockKey] ?? 0;

      const alreadyInCart = buyNow ? 0 : cart.filter((item) => cartItemStockKey(item) === comboStockKey).reduce((sum, item) => sum + item.qty, 0);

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



      const submissionRequirements=resolveComboSubmissionRequirements(combo,option,Boolean(upgradeSelected&&option.upgradeOption));
      if(!submissionRequirements.length){const error='Combo submission rules unavailable. Please refresh.';showToast(error,'error');return {ok:false,error};}
      for (const req of submissionRequirements) {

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
      if (!Number.isFinite(unitPrice)) { const error="Current price is unavailable. Please retry.";showToast(error,"error");return {ok:false,error}; }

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


      if(buyNow){clearPendingCart();setDirectCheckout({item:newItem,owner:currentBackendRole()==="customer" ? backendProfile()?.id ?? null : null});return {ok:true};}
      commitCart((prev)=>{
        const next = [newItem, ...prev];



        return next;

      });



      showToast(`Added ${displayTitle} with all required photos to Cart.`);

      return { ok: true };

    },

    [showToast, ensureCustomerCartReady, commitCart, clearPendingCart]

  );



  const moveWishlistToCart = useCallback(

    (

      productId: string,

      options?: Record<string, string>,

      monogram?: string,

      uploadedPhoto?: UploadedCustomerPhoto,

      googleDriveLink?: string,

      uploadedPhotos?: UploadedPhotoGroup[],
      sourceWishlistKey?: string

    ): { ok: boolean; error?: string } => {

      const product = getProductById(productId);

      if (!product) return { ok: false, error: "Product not found." };

      const res = addToCart(product, 1, options, monogram, uploadedPhoto, googleDriveLink, uploadedPhotos);

      if (!res.ok) return res;

      commitState("wishlist",(prev:string[])=>prev.filter(id=>id!==(sourceWishlistKey??productId)));

      showToast(`Moved ${product.name} to your Shopping Cart.`);

      return { ok: true };

    },

    [addToCart, showToast, commitState]

  );



  const replaceCartPhoto = useCallback(async(target:CartPhotoTarget, photo:UploadedCustomerPhoto):Promise<{ok:true}|{ok:false;error:string}> => {
    if(!sessionReady || !ensureCustomerCartReady())return {ok:false,error:"Your cart is not ready. Please try again."};
    const original=getCartPhoto(cartCurrent.current,target);
    if(!original)return {ok:false,error:"This uploaded photo is no longer in your cart."};
    if(photo.backendPath || !/^data:image\/(jpeg|png|webp);base64,/i.test(photo.dataUrl))return {ok:false,error:"Please choose a valid JPG, PNG or WebP photo."};
    const epoch=resourceEpoch.current,owner=currentBackendRole()==="customer"?backendProfile()?.id:null;
    const stillCurrent=()=>resourceEpoch.current===epoch && (currentBackendRole()==="customer"?backendProfile()?.id:null)===owner;
    let replacement=photo;
    try {
      if(owner) replacement={...photo,backendPath:await backendCartPhotoPath(photo)};
      // Upload first. Never overwrite an item that changed while uploading or after a session change.
      if(!stillCurrent() || cartCheckout.current || getCartPhoto(cartCurrent.current,target)!==original)return {ok:false,error:"Your cart changed. Please reopen the photo and try again."};
      const saved=await commitCart(lines=>replaceCartPhotoAt(lines,target,replacement));
      if(!saved){
        if(stillCurrent() && !cartCheckout.current && getCartPhoto(cartCurrent.current,target)===replacement)await commitCart(lines=>replaceCartPhotoAt(lines,target,original));
        return {ok:false,error:"Could not confirm the replacement. Please retry before checkout."};
      }
      showToast("Photo replaced.","success");return {ok:true};
    }catch{return {ok:false,error:"Could not upload the replacement. Your previous photo was not changed."};}
  },[sessionReady,ensureCustomerCartReady,commitCart,showToast]);

  const updateCartQty = useCallback((cartItemId: string, delta: number) => {

    if(!ensureCustomerCartReady())return;
    commitCart((prev) => {

      const next = prev.map((item) => {

        if (item.cartItemId !== cartItemId) return item;

        const nextQty = Math.max(1, item.qty + delta);
        if (nextQty > item.qty) {
          const sku=cartItemStockKey(item);
          const total=prev.filter(other=>cartItemStockKey(other)===sku).reduce((sum,other)=>sum+other.qty,0);
          if(isProductPaused(sku)||total-item.qty+nextQty>(readProductStock()[sku]??0)) return item;
        }

        return { ...item, qty: nextQty };

      });



      return next;

    });

  }, [ensureCustomerCartReady,commitCart]);



  const removeFromCart = useCallback(

    (cartItemId: string) => {

      if(!ensureCustomerCartReady())return;
      commitCart((prev) => {

        const target = prev.find((i) => i.cartItemId === cartItemId);

        const next = prev.filter((i) => i.cartItemId !== cartItemId);



        if (target) {

          showToast(`Removed ${target.name} from cart.`, "info");

        }

        return next;

      });

    },

    [showToast, ensureCustomerCartReady, commitCart]

  );



  const clearCart = useCallback(() => {

    if(!ensureCustomerCartReady())return;
    commitCart(()=>[]);

  }, [ensureCustomerCartReady,commitCart]);



  const addAddress = useCallback(

    async (addr: Omit<SavedAddress, "id">) => {
      const id = "addr-" + crypto.randomUUID();

      const ok=await commitState("addresses", (prev: SavedAddress[]) => {

        const base = addr.isDefault

          ? prev.map((a) => ({ ...a, isDefault: false }))

          : prev;

        const next: SavedAddress[] = [

          ...base,

          { ...addr, id },

        ];

        return next;
      });

      if(!ok)return null;showToast("Delivery address added.");
      return id;

    },

    [showToast, commitState]

  );



  const updateAddress = useCallback(

    async (id: string, addr: Partial<SavedAddress>) => {

      const ok=await commitState("addresses", (prev: SavedAddress[]) => {

        const next = prev.map((a) => {

          if (addr.isDefault) {

            return a.id === id ? { ...a, ...addr, isDefault: true } : { ...a, isDefault: false };

          }

          return a.id === id ? { ...a, ...addr } : a;

        });

        return next;
      });

      if(ok)showToast("Address updated.");return ok;

    },

    [showToast, commitState]

  );



  const deleteAddress = useCallback(

    async (id: string) => {

      const ok=await commitState("addresses", (prev: SavedAddress[]) => {

        const filtered = prev.filter((a) => a.id !== id);

        if (filtered.length > 0 && !filtered.some((a) => a.isDefault)) {

          filtered[0] = { ...filtered[0], isDefault: true };

        }

        return filtered;
      });

      if(ok)showToast("Address removed.", "info");return ok;

    },

    [showToast, commitState]

  );



  const setDefaultAddress = useCallback(

    async (id: string) => {

      const ok=await commitState("addresses", (prev: SavedAddress[]) => {

        const next = prev.map((a) => ({ ...a, isDefault: a.id === id }));

        return next;
      });

      if(ok)showToast("Default delivery address updated.");return ok;

    },

    [showToast, commitState]

  );



  const cartCount = isLoggedIn && customerDataStatus.cart !== "ready" ? remoteCartCount : cart.reduce((sum, i) => sum + i.qty, 0);

  const wishlistCount = wishlistIds.length;

  const cartSubtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  const cartTotal = cartSubtotal;



  const placeOrder = useCallback(async(params:{customerName:string;customerEmail:string;customerPhone:string;deliveryAddress:string;deliveryNotes?:string;paymentMethod:string},buyNow=false):Promise<CustomerOrder|null>=>{

    if(cartCheckout.current)return null;
    const epoch=resourceEpoch.current,owner=backendProfile()?.id;
    const check=()=>{if(resourceEpoch.current!==epoch||backendProfile()?.id!==owner||currentBackendRole()!=="customer")throw Error("Session changed.");};
    try{

      if(currentBackendRole()!=="customer")throw Error("Please sign in as a customer.");
      if(!ensureCustomerCartReady())return null;

      cartCheckout.current=true;
      if(buyNow && (!directCheckout || directCheckout.owner!==owner)) throw Error("This Buy Now selection has expired. Return to the product.");
      const cart=buyNow && directCheckout ? [directCheckout.item] : cartCurrent.current;
      await flushBackendCart().catch(()=>{});check();
      if(!cart.length)throw Error("Your cart is empty.");
      await refreshBackendInventory(true);check();
      if(cart.some(item=>!Number.isFinite(currentCartPrice(item)) || item.price!==currentCartPrice(item))) {
        const repriced=repriceCart(cart);
        if(buyNow && directCheckout){if(repriced[0])setDirectCheckout({...directCheckout,item:repriced[0]});}
        else{cartCurrent.current=repriced;setCart(repriced);}
        throw Error("Catalogue pricing changed or is unavailable. Review your order before submitting again.");
      }
      const stock=readProductStock(), totals=new Map<string,number>();
      for(const item of cart){const sku=cartItemStockKey(item);if(!Number.isInteger(item.qty)||item.qty<1||item.qty>99)throw Error("Invalid quantity for "+item.name);totals.set(sku,(totals.get(sku)||0)+item.qty);}
      for(const [sku,qty] of totals){if(isProductPaused(sku)||qty>(stock[sku]??0))throw Error("Stock changed for "+(cart.find(item=>cartItemStockKey(item)===sku)?.name||sku)+". Please update your cart.");}

      const quote=await backendQuote(cart.map(item=>({sku:cartItemStockKey(item),qty:item.qty})));check();
      if(quote.subtotal!==cart.reduce((sum,item)=>sum+item.price*item.qty,0)||quote.total!==quote.subtotal||quote.gst!==0)throw Error("Price changed. Refresh your cart before placing a test order.");
      const lines=await Promise.all(cart.map(async item=>{

        const uniquePaths=async(photos:UploadedCustomerPhoto[])=>[...new Set(await Promise.all(photos.map(photo=>backendCartPhotoPath(photo))))];
        const submissions=item.isCombo?await Promise.all((item.uploadedPhotos||[]).map(async group=>({groupId:group.groupId,photos:await uniquePaths(group.photos),googleDriveLink:group.googleDriveLink}))):[{groupId:"product",photos:await uniquePaths([...(item.uploadedPhoto?[item.uploadedPhoto]:[]),...(item.uploadedPhotos||[]).flatMap(group=>group.photos)]),googleDriveLink:item.googleDriveLink||(item.uploadedPhotos||[]).find(group=>group.googleDriveLink)?.googleDriveLink}];
        return {sku:cartItemStockKey(item),qty:item.qty,photos:[...new Set(submissions.flatMap(group=>group.photos))],googleDriveLink:submissions.find(group=>group.googleDriveLink)?.googleDriveLink,submissions,monogram:item.monogram};
      }));

      check();
      const pendingKey="mp_pending_checkout_"+profile.id+"_"+cart.map(c=>c.cartItemId+":"+c.qty).join("|");

      const requestId=sessionStorage.getItem(pendingKey)||crypto.randomUUID(); sessionStorage.setItem(pendingKey,requestId);

      const order=await backendCheckout(requestId,params,lines);sessionStorage.removeItem(pendingKey);

      check();setOrders(backendOrders());
      if(buyNow){setDirectCheckout(null);showToast("Order confirmed!");return order;}
      cartCurrent.current=[];setCart([]);
      cartDirty.current=true;
      try{await backendSaveCart([]);check();cartDirty.current=false;}catch{if(resourceEpoch.current===epoch)showToast("Order confirmed. Cart clearance needs retry before leaving.","info");return order;}
      showToast("Order confirmed!");return order;

    }catch(e){if(resourceEpoch.current===epoch)showToast((e as Error).message,"error");return null;}finally{if(resourceEpoch.current===epoch)cartCheckout.current=false;}

  },[showToast,profile.id,ensureCustomerCartReady,directCheckout]);

  useEffect(()=>{
    const clearSession=(event?: Event)=>{if((event as CustomEvent|undefined)?.detail?.reason!=="login"||pendingCartRef.current?.owner!==null)clearPendingCart();setDirectCheckout(draft=>(event as CustomEvent|undefined)?.detail?.reason==="login" && draft?.owner===null ? draft : null);stateLocal.current=null;cartDirty.current=false;cartCurrent.current=[];cartCheckout.current=false;cartRevision.current++;resourceEpoch.current++;resourceRequests.current.clear();setCustomerDataStatus({inventory:"idle",orders:"idle",tickets:"idle",applications:"idle",avatar:"idle",cart:"idle"});setRemoteCartCount(0);cartCountOwner.current=null;cartLoadRef.current=null;setIsLoggedIn(false);setIsAmbassadorLoggedIn(false);setIsManufacturerLoggedIn(false);setAccountEmail(null);setManufacturerEmail("");setProfile(EMPTY_CUSTOMER_PROFILE);setAmbassadorProfile(DEFAULT_AMBASSADOR_PROFILE);setCustomers([]);setAmbassadors([]);setOrders([]);setTickets([]);setAmbassadorApplications([]);setCart([]);setAddresses([]);setWishlistIds([]);};
    const revoked=()=>{clearSession();showToast("Your account access has been disabled.","error");};
    const unsubscribe=installBackendSessionSync();
    window.addEventListener("mp-session-ended",clearSession);
    const changed=()=>window.location.reload();
    window.addEventListener("mp-session-changed",changed);
    const verify=()=>{void verifyBackendAccountStatus().catch(()=>{});};
    window.addEventListener("mp-account-access-revoked",revoked);
    window.addEventListener("focus",verify);
    const timer=window.setInterval(verify,60000);
    return ()=>{unsubscribe();window.removeEventListener("mp-session-ended",clearSession);window.removeEventListener("mp-session-changed",changed);window.clearInterval(timer);window.removeEventListener("focus",verify);window.removeEventListener("mp-account-access-revoked",revoked);};
  },[showToast,clearPendingCart]);

  useEffect(()=>{
    if(!sessionReady)return;
    const authPage=/^\/(admin|manufacturer)\/login\/?$|^\/ambassador\/auth\/?$/.test(pathname);
    // Admin overview owns its small summary and recent activity requests.
    // Full inventory, orders, directories and posts load only on their own module routes.
    if(/^\/admin\/dashboard\/?$/.test(pathname))return;
    // Manufacturer pages own resource loading and polling.
    if(pathname==="/manufacturer"||pathname.startsWith("/manufacturer/"))return;
    if(isPartnerRoute(pathname)&&!authPage&&currentBackendRole()&&currentBackendRole()!=="customer")void hydratePartnerPortal().catch(()=>{});
    if(authPage)return;
    if(pathname==="/ambassador"||pathname.startsWith("/ambassador/")){
      let busy=false, disposed=false;
      const getSection=()=>new URLSearchParams(window.location.search).get("section")||undefined;
      const refresh=async()=>{
        if(busy||disposed||document.visibilityState==="hidden"||currentBackendRole()!=="ambassador")return;
        busy=true;
        try{await refreshAmbassadorPage(pathname,getSection());}
        catch{if(!disposed)showToast("Ambassador data could not be loaded. Please retry or refresh the page.","error");}
        finally{busy=false;}
      };
      void refresh();
      const id=window.setInterval(()=>void refresh(),pathname.startsWith("/ambassador/showcase")?60000:300000);
      const focus=()=>void refresh();
      window.addEventListener("focus",focus);
      document.addEventListener("visibilitychange",focus);
      window.addEventListener("mp-ambassador-session-ready",focus);
      window.addEventListener("mp-ambassador-section-change",focus);
      return()=>{disposed=true;window.clearInterval(id);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus);window.removeEventListener("mp-ambassador-session-ready",focus);window.removeEventListener("mp-ambassador-section-change",focus);};
    }
    const partner=isPartnerRoute(pathname)&&currentBackendRole()!=="customer";
    let busy=false,lastSupport=0;
    const last=new Map<CustomerDataResource,number>();
    const resources=customerPageResources(pathname,isLoggedIn).filter(resource=>resource==="inventory"||resource==="tickets"||resource==="applications");
    const refresh=async()=>{
      if(busy||document.visibilityState==="hidden")return;
      busy=true;
      try{
        if(partner){
          const jobs:Promise<unknown>[]=[refreshBackendInventory()];
          if(currentBackendRole()){
            jobs.push(refreshBackendOrders());
            if(Date.now()-lastSupport>=60000){lastSupport=Date.now();jobs.push(refreshBackendTickets());}
          }
          await Promise.allSettled(jobs);
        }else{
          const now=Date.now();
          const due=resources.filter(resource=>customerPollingDue(last.get(resource),now,CUSTOMER_POLL_MS[resource]!,true));
          for(const resource of due)last.set(resource,now);
          await Promise.allSettled(due.map(loadCustomerResource));
        }
      }finally{busy=false;}
    };
    if(partner)void refresh();
    else for(const resource of resources)last.set(resource,Date.now());
    if(!partner&&!resources.length)return;
    const id=window.setInterval(()=>{void refresh();},partner?30000:60000);
    const focus=()=>{void refresh();};
    window.addEventListener("focus",focus);
    document.addEventListener("visibilitychange",focus);
    return ()=>{window.clearInterval(id);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus);};
  },[pathname,isLoggedIn,sessionReady,loadCustomerResource,showToast]);

  const advanceOrderStage=useCallback((_orderId:string)=>showToast("Only authorized staff may advance orders.","info"),[showToast]);

  const refreshReviews=useCallback(async()=>{
    const rows=await backendLoadReviews();
    setReviews((rows||[]).map((r:{id:string;product_id:string;author:string;city:string;rating:number;comment:string;verified:boolean;created_at:string})=>({id:r.id,productId:r.product_id,productName:getProductById(r.product_id)?.name||r.product_id,author:r.author,city:r.city,rating:r.rating,comment:r.comment,verified:r.verified,date:new Date(r.created_at).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})})));
  },[]);
  useEffect(()=>{if(pathname!=="/support"&&!pathname.startsWith("/products/"))return;let active=true;queueMicrotask(()=>{if(active)void refreshReviews().catch(()=>{});});const focus=()=>{if(document.visibilityState!=="hidden")void refreshReviews().catch(()=>{});};window.addEventListener("focus",focus);return()=>{active=false;window.removeEventListener("focus",focus);};},[pathname,refreshReviews]);
  const addReview=useCallback(async(review:{productId:string;productName:string;author:string;city?:string;rating:number;comment:string})=>{
    if(currentBackendRole()!=="customer")throw Error("Please sign in as a Customer.");
    const result=await backendSubmitReview({...review,author:review.author.trim()||profile.name});await refreshReviews();
    showToast(result?.verified?"Verified-order review published.":"Review published (not a verified purchase).","success");
  },[profile.name,refreshReviews,showToast]);

  const addSupportTicket=useCallback(async(ticket:{name:string;email:string;subject:string;orderId?:string;message:string}):Promise<SupportTicket>=>{
    if(currentBackendRole()!=="customer")throw Error("Sign in as a customer to submit a support request.");
    const saved=await backendCreateSupport(ticket);setTickets(backendTickets());showToast("Support request submitted.");return saved;
  },[showToast]);



  return (

    <StoreContext.Provider

      value={{

        hydrated,
        sessionReady,customerDataStatus,loadCustomerResource,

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
        directCheckoutItem,
        pendingCartCheckout,
        stageGuestCheckout,

        addresses,

        orders,

        reviews,

        tickets,

        toast,

        cartCount,

        wishlistCount,

        cartSubtotal,


        cartTotal,

        showToast,

        dismissToast,

        login,

        registerCustomer,

        logout,

        updateProfile,

        loginAmbassador,

        logoutAmbassador,

        updateAmbassadorProfile,

        loginManufacturer,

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
        replaceCartPhoto,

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
