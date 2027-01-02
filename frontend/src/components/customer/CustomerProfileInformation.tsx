"use client";

import {useEffect,useState,useRef} from "react";
import Link from "next/link";
import {CheckCircle2,ChevronDown,Edit3,X} from "lucide-react";
import {useStore} from "@/context/StoreContext";
import {backendLoadCustomerPersonalDetails} from "@/lib/backend-v2";
import {CUSTOMER_GENDERS,splitProfileName} from "@/lib/customer-personal-details";
import {isIndianMobile} from "@/lib/customer-contact-validation";
import type {CustomerGender} from "@/types/store";

const faq=[
  {question:"What happens when I update my email address (or mobile number)?",answer:"Your mobile number is updated in your profile and can be used for future order contact details. Existing orders and saved delivery addresses are not automatically changed. Your email is your sign-in identity, so changes require a verified account process; contact Customer Support for help."},
  {question:"Why do I need to provide my first and last name?",answer:"Your name helps us identify your account, personalize your experience, and prepare accurate order and delivery details. Enter your name as you would like it to appear. If you use only one name, you can leave the last name blank."},
  {question:"Why is my mobile number needed?",answer:"A correct mobile number helps with delivery coordination, order-related assistance and contact details for future purchases. You can manage delivery-specific numbers separately in Manage Addresses."},
  {question:"Why is my email address needed?",answer:"Your email identifies your customer account and is used for sign-in and password recovery. Keeping access to that email helps you securely recover your account."},
  {question:"Do I have to provide my gender?",answer:"No. Gender is optional. You can leave it blank or choose Prefer not to say. It is not required to place an order or receive delivery."},
  {question:"Who can see my profile information?",answer:"Your profile details are saved to your account. Authorized staff may access the name and contact details needed for account, order and support operations. Your optional gender preference is stored in your private customer settings."},
];
const field="w-full rounded-md border border-outline-variant bg-surface px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
const label="block font-label text-xs font-semibold text-primary mb-1";
type PersonalDetails={firstName:string;lastName:string;gender:CustomerGender|null};
type ProfileDraft={firstName:string;lastName:string;phone:string;gender:CustomerGender|""};

export function CustomerProfileInformation(){
  const {profile,updateProfile}=useStore();
  const [details,setDetails]=useState<PersonalDetails|null>(null);
  const [draft,setDraft]=useState<ProfileDraft|null>(null);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState("");
  const [retry,setRetry]=useState(0);
  const [saved,setSaved]=useState(false);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  const dialogRef=useRef<HTMLDialogElement>(null);
  const triggerRef=useRef<HTMLButtonElement>(null);
  const bodyRef=useRef<HTMLDivElement>(null);
  const editOpen=draft!==null;

  useEffect(()=>{
    let alive=true;
    void backendLoadCustomerPersonalDetails().then(result=>{
      if(alive){setDetails(result);setLoading(false);setLoadError("");}
    }).catch(()=>{if(alive){setLoadError("Could not load your personal information.");setLoading(false);}});
    return()=>{alive=false;};
  },[profile.id,retry]);

  useEffect(()=>{
    if(!editOpen)return;
    const dialog=dialogRef.current,trigger=triggerRef.current;
    const previous=document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow="hidden";
    return()=>{if(dialog?.open)dialog.close();document.body.style.overflow=previous;trigger?.focus();};
  },[editOpen]);

  function openEdit(){
    if(!details)return;
    setDraft({...details,phone:profile.phone,gender:details.gender??""});
    setError("");setSaved(false);
  }
  function closeEdit(){if(!saving.current){setDraft(null);setError("");}}
  function patchDraft(patch:Partial<ProfileDraft>){setDraft(current=>current?{...current,...patch}:current);setError("");}
  function fail(message:string){setError(message);bodyRef.current?.scrollTo({top:0,behavior:"smooth"});}

  async function save(event:React.FormEvent){
    event.preventDefault();if(saving.current||!draft)return;
    const first=draft.firstName.trim(),last=draft.lastName.trim(),mobile=draft.phone.trim();
    setSaved(false);setError("");
    if(!first||[first,last].filter(Boolean).join(" ").length<2||first.length>100||last.length>100){fail("Please enter a valid first name and last name (if applicable).");return;}
    if(mobile&&!isIndianMobile(mobile)){fail("Please enter a valid Indian mobile number.");return;}
    saving.current=true;setBusy(true);
    try{
      const result=await updateProfile({firstName:first,lastName:last,phone:mobile,gender:draft.gender||null});
      if(!result.ok){fail(result.error||"Profile could not be saved.");return;}
      setDetails({firstName:first,lastName:last,gender:draft.gender||null});setDraft(null);setSaved(true);
    }catch{fail("Profile could not be saved. Please retry.");}
    finally{saving.current=false;setBusy(false);}
  }
  const displayDetails=details??{...splitProfileName(profile.name),gender:null};

  return <section data-personal-information className="max-w-3xl">
    <div className="flex flex-wrap gap-3 items-start justify-between mb-6">
      <div><h2 className="font-headline text-2xl font-semibold text-primary mb-2">Profile Information</h2><p className="text-sm text-on-surface-variant">View your personal and contact details.</p></div>
      <button ref={triggerRef} type="button" data-edit-profile-trigger aria-haspopup="dialog" aria-expanded={editOpen} onClick={openEdit} disabled={loading||!!loadError||!details} className="inline-flex items-center gap-2 rounded-md border border-outline-variant px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary-container disabled:opacity-40 cursor-pointer"><Edit3 className="w-4 h-4" aria-hidden="true"/>Edit</button>
    </div>
    {loading?<p role="status" className="text-sm text-on-surface-variant">Loading your personal information...</p>:loadError?<p role="alert" className="text-sm text-error">{loadError} <button type="button" onClick={()=>{setLoading(true);setRetry(v=>v+1);}} className="underline font-semibold">Retry</button></p>:<>
      <dl data-profile-readonly className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[
          ["First Name",displayDetails.firstName],
          ["Last Name",displayDetails.lastName],
          ["Mobile Number",profile.phone],
          ["Email Address",profile.email],
          ["Gender (optional)",displayDetails.gender],
        ].map(([title,value])=><div key={title} className="min-w-0"><dt className={label}>{title}</dt><dd className="min-h-[42px] rounded-md border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-sm text-on-surface break-words">{value||"Not provided"}</dd></div>)}
      </dl>
      {saved&&<p role="status" className="inline-flex gap-1.5 items-center mt-4 text-xs font-semibold text-primary"><CheckCircle2 className="w-4 h-4"/>Profile saved to your account.</p>}
    </>}
    {draft&&<dialog ref={dialogRef} data-profile-edit-dialog aria-modal="true" aria-labelledby="profile-edit-title" onCancel={event=>{event.preventDefault();closeEdit();}} onClick={event=>{if(event.target===event.currentTarget)closeEdit();}}>
      <form onSubmit={save} className="order-customization-modal-frame flex flex-col bg-surface-container-lowest">
        <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-outline-variant bg-surface-container-high">
          <h2 id="profile-edit-title" className="font-headline font-semibold text-primary">Edit Profile Information</h2>
          <button type="button" aria-label="Close edit profile" disabled={busy} onClick={closeEdit} className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-primary hover:bg-surface-container disabled:opacity-40"><X className="w-5 h-5" aria-hidden="true"/></button>
        </header>
        <div ref={bodyRef} data-profile-edit-body className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {error&&<p role="alert" className="mb-4 p-3 rounded-md bg-error-container text-on-error-container text-sm">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block min-w-0"><span className={label}>First Name</span><input name="firstName" autoComplete="given-name" required maxLength={100} type="text" value={draft.firstName} onChange={e=>patchDraft({firstName:e.target.value})} disabled={busy} className={field}/></label>
            <label className="block min-w-0"><span className={label}>Last Name</span><input name="lastName" autoComplete="family-name" maxLength={100} type="text" value={draft.lastName} onChange={e=>patchDraft({lastName:e.target.value})} disabled={busy} className={field}/></label>
            <label className="block min-w-0"><span className={label}>Mobile Number</span><input name="mobile" autoComplete="tel" type="tel" value={draft.phone} onChange={e=>patchDraft({phone:e.target.value})} disabled={busy} className={field}/></label>
            <div className="min-w-0"><label htmlFor="customer-profile-email" className={label}>Email Address</label><input id="customer-profile-email" name="email" autoComplete="email" type="email" value={profile.email} readOnly aria-readonly="true" aria-describedby="customer-profile-email-note" className={field+" cursor-default opacity-80"}/><span id="customer-profile-email-note" className="block text-xs text-on-surface-variant mt-1">For email changes, <Link href="/profile?tab=support" className="underline text-primary">contact support</Link>.</span></div>
            <fieldset disabled={busy} className="sm:col-span-2 mt-2"><legend className={label}>Gender <span className="font-normal text-on-surface-variant">(optional)</span></legend><div className="flex flex-wrap gap-x-5 gap-y-3 mt-2">{CUSTOMER_GENDERS.map(option=><label key={option} className="flex items-center gap-2 text-sm cursor-pointer"><input type="radio" name="gender" value={option} checked={draft.gender===option} onChange={()=>patchDraft({gender:option})} className="w-4 h-4 accent-primary"/>{option}</label>)}<button type="button" onClick={()=>patchDraft({gender:""})} className="text-xs text-secondary underline">Clear</button></div></fieldset>
          </div>
        </div>
        <footer className="shrink-0 flex flex-wrap justify-end gap-3 px-4 sm:px-6 py-3 border-t border-outline-variant">
          <button type="button" disabled={busy} onClick={closeEdit} className="px-5 py-2.5 rounded-md border border-outline-variant text-sm font-semibold text-primary disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-md bg-primary text-on-primary text-sm font-semibold hover:bg-secondary disabled:opacity-50">{busy?"Saving...":"Save Changes"}</button>
        </footer>
      </form>
    </dialog>}
    <section data-profile-faq className="mt-8 pt-5 border-t border-outline-variant">
      <h3 className="font-headline font-semibold text-primary mb-3">FAQs</h3>
      <div className="divide-y divide-outline-variant">{faq.map(item=><details key={item.question} className="group py-3"><summary className="list-none flex items-center justify-between gap-3 cursor-pointer text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">{item.question}<ChevronDown className="w-4 h-4 shrink-0 group-open:rotate-180 transition-transform" aria-hidden="true"/></summary><p className="text-sm text-on-surface-variant mt-2 leading-relaxed">{item.answer}</p></details>)}</div>
    </section>
  </section>;
}
