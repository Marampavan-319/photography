"use client";
import Image from "next/image";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";


import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Link2,
  Lock,
  Plus,
  QrCode,
  ShoppingBag,
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { isIndianMobile, isIndianPin } from "@/lib/customer-contact-validation";
import type { CustomerOrder } from "@/types/store";

type StepNum = 1 | 2 | 3 | 4 | 5;

export default function CheckoutPage() {
  return <Suspense fallback={<main role="status" className="p-8 text-center">Loading checkout...</main>}><CheckoutRoute /></Suspense>;
}
function CheckoutRoute() {
  const buyNow=useSearchParams().get("mode")==="buy-now";
  const { hydrated,sessionReady,isLoggedIn,profile,customerDataStatus,loadCustomerResource,directCheckoutItem } = useStore();
  if(!hydrated||!sessionReady||(isLoggedIn&&customerDataStatus.cart!=="ready"))return <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-14 text-center text-sm text-on-surface-variant" role="status">{customerDataStatus.cart==="error"?<>Could not load your shopping bag. <button type="button" className="underline" onClick={()=>void loadCustomerResource("cart").catch(()=>{})}>Retry</button></>:"Loading your shopping bag..."}</main>;
  if(buyNow && !isLoggedIn && directCheckoutItem) return (
    <main className="flex-1 max-w-xl mx-auto w-full px-4 py-14 text-center">
      <h1 className="font-headline font-semibold text-primary">Sign in to checkout</h1>
      <p className="mt-3">{directCheckoutItem.name} · Quantity {directCheckoutItem.qty}</p>
      <p className="mt-2 text-on-surface-variant">Your Buy Now selection is ready. Sign in to continue, without changing your shopping bag.</p>
      <Link href="/customer/auth?buyNow=1" className="mt-5 inline-flex rounded-full bg-primary text-on-primary px-6 py-3 font-semibold">Sign In</Link>
    </main>
  );
  return <CheckoutInner key={profile.id+":"+buyNow} buyNow={buyNow} />;
}

function CheckoutInner({buyNow}:{buyNow:boolean}) {
  const {
    hydrated,
    profile,
    cart: savedCart,
    directCheckoutItem,
    addresses,
    addAddress,
    placeOrder,
  } = useStore();

  const cart = buyNow ? (directCheckoutItem ? [directCheckoutItem] : []) : savedCart;
  const cartCount = cart.reduce((sum,item)=>sum+item.qty,0);
  const cartSubtotal = cart.reduce((sum,item)=>sum+item.qty*item.price,0);
  const cartTotal = cartSubtotal;
  const [step, setStep] = useState<StepNum>(1);
  const [chkName, setChkName] = useState(profile.name);
  const [chkEmail, setChkEmail] = useState(profile.email);
  const [chkPhone, setChkPhone] = useState(profile.phone);
  const [stepError, setStepError] = useState("");

  // Address selection / new address form
  const defaultAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
  const [selectedAddrId, setSelectedAddrId] = useState<string>(
    defaultAddr?.id || ""
  );
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [showNewAddr, setShowNewAddr] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newStreet, setNewStreet] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newState, setNewState] = useState("");
  const [newPin, setNewPin] = useState("");

  // Payment method
  const [payMethod, setPayMethod] = useState<
    "UPI / QR (GPay, PhonePe, BHIM)" | "Credit or Debit Card" | "Net Banking"
  >("UPI / QR (GPay, PhonePe, BHIM)");
  const [isPlacing, setIsPlacing] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<CustomerOrder | null>(
    null
  );

  const activeAddressObj =
    addresses.find((a) => a.id === selectedAddrId) ?? defaultAddr;
  const formattedAddress = activeAddressObj
    ? `${activeAddressObj.label} — ${activeAddressObj.street}, ${activeAddressObj.city} ${activeAddressObj.pincode}, ${activeAddressObj.state}`
    : "No delivery address selected";

  function handleStep1Next() {
    setStepError("");
    if (chkName.trim().length < 2) {
      setStepError("Please enter your full name.");
      return;
    }
    if (!chkEmail.includes("@")) {
      setStepError("Please enter a valid email address.");
      return;
    }
    if (!isIndianMobile(chkPhone)) {
      setStepError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    setStep(2);
  }

  async function handleSaveNewAddress(e: React.FormEvent) {
    e.preventDefault();
    setStepError("");
    if (!newLabel.trim() || !newStreet.trim() || !newCity.trim() || !newState.trim() || !newPin.trim()) {
      setStepError("Please fill all required address fields.");
      return;
    }
    if (!isIndianPin(newPin)) { setStepError("Please enter a valid six-digit PIN code (not starting with zero)."); return; }
    const newAddressId = await addAddress({
      label: newLabel.trim(),
      recipientName: chkName,
      street: newStreet.trim(),
      city: newCity.trim(),
      state: newState.trim(),
      pincode: newPin.trim(),
      phone: chkPhone,
      isDefault: addresses.length === 0,
    });
    if(!newAddressId){setStepError("Address could not be saved. Please retry.");return;}
    setSelectedAddrId(newAddressId);
    setShowNewAddr(false);
    setNewLabel("");
    setNewStreet("");
    setNewCity("");
    setNewState("");
    setNewPin("");
  }

  function handleStep2Next() {
    setStepError("");
    if (!activeAddressObj) {
      setStepError("Please select or add a delivery address.");
      return;
    }
    if (!isIndianPin(activeAddressObj.pincode)) { setStepError("Please select a delivery address with a valid PIN code."); return; }
    setStep(3);
  }

  async function handleConfirmOrder() {
    if (isPlacing) return;
    setStepError("");
    if (!isIndianMobile(chkPhone) || !activeAddressObj || !isIndianPin(activeAddressObj.pincode)) { setStepError("Please verify your mobile number and delivery PIN code."); return; }
    setIsPlacing(true);
    try {
      const order = await placeOrder({
        customerName: chkName,
        customerEmail: chkEmail,
        customerPhone: chkPhone,
        deliveryAddress: formattedAddress,
        deliveryNotes,
        paymentMethod: payMethod,
      }, buyNow);
      if (!order) {
        setStepError("Stock changed while you were checking out. Please review your cart and try again.");
        return;
      }
      setConfirmedOrder(order);
      setStep(5);
    } catch (error) { setStepError(error instanceof Error ? error.message : "Order could not be confirmed. Please retry."); } finally { setIsPlacing(false); }
  }

  if (hydrated && cart.length === 0 && !confirmedOrder) {
    return (
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-14 text-center">
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant p-10 flex flex-col items-center gap-3 shadow-sm">
          <ShoppingBag className="w-10 h-10 text-primary" aria-hidden="true" />
          <h1 className="font-headline text-3xl font-semibold text-primary">
            {buyNow ? "Your Buy Now Selection Has Expired" : "Your Shopping Bag is Empty"}
          </h1>
          <p className="text-sm text-on-surface-variant max-w-md">
            {buyNow ? "Return to the product and choose Buy Now again. Your shopping bag is unchanged." : "Add keepsakes to your cart before proceeding to studio checkout."}
          </p>
          <Link
            href="/products"
            className="mt-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
          >
            Browse Products
          </Link>
        </div>
      </main>
    );
  }

  const displayCount = confirmedOrder
    ? confirmedOrder.items.reduce((s, i) => s + i.qty, 0)
    : cartCount;
  const displaySubtotal = confirmedOrder
    ? confirmedOrder.subtotal
    : cartSubtotal;
  const displayTotal = confirmedOrder ? confirmedOrder.total : cartTotal;

  const STEPS: { num: StepNum; label: string }[] = [
    { num: 1, label: "Checkout" },
    { num: 2, label: "Delivery Address" },
    { num: 3, label: "Order Review" },
    { num: 4, label: "Payment" },
    { num: 5, label: "Confirmation" },
  ];

  return (
    <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-12">
      <div className="mb-6">
        <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
          Secure Studio Checkout
        </p>
        <h1 className="font-headline text-3xl md:text-4xl font-semibold text-primary mt-1">
          Complete Your Order
        </h1>
      </div>

      {/* Horizontal 5-Step Progress Bar */}
      <ol
        aria-label="Checkout steps"
        className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-8 bg-surface-container-lowest p-3 rounded-xl border border-outline-variant shadow-sm"
      >
        {STEPS.map((s) => {
          const isCurrent = step === s.num;
          const isPast = step > s.num;
          const canClick = s.num < step && step !== 5;
          return (
            <li key={s.num}>
              <button
                type="button"
                disabled={!canClick}
                onClick={() => canClick && setStep(s.num)}
                className={`w-full text-left px-3 py-2 rounded-lg font-label text-xs font-semibold flex items-center gap-2 transition-colors ${
                  isCurrent
                    ? "bg-primary text-on-primary"
                    : isPast
                    ? "bg-primary-container text-primary cursor-pointer"
                    : "text-on-surface-variant opacity-80"
                }`}
              >
                <span>{s.num}.</span>
                <span>{s.label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8">
          {stepError && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-xl bg-error-container text-on-error-container text-sm font-semibold"
            >
              {stepError}
            </div>
          )}

          {/* Step 1: Checkout Contact */}
          {step === 1 && (
            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 md:p-8 shadow-sm">
              <h2 className="font-headline text-2xl font-semibold text-primary mb-1">
                1. Customer &amp; Studio Contact
              </h2>
              <p className="text-sm text-on-surface-variant mb-6">
                Confirm who will receive order updates and studio proofing
                notifications.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="chkName"
                    className="block font-label text-xs font-semibold text-primary mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="chkName"
                    type="text"
                    value={chkName}
                    onChange={(e) => setChkName(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chkEmail"
                    className="block font-label text-xs font-semibold text-primary mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="chkEmail"
                    type="email"
                    value={chkEmail}
                    onChange={(e) => setChkEmail(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="chkPhone"
                    className="block font-label text-xs font-semibold text-primary mb-1"
                  >
                    Mobile Number (for dispatch SMS)
                  </label>
                  <input
                    id="chkPhone"
                    type="tel"
                    value={chkPhone}
                    onChange={(e) => setChkPhone(e.target.value)}
                    className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
              <div className="mt-6 flex items-center justify-between">
                <Link
                  href={buyNow && directCheckoutItem ? (directCheckoutItem.isCombo ? `/combos/${directCheckoutItem.comboSlug}` : `/products/${directCheckoutItem.productId}`) : "/cart"}
                  className="inline-flex items-center gap-1.5 text-sm font-label font-semibold text-primary hover:underline"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>{buyNow ? "Back to Product" : "Back to Cart"}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleStep1Next}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer"
                >
                  <span>Continue to Delivery Address</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          {/* Step 2: Delivery Address */}
          {step === 2 && (
            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 md:p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <h2 className="font-headline text-2xl font-semibold text-primary">
                  2. Delivery Address
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewAddr((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-label font-semibold text-primary px-3 py-1.5 rounded-full border border-tertiary hover:bg-primary-container cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showNewAddr ? "Cancel" : "Add New Address"}</span>
                </button>
              </div>
              <p className="text-sm text-on-surface-variant mb-6">
                Select a saved address or enter a new insured courier
                destination.
              </p>

              {showNewAddr && (
                <form
                  onSubmit={handleSaveNewAddress}
                  className="mb-6 p-4 rounded-xl border-2 border-tertiary bg-primary-container/25 grid grid-cols-1 sm:grid-cols-2 gap-3"
                >
                  <input name="checkout-address-label"
                    type="text"
                    placeholder="Label (e.g., Parents' Home)"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
                  />
                  <input name="checkout-address-street"
                    type="text"
                    placeholder="Street & Apartment"
                    value={newStreet}
                    onChange={(e) => setNewStreet(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
                  />
                  <input name="checkout-address-city"
                    type="text"
                    placeholder="City"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input name="checkout-address-state"
                      type="text"
                      placeholder="State"
                      value={newState}
                      onChange={(e) => setNewState(e.target.value)}
                      className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
                    />
                    <input name="checkout-address-postal-code"
                      type="text"
                      placeholder="PIN Code"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      className="rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-full bg-primary text-on-primary font-label text-xs font-semibold hover:bg-secondary cursor-pointer"
                    >
                      Save &amp; Select Address
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                {addresses.map((addr) => {
                  const checked = activeAddressObj?.id === addr.id;
                  return (
                    <label
                      key={addr.id}
                      className={`p-4 rounded-xl cursor-pointer flex items-start gap-3 transition-colors ${
                        checked
                          ? "border-2 border-primary bg-primary-container/40"
                          : "border border-outline-variant bg-surface hover:border-primary"
                      }`}
                    >
                      <input
                        type="radio"
                        name="savedAddr"
                        checked={checked}
                        onChange={() => setSelectedAddrId(addr.id)}
                        className="mt-1 accent-primary"
                      />
                      <span>
                        <span className="block font-label text-sm font-semibold text-primary">
                          {addr.label}
                        </span>
                        <span className="block text-xs text-on-surface-variant mt-1 leading-relaxed">
                          {addr.street}, {addr.city} {addr.pincode}, {addr.state}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="deliveryNotes"
                  className="block font-label text-xs font-semibold text-primary mb-1"
                >
                  Delivery Instructions (Optional)
                </label>
                <input
                  id="deliveryNotes"
                  type="text"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="e.g. Call upon arrival at security gate"
                  className="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="mt-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-5 py-2.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleStep2Next}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer"
                >
                  <span>Continue to Order Review</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          {/* Step 3: Order Review */}
          {step === 3 && (
            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 md:p-8 shadow-sm">
              <h2 className="font-headline text-2xl font-semibold text-primary mb-1">
                3. Order Review
              </h2>
              <p className="text-sm text-on-surface-variant mb-6">
                Verify your custom specifications, delivery address, and
                archival finishes before payment.
              </p>

              <div className="p-4 rounded-xl bg-primary-container/40 border border-outline-variant mb-5 text-xs">
                <p className="font-label font-semibold text-primary">
                  Delivering to: {chkName} ({chkPhone})
                </p>
                <p className="text-on-surface-variant mt-0.5">
                  {formattedAddress}
                </p>
                {deliveryNotes && (
                  <p className="text-on-surface-variant mt-0.5">
                    Note: {deliveryNotes}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3">
                {cart.map((item) => (
                  <div
                    key={item.cartItemId}
                    className="flex flex-col sm:flex-row sm:items-center gap-4 p-3.5 rounded-xl border border-outline-variant bg-surface"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <Image unoptimized width={64} height={64} loading="eager"
                        src={catalogueImageSrc(item.img, item.productId)}
                        alt={item.name}
                        className="w-16 h-16 rounded-md object-cover border border-outline-variant shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-headline text-base font-semibold text-primary">
                          {item.name}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          Qty: {item.qty} · {item.meta}
                        </p>
                        {item.priceNote && (
                          <p className="text-[11px] font-medium text-secondary">
                            {item.priceNote}
                          </p>
                        )}
                        {item.uploadedPhotos && item.uploadedPhotos.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {item.uploadedPhotos.map((grp) => (
                              <span
                                key={grp.groupId}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary-container/60 border border-outline-variant text-[11px] font-label font-semibold text-primary"
                              >
                                {grp.googleDriveLink
                                  ? `${grp.groupLabel}: Drive Link`
                                  : `${grp.groupLabel}: ${grp.photos.length}/${grp.requiredCount}`}
                              </span>
                            ))}
                          </div>
                        ) : item.googleDriveLink ? (
                          <div className="mt-1.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-primary-container/60 border border-outline-variant max-w-full">
                            <Link2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                            <a
                              href={item.googleDriveLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-label font-semibold text-primary hover:underline truncate max-w-56"
                            >
                              Drive Link: {item.googleDriveLink}
                            </a>
                          </div>
                        ) : (
                          item.uploadedPhoto && (
                            <div className="mt-1.5 inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-primary-container/60 border border-outline-variant">
                              <NativeMediaImage
                                src={item.uploadedPhoto.dataUrl}
                                alt={`Uploaded photo for ${item.name}`}
                                className="w-7 h-7 rounded object-cover border border-tertiary shrink-0"
                              />
                              <span className="text-[11px] font-label font-semibold text-primary truncate max-w-48">
                                Photo: {item.uploadedPhoto.fileName}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                    <p className="font-title text-base font-semibold text-primary tabular-nums self-end sm:self-center">
                      {formatINR(item.price * item.qty)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-5 py-2.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary cursor-pointer"
                >
                  <span>Continue to Payment</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          {/* Step 4: Payment Options */}
          {step === 4 && (
            <section className="bg-surface-container-lowest rounded-xl border border-outline-variant p-6 md:p-8 shadow-sm">
              <h2 className="font-headline text-2xl font-semibold text-primary mb-1">
                4. Payment Method
              </h2>
              <p className="text-sm text-on-surface-variant mb-6">
                Choose a simulated payment method. No money will be charged. Do not enter real payment details.
              </p>

              <div className="flex flex-col gap-3">
                <label
                  className={`p-4 rounded-xl cursor-pointer flex items-center justify-between ${
                    payMethod === "UPI / QR (GPay, PhonePe, BHIM)"
                      ? "border-2 border-primary bg-primary-container/40"
                      : "border border-outline-variant bg-surface hover:border-primary"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="payMethod"
                      checked={payMethod === "UPI / QR (GPay, PhonePe, BHIM)"}
                      onChange={() =>
                        setPayMethod("UPI / QR (GPay, PhonePe, BHIM)")
                      }
                      className="accent-primary"
                    />
                    <span>
                      <span className="block font-label text-sm font-semibold text-primary">
                        UPI / QR (GPay, PhonePe, BHIM)
                      </span>
                      <span className="block text-xs text-on-surface-variant">
                        Simulated UPI payment; no UPI ID needed
                      </span>
                    </span>
                  </span>
                  <QrCode className="w-5 h-5 text-primary" aria-hidden="true" />
                </label>

                <label
                  className={`p-4 rounded-xl cursor-pointer flex items-center justify-between ${
                    payMethod === "Credit or Debit Card"
                      ? "border-2 border-primary bg-primary-container/40"
                      : "border border-outline-variant bg-surface hover:border-primary"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="payMethod"
                      checked={payMethod === "Credit or Debit Card"}
                      onChange={() => setPayMethod("Credit or Debit Card")}
                      className="accent-primary"
                    />
                    <span>
                      <span className="block font-label text-sm font-semibold text-primary">
                        Credit or Debit Card
                      </span>
                      <span className="block text-xs text-on-surface-variant">
                        Simulated card payment; no card details needed
                      </span>
                    </span>
                  </span>
                  <CreditCard
                    className="w-5 h-5 text-primary"
                    aria-hidden="true"
                  />
                </label>

                <label
                  className={`p-4 rounded-xl cursor-pointer flex items-center justify-between ${
                    payMethod === "Net Banking"
                      ? "border-2 border-primary bg-primary-container/40"
                      : "border border-outline-variant bg-surface hover:border-primary"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="payMethod"
                      checked={payMethod === "Net Banking"}
                      onChange={() => setPayMethod("Net Banking")}
                      className="accent-primary"
                    />
                    <span>
                      <span className="block font-label text-sm font-semibold text-primary">
                        Net Banking
                      </span>
                      <span className="block text-xs text-on-surface-variant">
                        Simulated banking payment; no bank details needed
                      </span>
                    </span>
                  </span>
                  <Building2
                    className="w-5 h-5 text-primary"
                    aria-hidden="true"
                  />
                </label>

              </div>

              <div className="mt-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="px-5 py-2.5 rounded-full border border-outline-variant text-primary font-label text-xs font-semibold hover:bg-primary-container cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={isPlacing}
                  onClick={handleConfirmOrder}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-gold-shimmer text-on-tertiary font-label text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {isPlacing
                      ? "Confirming Order..."
                      : "Place Test Order - No Payment"}
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* Step 5: Order Confirmation */}
          {step === 5 && confirmedOrder && (
            <section className="bg-surface-container-lowest rounded-xl border-4 border-tertiary border-gold-frame p-8 md:p-10 shadow-sm text-center">
              <div className="w-16 h-16 rounded-full bg-primary-container text-primary inline-flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
              </div>
              <h2 className="font-headline text-3xl font-semibold text-primary">
                Order Confirmed
              </h2>
              <p className="text-sm md:text-base text-on-surface-variant mt-2 max-w-lg mx-auto">
                Thank you, {chkName}! Your keepsakes are now queued for archival
                printing at our Bengaluru studio.
              </p>

              <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-primary-container text-primary font-mono text-sm font-medium mt-5">
                ORDER #{confirmedOrder.orderNumber}
              </div>

              <p className="text-xs text-on-surface-variant mt-3">
                Estimated Dispatch: {confirmedOrder.estimatedDispatch} · Paid via{" "}
                {confirmedOrder.paymentMethod}
              </p>

              <div className="mt-6 text-left border-t border-outline-variant pt-5 flex flex-col gap-3">
                <p className="font-label text-xs font-semibold text-secondary uppercase tracking-wider">
                  Confirmed Keepsakes &amp; Customer Photos
                </p>
                {confirmedOrder.items.map((item, idx) => (
                  <div
                    key={`${item.productId}-${idx}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface border border-outline-variant"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <NativeMediaImage
                        src={item.uploadedPhoto?.dataUrl || catalogueImageSrc(item.img, item.productId)}
                        alt={item.uploadedPhoto?.fileName || item.name}
                        className="w-12 h-12 rounded-md object-cover border border-tertiary shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-headline text-sm font-semibold text-primary truncate">
                          {item.name} (×{item.qty})
                        </p>
                        {item.uploadedPhoto && (
                          <p className="text-[11px] text-on-surface-variant truncate">
                            Uploaded Photo: {item.uploadedPhoto.fileName}
                          </p>
                        )}
                        {item.googleDriveLink && (
                          <p className="text-[11px] text-on-surface-variant truncate">
                            Google Drive Link: {item.googleDriveLink}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="font-title text-sm font-semibold text-primary tabular-nums shrink-0">
                      {formatINR(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/profile?tab=orders"
                  className="px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary"
                >
                  Track Order &amp; History
                </Link>
                <Link
                  href="/"
                  className="px-6 py-3 rounded-full border border-outline-variant text-primary font-label text-sm font-semibold hover:bg-primary-container"
                >
                  Return to Storefront
                </Link>
              </div>
            </section>
          )}
        </div>

        {/* Persistent Bag Summary (Right Column, not a navigation sidebar) */}
        <aside className={`lg:col-span-4 bg-surface-container-lowest rounded-xl border border-outline-variant p-6 shadow-sm sticky top-24 ${step === 1 ? "block" : "max-[767px]:hidden"}`}>
          <h2 className="font-headline text-2xl font-semibold text-primary pb-3 border-b border-outline-variant">
            Bag Summary
          </h2>
          <div className="py-3 border-b border-outline-variant flex flex-col gap-2.5">
            {(confirmedOrder ? confirmedOrder.items : cart).map((item, idx) => (
              <div
                key={`${item.productId}-${idx}`}
                className="flex items-center gap-2.5 text-xs"
              >
                <NativeMediaImage
                  src={item.uploadedPhoto?.dataUrl || catalogueImageSrc(item.img, item.productId)}
                  alt={item.uploadedPhoto?.fileName || item.name}
                  className="w-10 h-10 rounded object-cover border border-tertiary shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-primary truncate">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-on-surface-variant truncate">
                    Qty {item.qty}
                    {item.uploadedPhoto
                      ? ` · ${item.uploadedPhoto.fileName}`
                      : item.googleDriveLink
                      ? " · Google Drive Link"
                      : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <dl className="flex flex-col gap-2.5 py-4 border-b border-outline-variant text-sm">
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">
                Items ({displayCount})
              </dt>
              <dd className="tabular-nums font-semibold">
                {formatINR(displaySubtotal)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">Insured Delivery</dt>
              <dd className="text-primary font-label text-xs font-semibold">
                Free
              </dd>
            </div>
          </dl>
          <div className="flex justify-between pt-4">
            <span className="font-headline text-xl font-semibold text-primary">
              Total
            </span>
            <span className="font-headline text-2xl font-semibold text-primary tabular-nums">
              {formatINR(displayTotal)}
            </span>
          </div>
        </aside>
      </div>
    </main>
  );
}
