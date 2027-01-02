"use client";
import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { backendLoadProductReviews, reviewDate, type PublicReview } from "@/lib/purchase-reviews";

export function useProductReviews(ids:readonly string[]) {
  const key=JSON.stringify(ids);
  const [result,setResult]=useState<{key:string;rows:PublicReview[];error:string}|null>(null);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    backendLoadProductReviews(JSON.parse(key),controller.signal).then(rows=>{
      if(!controller.signal.aborted)setResult({key,rows,error:""});
    }).catch(()=>{if(!controller.signal.aborted)setResult({key,rows:[],error:"Could not load reviews. Please retry."});});
    return ()=>controller.abort();
  },[key,attempt]);
  const current=result?.key===key?result:null;
  return {rows:current?.rows??[],loading:!current,error:current?.error??"",retry:()=>retry(n=>n+1)};
}
export function ReviewStars({rating}:{rating:number}) {
  return <span className="inline-flex items-center gap-0.5" aria-label={rating+" out of 5 stars"}>{[1,2,3,4,5].map(n=><Star key={n} aria-hidden="true" className={"h-4 w-4 "+(n<=rating?"fill-tertiary text-tertiary":"text-outline-variant")}/>)}</span>;
}
export function ProductReviews({feed, title}:{feed:ReturnType<typeof useProductReviews>;title:string}) {
  const {rows,loading,error,retry}=feed;
  const [rating,setRating]=useState(0),[variant,setVariant]=useState("");
  useEffect(()=>{if(rows.length&&window.location.hash.startsWith("#review-"))document.getElementById(window.location.hash.slice(1))?.scrollIntoView({block:"start"});},[rows]);
  const variants=Array.from(new Set(rows.map(r=>r.variant).filter(Boolean)));
  const visible=rows.filter(r=>(!rating||r.rating===rating)&&(!variant||r.variant===variant));
  const average=rows.length?(rows.reduce((n,r)=>n+r.rating,0)/rows.length).toFixed(1):"No ratings yet";
  return <section id="product-reviews" className="mt-14 pt-10 border-t border-outline-variant scroll-mt-28">
    <h2 className="font-headline text-2xl md:text-3xl font-semibold text-secondary">Customer Reviews &amp; Ratings</h2>
    <p className="text-sm text-on-surface-variant mt-1 mb-5">Customer feedback for {title}.</p>
    {loading?<p role="status" className="text-sm">Loading reviews...</p>:error?<p role="alert" className="text-sm text-error">{error} <button type="button" onClick={retry} className="underline">Retry</button></p>:rows.length===0?<p className="rounded-xl border border-outline-variant p-6 text-sm bg-surface-container-lowest">No customer reviews published yet.</p>:<div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="rounded-xl border border-outline-variant p-5 bg-surface-container-lowest self-start">
        <div className="flex items-center gap-2 mb-2"><p className="text-3xl font-semibold text-primary">{average}</p><Star className="w-5 h-5 fill-tertiary text-tertiary"/></div><p className="text-xs text-on-surface-variant mb-4">{rows.length} ratings &amp; reviews</p>
        {[5,4,3,2,1].map(n=>{const count=rows.filter(r=>r.rating===n).length;return <button key={n} type="button" aria-pressed={rating===n} onClick={()=>setRating(rating===n?0:n)} className="flex items-center gap-2 text-sm w-full py-1.5 rounded hover:bg-surface-container-low"><span>{n} ★</span><span className="flex-1 h-2 rounded-full bg-surface-container-high overflow-hidden"><span className="block h-full bg-tertiary rounded-full" style={{width:(100*count/rows.length)+"%"}}/></span><span>{count}</span></button>})}
      </aside>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2 mb-3">
          <select aria-label="Filter by rating" className="rounded-lg border border-outline-variant bg-surface p-2 text-sm" value={rating} onChange={e=>setRating(Number(e.target.value))}><option value={0}>All ratings</option>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars</option>)}</select>
          {variants.length>0&&<select aria-label="Filter by variant" className="max-w-full rounded-lg border border-outline-variant bg-surface p-2 text-sm" value={variant} onChange={e=>setVariant(e.target.value)}><option value="">All variants</option>{variants.map(v=><option key={v}>{v}</option>)}</select>}
        </div>
        <div className="divide-y divide-outline-variant rounded-xl border border-outline-variant bg-surface-container-lowest">
          {visible.length===0?<p className="p-5 text-sm">No reviews match these filters.</p>:visible.map(r=><article id={"review-"+r.id} key={r.id} className="p-5 scroll-mt-28 break-words">
            <div className="flex flex-wrap items-center gap-2"><ReviewStars rating={r.rating}/><span className="text-xs font-semibold text-secondary">{r.verified?"Verified purchase":"Customer review"}</span></div>
            {r.title&&<h3 className="mt-3 text-sm font-semibold text-primary break-words">{r.title}</h3>}
            {r.comment&&<p className="mt-2 text-sm whitespace-pre-wrap">{r.comment}</p>}
            <p className="mt-3 text-xs text-on-surface-variant">{r.author} · {reviewDate(r.created_at)}{r.variant?" · "+r.variant:""}</p>
          </article>)}
        </div>
      </div>
    </div>}
  </section>;
}
