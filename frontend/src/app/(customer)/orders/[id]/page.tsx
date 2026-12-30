"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, ChevronDown, ChevronRight, Circle, MessageCircle, Package, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatINR, ORDER_STAGES } from "@/data/catalogue";
import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import { cartItemStockKey } from "@/lib/portal-data";
import { loadCustomerOrderPhotos } from "@/lib/backend-v2";
import { CUSTOMER_POLL_MS, customerPollingDue } from "@/lib/customer-page-data";
import { customerOrderStatus } from "@/lib/customer-order-filters";
import { dayLabel, exactStageDate, statusDescription, productHref } from "@/lib/customer-order-display";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";
import type { CustomerOrder } from "@/types/store";

const panel="rounded-lg border border-outline-variant bg-surface-container-lowest shadow-sm min-w-0";
export default function OrderDetailsPage(){
  const {id}=useParams<{id:string}>();
  const {hydrated,sessionReady,isLoggedIn,profile}=useStore();
  if(!hydrated||!sessionReady)return <main className="max-w-[1800px] mx-auto w-full p-6 text-sm" role="status">Loading order...</main>;
  if(!isLoggedIn)return <main data-orders-page className="max-w-[1800px] w-full mx-auto p-5"><section className={panel+" p-8 text-center"}><Package className="w-10 h-10 text-primary mx-auto"/><h1 className="orders-heading font-headline font-semibold text-primary mt-3">Order details</h1><p className="orders-meta mt-2">Sign in to view your order.</p><Link href={"/customer/auth?next=orders&order="+encodeURIComponent(id)} className="inline-flex mt-4 rounded-md bg-primary text-on-primary px-5 py-3 text-sm font-semibold">Sign in</Link></section></main>;
  return <OrderDetailsInner key={profile.id+":"+id} id={id}/>;
}

function OrderDetailsInner({id}:{id:string}){
  const {profile,orders,customerDataStatus,loadCustomerResource}=useStore();
  const order=orders.find(o=>o.id===id&&o.customerId===profile.id);
  useEffect(()=>{
    let last:number|undefined;
    const refresh=()=>{const now=Date.now();if(!customerPollingDue(last,now,CUSTOMER_POLL_MS.orders!,document.visibilityState!=="hidden"))return;last=now;void loadCustomerResource("orders").catch(()=>{});};
    refresh();const timer=window.setInterval(refresh,CUSTOMER_POLL_MS.orders);
    window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);
    return()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[loadCustomerResource,profile.id]);
  const ready=customerDataStatus.orders==="ready",error=customerDataStatus.orders==="error";
  return <main data-orders-page data-order-detail-page className="w-full flex-1 max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-8 py-4 sm:py-6 bg-[#f8f5ef]">
    <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-on-surface-variant mb-2"><Link href="/" className="hover:underline">Home</Link><ChevronRight className="w-3 h-3"/><Link href="/orders" className="hover:underline">My Orders</Link><ChevronRight className="w-3 h-3"/><span className="font-semibold text-primary" aria-current="page">Order details</span></nav>
    <Link href="/orders" className="inline-flex items-center gap-1 text-xs text-primary font-semibold mb-2 hover:underline"><ArrowLeft className="w-3.5 h-3.5"/> Back to orders</Link>
    {error&&!order?<div className={panel+" p-6 text-sm"} role="alert">Could not load your order. <button className="text-primary underline" onClick={()=>void loadCustomerResource("orders").catch(()=>{})}>Retry</button></div>:!ready&&!order?<div className={panel+" p-6 text-sm"} role="status">Loading order details...</div>:!order?<section className={panel+" p-8 text-center"}><h1 className="orders-heading font-headline text-primary font-semibold">Order not available</h1><p className="orders-meta mt-2">This order could not be found in your account.</p><Link href="/orders" className="inline-flex mt-4 underline text-primary text-sm">View your orders</Link></section>:<OrderDetails order={order} owner={profile.id}/>}
  </main>;
}

function OrderDetails({order,owner}:{order:CustomerOrder;owner:string}){
  const [allUpdates,setAllUpdates]=useState(false);
  const [customizationOpen,setCustomizationOpen]=useState(false);
  const customizationDialogRef=useRef<HTMLDialogElement>(null);
  const customizationTriggerRef=useRef<HTMLButtonElement>(null);
  function closeCustomization(){setCustomizationOpen(false);setPhotoResult(null);}
  useEffect(()=>{
    if(!customizationOpen)return;
    const dialog=customizationDialogRef.current;
    const trigger=customizationTriggerRef.current;
    const previous=document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow="hidden";
    return()=>{if(dialog?.open)dialog.close();document.body.style.overflow=previous;trigger?.focus();};
  },[customizationOpen]);
  const [photoResult,setPhotoResult]=useState<{items:CustomerOrder["items"];error?:string}|null>(null);
  const [photoRetry,setPhotoRetry]=useState(0);
  const hasPhotos=order.items.some(i=>i.uploadedPhoto||i.uploadedPhotos?.some(g=>g.photos.length>0));
  const photoKey=JSON.stringify(order.items.map(i=>[i.uploadedPhoto?.backendPath,i.uploadedPhotos?.map(g=>g.photos.map(p=>p.backendPath))]));
  useEffect(()=>{
    if(!customizationOpen||!hasPhotos)return;
    let cancelled=false;
    const refresh=()=>{if(document.visibilityState==="hidden")return;void loadCustomerOrderPhotos(order.id).then(items=>{if(!cancelled)setPhotoResult({items});}).catch(()=>{if(!cancelled)setPhotoResult({items:[],error:"Could not load order photos."});});};
    refresh();const timer=window.setInterval(refresh,300000);window.addEventListener("focus",refresh);
    return()=>{cancelled=true;window.clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[order.id,owner,customizationOpen,hasPhotos,photoKey,photoRetry]);
  const status=customerOrderStatus(order);
  const terminal=["Cancelled","Returned","Refunded","Payment failed"].includes(status);
  const stage=Math.max(0,Math.min(ORDER_STAGES.length-1,order.stageIndex));
  const first=stage>=1?1:0;
  const summary=stage>first?[first,stage]:[first];
  const indices=allUpdates?ORDER_STAGES.map((_,i)=>i).filter(i=>!terminal||i<=stage):summary;
  const paymentLabel=order.paymentStatus==="Confirmed"?(order.paymentMethod.startsWith("Simulated:")?"Confirmed (simulated, no charge)":"Payment confirmed"):order.paymentStatus??"Not recorded";
  return <div data-order-details className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 items-start">
    <div className="min-w-0 flex flex-col gap-3">
      <section className={panel+" overflow-hidden"} aria-labelledby="ordered-products-heading">
        <h1 className="sr-only">Order details</h1>
        <h2 id="ordered-products-heading" className="sr-only">Products in this order</h2>
        {order.items.map((item,index)=><article data-order-product key={item.productId+"-"+index} className="flex gap-4 justify-between items-start px-4 sm:px-6 py-4 border-b border-outline-variant/70">
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">{item.category}</span>
            <h3 className="order-item-name font-headline font-semibold text-primary mt-1 break-words"><Link href={productHref(item)} className="hover:underline">{item.name}</Link></h3>
            <p className="orders-meta mt-1 text-on-surface-variant break-words">{item.options?.Size||item.options?.Edition||item.options?.Variant||item.meta}</p>
            <p className="orders-meta mt-1 text-on-surface-variant">Quantity: {item.qty}</p>
            <p className="order-item-price font-semibold text-primary mt-2">{formatINR(item.price*item.qty)}</p>
          </div>
          <Link href={productHref(item)} className="shrink-0 w-20 sm:w-24 aspect-square rounded-md overflow-hidden bg-[#faf6ef] border border-outline-variant"><Image unoptimized width={320} height={320} alt={item.name} src={catalogueImageSrc(item.img,item.comboOptionId||item.productId,undefined,cartItemStockKey(item))} className="w-full h-full object-contain"/></Link>
        </article>)}
        <div data-order-timeline className="px-4 sm:px-6 py-4"><h2 className="order-section-heading font-semibold text-primary mb-3">Delivery progress</h2>
          {terminal?<div className="flex flex-col gap-1 text-sm"><strong className="text-primary">{status}</strong><p className="orders-meta text-on-surface-variant">{statusDescription(order,status)}</p></div>:<ol className="flex flex-col">{indices.map((i,index)=>{const done=i<=stage;const date=exactStageDate(order.stageHistory?.[i]||(i===0?order.createdAt||order.date:undefined));return <li key={i} className="relative flex gap-3 items-start min-h-9 last:min-h-0">{index<indices.length-1&&<span aria-hidden="true" className={"absolute top-5 left-[9px] bottom-0 w-0.5 "+(done&&indices[index+1]<=stage?"bg-emerald-600":"bg-outline-variant")}/>}<span className={"relative shrink-0 "+(done?"text-emerald-600":"text-on-surface-variant")}>{done?<CheckCircle2 className="w-5 h-5 fill-emerald-600 text-white" aria-hidden="true"/>:<Circle className="w-5 h-5" aria-hidden="true"/>}</span><div className="min-w-0 pb-2 text-sm"><span className={done?"font-semibold text-on-surface":"text-on-surface-variant"}>{ORDER_STAGES[i]}{date?", "+date:""}</span>{i===stage&&status==="Pending"&&<p className="orders-meta mt-0.5 text-on-surface-variant">{statusDescription(order,status)}</p>}</div></li>;})}</ol>}
          {!terminal&&<button type="button" aria-expanded={allUpdates} onClick={()=>setAllUpdates(v=>!v)} className="inline-flex items-center gap-1 font-semibold text-sm text-secondary hover:underline mt-1">{allUpdates?"Hide updates":"See all updates"}{allUpdates?<ChevronDown className="w-4 h-4"/>:<ChevronRight className="w-4 h-4"/>}</button>}
          {order.estimatedDispatch&&order.estimatedDispatch!=="Unavailable"&&!terminal&&status!=="Delivered"&&<p className="orders-meta mt-3 text-on-surface-variant">Estimated dispatch: {order.estimatedDispatch}</p>}
        </div>
        <Link href="/support" className="border-t border-outline-variant/70 flex items-center justify-center gap-2 p-4 text-sm font-semibold text-primary hover:bg-primary/5"><MessageCircle className="w-5 h-5"/> Contact support</Link>
      </section>
      <section className={panel+" px-4 sm:px-6 py-3 flex flex-wrap justify-between gap-2 text-xs text-on-surface-variant"}><span>Order #{order.orderNumber}</span><span>Placed on {dayLabel(order)}</span></section>
      <button ref={customizationTriggerRef} type="button" data-customization-trigger aria-haspopup="dialog" aria-expanded={customizationOpen} onClick={()=>setCustomizationOpen(true)} className={panel+" w-full text-left flex items-center justify-between gap-3 px-4 sm:px-6 py-4 cursor-pointer hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"}>
          <span className="min-w-0"><span className="block orders-heading font-headline font-semibold text-primary">Customization</span><span className="block orders-meta text-on-surface-variant mt-1">View selected options and photo submissions</span></span><ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true"/>
      </button>
      {customizationOpen&&<dialog ref={customizationDialogRef} data-order-customization-dialog aria-modal="true" aria-labelledby="order-customization-title" onCancel={event=>{event.preventDefault();closeCustomization();}} onClick={event=>{if(event.target===event.currentTarget)closeCustomization();}}>
        <div className="order-customization-modal-frame flex flex-col bg-surface-container-lowest">
          <header className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-surface-container-high border-b border-outline-variant">
            <div><h2 id="order-customization-title" className="orders-heading font-headline font-semibold text-primary">Customization</h2><p className="orders-meta text-on-surface-variant mt-1">Order #{order.orderNumber}</p></div>
            <button type="button" aria-label="Close customization" className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full hover:bg-surface-container text-primary" onClick={closeCustomization}><X className="w-5 h-5" aria-hidden="true"/></button>
          </header>
          <div data-customization-modal-body className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">{order.photoRetentionExpiredAt&&!!order.photoRetentionCount?<p className="orders-meta bg-primary/5 border-l-2 border-secondary pl-3 py-2 mb-3 text-on-surface-variant">Uploaded photos have expired and are no longer available for this order. Your customization details and order history remain saved.</p>:hasPhotos?<p className="orders-meta bg-primary/5 border-l-2 border-secondary pl-3 py-2 mb-3 text-on-surface-variant">{order.photoRetentionDueAt?"Uploaded photos are available until "+new Date(order.photoRetentionDueAt).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"})+".":"Uploaded photos are retained for 10 days after delivery or cancellation."} Google Drive files are not removed by this policy.</p>:null}<div className="flex flex-col gap-3">
        {order.items.map((item,index)=>{
          const hasItemPhotos=Boolean(item.uploadedPhoto||item.uploadedPhotos?.some(group=>group.photos.length));
          const signedItem=photoResult?.items[index];
          const photos=signedItem?[...(signedItem.uploadedPhoto?[signedItem.uploadedPhoto]:[]),...(signedItem.uploadedPhotos??[]).flatMap(group=>group.photos)]:[];
          const options=Object.entries(item.options??{});
          return <article data-order-customization key={item.productId+"-"+index} className="border border-outline-variant rounded-md p-3 min-w-0">
              <h3 className="orders-product-title font-headline font-semibold text-primary mb-2 break-words">{item.name}</h3>
              {item.meta&&<p className="order-config-description text-on-surface-variant break-words mb-2">{item.meta}</p>}
              {(options.length>0||item.monogram)&&<dl className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-x-4 gap-y-3">
                {options.map(([key,value])=><div key={key} className="min-w-0"><dt className="text-[11px] text-on-surface-variant">{key}</dt><dd className="text-sm font-medium text-on-surface break-words mt-0.5">{value}</dd></div>)}
                {item.monogram&&<div className="min-w-0"><dt className="text-[11px] text-on-surface-variant">Personalization</dt><dd className="text-sm font-medium text-on-surface break-words mt-0.5">{item.monogram}</dd></div>}
              </dl>}
              {!item.meta&&!options.length&&!item.monogram&&!item.googleDriveLink&&!item.uploadedPhotos?.length&&!item.uploadedPhoto&&<p className="orders-meta text-on-surface-variant">No additional customization recorded.</p>}
              {item.googleDriveLink&&<a href={item.googleDriveLink} target="_blank" rel="noopener noreferrer" className="inline-flex text-xs font-semibold text-secondary underline mt-2">View Drive link</a>}
              {item.uploadedPhotos?.map(group=>group.googleDriveLink||group.photos.length?<div key={group.groupId} className="orders-meta mt-2 break-words">{group.googleDriveLink?<a href={group.googleDriveLink} target="_blank" rel="noopener noreferrer" className="text-secondary font-semibold underline">View {group.groupLabel} Drive link</a>:<span className="text-on-surface-variant">{group.groupLabel}: {group.photos.length} photos</span>}</div>:null)}
              {hasItemPhotos&&<div className="mt-3"><h5 className="text-xs font-semibold text-primary mb-1.5">Uploaded photos</h5>{!photoResult?<p className="orders-meta" role="status">Loading order photos...</p>:photoResult.error?<p className="orders-meta" role="alert">{photoResult.error} <button type="button" className="underline" onClick={()=>{setPhotoResult(null);setPhotoRetry(v=>v+1);}}>Retry</button></p>:<div className="flex flex-wrap gap-2">{photos.map((photo,photoIndex)=>photo.dataUrl?<a key={photoIndex} href={photo.dataUrl} target="_blank" rel="noopener noreferrer" className="flex flex-col gap-1 max-w-24 text-xs text-primary"><NativeMediaImage src={photo.dataUrl} alt={photo.fileName} loading="lazy" className="w-16 h-16 object-cover rounded-sm"/><span className="truncate">{photo.fileName}</span></a>:null)}</div>}</div>}
          </article>;
        })}
        </div>
          </div>
          <footer className="shrink-0 border-t border-outline-variant flex justify-end px-4 sm:px-6 py-3">
            <button type="button" onClick={closeCustomization} className="rounded-md bg-primary text-on-primary px-5 py-2.5 text-sm font-semibold">Done</button>
          </footer>
        </div>
      </dialog>}
    </div>
    <aside className={panel+" lg:sticky lg:top-24 overflow-hidden"}>
      <details className="group border-b border-outline-variant/70"><summary className="list-none cursor-pointer flex items-center justify-between gap-3 px-4 sm:px-5 py-4 [&::-webkit-details-marker]:hidden"><span className="min-w-0"><span className="block orders-heading font-headline font-semibold text-primary">Delivery details</span><span className="block orders-meta text-on-surface-variant mt-1">{status==="Delivered"?"Delivered to ":"Deliver to "}{order.customerName||"your saved address"}</span></span><ChevronDown className="w-5 h-5 shrink-0 group-open:rotate-180 transition-transform"/></summary><div className="px-4 sm:px-5 pb-4 text-sm break-words"><p>{order.deliveryAddress||"Delivery address not recorded"}</p>{order.deliveryNotes&&<p className="orders-meta mt-2 text-on-surface-variant">Instructions: {order.deliveryNotes}</p>}</div></details>
      <details className="group"><summary className="list-none cursor-pointer flex items-center justify-between gap-3 px-4 sm:px-5 py-4 [&::-webkit-details-marker]:hidden"><span className="min-w-0"><span className="block orders-heading font-headline font-semibold text-primary">Price details</span><span className="block orders-meta text-on-surface-variant mt-1">{formatINR(order.total)} · {paymentLabel}</span></span><ChevronDown className="w-5 h-5 shrink-0 group-open:rotate-180 transition-transform"/></summary><dl className="px-4 sm:px-5 pb-4 flex flex-col gap-2 text-sm"><div className="flex justify-between gap-2"><dt>Subtotal</dt><dd>{formatINR(order.subtotal)}</dd></div>{order.gst>0&&<div className="flex justify-between gap-2"><dt>Recorded tax</dt><dd>{formatINR(order.gst)}</dd></div>}<div className="flex justify-between gap-2 font-semibold border-t border-outline-variant pt-2"><dt>Total</dt><dd>{formatINR(order.total)}</dd></div><div><dt className="font-semibold">Payment method</dt><dd className="orders-meta text-on-surface-variant mt-1 break-words">{order.paymentMethod}</dd></div><div><dt className="font-semibold">Payment status</dt><dd className="orders-meta mt-1">{paymentLabel}</dd></div></dl></details>
    </aside>
  </div>;
}
