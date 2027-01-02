"use client";

import {useEffect,useRef,useState} from "react";
import {Edit3,Plus,Trash2,Wallet,CreditCard} from "lucide-react";
import {backendLoadSavedUpiIds,backendSaveUpiIds} from "@/lib/backend-v2";
import {normalizeUpiId} from "@/lib/customer-payments";
import {ConfirmDialog} from "@/components/shared/ConfirmDialog";
import { PaymentFaqs } from "@/components/customer/PaymentFaqs";

export function SavedUpiPanel(){
  const [ids,setIds]=useState<string[]>([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState("");
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  const [formOpen,setFormOpen]=useState(false);
  const [editing,setEditing]=useState<string|null>(null);
  const [value,setValue]=useState("");
  const [deleteId,setDeleteId]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const saving=useRef(false);
  useEffect(()=>{
    let alive=true;
    void backendLoadSavedUpiIds().then(rows=>{if(alive){setIds(rows);setLoading(false);setLoadError("");}}).catch(()=>{if(alive){setLoading(false);setLoadError("Could not load saved UPI IDs.");}});
    return()=>{alive=false;};
  },[retry]);
  function open(id?:string){setEditing(id??null);setValue(id??"");setError("");setFormOpen(true);}
  async function persist(next:string[]){
    if(saving.current)return false;
    saving.current=true;setBusy(true);setError("");
    try{await backendSaveUpiIds(next);setIds(next);return true;}catch(e){setError(e instanceof Error?e.message:"Unable to save UPI IDs. Please retry.");return false;}finally{saving.current=false;setBusy(false);}
  }
  async function save(e:React.FormEvent){
    e.preventDefault();const normalized=normalizeUpiId(value);
    if(!normalized){setError("Enter a valid UPI ID, for example name@bank.");return;}
    if(ids.some(id=>id!==editing&&id===normalized)){setError("This UPI ID is already saved.");return;}
    if(!editing&&ids.length>=10){setError("You can save up to 10 UPI IDs.");return;}
    const next=editing?ids.map(id=>id===editing?normalized:id):[...ids,normalized];
    if(await persist(next)){setFormOpen(false);setEditing(null);setValue("");}
  }
  return <section data-saved-upi className="min-w-0">
    <div className="flex flex-wrap justify-between items-start gap-3 mb-5"><div><h2 className="font-headline text-2xl font-semibold text-primary">Saved UPI IDs</h2><p className="text-sm text-on-surface-variant mt-1">Manage UPI addresses saved to your account. No UPI PIN or bank credentials are stored.</p></div><button type="button" disabled={loading||!!loadError||busy||ids.length>=10} onClick={()=>open()} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-primary text-on-primary text-sm font-semibold disabled:opacity-40"><Plus className="w-4 h-4"/>Add UPI ID</button></div>
    {error&&<p role="alert" className="text-sm text-error mb-3 break-words">{error}</p>}
    {loading?<p role="status" className="text-sm">Loading saved UPI IDs...</p>:loadError?<p role="alert" className="text-sm text-error">{loadError} <button type="button" onClick={()=>{setLoading(true);setRetry(v=>v+1);}} className="underline font-semibold">Retry</button></p>:<>
      {formOpen&&<form onSubmit={save} className="border border-outline-variant bg-surface rounded-md p-4 mb-4"><h3 className="font-semibold text-primary text-sm mb-2">{editing?"Edit UPI ID":"Add UPI ID"}</h3><label className="block text-xs font-semibold text-primary">UPI address<input autoFocus aria-label="UPI address" value={value} onChange={e=>setValue(e.target.value)} placeholder="name@bank" type="text" maxLength={141} autoComplete="off" className="mt-1 w-full max-w-sm rounded-md bg-surface-container-lowest border border-outline-variant px-3 py-2.5 text-sm"/></label><p className="text-xs text-on-surface-variant mt-2">Saved for future use. It does not authorize a payment or verify the account.</p><div className="flex flex-wrap gap-2 mt-3"><button type="submit" disabled={busy} className="rounded-md px-4 py-2 text-sm bg-primary text-on-primary font-semibold disabled:opacity-40">Save UPI ID</button><button type="button" disabled={busy} onClick={()=>{setFormOpen(false);setError("");}} className="rounded-md px-4 py-2 text-sm border border-outline-variant">Cancel</button></div></form>}
      {ids.length?<div className="border border-outline-variant rounded-md divide-y divide-outline-variant">{ids.map(id=><article data-upi-row key={id} className="flex flex-wrap gap-3 items-center justify-between p-4"><span className="flex items-center gap-2 min-w-0"><Wallet className="w-5 h-5 text-secondary shrink-0"/><span className="font-semibold text-sm break-all">{id}</span></span><div className="flex gap-2"><button type="button" disabled={busy} onClick={()=>open(id)} className="inline-flex items-center gap-1 rounded-md px-3 py-2 border border-outline-variant text-primary text-xs font-semibold"><Edit3 className="w-3.5 h-3.5"/>Edit</button><button type="button" disabled={busy} onClick={()=>setDeleteId(id)} className="inline-flex items-center gap-1 rounded-md px-3 py-2 border border-outline-variant text-error text-xs font-semibold"><Trash2 className="w-3.5 h-3.5"/>Remove</button></div></article>)}</div>:<div className="border border-outline-variant rounded-md p-8 text-center"><Wallet className="mx-auto w-9 h-9 text-secondary mb-2"/><p className="font-semibold text-primary">No saved UPI IDs</p><p className="text-xs text-on-surface-variant mt-1">Add a UPI address to keep it with your account.</p></div>}
    </>}
    <ConfirmDialog open={!!deleteId} title="Remove saved UPI ID?" message="This UPI address will be removed from your account." confirmLabel="Remove" onCancel={()=>setDeleteId(null)} onConfirm={()=>{const id=deleteId;setDeleteId(null);if(id)void persist(ids.filter(v=>v!==id));}}/>
    <PaymentFaqs section="upi"/>
  </section>;
}

export function SavedCardsPanel(){
  return <section data-saved-cards><h2 className="font-headline text-2xl font-semibold text-primary">Saved Cards</h2><p className="text-sm text-on-surface-variant mt-1 mb-5">Manage securely tokenized payment cards.</p><div className="border border-outline-variant rounded-md p-8 text-center"><CreditCard className="mx-auto w-10 h-10 text-secondary mb-3"/><h3 className="font-semibold text-primary">No saved cards</h3><p className="text-sm text-on-surface-variant mt-2">Card saving and removal will be available after a secure payment gateway is integrated. Full card numbers and CVVs are never stored in this account.</p><button type="button" disabled className="mt-4 rounded-md px-4 py-2 text-sm font-semibold bg-surface-container border border-outline-variant text-on-surface-variant opacity-70">Add card (not available yet)</button></div><PaymentFaqs section="cards"/></section>;
}
