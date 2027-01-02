"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import { Search, ShoppingBag } from "lucide-react";
import { matchesHistoryPeriod,type HistoryPeriod } from "@/lib/customer-history-period";
import { HistoryPeriodSelect } from "@/components/customer/HistoryPeriodSelect";
import { backendMyPurchaseReviews,backendDeletePurchaseReview,reviewProductHref,reviewDate,type ReviewablePurchase } from "@/lib/purchase-reviews";
import { PurchaseReviewDialog } from "@/components/customer/PurchaseReviewDialog";
import { ReviewStars } from "@/components/customer/ProductReviews";
import { getProductById } from "@/data/catalogue";
import { getComboBySlug } from "@/data/combos";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";

export function CustomerReviewsPanel(){
  const [rows,setRows]=useState<ReviewablePurchase[]|null>(null),[error,setError]=useState(""),[attempt,reload]=useState(0);
  const [editing,setEditing]=useState<ReviewablePurchase|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  useEffect(()=>{let active=true;backendMyPurchaseReviews().then(data=>{if(active){setRows(data);setError("");}}).catch(e=>{if(active)setError(e.message||"Could not load purchases.");});return()=>{active=false;};},[attempt]);
  const [search,setSearch]=useState(""),[rating,setRating]=useState("all"),[period,setPeriod]=useState<HistoryPeriod>("all"),[sort,setSort]=useState("newest");
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),60000);return()=>window.clearInterval(id);},[]);
  const submitted=rows?.filter(i=>i.review)??[];
  const selected=submitted.filter(i=>{const review=i.review!;return (rating==="all"||review.rating===Number(rating))&&matchesHistoryPeriod(review.updated_at||review.created_at,period,now)&&[i.product_name,i.variant,review.title,review.comment].join(" ").toLowerCase().includes(search.trim().toLowerCase());}).sort((a,b)=>(sort==="oldest"?1:-1)*(Date.parse(a.review!.updated_at||a.review!.created_at)-Date.parse(b.review!.updated_at||b.review!.created_at)));
  const field="w-full min-w-0 rounded-md border border-outline-variant bg-surface px-2 py-1.5 text-xs text-on-surface";
  function reset(){setSearch("");setRating("all");setPeriod("all");setSort("newest");}
  async function remove(item:ReviewablePurchase){if(!item.review||busy||!window.confirm("Delete your review? You can write another review for this purchase later."))return;setBusy(true);setError("");try{await backendDeletePurchaseReview(item.review.id);setRows(prev=>prev?.map(r=>r.review?.id===item.review?.id?{...r,review:null}:r)??null);setNotice("Review deleted.");reload(n=>n+1);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function share(item:ReviewablePurchase){if(!item.review?.published)return;const url=new URL(reviewProductHref(item)+"#review-"+item.review.id,window.location.origin).href;try{if(navigator.share)await navigator.share({title:item.product_name+" review",url});else{await navigator.clipboard.writeText(url);setNotice("Review link copied.");}}catch(e){if((e as Error).name!=="AbortError")setError("Could not share the review link.");}}
  return <section data-profile-reviews className="min-w-0 max-w-3xl @container">
    <h1 className="font-headline text-2xl font-semibold text-primary">My Reviews &amp; Ratings</h1>
    <p className="text-sm text-on-surface-variant mt-2">View and manage the reviews you have submitted.</p>
    {submitted.length>0&&<div data-review-filters className="mt-5 rounded-lg bg-surface border border-outline-variant p-2.5 sm:p-3 space-y-2">
      <div className="grid grid-cols-2 @min-[560px]:grid-cols-[minmax(0,1.65fr)_repeat(3,minmax(0,1fr))] gap-2 items-end">
      <label className="block min-w-0 col-span-2 @min-[560px]:col-span-1 text-xs font-semibold text-primary">Search reviews<div className="relative mt-1"><Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-on-surface-variant"/><input aria-label="Search reviews" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Product or review" className={field+" pl-8"}/></div></label><label className="block text-xs font-semibold text-primary">Rating<select aria-label="Review rating" value={rating} onChange={e=>setRating(e.target.value)} className={field+" mt-1"}><option value="all">All ratings</option>{[5,4,3,2,1].map(n=><option value={n} key={n}>{n} {n===1?"star":"stars"}</option>)}</select></label><HistoryPeriodSelect value={period} onChange={value=>{setNow(Date.now());setPeriod(value);}} className={field}/><label className="block text-xs font-semibold text-primary">Sort by<select value={sort} onChange={e=>setSort(e.target.value)} className={field+" mt-1"}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label></div>
      <div className="flex justify-between text-xs gap-2"><span className="text-on-surface-variant">{rows?selected.length+" of "+submitted.length+" reviews":""}</span><button type="button" onClick={reset} className="font-semibold text-secondary hover:underline">Clear filters</button></div>
    </div>}
    {notice&&<p role="status" className="text-sm text-primary mt-4">{notice}</p>}
    {!editing&&error&&<p role="alert" className="text-sm text-error mt-4">{error} <button onClick={()=>reload(n=>n+1)} className="underline">Retry</button></p>}
    {!rows&&!error?<p role="status" className="p-6 text-sm">Loading your reviews...</p>:rows&&<div className="mt-5 space-y-3">
    {selected.length===0?<div data-reviews-empty className="py-8 text-center"><p className="font-semibold text-primary">{submitted.length?"No matching reviews":"No previous reviews"}</p><p className="mt-1 text-sm text-on-surface-variant">{submitted.length?"Try changing the filters.":"You have not reviewed any purchases yet."}</p>{!submitted.length&&<Link href="/orders" data-review-orders className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary font-semibold text-sm"><ShoppingBag className="w-4 h-4"/>View My Orders</Link>}</div>:selected.map(item=>{
      const product=getProductById(item.product_id),combo=item.combo_slug?getComboBySlug(item.combo_slug):undefined,img=product?.img??combo?.options.find(o=>o.id===item.product_id)?.img;
      return <article key={item.order_id+":"+item.item_index} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 sm:p-5 flex gap-4 items-start flex-wrap sm:flex-nowrap">
        <Link href={reviewProductHref(item)} className="w-20 h-20 rounded-lg overflow-hidden bg-surface-container-high shrink-0">{img&&<NativeMediaImage src={img} alt={item.product_name} className="w-full h-full object-contain"/>}</Link>
        <div className="min-w-0 flex-1"><Link href={reviewProductHref(item)} className="font-semibold text-primary hover:underline">{item.product_name}</Link><p className="text-xs text-on-surface-variant mt-1">{item.variant}</p><p className="text-xs mt-1 text-on-surface-variant">Ordered {reviewDate(item.order_date)} · <Link href={"/orders/"+item.order_id} className="underline">View order</Link></p>
          {item.review&&<div className="mt-3"><ReviewStars rating={item.review.rating}/>{item.review.title&&<p className="text-sm font-semibold text-primary break-words mt-2">{item.review.title}</p>}{item.review.comment&&<p className="text-sm whitespace-pre-wrap break-words mt-2">{item.review.comment}</p>}<p className="mt-1 text-xs text-on-surface-variant">{reviewDate(item.review.updated_at)} · {item.review.published?"Published":"Not published"}</p></div>}
        </div>
        <div className="flex gap-2 flex-wrap sm:flex-col shrink-0">
          <button disabled={busy} type="button" className="rounded-full border border-primary px-4 py-2 text-xs font-semibold text-primary" onClick={()=>{setEditing(item);setError("");setNotice("");}}>Edit Review</button>
          {item.review&&<><button disabled={busy||!item.review.published} type="button" className="px-4 py-2 text-xs text-primary font-semibold" onClick={()=>void share(item)}>Share</button><button disabled={busy} type="button" className="px-4 py-2 text-xs text-error font-semibold" onClick={()=>void remove(item)}>Delete</button></>}
        </div>
      </article>;
    })}
    </div>}
    {editing&&<PurchaseReviewDialog item={editing} onClose={()=>setEditing(null)} onSaved={()=>{setNow(Date.now());setEditing(null);setNotice("Review saved.");reload(n=>n+1)}}/>}
  </section>;
}
