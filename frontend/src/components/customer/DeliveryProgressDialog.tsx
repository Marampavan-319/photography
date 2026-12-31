"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronRight, Circle, X } from "lucide-react";
import { ORDER_STAGES } from "@/data/catalogue";
import { formatStageTimestamp, orderStageEvents, stageEventLabel, stageTimestamp } from "@/lib/order-stage-progress";
import { customerOrderStatus } from "@/lib/customer-order-filters";
import type { CustomerOrder } from "@/types/store";

export function DeliveryProgressDialog({order}:{order:CustomerOrder}){
  const [open,setOpen]=useState(false);
  const dialogRef=useRef<HTMLDialogElement>(null);
  const triggerRef=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!open)return;
    const dialog=dialogRef.current,trigger=triggerRef.current;
    const previous=document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow="hidden";
    return()=>{if(dialog?.open)dialog.close();document.body.style.overflow=previous;trigger?.focus();};
  },[open]);
  const status=customerOrderStatus(order);
  const inactive=["Cancelled","Returned","Refunded","Payment failed"].includes(status);
  const stage=Math.max(0,Math.min(ORDER_STAGES.length-1,order.stageIndex));
  const events=orderStageEvents(order);
  const close=()=>setOpen(false);
  return <>
    <button ref={triggerRef} data-delivery-progress-trigger type="button" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)} className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left cursor-pointer hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="min-w-0"><span className="block order-section-heading font-semibold text-primary">Delivery progress</span><span className="block orders-meta text-on-surface-variant mt-1">View delivery status and updates</span></span><ChevronRight className="w-5 h-5 shrink-0 text-primary" aria-hidden="true"/>
    </button>
    {open&&<dialog ref={dialogRef} data-delivery-progress-dialog aria-modal="true" aria-labelledby="delivery-progress-title" onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===event.currentTarget)close();}}>
      <div className="order-customization-modal-frame flex flex-col bg-surface-container-lowest">
        <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-surface-container-high border-b border-outline-variant">
          <div><h2 id="delivery-progress-title" className="orders-heading font-headline font-semibold text-primary">Delivery progress</h2><p className="orders-meta text-on-surface-variant mt-1">Order #{order.orderNumber}</p></div>
          <button type="button" aria-label="Close delivery progress" className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full hover:bg-surface-container text-primary" onClick={close}><X className="w-5 h-5" aria-hidden="true"/></button>
        </header>
        <div data-delivery-progress-body className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {inactive&&<p className="text-sm font-semibold text-primary mb-3">Order status: {status}</p>}
          <ol data-delivery-milestones className="flex flex-col">
            {ORDER_STAGES.map((label,i)=>{
              const done=i<=stage;
              const time=done?formatStageTimestamp(stageTimestamp(order,i)):"";
              return <li key={label} className="relative flex gap-3 items-start min-h-12 last:min-h-0" aria-current={!inactive&&stage===i?"step":undefined}>
                {i<ORDER_STAGES.length-1&&<span aria-hidden="true" className={"absolute top-5 left-[9px] bottom-0 w-0.5 "+(i<stage?"bg-emerald-600":"bg-outline-variant")}/>}
                <span className={"relative shrink-0 "+(done?"text-emerald-600":"text-on-surface-variant")}>{done?<CheckCircle2 className="w-5 h-5 fill-emerald-600 text-white" aria-hidden="true"/>:<Circle className="w-5 h-5" aria-hidden="true"/>}</span>
                <div className="min-w-0 pb-3"><p className={"text-sm "+(done?"font-semibold text-on-surface":"text-on-surface-variant")}>{label}{!inactive&&stage===i&&<span className="ml-2 text-[10px] text-secondary font-semibold">Current</span>}</p><p className="orders-meta mt-0.5 text-on-surface-variant">{done?(time||"Time not recorded"):(inactive?"Not reached":"Waiting")}</p></div>
              </li>;
            })}
          </ol>
          {order.estimatedDispatch&&order.estimatedDispatch!=="Unavailable"&&!inactive&&stage<6&&<p className="orders-meta mt-2 text-on-surface-variant">Estimated dispatch: {order.estimatedDispatch}</p>}
          <section className="mt-4 pt-4 border-t border-outline-variant" aria-labelledby="delivery-updates-heading">
            <h3 id="delivery-updates-heading" className="text-sm font-semibold text-primary mb-2">All status updates</h3>
            {events.length?<ol data-stage-events className="divide-y divide-outline-variant/60">{[...events].reverse().map((event,index)=><li key={event.at+":"+index} data-stage-event className="py-2 first:pt-0"><p className={"text-sm font-medium "+(event.kind==="revert"?"text-secondary":"text-on-surface")}>{stageEventLabel(event,ORDER_STAGES)}</p><p className="orders-meta mt-0.5 text-on-surface-variant">{formatStageTimestamp(event.at)}</p></li>)}</ol>:<p className="orders-meta text-on-surface-variant">No timestamped status updates recorded.</p>}
          </section>
        </div>
        <footer className="shrink-0 border-t border-outline-variant flex justify-end px-4 sm:px-6 py-3"><button type="button" onClick={close} className="rounded-md bg-primary text-on-primary px-5 py-2.5 text-sm font-semibold">Done</button></footer>
      </div>
    </dialog>}
  </>;
}
