"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, MapPin, X } from "lucide-react";
import { isIndianMobile, isIndianPin } from "@/lib/customer-contact-validation";
import type { SavedAddress } from "@/types/store";

const INDIA_STATES = [
  "Andaman and Nicobar Islands","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chandigarh",
  "Chhattisgarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Goa","Gujarat","Haryana",
  "Himachal Pradesh","Jammu and Kashmir","Jharkhand","Karnataka","Kerala","Ladakh","Lakshadweep",
  "Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Puducherry",
  "Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal",
];
const field="w-full min-w-0 rounded-lg border border-outline-variant bg-white px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
const label="block font-semibold text-sm text-primary";

interface Props {
  profileName:string;
  profileEmail:string;
  profilePhone:string;
  initialNotes:string;
  firstAddress:boolean;
  contactOnly?:boolean;
  onClose:()=>void;
  onSave:(address:Omit<SavedAddress,"id">,notes:string,email:string)=>Promise<boolean>;
  onSaveContact:(contact:{name:string;email:string;phone:string;notes:string})=>void;
}

export function CheckoutAddressModal({profileName,profileEmail,profilePhone,initialNotes,firstAddress,contactOnly=false,onClose,onSave,onSaveContact}:Props) {
  const dialogRef=useRef<HTMLDialogElement>(null);
  const bodyRef=useRef<HTMLDivElement>(null);
  const [name,setName]=useState(profileName);
  const [email,setEmail]=useState(profileEmail);
  const [phone,setPhone]=useState(profilePhone);
  const [pin,setPin]=useState("");
  const [building,setBuilding]=useState("");
  const [area,setArea]=useState("");
  const [landmark,setLandmark]=useState("");
  const [city,setCity]=useState("");
  const [state,setState]=useState("");
  const [addressType,setAddressType]=useState("Home");
  const [isDefault,setIsDefault]=useState(firstAddress);
  const [notes,setNotes]=useState(initialNotes);
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);

  useEffect(()=>{
    const dialog=dialogRef.current;
    const previous=document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow="hidden";
    return ()=>{if(dialog?.open)dialog.close();document.body.style.overflow=previous;};
  },[]);

  function fail(message:string) {
    setError(message);
    bodyRef.current?.scrollTo({top:0,behavior:"smooth"});
  }

  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();if(saving)return;setError("");
    if(name.trim().length<2||name.trim().length>120){fail("Please enter the recipient's full name.");return;}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){fail("Please enter a valid email address for order updates.");return;}
    if(!isIndianMobile(phone)){fail("Please enter a valid Indian mobile number.");return;}
    if(contactOnly){onSaveContact({name:name.trim(),email:email.trim(),phone:phone.trim(),notes:notes.trim()});return;}
    if(!isIndianPin(pin)){fail("Please enter a valid six-digit PIN code.");return;}
    if(!building.trim()||!area.trim()||!city.trim()||!state){fail("Please enter the building, area, town or city, and state.");return;}
    const street=[building.trim(),area.trim(),landmark.trim()?"Landmark: "+landmark.trim():""].filter(Boolean).join(", ");
    if(street.length>300){fail("Please shorten the building, area, or landmark to 300 characters in total.");return;}
    setSaving(true);
    try {
      const saved=await onSave({label:addressType,recipientName:name.trim(),phone:phone.trim(),street,city:city.trim(),state,pincode:pin.trim(),isDefault},notes.trim(),email.trim());
      if(!saved)fail("Address could not be saved. Please try again.");
    } catch {fail("Address could not be saved. Please try again.");}
    finally {setSaving(false);}
  }

  return (
    <dialog ref={dialogRef} data-checkout-address-dialog aria-modal="true" aria-labelledby="checkout-address-modal-title"
      onCancel={event=>{event.preventDefault();if(!saving)onClose();}}
      onClick={event=>{if(event.target===event.currentTarget&&!saving)onClose();}}>
      <div className="checkout-address-dialog-frame flex flex-col bg-surface-container-lowest">
        <header className="flex items-center justify-between gap-3 px-5 sm:px-7 py-3.5 bg-surface-container-high border-b border-outline-variant shrink-0">
          <h2 id="checkout-address-modal-title" className="font-headline font-semibold text-primary">{contactOnly?"Edit customer details":"Add an address"}</h2>
          <button type="button" aria-label={contactOnly?"Close customer details":"Close add address"} disabled={saving} onClick={onClose} className="inline-flex items-center justify-center w-9 h-9 rounded-full text-primary hover:bg-surface-container disabled:opacity-50"><X className="w-5 h-5" aria-hidden="true"/></button>
        </header>
        <form onSubmit={submit} noValidate className="min-h-0 flex flex-col flex-1">
          <div ref={bodyRef} className="min-h-0 overflow-y-auto px-5 sm:px-10 py-5 sm:py-7 flex-1">
            <h3 className="checkout-address-modal-subtitle font-headline font-semibold text-primary mb-4">{contactOnly?"Customer contact details":"Enter a new delivery address"}</h3>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-tertiary bg-primary-container/30 px-4 py-3.5 mb-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-primary"><MapPin className="w-5 h-5 shrink-0" aria-hidden="true"/>Save time. Autofill your profile details.</div>
              <button type="button" onClick={()=>{setName(profileName);setEmail(profileEmail);setPhone(profilePhone);}} className="rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-sm font-semibold text-primary hover:bg-primary-container">Autofill</button>
            </div>
            {error&&<div role="alert" className="mb-4 rounded-lg bg-error-container text-on-error-container p-3 text-sm font-semibold">{error}</div>}
            <div className="flex flex-col gap-4">
              {!contactOnly&&<label className={label}>Country/Region<select name="checkout-address-country" defaultValue="India" autoComplete="shipping country-name" className={field+" mt-1.5"}><option>India</option></select></label>}
              <label className={label}>Full name (First and Last name)<input name="checkout-address-recipient" autoComplete="shipping name" maxLength={120} value={name} onChange={e=>setName(e.target.value)} className={field+" mt-1.5"}/></label>
              <label className={label}>Email address<input name="checkout-contact-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} className={field+" mt-1.5"}/><span className="mt-1 block text-xs font-normal text-on-surface-variant">Used for order updates and delivery notifications</span></label>
              <label className={label}>Mobile number<input name="checkout-address-mobile" type="tel" autoComplete="shipping tel" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)} className={field+" mt-1.5"}/><span className="mt-1 block text-xs font-normal text-on-surface-variant">May be used to assist delivery</span></label>
              {!contactOnly&&<>
              <label className={label}>Pincode<input name="checkout-address-postal-code" inputMode="numeric" autoComplete="shipping postal-code" maxLength={6} placeholder="6 digits [0-9] PIN code" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,6))} className={field+" mt-1.5"}/></label>
              <label className={label}>Flat, House no., Building, Company, Apartment<input name="checkout-address-building" autoComplete="shipping address-line1" maxLength={150} value={building} onChange={e=>setBuilding(e.target.value)} className={field+" mt-1.5"}/></label>
              <label className={label}>Area, Street, Sector, Village<input name="checkout-address-area" autoComplete="shipping address-line2" maxLength={150} value={area} onChange={e=>setArea(e.target.value)} className={field+" mt-1.5"}/></label>
              <label className={label}>Landmark <span className="font-normal text-on-surface-variant">(optional)</span><input name="checkout-address-landmark" maxLength={100} placeholder="E.g. near Apollo hospital" value={landmark} onChange={e=>setLandmark(e.target.value)} className={field+" mt-1.5"}/></label>
              <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-3">
                <label className={label}>Town/City<input name="checkout-address-city" autoComplete="shipping address-level2" maxLength={100} value={city} onChange={e=>setCity(e.target.value)} className={field+" mt-1.5"}/></label>
                <label className={label}>State<select name="checkout-address-state" autoComplete="shipping address-level1" value={state} onChange={e=>setState(e.target.value)} className={field+" mt-1.5"}><option value="">Choose a state</option>{INDIA_STATES.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
              </div>
              <label className={label}>Address type<select name="checkout-address-type" value={addressType} onChange={e=>setAddressType(e.target.value)} className={field+" mt-1.5"}><option>Home</option><option>Work</option><option>Other</option></select></label>
              <label className="flex items-center gap-2.5 text-sm cursor-pointer text-on-surface"><input type="checkbox" name="checkout-address-default" checked={isDefault} onChange={e=>setIsDefault(e.target.checked)} className="accent-primary w-4 h-4"/>Make this my default address</label>
              </>}
              <details className="border-t border-outline-variant pt-3.5">
                <summary className="cursor-pointer list-none text-sm font-semibold text-primary flex flex-col gap-1">
                  <span>Delivery instructions (optional)</span>
                  <span className="text-secondary inline-flex items-center gap-1.5 font-normal">Add preferences, notes, access codes and more <ChevronDown className="w-4 h-4" aria-hidden="true"/></span>
                </summary>
                <label className="sr-only" htmlFor="checkout-address-instructions">Delivery instructions</label>
                <textarea id="checkout-address-instructions" name="checkout-address-instructions" value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500} rows={3} placeholder="e.g. Call on arrival at the entrance" className={field+" mt-3 resize-y"}/>
                <span className="text-xs text-on-surface-variant">Instructions apply to this order.</span>
              </details>
            </div>
          </div>
          <footer className="px-5 sm:px-10 py-4 bg-surface-container-lowest border-t border-outline-variant shrink-0">
            <button type="submit" disabled={saving} className="rounded-full bg-gold-shimmer text-on-tertiary min-w-[180px] px-6 py-3 font-semibold text-sm shadow-sm hover:opacity-95 disabled:opacity-60">{contactOnly?"Save customer details":saving?"Saving address...":"Use this address"}</button>
          </footer>
        </form>
      </div>
    </dialog>
  );
}
