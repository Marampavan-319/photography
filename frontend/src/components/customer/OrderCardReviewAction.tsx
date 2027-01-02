"use client";
import { useState } from "react";
import { backendMyPurchaseReviews,type ReviewablePurchase } from "@/lib/purchase-reviews";
import { PurchaseReviewDialog } from "@/components/customer/PurchaseReviewDialog";

export function OrderCardReviewAction({orderId}:{orderId:string}){
  const [choices,setChoices]=useState<ReviewablePurchase[]|null>(null),[selected,setSelected]=useState<ReviewablePurchase|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  async function open(){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{const rows=(await backendMyPurchaseReviews()).filter(row=>row.order_id===orderId);
      if(rows.length===1)setSelected(rows[0]);
      else if(rows.length>1)setChoices(rows);
      else setError("No reviewable products in this order.");
    }catch(e){setError((e as Error).message||"Could not load review options.");}finally{setBusy(false);}
  }
  return <>
    <button type="button" disabled={busy} onClick={()=>void open()} className="relative z-10 w-fit text-left text-xs sm:text-sm font-semibold text-secondary hover:underline focus-visible:outline-2 focus-visible:outline-primary">{busy?"Loading review...":"Rate & Product Review"}</button>
    {error&&<span role="alert" className="relative z-10 text-xs text-error">{error}</span>}
    {notice&&<span role="status" className="text-xs text-primary">{notice}</span>}
    {choices&&<div className="fixed inset-0 z-[100] bg-black/55 grid place-items-center p-4" onClick={()=>setChoices(null)}>
      <section role="dialog" aria-modal="true" aria-label="Select product to review" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==="Escape")setChoices(null)}} className="bg-surface-container-lowest rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[90dvh] overflow-auto">
        <h2 className="font-headline text-xl text-primary font-semibold">Select a product to review</h2>
        {choices.map(item=><button key={item.item_index} type="button" onClick={()=>{setChoices(null);setSelected(item)}} className="w-full text-left border border-outline-variant rounded-lg p-3 hover:bg-primary/5"><span className="block text-sm font-semibold text-primary">{item.product_name}</span><span className="text-xs text-on-surface-variant">{item.variant} · {item.review?"Edit review":"Write review"}</span></button>)}
        <button type="button" className="text-sm text-primary underline" onClick={()=>setChoices(null)}>Cancel</button>
      </section>
    </div>}
    {selected&&<PurchaseReviewDialog item={selected} onClose={()=>setSelected(null)} onSaved={()=>{setSelected(null);setNotice("Review saved.");}}/>}
  </>;
}
