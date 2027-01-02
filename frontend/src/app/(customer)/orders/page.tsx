"use client";

import Image from "next/image";
import Link from "next/link";
import React,{useEffect,useMemo,useState} from "react";
import { ChevronDown, ChevronRight, ChevronUp, Filter, Package, Search, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatINR } from "@/data/catalogue";
import { catalogueImageSrc } from "@/lib/catalogue-image-src";
import { cartItemStockKey } from "@/lib/portal-data";
import { CUSTOMER_POLL_MS, customerPollingDue } from "@/lib/customer-page-data";
import { customerOrderStatus, filterCustomerOrders, ORDER_STATUS_FILTERS, orderTimeOptions, type CustomerOrderStatus } from "@/lib/customer-order-filters";
import { currentStatusText, statusDescription } from "@/lib/customer-order-display";
import { OrderCardReviewAction } from "@/components/customer/OrderCardReviewAction";
import { orderAllowsReview } from "@/lib/purchase-reviews";
import type { OrderItemSummary } from "@/types/store";

const panel="rounded-lg border border-outline-variant bg-surface-container-lowest shadow-sm";
const statusColor:Record<CustomerOrderStatus,string>={
  Pending:"bg-amber-500",Processing:"bg-primary", "On the way":"bg-blue-500",Delivered:"bg-emerald-600",
  Cancelled:"bg-red-500",Returned:"bg-red-500","Payment failed":"bg-red-500",Refunded:"bg-slate-500"
};
function OrderProductPreview({item,otherItems,eager=false}:{item:OrderItemSummary;otherItems:number;eager?:boolean}){
  const variant=item.options?.Size||item.options?.Edition||item.options?.Variant;
  return <span className="grid grid-cols-[60px_minmax(0,1fr)] sm:grid-cols-[76px_minmax(0,1fr)] gap-3 sm:gap-4 min-w-0 items-center">
    <span className="block rounded-md w-full aspect-square overflow-hidden bg-[#faf6ef] border border-outline-variant">
      <Image unoptimized width={320} height={320} loading={eager?"eager":"lazy"} alt="" src={catalogueImageSrc(item.img,item.comboOptionId||item.productId,undefined,cartItemStockKey(item))} className="w-full h-full object-contain"/>
    </span>
    <span className="min-w-0 flex flex-col gap-1">
      <span className="orders-product-title font-headline font-semibold text-primary truncate" title={item.name}>{item.name}</span>
      {variant&&<span className="orders-meta text-on-surface-variant truncate">{variant}</span>}
      {otherItems>0&&<span className="orders-meta text-on-surface-variant">+{otherItems} more {otherItems===1?"item":"items"}</span>}
    </span>
  </span>;
}

export default function CustomerOrdersPage(){
  const {hydrated,sessionReady,isLoggedIn,profile}=useStore();
  if(!hydrated||!sessionReady)return <main className="w-full flex-1 max-w-[1800px] mx-auto px-4 py-10 text-sm" role="status">Loading your orders...</main>;
  if(!isLoggedIn)return <main data-orders-page className="flex-1 max-w-[1800px] w-full mx-auto px-4 py-10"><section className={panel+" p-8 text-center"}><Package className="w-10 h-10 mx-auto text-primary"/><h1 className="orders-heading mt-3 font-headline font-semibold text-primary">My Orders</h1><p className="orders-meta mt-2 text-on-surface-variant">Sign in to view your orders and their delivery status.</p><Link href="/customer/auth?next=orders" className="inline-flex mt-4 rounded-md bg-primary px-5 py-3 text-sm font-semibold text-on-primary">Sign in</Link></section></main>;
  return <OrdersInner key={profile.id}/>;
}
function OrdersInner(){
  const {profile,orders,customerDataStatus,loadCustomerResource}=useStore();
  const [input,setInput]=useState("");
  const [query,setQuery]=useState("");
  const [statuses,setStatuses]=useState<CustomerOrderStatus[]>([]);
  const [times,setTimes]=useState<string[]>([]);
  const [filtersOpen,setFiltersOpen]=useState(false);
  useEffect(()=>{
    let last:number|undefined;
    const refresh=()=>{const now=Date.now();if(!customerPollingDue(last,now,CUSTOMER_POLL_MS.orders!,document.visibilityState!=="hidden"))return;last=now;void loadCustomerResource("orders").catch(()=>{});};
    refresh();const timer=window.setInterval(refresh,CUSTOMER_POLL_MS.orders);
    window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);
    return()=>{window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[loadCustomerResource,profile.id]);
  const now=useMemo(()=>new Date(),[]);
  const filtered=useMemo(()=>filterCustomerOrders(orders,query,statuses,times,now),[orders,query,statuses,times,now]);
  const count=statuses.length+times.length;
  const ready=customerDataStatus.orders==="ready",error=customerDataStatus.orders==="error";
  function clearFilters(){setStatuses([]);setTimes([]);setInput("");setQuery("");}
  function toggleStatus(value:CustomerOrderStatus){setStatuses(old=>old.includes(value)?old.filter(s=>s!==value):[...old,value]);}
  function toggleTime(value:string){setTimes(old=>old.includes(value)?old.filter(s=>s!==value):[...old,value]);}

  return <main data-orders-page className="w-full flex-1 max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 bg-[#f8f5ef]">
    <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-on-surface-variant mb-3"><Link href="/" className="hover:underline">Home</Link><ChevronRight className="w-3 h-3"/><Link href="/profile?tab=details" className="hover:underline">My Account</Link><ChevronRight className="w-3 h-3"/><span aria-current="page" className="font-semibold text-primary">My Orders</span></nav>
    <h1 className="sr-only">My Orders</h1>
    <div data-orders-layout className="grid grid-cols-1 lg:grid-cols-[clamp(185px,18vw,285px)_minmax(0,1fr)] gap-3 lg:gap-4 items-start min-w-0">
      <button type="button" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)} className="lg:hidden flex justify-between items-center gap-2 p-3 rounded-lg bg-surface-container-lowest border border-outline-variant text-primary text-sm font-semibold"><span className="inline-flex items-center gap-2"><Filter className="w-4 h-4"/>Filters{count?" ("+count+")":""}</span>{filtersOpen?<ChevronUp className="w-4 h-4"/>:<ChevronDown className="w-4 h-4"/>}</button>
      <aside data-order-filters className={panel+" lg:block lg:sticky lg:top-24 min-w-0 "+(filtersOpen?"block":"hidden")}>
        <div className="px-4 py-3 flex justify-between items-center border-b border-outline-variant"><h2 className="orders-heading font-headline font-semibold text-primary">Filters</h2>{(count>0||query)&&<button type="button" onClick={clearFilters} className="text-xs text-secondary font-semibold hover:underline">Clear all</button>}</div>
        <fieldset className="px-4 py-4 border-b border-outline-variant"><legend className="sr-only">Order status</legend><h3 className="orders-filter-title font-semibold uppercase text-primary mb-3">Order Status</h3><div className="flex flex-col gap-3">{ORDER_STATUS_FILTERS.map(status=><label key={status} className="flex items-center gap-2.5 cursor-pointer text-sm text-on-surface"><input type="checkbox" checked={statuses.includes(status)} onChange={()=>toggleStatus(status)} className="w-4 h-4 accent-primary shrink-0"/>{status}</label>)}</div></fieldset>
        <fieldset className="px-4 py-4"><legend className="sr-only">Order time</legend><h3 className="orders-filter-title font-semibold uppercase text-primary mb-3">Order Time</h3><div className="flex flex-col gap-3">{orderTimeOptions(now).map(item=><label key={item.key} className="flex items-center gap-2.5 cursor-pointer text-sm text-on-surface"><input type="checkbox" checked={times.includes(item.key)} onChange={()=>toggleTime(item.key)} className="w-4 h-4 accent-primary shrink-0"/>{item.label}</label>)}</div></fieldset>
      </aside>
      <section className="min-w-0 flex flex-col gap-3">
        <form onSubmit={e=>{e.preventDefault();setQuery(input.trim());}} role="search" aria-label="Search orders" className="flex min-w-0 rounded-lg bg-surface-container-lowest border border-outline-variant shadow-sm overflow-hidden">
          <input type="search" aria-label="Search your orders" placeholder="Search your orders here" value={input} onChange={e=>{setInput(e.target.value);if(!e.target.value)setQuery("");}} className="flex-1 min-w-0 bg-transparent px-3 sm:px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-inset focus:ring-primary" />
          {(input||query)&&<button type="button" onClick={()=>{setInput("");setQuery("");}} aria-label="Clear search" className="text-on-surface-variant px-2.5"><X className="w-4 h-4"/></button>}
          <button type="submit" className="shrink-0 flex items-center justify-center gap-2 bg-primary text-on-primary px-3 sm:px-5 font-semibold text-xs sm:text-sm hover:bg-secondary"><Search className="w-4 h-4" aria-hidden="true"/><span>Search<span className="hidden sm:inline"> Orders</span></span></button>
        </form>
        {error?<div className={panel+" p-6 text-sm"} role="alert">Could not load your orders. <button type="button" onClick={()=>void loadCustomerResource("orders").catch(()=>{})} className="font-semibold underline text-primary">Retry</button></div>:!ready?<div className={panel+" p-6 text-sm text-on-surface-variant"} role="status">Loading your orders...</div>:filtered.length===0?<div className={panel+" p-8 flex flex-col items-center text-center gap-2"}><Package className="w-10 h-10 text-primary" aria-hidden="true"/><h2 className="orders-heading font-headline font-semibold text-primary">{orders.length?"No matching orders":"No Orders Yet"}</h2><p className="orders-meta text-on-surface-variant">{orders.length?"Try a different search or clear your filters.":"Your placed, pending and completed orders will appear here."}</p>{orders.length?<button type="button" onClick={clearFilters} className="mt-2 text-sm font-semibold text-secondary hover:underline">Clear filters and search</button>:<Link href="/products" className="mt-2 rounded-md px-4 py-2.5 bg-primary text-on-primary text-sm font-semibold">Explore Products</Link>}</div>:(
          <>
            <p className="orders-meta text-on-surface-variant px-1">{filtered.length} {filtered.length===1?"order":"orders"}</p>
            {filtered.map((order,orderIndex)=>{
              const status=customerOrderStatus(order);
              return <article key={order.id} data-order-card data-order-status={status} className={panel+" relative min-w-0"}>
                <Link href={"/orders/"+encodeURIComponent(order.id)} aria-label={"View details for order "+order.orderNumber} className="absolute inset-0 rounded-lg z-[1] focus-visible:outline-2 focus-visible:outline-primary"/><div data-order-row className="w-full text-left grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.7fr)_minmax(85px,.55fr)_minmax(135px,1fr)_auto] gap-x-3 gap-y-2 px-3 sm:px-5 py-3 md:items-center min-w-0 cursor-pointer transition-colors">
                  {order.items[0]?<OrderProductPreview item={order.items[0]} otherItems={order.items.length-1} eager={orderIndex<4}/>:<span className="orders-product-title font-semibold text-primary">Order #{order.orderNumber}</span>}
                  <span className="text-sm text-primary tabular-nums font-semibold self-center text-right md:text-left whitespace-nowrap">{formatINR(order.total)}</span>
                  <span className="min-w-0 flex flex-col gap-1 self-center">
                    <span className="flex gap-2 items-center min-w-0"><span aria-hidden="true" className={"w-2.5 h-2.5 rounded-full shrink-0 "+statusColor[status]}/><strong className="text-sm text-primary break-words">{currentStatusText(order,status)}</strong></span>
                    <span className="orders-meta text-on-surface-variant break-words">{statusDescription(order,status)}</span>
                    {orderAllowsReview(order)&&<OrderCardReviewAction orderId={order.id}/>}
                  </span>
                  <span className="flex justify-end self-center text-on-surface-variant" aria-hidden="true"><ChevronRight className="w-4 h-4"/></span>
                </div>
              </article>;
            })}
          </>
        )}
      </section>
    </div>
  </main>;
}
