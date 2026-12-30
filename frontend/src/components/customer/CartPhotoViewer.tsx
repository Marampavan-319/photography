"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, X } from "lucide-react";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";
import { backendCartPhotoPreview } from "@/lib/backend-v2";
import { getCartPhotos, type CartPhotoTarget } from "@/lib/cart-photo-selection";
import { processCustomerPhotoUpload } from "@/lib/photoUpload";
import type { CartItem, UploadedCustomerPhoto } from "@/types/store";

type Result = {ok:true}|{ok:false;error:string};
export function CartPhotoViewer({item, target, onClose, onReplace, isLoggedIn}:{item:CartItem;target:CartPhotoTarget;onClose:()=>void;onReplace:(target:CartPhotoTarget,photo:UploadedCustomerPhoto)=>Promise<Result>;isLoggedIn:boolean}) {
  const photos=getCartPhotos(item,target.groupId);
  const [index,setIndex]=useState(Math.min(target.index,Math.max(photos.length-1,0)));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [preview,setPreview]=useState<{path:string;url:string}|null>(null);
  const [broken,setBroken]=useState("");
  const [retry,setRetry]=useState(0);
  const fileRef=useRef<HTMLInputElement>(null);
  const closeRef=useRef<HTMLButtonElement>(null);
  const photo=photos[index];
  const label=target.groupId ? item.uploadedPhotos?.find(group=>group.groupId===target.groupId)?.groupLabel : "Uploaded photo";
  const path=photo?.backendPath;
  const src=photo?.dataUrl?.startsWith("data:") ? photo.dataUrl : path&&preview?.path===path ? preview.url : photo?.dataUrl;
  useEffect(()=>{if(!path||!isLoggedIn)return;let active=true;backendCartPhotoPreview(path).then(url=>{if(active)setPreview({path,url});}).catch(()=>{});return()=>{active=false;};},[path,isLoggedIn,retry]);
  useEffect(()=>{const before=document.activeElement as HTMLElement|null,old=document.body.style.overflow;document.body.style.overflow="hidden";closeRef.current?.focus();return()=>{document.body.style.overflow=old;before?.focus();};},[]);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{if(busy)return;if(event.key==="Escape"){event.preventDefault();onClose();}if(event.key==="ArrowLeft"){event.preventDefault();setIndex(i=>Math.max(0,i-1));setError("");}if(event.key==="ArrowRight"){event.preventDefault();setIndex(i=>Math.min(photos.length-1,i+1));setError("");}};
    window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);
  },[busy,photos.length,onClose]);
  function choose(next:number){if(busy)return;setIndex(next);setError("");}
  async function replace(file:File|undefined){
    if(!file||busy||!photo)return;
    setError("");setBusy(true);
    try{
      const processed=await processCustomerPhotoUpload(file,{verifyImage:true,maxDim:photos.length>3?380:820,quality:photos.length>3?0.68:0.82});
      if(!processed.ok){setError(processed.error);return;}
      const result=await onReplace({...target,index},processed.photo);
      if(!result.ok)setError(result.error);
    }catch{setError("Could not replace this photo. Please try again.");}
    finally{setBusy(false);if(fileRef.current)fileRef.current.value="";}
  }
  if(!photo)return null;
  return <div className="fixed inset-0 z-[110] bg-black/70 flex items-center justify-center p-2 sm:p-5" onClick={()=>{if(!busy)onClose();}}>
    <section role="dialog" aria-modal="true" aria-labelledby="cart-photo-title" data-cart-photo-viewer onClick={event=>event.stopPropagation()} className="w-full max-w-3xl max-h-[94dvh] min-w-0 overflow-y-auto bg-surface-container-lowest rounded-xl shadow-2xl flex flex-col">
      <header className="flex justify-between gap-3 items-start p-4 border-b border-outline-variant">
        <div className="min-w-0"><h2 id="cart-photo-title" className="font-headline text-lg font-semibold text-primary">Your uploaded photos</h2><p className="text-xs text-on-surface-variant truncate">{item.name} · {label} · {index+1}/{photos.length}</p></div>
        <button ref={closeRef} type="button" disabled={busy} aria-label="Close photo viewer" onClick={onClose} className="p-2 rounded-full hover:bg-primary-container disabled:opacity-50"><X className="w-5 h-5"/></button>
      </header>
      <div className="relative bg-[#FAF6EE] flex items-center justify-center min-h-[160px] h-[min(52dvh,480px)] overflow-hidden">
        {src&&broken!==src ? <NativeMediaImage key={src} data-cart-photo-preview src={src} alt={photo.fileName} onError={()=>setBroken(src)} className="w-full h-full object-contain"/> : <div className="text-center px-8 text-sm text-on-surface-variant">Photo preview unavailable.{path&&isLoggedIn&&<button type="button" onClick={()=>{setBroken("");setRetry(r=>r+1);}} className="block mx-auto mt-2 underline text-secondary">Retry preview</button>}</div>}
        {photos.length>1&&<><button type="button" aria-label="Previous uploaded photo" disabled={index===0||busy} onClick={()=>choose(index-1)} className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/95 shadow rounded-full p-2 disabled:opacity-35"><ChevronLeft className="w-5 h-5"/></button><button type="button" aria-label="Next uploaded photo" disabled={index===photos.length-1||busy} onClick={()=>choose(index+1)} className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/95 shadow rounded-full p-2 disabled:opacity-35"><ChevronRight className="w-5 h-5"/></button></>}
      </div>
      {photos.length>1&&<div aria-label="Select uploaded photo" className="flex gap-2 overflow-x-auto p-3 border-t border-outline-variant">{photos.map((candidate,i)=><button key={i} type="button" disabled={busy} aria-label={`Select uploaded photo ${i+1}`} aria-pressed={i===index} onClick={()=>choose(i)} className={`w-12 h-12 shrink-0 rounded border-2 overflow-hidden ${i===index?"border-primary":"border-outline-variant"}`}><NativeMediaImage src={candidate.dataUrl} alt="" className="w-full h-full object-cover"/></button>)}</div>}
      <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant">
        <div className="flex-1 min-w-0"><p data-cart-photo-name className="text-sm font-semibold break-all text-primary">{photo.fileName}</p><p className="text-xs text-on-surface-variant">JPG, PNG or WebP, up to 5 MB. {isLoggedIn?"Only this photo will be replaced.":"Guest uploads are kept for this session only."}</p></div>
        <input ref={fileRef} data-cart-replace-input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busy} onChange={event=>void replace(event.target.files?.[0])}/>
        <button type="button" disabled={busy} onClick={()=>fileRef.current?.click()} className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-primary text-on-primary text-xs font-semibold disabled:opacity-60"><ImagePlus className="w-4 h-4"/>{busy?"Saving…":"Replace photo"}</button>
        {error&&<p role="alert" className="w-full text-xs text-error font-semibold">{error}</p>}
      </div>
    </section>
  </div>;
}
