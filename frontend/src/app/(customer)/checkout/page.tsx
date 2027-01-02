"use client";

import Image from "next/image";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";
import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, Building2, Check, CheckCircle2, CreditCard,
  Link2, Lock, Mail, Plus, QrCode, ShoppingBag,
} from "lucide-react";
import { formatINR } from "@/data/catalogue";
import { useStore } from "@/context/StoreContext";
import { CheckoutAddressModal } from "@/components/customer/CheckoutAddressModal";
import { isIndianMobile, isIndianPin } from "@/lib/customer-contact-validation";
import type { CartItem, CustomerOrder, SavedAddress } from "@/types/store";

type Step = 1 | 2 | 3 | 4;
const STEPS = [
  { num: 1, label: "Address" },
  { num: 2, label: "Order Summary" },
  { num: 3, label: "Payment" },
] as const;
const PAYMENT_METHODS = [
  { value: "UPI / QR (GPay, PhonePe, BHIM)", hint: "Simulated UPI payment; no UPI ID needed", icon: QrCode },
  { value: "Credit or Debit Card", hint: "Simulated card payment; no card details needed", icon: CreditCard },
  { value: "Net Banking", hint: "Simulated banking payment; no bank details needed", icon: Building2 },
] as const;
type PaymentMethod = typeof PAYMENT_METHODS[number]["value"];
const panel = "rounded-lg border border-outline-variant bg-surface-container-lowest shadow-sm";

export default function CheckoutPage() {
  return <Suspense fallback={<main role="status" className="p-8 text-center">Loading checkout...</main>}><CheckoutRoute /></Suspense>;
}
function CheckoutRoute() {
  const buyNow=useSearchParams().get("mode")==="buy-now";
  const { hydrated,sessionReady,isLoggedIn,profile,customerDataStatus,loadCustomerResource,directCheckoutItem }=useStore();
  if(!hydrated||!sessionReady||(isLoggedIn&&customerDataStatus.cart!=="ready"))return <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-14 text-center text-sm text-on-surface-variant" role="status">{customerDataStatus.cart==="error"?<>Could not load your shopping bag. <button type="button" className="underline" onClick={()=>void loadCustomerResource("cart").catch(()=>{})}>Retry</button></>:"Loading your shopping bag..."}</main>;
  if(!isLoggedIn) return (
    <main className="flex-1 max-w-xl mx-auto w-full px-4 py-14 text-center">
      <h1 className="font-headline font-semibold text-primary">Sign in to checkout</h1>
      {buyNow&&directCheckoutItem&&<p className="mt-3">{directCheckoutItem.name} · Quantity {directCheckoutItem.qty}</p>}
      <p className="mt-2 text-on-surface-variant">Sign in to continue your order securely.</p>
      <Link href="/customer/auth" className="mt-5 inline-flex rounded-full bg-primary text-on-primary px-6 py-3 font-semibold">Sign In</Link>
    </main>
  );
  return <CheckoutInner key={profile.id+":"+buyNow} buyNow={buyNow} />;
}

function CheckoutItem({item}:{item:CartItem}) {
  return (
    <article data-checkout-item className="grid grid-cols-[78px_minmax(0,1fr)] sm:grid-cols-[104px_minmax(0,1fr)] gap-3 sm:gap-5 px-4 sm:px-6 py-4 border-b border-outline-variant last:border-b-0 min-w-0">
      <div className="flex flex-col items-start gap-2.5">
        <Image unoptimized width={400} height={400} src={catalogueImageSrc(item.img,item.productId)} alt={item.name} className="w-full aspect-square rounded-md object-contain bg-[#FAF6EE] border border-outline-variant" />
        <span className="rounded-md border border-outline-variant px-2.5 py-1 text-xs font-semibold text-primary">Qty: {item.qty}</span>
      </div>
      <div className="min-w-0 flex flex-col gap-1.5">
        <h3 className="checkout-item-title font-headline font-semibold text-primary break-words">{item.name}</h3>
        <div className="text-xs text-on-surface-variant flex flex-wrap gap-x-2 gap-y-1">
          <span>{item.category}</span>
          {Object.entries(item.options).map(([label,value])=><span key={label}>{label}: {value}</span>)}
        </div>
        {item.isCombo&&item.meta&&<p className="checkout-small text-on-surface-variant break-words">{item.meta}</p>}
        {item.monogram&&<p className="checkout-small text-on-surface-variant">Personalization: {item.monogram}</p>}
        {item.priceNote&&<p className="checkout-small text-secondary">{item.priceNote}</p>}
        <div className="flex flex-wrap items-baseline gap-2 mt-1">
          <strong className="font-title text-xl font-semibold text-primary tabular-nums">{formatINR(item.price*item.qty)}</strong>
          {item.qty>1&&<span className="text-xs text-on-surface-variant">({formatINR(item.price)} each)</span>}
        </div>
        {item.uploadedPhotos?.length ? (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {item.uploadedPhotos.map(grp=><span key={grp.groupId} className="text-[11px] break-words px-2 py-1 rounded-md border border-outline-variant text-on-surface-variant bg-surface">{grp.groupLabel}: {grp.googleDriveLink?"Drive link":grp.photos.length+"/"+grp.requiredCount+" photos"}</span>)}
          </div>
        ):item.googleDriveLink?(
          <a href={item.googleDriveLink} target="_blank" rel="noopener noreferrer" className="w-fit max-w-full inline-flex items-center gap-1.5 text-xs text-secondary hover:underline"><Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true"/>Google Drive link</a>
        ):item.uploadedPhoto&&(
          <div className="flex items-center gap-2 min-w-0"><NativeMediaImage src={item.uploadedPhoto.dataUrl} privateMedia={item.uploadedPhoto.backendPath?{bucket:"photo-order-images",path:item.uploadedPhoto.backendPath}:undefined} alt="Uploaded customer photo" className="w-7 h-7 rounded object-cover border border-tertiary shrink-0"/><span className="text-xs text-on-surface-variant truncate">{item.uploadedPhoto.fileName}</span></div>
        )}
      </div>
    </article>
  );
}

function CheckoutInner({buyNow}:{buyNow:boolean}) {
  const { hydrated,profile,cart:savedCart,directCheckoutItem,addresses,addAddress,placeOrder }=useStore();
  const cart=buyNow?(directCheckoutItem?[directCheckoutItem]:[]):savedCart;
  const cartCount=cart.reduce((sum,item)=>sum+item.qty,0);
  const cartSubtotal=cart.reduce((sum,item)=>sum+item.qty*item.price,0);
  const [stepOverride,setStep]=useState<Step|null>(null);
  const [chkName,setChkName]=useState(profile.name);
  const [chkEmail,setChkEmail]=useState(profile.email);
  const [chkPhone,setChkPhone]=useState(profile.phone);
  const [stepError,setStepError]=useState("");
  const defaultAddr=addresses.find(a=>a.isDefault)??addresses[0];
  const [selectedAddrId,setSelectedAddrId]=useState(defaultAddr?.id||"");
  const [deliveryNotes,setDeliveryNotes]=useState("");
  const [addressModal,setAddressModal]=useState<"address"|"contact"|null>(null);
  const [payMethod,setPayMethod]=useState<PaymentMethod>(PAYMENT_METHODS[0].value);
  const [isPlacing,setIsPlacing]=useState(false);
  const [confirmedOrder,setConfirmedOrder]=useState<CustomerOrder|null>(null);
  const activeAddressObj=addresses.find(a=>a.id===selectedAddrId)??defaultAddr;
  const formattedAddress=activeAddressObj?[activeAddressObj.recipientName,activeAddressObj.label,activeAddressObj.street,activeAddressObj.city,activeAddressObj.state,activeAddressObj.pincode,"India","Mobile: "+activeAddressObj.phone].join(", "):"No delivery address selected";
  const contactValid=chkName.trim().length>=2&&chkEmail.includes("@")&&isIndianMobile(chkPhone);
  const addressValid=!!activeAddressObj&&isIndianPin(activeAddressObj.pincode)&&isIndianMobile(activeAddressObj.phone);
  // A returning customer with a valid saved address is already ready for review.
  // Asynchronously loaded addresses may select the review stage until the user edits.
  const step:Step=stepOverride??(contactValid&&addressValid?2:1);
  const displayCount=confirmedOrder?confirmedOrder.items.reduce((sum,item)=>sum+item.qty,0):cartCount;
  const displaySubtotal=confirmedOrder?confirmedOrder.subtotal:cartSubtotal;
  const displayTotal=confirmedOrder?confirmedOrder.total:cartSubtotal;
  const backHref=buyNow&&directCheckoutItem?(directCheckoutItem.isCombo?"/combos/"+directCheckoutItem.comboSlug:"/products/"+directCheckoutItem.productId):"/cart";

  function changeAddress(){
    setStepError("");setStep(1);setAddressModal(null);
  }
  function validateContact(){
    if(chkName.trim().length<2||!chkEmail.includes("@")||!isIndianMobile(chkPhone)){
      setAddressModal(activeAddressObj?"contact":"address");
      setStepError("Please verify your customer contact details.");return false;
    }
    return true;
  }
  function validateDelivery(){
    if(!validateContact())return false;
    if(!activeAddressObj){setStepError("Please select or add a delivery address.");return false;}
    if(!isIndianPin(activeAddressObj.pincode)||!isIndianMobile(activeAddressObj.phone)){setStepError("Please select a delivery address with a valid PIN code and mobile number.");return false;}
    return true;
  }
  function saveContact(contact:{name:string;email:string;phone:string;notes:string}){
    setChkName(contact.name);setChkEmail(contact.email);setChkPhone(contact.phone);setDeliveryNotes(contact.notes);
    setStepError("");setAddressModal(null);
  }
  async function saveNewAddress(address:Omit<SavedAddress,"id">,notes:string,email:string):Promise<boolean>{
    const id=await addAddress(address);
    if(!id)return false;
    setSelectedAddrId(id);
    saveContact({name:address.recipientName,email,phone:address.phone,notes});
    return true;
  }
  async function handleConfirmOrder(){
    if(isPlacing)return;setStepError("");
    if(!validateDelivery()){setStep(1);return;}
    setIsPlacing(true);
    try{
      const order=await placeOrder({customerName:chkName,customerEmail:chkEmail,customerPhone:chkPhone,deliveryAddress:formattedAddress,deliveryNotes,paymentMethod:payMethod},buyNow);
      if(!order){setStepError("Stock changed while you were checking out. Please review your cart and try again.");return;}
      setConfirmedOrder(order);setStep(4);
    }catch(error){setStepError(error instanceof Error?error.message:"Order could not be confirmed. Please retry.");}
    finally{setIsPlacing(false);}
  }
  function continueCheckout(){
    if(step===3){void handleConfirmOrder();return;}
    setStepError("");
    if(!validateDelivery()){setStep(1);return;}
    setStep(step===1?2:3);
  }
  if(hydrated&&cart.length===0&&!confirmedOrder)return (
    <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-14 text-center">
      <div className={panel+" p-10 flex flex-col items-center gap-3"}>
        <ShoppingBag className="w-10 h-10 text-primary" aria-hidden="true"/>
        <h1 className="font-headline text-3xl font-semibold text-primary">{buyNow?"Your Buy Now Selection Has Expired":"Your Shopping Bag is Empty"}</h1>
        <p className="text-sm text-on-surface-variant max-w-md">{buyNow?"Return to the product and choose Buy Now again. Your shopping bag is unchanged.":"Add keepsakes to your cart before proceeding to studio checkout."}</p>
        <Link href="/products" className="mt-2 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-sm font-semibold hover:bg-secondary">Browse Products</Link>
      </div>
    </main>
  );

  return (
    <main data-checkout-page className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-4 sm:py-6 bg-[#f8f5ef]">
      <h1 className="sr-only">Complete Your Order</h1>
      <div data-checkout-layout className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-3 sm:gap-4 lg:gap-5 items-start">
        <div className="flex flex-col gap-3 min-w-0">
          <nav aria-label="Checkout steps" data-checkout-stepper className={panel+" px-3 sm:px-8 py-4"}>
            <ol className="checkout-steps mx-auto max-w-[520px] flex items-start">
              {STEPS.map(s=>{
                const complete=s.num<step,active=s.num===step;
                return <li key={s.num} data-step-state={complete?"complete":active?"active":"pending"} className="flex-1 relative flex flex-col items-center text-center">
                  <button type="button" disabled={!complete||step===4||isPlacing} aria-current={active?"step":undefined}
                    onClick={()=>{setStepError("");setStep(s.num);}}
                    className={"relative z-10 flex flex-col items-center gap-1.5 text-xs sm:text-sm whitespace-nowrap font-label "+(active?"font-semibold text-primary":complete?"text-primary":"text-on-surface-variant")}>
                    <span className={"w-7 h-7 rounded-full border-2 inline-flex items-center justify-center text-xs bg-surface-container-lowest "+(active?"bg-primary! text-on-primary border-primary":complete?"border-primary text-primary":"border-outline-variant text-on-surface-variant")}>
                      {complete?<Check className="w-4 h-4" aria-hidden="true"/>:s.num}
                    </span>
                    <span>{s.label}</span>
                  </button>
                </li>;
              })}
            </ol>
          </nav>
          {stepError&&<div role="alert" className="p-3 rounded-lg bg-error-container text-on-error-container text-sm font-semibold">{stepError}</div>}

          {step===1&&(
            <section data-checkout-address-form className={panel+" p-4 sm:p-6 flex flex-col gap-5"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="checkout-heading font-headline font-semibold text-primary">Delivery Address</h2>
                <Link href={backHref} className="inline-flex items-center gap-1 text-xs font-semibold text-secondary hover:underline"><ArrowLeft className="w-3.5 h-3.5" aria-hidden="true"/>{buyNow?"Back to Product":"Back to Cart"}</Link>
              </div>
              <div className="border-t border-outline-variant pt-4">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="checkout-subheading font-semibold text-primary">{addresses.length?"Saved addresses":"Add a delivery address"}</h3>
                  <button type="button" onClick={()=>{setStep(1);setStepError("");setAddressModal("address");}} className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-tertiary text-xs font-semibold text-primary hover:bg-primary-container"><Plus className="w-3.5 h-3.5" aria-hidden="true"/>Add New Address</button>
                </div>
                {addresses.length>0&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {addresses.map(addr=>{
                    const checked=activeAddressObj?.id===addr.id;
                    return <label key={addr.id} className={"p-3 rounded-md border cursor-pointer flex items-start gap-3 "+(checked?"border-primary bg-primary-container/30":"border-outline-variant bg-surface")}>
                      <input type="radio" name="savedAddr" checked={checked} onChange={()=>{setStep(1);setSelectedAddrId(addr.id);}} className="mt-1 accent-primary"/>
                      <span className="min-w-0"><span className="block font-semibold text-sm text-primary">{addr.label}</span><span className="block text-xs leading-relaxed text-on-surface-variant mt-1 break-words">{addr.street}, {addr.city}, {addr.state} {addr.pincode}</span></span>
                    </label>;
                  })}
                </div>}
                {addresses.length===0&&<p className="checkout-small text-on-surface-variant">No saved delivery address yet. Add a new address to continue.</p>}
              </div>
            </section>
          )}

          {(step===2||step===3)&&activeAddressObj&&(
            <section data-checkout-delivery className={panel+" p-4 sm:p-6"}>
              <div className="flex items-start justify-between gap-3 mb-3">
                <h2 className="checkout-heading font-headline font-semibold text-primary">Deliver to:</h2>
                <button type="button" disabled={isPlacing} onClick={changeAddress} className="px-4 py-2 rounded-md border border-outline-variant text-sm font-semibold text-primary hover:bg-primary-container disabled:opacity-60">Change</button>
              </div>
              <div className="flex flex-wrap items-center gap-2 mb-2"><strong className="text-base text-primary">{activeAddressObj.recipientName}</strong><span className="px-2 py-0.5 rounded bg-surface-container-high uppercase text-[11px] font-semibold text-on-surface-variant">{activeAddressObj.label}</span></div>
              <p className="checkout-address text-on-surface break-words">{activeAddressObj.street}, {activeAddressObj.city}, {activeAddressObj.state} {activeAddressObj.pincode}, India</p>
              <p className="checkout-address text-on-surface mt-1">{activeAddressObj.phone}</p>
              {deliveryNotes&&<p className="checkout-small text-on-surface-variant mt-2 break-words">Note: {deliveryNotes}</p>}
            </section>
          )}

          {(step===1||step===2)&&(
            <section data-checkout-order-summary className={panel+" overflow-hidden"}>
              <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant">
                <h2 className="checkout-heading font-headline font-semibold text-primary">Order Summary</h2>
                {!buyNow&&<Link href="/cart" className="text-xs font-semibold text-secondary hover:underline">Edit cart</Link>}
              </div>
              {cart.map(item=><CheckoutItem key={item.cartItemId} item={item}/>)}
              <div className="px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant">
                <div className="flex items-center gap-2.5 min-w-0"><Mail className="w-5 h-5 text-on-surface-variant shrink-0" aria-hidden="true"/><div className="min-w-0"><span className="text-xs text-on-surface-variant block">Email for order updates</span><span className="text-sm text-primary break-all">{chkEmail||"Email address required"}</span></div></div>
                <button type="button" onClick={()=>setAddressModal("contact")} className="text-xs font-semibold text-secondary hover:underline">{chkEmail?"Change email":"Add email"}</button>
              </div>
            </section>
          )}

          {step===3&&(
            <section className={panel+" p-4 sm:p-6"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="checkout-heading font-headline font-semibold text-primary">Payment Method</h2>
                <button type="button" disabled={isPlacing} onClick={()=>{setStepError("");setStep(2);}} className="text-xs font-semibold text-secondary hover:underline">Back to Order Summary</button>
              </div>
              <p className="checkout-small text-on-surface-variant mt-2">Choose a simulated payment method. No money will be charged. Do not enter real payment details.</p>
              <div className="flex flex-col gap-3 mt-4">
                {PAYMENT_METHODS.map(method=>{const Icon=method.icon;return <label key={method.value} className={"p-4 rounded-lg border cursor-pointer flex items-center justify-between gap-3 "+(payMethod===method.value?"border-primary bg-primary-container/30":"border-outline-variant bg-surface")}>
                  <span className="flex items-center gap-3 min-w-0"><input type="radio" name="payMethod" disabled={isPlacing} checked={payMethod===method.value} onChange={()=>setPayMethod(method.value)} className="accent-primary"/><span><span className="block text-sm font-semibold text-primary">{method.value}</span><span className="block text-xs text-on-surface-variant mt-1">{method.hint}</span></span></span>
                  <Icon className="w-5 h-5 text-primary shrink-0" aria-hidden="true"/>
                </label>;})}
              </div>
            </section>
          )}

          {step===4&&confirmedOrder&&(
            <section className={panel+" p-6 sm:p-10 text-center"}>
              <CheckCircle2 className="w-12 h-12 text-primary mx-auto mb-3" aria-hidden="true"/>
              <h2 className="font-headline font-semibold text-primary checkout-heading">Order Confirmed</h2>
              <p className="checkout-address text-on-surface-variant mt-2">Thank you, {chkName}! Your keepsakes are now queued for archival printing.</p>
              <div className="mt-4 inline-flex px-5 py-2 rounded-full bg-primary-container text-primary font-mono text-sm">ORDER #{confirmedOrder.orderNumber}</div>
              <p className="checkout-small text-on-surface-variant mt-3">Estimated Dispatch: {confirmedOrder.estimatedDispatch} · Test payment method: {confirmedOrder.paymentMethod}</p>
              <div className="mt-5 text-left border-t border-outline-variant">
                {confirmedOrder.items.map((item,idx)=><div key={item.productId+"-"+idx} className="py-3 flex items-center gap-3 border-b border-outline-variant"><NativeMediaImage src={item.uploadedPhoto?.backendPath?item.uploadedPhoto.dataUrl:item.uploadedPhoto?.dataUrl||catalogueImageSrc(item.img,item.productId)} privateMedia={item.uploadedPhoto?.backendPath?{bucket:"photo-order-images",path:item.uploadedPhoto.backendPath}:undefined} alt={item.name} className="w-12 h-12 rounded-md object-cover border border-outline-variant shrink-0"/><div className="flex-1 min-w-0"><span className="font-semibold text-sm text-primary break-words">{item.name} (x{item.qty})</span>{item.uploadedPhoto&&<span className="block text-xs text-on-surface-variant truncate">{item.uploadedPhoto.fileName}</span>}{item.googleDriveLink&&<span className="block text-xs text-on-surface-variant">Google Drive link attached</span>}</div><strong className="text-sm text-primary tabular-nums">{formatINR(item.price*item.qty)}</strong></div>)}
              </div>
              <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/orders" className="rounded-md px-5 py-3 bg-primary text-on-primary text-sm font-semibold">View Orders</Link><Link href="/" className="rounded-md px-5 py-3 border border-outline-variant text-primary text-sm font-semibold">Return to Storefront</Link></div>
            </section>
          )}
        </div>

        <aside data-checkout-price className="flex flex-col gap-3 min-w-0 lg:sticky lg:top-24" aria-label="Price details">
          <h2 className="checkout-heading font-headline font-semibold text-primary px-1">Price Details</h2>
          <section className={panel+" px-4 sm:px-5 py-4"}>
            <dl className="flex flex-col gap-4 text-sm">
              <div className="flex justify-between items-start gap-3 text-on-surface"><dt>Selling Price ({displayCount} {displayCount===1?"item":"items"})</dt><dd className="font-semibold text-primary tabular-nums whitespace-nowrap">{formatINR(displaySubtotal)}</dd></div>
              <div className="flex justify-between items-start gap-3"><dt>Insured delivery &amp; packaging</dt><dd className="text-primary font-semibold text-xs whitespace-nowrap">Complimentary</dd></div>
              <div className="flex items-center justify-between gap-3 border-t border-outline-variant pt-4"><dt className="font-semibold text-primary">Total Amount</dt><dd className="font-title font-semibold text-lg text-primary tabular-nums whitespace-nowrap">{formatINR(displayTotal)}</dd></div>
            </dl>
            <div className="mt-4 rounded-md bg-primary-container/40 px-3 py-2.5 flex items-center gap-2 text-xs text-primary"><Lock className="h-4 w-4 shrink-0" aria-hidden="true"/>Secure checkout · complimentary studio packaging</div>
          </section>
          {step!==4&&<section data-checkout-continue className={panel+" p-3 flex items-center justify-between gap-3"}>
            <div className="min-w-0"><span className="text-[11px] text-on-surface-variant block">Total payable</span><span className="font-title font-semibold text-xl text-primary tabular-nums">{formatINR(displayTotal)}</span></div>
            <button type="button" onClick={continueCheckout} disabled={isPlacing} aria-label={step===1?"Continue to Order Summary":step===2?"Continue to Payment":"Place Test Order - No Payment"} className="min-w-[110px] sm:min-w-[145px] rounded-md bg-gold-shimmer text-on-tertiary px-4 py-3 text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60">
              {step===3?(isPlacing?"Confirming...":"Place Test Order"):"Continue"}
              {step===3?<Lock className="w-4 h-4 shrink-0" aria-hidden="true"/>:<ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true"/>}
            </button>
          </section>}
        </aside>
      </div>
      {addressModal&&<CheckoutAddressModal key={addressModal} profileName={chkName} profileEmail={chkEmail} profilePhone={chkPhone} initialNotes={deliveryNotes} firstAddress={addresses.length===0} contactOnly={addressModal==="contact"} onClose={()=>setAddressModal(null)} onSave={saveNewAddress} onSaveContact={saveContact}/>}
    </main>
  );
}
