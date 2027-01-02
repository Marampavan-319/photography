"use client";
import { useState } from "react";
import { Star } from "lucide-react";
import { backendSavePurchaseReview,type ReviewablePurchase } from "@/lib/purchase-reviews";

export function PurchaseReviewDialog({item,onClose,onSaved}:{item:ReviewablePurchase;onClose:()=>void;onSaved:()=>void}){
  const [rating,setRating]=useState(item.review?.rating??0),[title,setTitle]=useState(item.review?.title??""),[comment,setComment]=useState(item.review?.comment??"");
  const [busy,setBusy]=useState<"rating"|"review"|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[ratingSaved,setRatingSaved]=useState(false);
  function close(){if(!busy){if(ratingSaved)onSaved();else onClose();}}
  async function rate(value:number){
    if(busy)return;setBusy("rating");setError("");setNotice("");
    try{await backendSavePurchaseReview(item.order_id,item.item_index,value,null,null);setRating(value);setRatingSaved(true);setNotice("Rating saved.");}
    catch(e){setError((e as Error).message||"Could not save your rating.");}
    finally{setBusy(null);}
  }
  async function save(e:React.FormEvent){
    e.preventDefault();if(busy||!rating)return;setBusy("review");setError("");
    try{await backendSavePurchaseReview(item.order_id,item.item_index,rating,comment.trim(),title.trim());onSaved();}
    catch(e){setError((e as Error).message||"Could not save your review.");}
    finally{setBusy(null);}
  }
  return <div className="fixed inset-0 z-[100] bg-black/55 flex items-center justify-center p-4" onClick={close}>
    <section role="dialog" aria-modal="true" aria-label={item.review?"Edit review":"Write review"} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==="Escape")close()}} className="bg-surface rounded-2xl w-full max-w-lg p-5 sm:p-6 max-h-[90dvh] overflow-auto space-y-4">
      <header className="flex items-start justify-between gap-3"><div><h2 className="font-headline text-xl font-semibold text-primary">Rate &amp; Review Product</h2><p className="text-sm mt-1">{item.product_name} {item.variant}</p></div><button type="button" disabled={!!busy} onClick={close} className="text-sm font-semibold text-primary shrink-0">{ratingSaved?"Done":"Close"}</button></header>
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
        <h3 className="font-semibold text-primary">Rate this product</h3><p className="text-xs text-on-surface-variant mt-1">Tap a star to save your rating.</p>
        <div className="flex gap-2 mt-3" role="group" aria-label="Product rating">
          {[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={"Rate "+n+" star"+(n===1?"":"s")} aria-pressed={rating===n} disabled={!!busy} onClick={()=>void rate(n)} className="rounded-md p-1.5 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"><Star aria-hidden="true" className={"w-7 h-7 sm:w-8 sm:h-8 "+(n<=rating?"fill-tertiary text-tertiary":"text-outline-variant")}/></button>)}
        </div>
        <p role="status" className="text-xs mt-2 text-primary">{busy==="rating"?"Saving rating...":notice|| (rating?rating+" out of 5":"No rating selected")}</p>
      </div>
      <form onSubmit={save} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 space-y-3">
        <div><h3 className="font-semibold text-primary">Write a review <span className="text-xs font-normal text-on-surface-variant">(Optional)</span></h3><p className="text-xs text-on-surface-variant mt-1">Share more about your experience if you wish.</p></div>
        <label className="block text-sm font-semibold" htmlFor="purchase-title">Title (optional)<input id="purchase-title" type="text" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Summarize your experience" className="block w-full mt-1 rounded-lg border border-outline-variant p-2 bg-surface font-normal"/></label>
        <label className="block text-sm font-semibold" htmlFor="purchase-comment">Description (optional)<textarea id="purchase-comment" maxLength={2000} rows={4} value={comment} onChange={e=>setComment(e.target.value)} className="block w-full mt-1 rounded-lg border border-outline-variant p-3 bg-surface font-normal" placeholder="Tell others about your experience."/></label>
        <button disabled={!!busy||!rating} type="submit" className="w-full rounded-full bg-primary text-on-primary px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{busy==="review"?"Submitting...":"Submit Review"}</button>
        {!rating&&<p className="text-xs text-on-surface-variant">Select a star rating first.</p>}
      </form>
      {error&&<p role="alert" className="text-sm text-error">{error}</p>}
    </section>
  </div>;
}
