"use client";


import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Award,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ShoppingBag,
  User,
  Wallet,
  Clock,
  Edit3,
  ExternalLink,
  Headphones,
  LogOut,
  MapPin,
  Plus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { isIndianMobile, isIndianPin } from "@/lib/customer-contact-validation";
import { UserAvatar } from "@/components/shared/UserAvatar";
import { CustomerProfileInformation } from "@/components/customer/CustomerProfileInformation";
import { CustomerReviewsPanel } from "@/components/customer/CustomerReviewsPanel";
import { CustomerSupportPanel } from "@/components/customer/CustomerSupportPanel";
import { CustomerPaymentHistory } from "@/components/customer/CustomerPaymentHistory";
import { SavedUpiPanel, SavedCardsPanel } from "@/components/customer/SavedPaymentMethods";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import type { SavedAddress } from "@/types/store";
import { CUSTOMER_POLL_MS, customerPollingDue } from "@/lib/customer-page-data";

type ProfileTab = "details" | "addresses" | "ambassador" | "payments" | "upi" | "cards" | "reviews" | "support";
const addressFaq = [
  { question: "What happens when I edit a saved address?", answer: "Your changes are saved to your account and can be used for future checkouts. They do not automatically change the address on an order you have already placed." },
  { question: "Why do I need to provide my recipient name, mobile number and address?", answer: "The delivery team needs these details to identify the recipient, find the delivery location and contact you about the parcel if needed." },
  { question: "Can I save more than one delivery address?", answer: "Yes. Save separate addresses for your home, hostel, college or another delivery location. Give each address a label so you can recognize it when checking out." },
  { question: "What is a default delivery address?", answer: "Your default address is selected first during checkout. You can set another saved address as your default or select a different address for a particular purchase." },
  { question: "Why is the PIN code important?", answer: "A correct six-digit PIN code helps identify your delivery area. Check it along with your city, state and full street address to avoid delivery delays." },
  { question: "Can I delete an address or change the address on an existing order?", answer: "You can remove a saved address using Delete. This removes it from your saved list, not from past orders. If you need to change the address on an order already placed, contact Customer Support as soon as possible." },
];
const ambassadorFaq = [
  { question: "What is the Mindful Photography Ambassador Program?", answer: "It is a partner program for customers who want to promote Mindful Photography on campus or online. Approved ambassadors can access a separate portal with referral tools and commission information." },
  { question: "How do I apply to become an ambassador?", answer: "Sign in to your customer account and select Apply to Become an Ambassador. Complete the application with your contact details, college, PIN code, social media links and motivation, then submit it to the Admin Team." },
  { question: "Why are my college, PIN code and social media details required?", answer: "The Admin Team uses these details to understand your campus or local community, review your application and assess how you plan to promote the photography products." },
  { question: "How do I track my application and what do the statuses mean?", answer: "Return to Apply / Track Ambassador in My Profile. Not Applied means you have not submitted an application, Pending means it is awaiting Admin review, Approved means your application was accepted, and Rejected means it was not accepted." },
  { question: "How long does approval take?", answer: "Applications are reviewed by the Admin Team. There is no guaranteed review time. Check your application status, review notes and Application Notifications for updates. You cannot submit another application while one is pending." },
  { question: "What happens after my application is approved?", answer: "Use Open Ambassador Portal to access the separate ambassador sign-in page with the credentials provided by the Admin Team. The portal contains your referral code, product showcase and commission dashboard." },
  { question: "Can I apply again if my application is rejected?", answer: "Yes. Read the Admin Team review note if one is available, make any necessary corrections, and select Submit a New Application. Previous application records remain available in your history." },
];

const profileGroup="px-4 py-4 text-sm font-semibold text-primary uppercase tracking-wide";
const profileSubLink="block w-full text-left px-4 pl-12 py-2.5 text-sm text-on-surface hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary";

function ProfileContent() {
  const searchParams = useSearchParams();
  const router=useRouter();
  const rawTab=searchParams.get("tab")||"details";
  const legacyOrders=["orders","tracking","history"].includes(rawTab);
  const initialTab=(["details","addresses","ambassador","payments","upi","cards","reviews","support"].includes(rawTab)?rawTab:"details") as ProfileTab;
  const { hydrated, profile } = useStore();
  useEffect(()=>{if(legacyOrders)router.replace("/orders");},[legacyOrders,router]);
  if(legacyOrders)return <main role="status" className="p-8 text-center">Opening your orders...</main>;

  return (
    <ProfileInner
      key={`${initialTab}-${hydrated ? profile.id : "ssr"}`}
      initialTab={initialTab}
    />
  );
}

function ProfileInner({ initialTab }: { initialTab: ProfileTab }) {
  const activeTab = initialTab;
  const [profileMenuOpen,setProfileMenuOpen]=useState(false);
  function setActiveTab(tab: ProfileTab) {
    const params = new URLSearchParams(window.location.search);
    params.set("tab", tab);
    setProfileMenuOpen(false);
    window.history.replaceState(null, "", "?"+params.toString());
  }
  function profileLink(tab:ProfileTab,label:string){
    return <button type="button" aria-current={activeTab===tab?"page":undefined} onClick={()=>setActiveTab(tab)} className={profileSubLink+" cursor-pointer "+(activeTab===tab?"bg-primary-container font-semibold text-primary border-l-4 border-primary pl-11":"border-l-4 border-transparent pl-11")}>{label}</button>;
  }

  const {
    hydrated,
    isLoggedIn,
    sessionReady,customerDataStatus,loadCustomerResource,
    profile,
    addresses,
    customerNotifications,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    getCustomerApplicationStatus,
    markNotificationsReadForEmail,
    logout,
  } = useStore();

  const activeResource=activeTab==="ambassador"?"applications":activeTab==="payments"?"orders":activeTab==="support"?"tickets":null;
  useEffect(()=>{
    if(!sessionReady||!isLoggedIn||!activeResource)return;
    let last:number|undefined;
    const interval=CUSTOMER_POLL_MS[activeResource]!;
    const refresh=()=>{
      const now=Date.now();
      if(!customerPollingDue(last,now,interval,document.visibilityState!=="hidden"))return;
      last=now;void loadCustomerResource(activeResource).catch(()=>{});
    };
    refresh();
    const id=window.setInterval(refresh,interval);
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{window.clearInterval(id);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[activeResource,sessionReady,isLoggedIn,profile.id,loadCustomerResource]);

  // Address Form state (Add or Edit)
  const [addrFormOpen, setAddrFormOpen] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<string | null>(null);
  const [addrLabel, setAddrLabel] = useState("");
  const [addrRecipient, setAddrRecipient] = useState(profile.name);
  const [addrStreet, setAddrStreet] = useState("");
  const [addrCity, setAddrCity] = useState("Bengaluru");
  const [addrState, setAddrState] = useState("Karnataka");
  const [addrPin, setAddrPin] = useState("");
  const [addrPhone, setAddrPhone] = useState(profile.phone);
  const [addrDefault, setAddrDefault] = useState(false);
  const [addrError, setAddrError] = useState("");
  const [addrBusy, setAddrBusy] = useState(false);
  const addressSaving = useRef(false);
  const addressDialogRef = useRef<HTMLDialogElement>(null);
  const addressTriggerRef = useRef<HTMLElement | null>(null);
  const addressBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!addrFormOpen) return;
    const dialog = addressDialogRef.current;
    const trigger = addressTriggerRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      if (dialog?.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [addrFormOpen]);

  function closeAddressForm() {
    if (addressSaving.current) return;
    setAddrFormOpen(false);
    setEditingAddrId(null);
    setAddrError("");
  }

  const [pendingDeleteAddrId, setPendingDeleteAddrId] = useState<string | null>(
    null
  );
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const appSummary = hydrated
    ? getCustomerApplicationStatus(profile.email)
    : { status: "Not Applied" as const, latest: undefined, history: [] };
  const myNotifications = hydrated
    ? customerNotifications.filter(
        (n) => n.recipientEmail.toLowerCase() === profile.email.toLowerCase()
      )
    : [];
  const unreadNotifications = myNotifications.filter((n) => !n.read);

  function openNewAddressForm() {
    addressTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditingAddrId(null);
    setAddrLabel("");
    setAddrRecipient(profile.name);
    setAddrStreet("");
    setAddrCity("Bengaluru");
    setAddrState("Karnataka");
    setAddrPin("");
    setAddrPhone(profile.phone);
    setAddrDefault(addresses.length === 0);
    setAddrError("");
    setAddrFormOpen(true);
  }

  function openEditAddressForm(addr: SavedAddress) {
    addressTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditingAddrId(addr.id);
    setAddrLabel(addr.label);
    setAddrRecipient(addr.recipientName);
    setAddrStreet(addr.street);
    setAddrCity(addr.city);
    setAddrState(addr.state);
    setAddrPin(addr.pincode);
    setAddrPhone(addr.phone);
    setAddrDefault(addr.isDefault);
    setAddrError("");
    setAddrFormOpen(true);
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (addressSaving.current) return;
    setAddrError("");
    if (
      !addrLabel.trim() ||
      !addrRecipient.trim() ||
      !addrStreet.trim() ||
      !addrCity.trim() ||
      !addrState.trim() ||
      !addrPin.trim()
    ) {
      setAddrError("Please complete all required address fields.");
      return;
    }

    if (!isIndianPin(addrPin) || !isIndianMobile(addrPhone.trim() || profile.phone)) { setAddrError("Please enter a valid Indian mobile number and six-digit PIN code."); return; }
    const payload = {
      label: addrLabel.trim(),
      recipientName: addrRecipient.trim() || profile.name,
      street: addrStreet.trim(),
      city: addrCity.trim(),
      state: addrState.trim() || "Karnataka",
      pincode: addrPin.trim(),
      phone: addrPhone.trim() || profile.phone,
      isDefault: addrDefault || addresses.length === 0,
    };

    addressSaving.current = true;
    setAddrBusy(true);
    try {
      const saved = editingAddrId ? await updateAddress(editingAddrId, payload) : await addAddress(payload);
      if (!saved) {
        setAddrError("Address could not be saved. Please retry.");
        addressBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      setAddrFormOpen(false);
      setEditingAddrId(null);
    } catch {
      setAddrError("Address could not be saved. Please retry.");
      addressBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      addressSaving.current = false;
      setAddrBusy(false);
    }
  }

  if(!hydrated||!sessionReady)return <main className="max-w-7xl mx-auto w-full p-8 text-sm" role="status">Loading your profile...</main>;
  if(!isLoggedIn&&activeTab==="support")return <main className="max-w-7xl mx-auto w-full p-4 sm:p-8"><CustomerSupportPanel/></main>;
  if(!isLoggedIn)return <main className="max-w-7xl mx-auto w-full p-6"><section className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center"><h1 className="font-headline text-2xl font-semibold text-primary">My Profile</h1><p className="text-sm text-on-surface-variant mt-2">Sign in to view your account, orders, addresses and payments.</p><Link href="/customer/auth" className="inline-flex mt-4 rounded-md px-5 py-2.5 bg-primary text-on-primary font-semibold text-sm">Sign In</Link></section></main>;
  return (
    <main data-profile-page className="flex-1 w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-8 py-5 sm:py-7 bg-[#f8f5ef]">
      <h1 className="sr-only">My Profile</h1>
      <div className="grid grid-cols-1 lg:grid-cols-[clamp(230px,23vw,330px)_minmax(0,1fr)] gap-4 lg:gap-5 items-start">
      <aside data-profile-sidebar className="min-w-0 flex flex-col gap-3 lg:sticky lg:top-24">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md shadow-sm flex items-center gap-3 p-4">
          <UserAvatar name={profile.name} avatarUrl={profile.avatarUrl} size="md"/>
          <div className="min-w-0"><p className="text-xs text-on-surface-variant">Hello,</p><p className="font-semibold text-primary truncate" title={profile.name}>{profile.name||"Customer"}</p></div>
        </div>
        <button type="button" aria-expanded={profileMenuOpen} aria-controls="profile-section-navigation" onClick={()=>setProfileMenuOpen(v=>!v)} className="lg:hidden flex justify-between items-center px-4 py-3 bg-surface-container-lowest border border-outline-variant rounded-md text-sm font-semibold text-primary"><span>Account menu</span><ChevronDown className={"w-4 h-4 "+(profileMenuOpen?"rotate-180":"")}/></button>
        <nav id="profile-section-navigation" aria-label="My Profile sections" className={"bg-surface-container-lowest border border-outline-variant rounded-md shadow-sm divide-y divide-outline-variant lg:block "+(profileMenuOpen?"block":"hidden")}>
          <Link href="/orders" className={profileGroup+" flex items-center justify-between gap-2 hover:bg-primary/5"}><span className="flex items-center gap-3"><ShoppingBag className="w-5 h-5 shrink-0 text-secondary"/>My Orders</span><ChevronRight className="w-4 h-4"/></Link>
          <div><h2 className={profileGroup+" flex items-center gap-3"}><User className="w-5 h-5 shrink-0 text-secondary"/>Account Settings</h2>
            <div className="pb-2">{profileLink("details","Profile Information")}{profileLink("addresses","Manage Addresses")}</div>
          </div>
          <div><h2 className={profileGroup+" flex items-center gap-3"}><Wallet className="w-5 h-5 shrink-0 text-secondary"/>Payments</h2><div className="pb-2">{profileLink("payments","Payment History")}{profileLink("upi","Saved UPI IDs")}{profileLink("cards","Saved Cards")}</div></div>
          <button type="button" aria-current={activeTab==="ambassador"?"page":undefined} onClick={()=>setActiveTab("ambassador")} className={profileGroup+" flex w-full items-center justify-between gap-2 cursor-pointer text-left hover:bg-primary/5 "+(activeTab==="ambassador"?"bg-primary-container border-l-4 border-primary":"")}><span className="flex items-center gap-3"><Award className="w-5 h-5 shrink-0 text-secondary"/>Apply / Track Ambassador</span><ChevronRight className="w-4 h-4 shrink-0"/></button>
          <div><h2 className={profileGroup+" flex items-center gap-3"}><Headphones className="w-5 h-5 shrink-0 text-secondary"/>Reviews &amp; Support</h2><div className="pb-2">{profileLink("reviews","My Reviews & Ratings")}{profileLink("support","Customer Support")}</div></div>
          <button type="button" onClick={()=>setConfirmLogoutOpen(true)} className={profileGroup+" flex w-full items-center gap-3 text-error cursor-pointer hover:bg-error-container/40 text-left"}><LogOut className="w-5 h-5"/>Logout</button>
        </nav>
      </aside>
      <div data-profile-content className="min-w-0 bg-surface-container-lowest border border-outline-variant rounded-md shadow-sm p-4 sm:p-6 lg:p-8">
      {/* Unread Notification Banner */}
      {hydrated && isLoggedIn && unreadNotifications.length > 0 && (
        <div className="mb-6 rounded-2xl border border-secondary/30 bg-primary-container/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-label text-xs font-bold text-primary uppercase tracking-wider">
                {unreadNotifications[0].title}
              </p>
              <p className="text-sm text-on-surface mt-0.5">
                {unreadNotifications[0].message}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("ambassador")}
              className="px-4 py-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer"
            >
              View Status
            </button>
            <button
              type="button"
              onClick={() => markNotificationsReadForEmail(profile.email)}
              className="px-3 py-2 rounded-full border border-outline-variant bg-surface-container-lowest text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {activeTab==="payments"&&<CustomerPaymentHistory/>}
      {activeTab==="reviews"&&<CustomerReviewsPanel key={profile.id}/>}
      {activeTab==="support"&&<CustomerSupportPanel key={profile.id}/>}
      {activeTab==="upi"&&<SavedUpiPanel key={profile.id}/>}
      {activeTab==="cards"&&<SavedCardsPanel/>}

      {activeTab==="details"&&<CustomerProfileInformation key={profile.id}/>}

      {/* Panel 3: Saved Addresses (Add, Edit, Delete, Set Default) */}
      {activeTab === "addresses" && (
        <section className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-headline text-2xl font-semibold text-primary">
                Manage Addresses
              </h2>
              <p className="text-sm text-on-surface-variant">
                Manage addresses for insured studio courier delivery. Addresses are saved securely to your account.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewAddressForm}
              aria-haspopup="dialog"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-gold-shimmer text-on-tertiary font-label text-xs font-semibold shadow-sm hover:opacity-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Address</span>
            </button>
          </div>

          {addrFormOpen && (
            <dialog
              ref={addressDialogRef}
              data-address-edit-dialog
              aria-modal="true"
              aria-labelledby="address-edit-title"
              onCancel={(event) => { event.preventDefault(); closeAddressForm(); }}
              onClick={(event) => { if (event.target === event.currentTarget) closeAddressForm(); }}
            >
            <form onSubmit={handleSaveAddress} className="order-customization-modal-frame flex flex-col bg-surface-container-lowest">
              <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-outline-variant bg-surface-container-high">
                <h2 id="address-edit-title" className="font-headline font-semibold text-primary">
                  {editingAddrId ? "Edit Delivery Address" : "Add New Address"}
                </h2>
                <button type="button" aria-label="Close address editor" disabled={addrBusy} onClick={closeAddressForm} className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-primary hover:bg-surface-container disabled:opacity-40">
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </header>
              <div ref={addressBodyRef} data-address-edit-body className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
              <fieldset disabled={addrBusy} className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
              {addrError && (
                <div
                  role="alert"
                  className="sm:col-span-2 p-3 rounded-lg bg-error-container text-on-error-container text-xs font-semibold"
                >
                  {addrError}
                </div>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Address Label
                </span>
                <input name="profile-address-label"
                  type="text"
                  required
                  placeholder="e.g., Home or Hostel"
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Recipient Name
                </span>
                <input name="profile-address-recipient" autoComplete="name"
                  type="text"
                  required
                  value={addrRecipient}
                  onChange={(e) => setAddrRecipient(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="sm:col-span-2 flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Street Address
                </span>
                <input name="profile-address-street" autoComplete="street-address"
                  type="text"
                  required
                  placeholder="House/Flat No., Street, Locality"
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  City
                </span>
                <input name="profile-address-city" autoComplete="address-level2"
                  type="text"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-xs font-semibold text-primary">
                    State
                  </span>
                  <input name="profile-address-state" autoComplete="address-level1"
                    type="text"
                    required
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-xs font-semibold text-primary">
                    PIN Code
                  </span>
                  <input name="profile-address-postal-code" autoComplete="postal-code" inputMode="numeric" maxLength={6}
                    type="text"
                    required
                    value={addrPin}
                    onChange={(e) => setAddrPin(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-primary">
                  Contact Phone
                </span>
                <input name="profile-address-phone" autoComplete="tel"
                  type="tel"
                  required
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  className="rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm"
                />
              </label>

              <label className="flex items-center gap-2 pt-4 cursor-pointer">
                <input name="profile-address-default"
                  type="checkbox"
                  checked={addrDefault}
                  onChange={(e) => setAddrDefault(e.target.checked)}
                  className="accent-primary"
                />
                <span className="font-label text-xs font-semibold text-primary">
                  Set as default delivery address
                </span>
              </label>

              </fieldset>
              </div>
              <footer className="shrink-0 flex flex-wrap justify-end gap-3 px-4 sm:px-6 py-3 border-t border-outline-variant">
                <button type="button" disabled={addrBusy} onClick={closeAddressForm} className="px-5 py-2.5 rounded-md border border-outline-variant text-sm font-semibold text-primary disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={addrBusy} className="px-5 py-2.5 rounded-md bg-primary text-on-primary text-sm font-semibold hover:bg-secondary disabled:opacity-50">{addrBusy ? "Saving..." : editingAddrId ? "Save Changes" : "Save Address"}</button>
              </footer>
            </form>
            </dialog>
          )}

          {addresses.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-8 text-center">
              <MapPin
                className="w-8 h-8 text-secondary mx-auto mb-2"
                aria-hidden="true"
              />
              <p className="text-sm text-on-surface-variant">
                No saved addresses yet. Add your delivery address to speed up
                checkout.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {addresses.map((addr) => (
                <article
                  key={addr.id}
                  className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="font-headline text-xl font-semibold text-primary">
                        {addr.label}
                      </h3>
                      {addr.isDefault && (
                        <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-primary font-label text-xs font-semibold">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-on-surface">
                      {addr.recipientName}
                    </p>
                    <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
                      {addr.street}, {addr.city} {addr.pincode}, {addr.state}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-2">
                      Phone: {addr.phone}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-outline-variant">
                    <button
                      type="button"
                      onClick={() => openEditAddressForm(addr)}
                      aria-haspopup="dialog"
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefaultAddress(addr.id)}
                        className="px-3.5 py-1.5 rounded-full border border-tertiary text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDeleteAddrId(addr.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-outline-variant text-error font-label text-xs font-semibold hover:bg-error-container/40 ml-auto cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
          <section data-address-faq className="max-w-3xl mt-2 pt-5 border-t border-outline-variant">
            <h3 className="font-headline font-semibold text-primary mb-3">FAQs</h3>
            <div className="divide-y divide-outline-variant">
              {addressFaq.map((item) => (
                <details key={item.question} className="group py-3">
                  <summary className="list-none flex items-center justify-between gap-3 cursor-pointer text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">{item.question}<ChevronDown className="w-4 h-4 shrink-0 group-open:rotate-180 transition-transform" aria-hidden="true" /></summary>
                  <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">{item.answer}</p>
                </details>
              ))}
            </div>
          </section>
        </section>
      )}

      {/* TAB 4: AMBASSADOR APPLICATION & NOTIFICATIONS */}
      {activeTab==="ambassador"&&isLoggedIn&&customerDataStatus.applications!=="ready"&&(
        <p className="text-sm text-on-surface-variant" role="status">{customerDataStatus.applications==="error"?"Could not load your application. ":"Loading your application..."}{customerDataStatus.applications==="error"&&<button type="button" className="underline" onClick={()=>void loadCustomerResource("applications").catch(()=>{})}>Retry</button>}</p>
      )}
      {activeTab === "ambassador" && sessionReady && (!isLoggedIn || customerDataStatus.applications==="ready") && (
        <section className="space-y-6">
          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-6 md:p-8 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-outline-variant">
              <div>
                <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
                  Customer → Admin Review
                </p>
                <h2 className="font-headline text-2xl font-semibold text-primary mt-1">
                  Ambassador Application Status
                </h2>
                <p className="text-sm text-on-surface-variant mt-1">
                  Track your Mindful Photography Ambassador application reviewed directly by our Admin Team.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-label text-xs font-bold self-start ${
                  appSummary.status === "Approved"
                    ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                    : appSummary.status === "Pending"
                    ? "bg-amber-100 text-amber-800 border border-amber-200"
                    : appSummary.status === "Rejected"
                    ? "bg-error-container text-error border border-error/20"
                    : "bg-surface-container text-on-surface-variant border border-outline-variant"
                }`}
              >
                {appSummary.status === "Approved" && (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                )}
                {appSummary.status === "Pending" && (
                  <Clock className="w-4 h-4" aria-hidden="true" />
                )}
                {appSummary.status === "Rejected" && (
                  <XCircle className="w-4 h-4" aria-hidden="true" />
                )}
                {appSummary.status === "Not Applied" && (
                  <Award className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Status: {appSummary.status}</span>
              </span>
            </div>

            {appSummary.status === "Not Applied" && (
              <div className="pt-6 space-y-4">
                <p className="text-sm text-on-surface leading-relaxed max-w-2xl">
                  You have not submitted an Ambassador application yet. Share how you celebrate Mindful Photography on campus or online, and submit your application directly to our Admin Team.
                </p>
                <Link
                  href="/apply-ambassador"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors"
                >
                  <Award className="w-4 h-4" aria-hidden="true" />
                  <span>Apply to Become an Ambassador</span>
                </Link>
              </div>
            )}

            {appSummary.latest && (
              <div className="pt-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-surface-container rounded-xl p-5 border border-outline-variant">
                  <div>
                    <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                      Application ID
                    </p>
                    <p className="font-mono text-sm font-bold text-primary mt-1">
                      {appSummary.latest.id}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                      Submitted On
                    </p>
                    <p className="text-sm font-semibold text-on-surface mt-1">
                      {appSummary.latest.submittedAt}
                    </p>
                  </div>
                  <div>
                    <p className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                      Social Media Links
                    </p>
                    <p className="text-sm text-primary font-medium mt-1 truncate">
                      {appSummary.latest.socialLinks}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-outline-variant p-5 bg-surface-container-lowest space-y-2">
                  <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
                    Submitted Motivation
                  </p>
                  <p className="text-sm text-on-surface leading-relaxed">
                    {appSummary.latest.reason}
                  </p>
                  {appSummary.latest.experience && (
                    <p className="text-xs text-on-surface-variant pt-1">
                      <span className="font-semibold text-primary">Experience:</span>{" "}
                      {appSummary.latest.experience}
                    </p>
                  )}
                </div>

                {appSummary.latest.reviewNotes && (
                  <div className="rounded-xl border border-tertiary/40 bg-primary-container/50 p-4">
                    <p className="font-label text-xs font-bold text-primary uppercase tracking-wider">
                      Admin Team Review Note
                    </p>
                    <p className="text-sm text-on-surface mt-1">
                      {appSummary.latest.reviewNotes}
                    </p>
                    {appSummary.latest.reviewedAt && (
                      <p className="text-[11px] text-on-surface-variant mt-1">
                        Reviewed on {appSummary.latest.reviewedAt}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  {appSummary.status === "Approved" && (
                    <Link
                      href="/ambassador"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors"
                    >
                      <span>Open Ambassador Portal</span>
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  )}
                  {appSummary.status === "Rejected" && (
                    <Link
                      href="/apply-ambassador"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary transition-colors"
                    >
                      <span>Submit a New Application</span>
                    </Link>
                  )}
                  {appSummary.status === "Pending" && (
                    <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-label text-xs font-semibold">
                      <Clock className="w-4 h-4" aria-hidden="true" />
                      <span>Awaiting Admin Team verification — Ambassador Portal access unlocks upon approval.</span>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-6 md:p-8 shadow-sm">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-primary" aria-hidden="true" />
                <h3 className="font-headline text-xl font-semibold text-primary">
                  Application Notifications ({myNotifications.length})
                </h3>
              </div>
              {unreadNotifications.length > 0 && (
                <button
                  type="button"
                  onClick={() => markNotificationsReadForEmail(profile.email)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark All Read</span>
                </button>
              )}
            </div>

            {myNotifications.length === 0 ? (
              <p className="text-sm text-on-surface-variant">
                No notifications yet. Updates from the Admin Team about your Ambassador application will appear here.
              </p>
            ) : (
              <div className="space-y-3">
                {myNotifications.map((note) => (
                  <div
                    key={note.id}
                    className={`rounded-xl border p-4 ${
                      note.read
                        ? "border-outline-variant bg-surface-container/50"
                        : "border-secondary/40 bg-primary-container/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-label text-xs font-bold text-primary uppercase tracking-wider">
                        {note.title}
                      </p>
                      <span className="text-[11px] text-on-surface-variant">
                        {note.createdAt}
                      </span>
                    </div>
                    <p className="text-sm text-on-surface mt-1">{note.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {appSummary.history.length > 1 && (
            <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant p-6 shadow-sm">
              <h3 className="font-headline text-lg font-semibold text-primary mb-3">
                Previous Application History
              </h3>
              <div className="space-y-2">
                {appSummary.history.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-primary">{item.id}</span>
                      <span className="text-on-surface-variant ml-2">
                        Submitted {item.submittedAt}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${
                        item.status === "Approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : item.status === "Pending"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-error-container text-error"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === "ambassador" && (
        <section data-ambassador-faq className="max-w-3xl mt-8 pt-5 border-t border-outline-variant">
          <h3 className="font-headline font-semibold text-primary mb-3">FAQs</h3>
          <div className="divide-y divide-outline-variant">
            {ambassadorFaq.map((item) => (
              <details key={item.question} className="group py-3">
                <summary className="list-none flex items-center justify-between gap-3 cursor-pointer text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">{item.question}<ChevronDown className="w-4 h-4 shrink-0 group-open:rotate-180 transition-transform" aria-hidden="true" /></summary>
                <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteAddrId)}
        title="Delete Saved Address?"
        message="This delivery address will be removed from your saved addresses list."
        confirmLabel="Delete Address"
        onConfirm={() => {
          if (pendingDeleteAddrId) deleteAddress(pendingDeleteAddrId);
          setPendingDeleteAddrId(null);
        }}
        onCancel={() => setPendingDeleteAddrId(null)}
      />

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Sign Out of Your Account?"
        message="You will be signed out of your customer account."
        confirmLabel="Logout"
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          logout();
        }}
        onCancel={() => setConfirmLogoutOpen(false)}
      />
    </main>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 text-sm text-on-surface-variant">
          Loading customer profile...
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
