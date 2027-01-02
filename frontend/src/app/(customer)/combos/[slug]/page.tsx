"use client";
import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Heart, Minus, Plus, Play, ShoppingBag, X } from "lucide-react";
import { getComboBySlug } from "@/data/combos";
import { comboWishlistKey } from "@/lib/combo-wishlist";
import { formatINR } from "@/data/catalogue";
import { resolveComboSubmissionRequirements } from "@/lib/catalogue-pricing";
import { comboRequirementUsesDriveLink, validateGoogleDriveLink } from "@/lib/driveLink";
import { ProductReviews, useProductReviews } from "@/components/customer/ProductReviews";
import { useStore } from "@/context/StoreContext";
import { customerPurchaseReadiness, customerPurchaseLabel } from "@/lib/customer-page-data";
import { comboOptionStockKey, isProductPaused, readProductStock } from "@/lib/portal-data";
import { fetchBackendProductVariantMedia } from "@/lib/backend-v2";
import { comboVariantMedia, selectedProductMediaIndex, stepProductMedia, type ProductVariantMediaRow } from "@/lib/product-variant-media";
import { MultiPhotoUploadField } from "@/components/customer/MultiPhotoUploadField";
import { GoogleDriveLinkInput } from "@/components/customer/GoogleDriveLinkInput";
import { NativeMediaImage } from "@/components/shared/NativeMediaImage";
import type { UploadedCustomerPhoto, UploadedPhotoGroup } from "@/types/store";

export default function ComboDetailPage() {
  return <Suspense fallback={<main aria-busy="true" aria-label="Loading combo details" className="flex-1 w-full max-w-[1800px] mx-auto px-4 py-8"><div className="h-5 w-40 rounded bg-surface-container-high mb-6"/><div className="grid grid-cols-1 lg:grid-cols-3 gap-5"><div className="aspect-square rounded-xl bg-[#FAF6EE] border border-outline-variant"/><div className="space-y-3"><div className="h-7 w-3/4 rounded bg-surface-container-high"/><div className="h-20 rounded bg-surface-container-high"/></div></div></main>}><ComboDetailRoute /></Suspense>;
}
function ComboDetailRoute() {
  const { slug } = useParams<{slug:string}>();
  const params = useSearchParams();
  const initialOption = params.get("option") ?? "";
  const initialUpgrade = params.get("upgrade") === "1";
  const {customerDataStatus,loadCustomerResource}=useStore();
  if(!getComboBySlug(slug)&&customerDataStatus.inventory!=="ready")return <main className="flex-1 max-w-4xl mx-auto p-12 text-center" role={customerDataStatus.inventory==="error"?"alert":"status"}>{customerDataStatus.inventory==="error"?<>Unable to load the catalogue. <button type="button" className="underline" onClick={()=>void loadCustomerResource("inventory").catch(()=>{})}>Retry</button></>:"Loading combo details..."}</main>;
  return <ComboDetailInner key={`${slug}:${initialOption}:${initialUpgrade}`} slug={slug} initialOption={initialOption} initialUpgrade={initialUpgrade} />;
}

function ComboDetailInner({slug,initialOption,initialUpgrade}:{slug:string;initialOption:string;initialUpgrade:boolean}) {
  const router=useRouter();
  const combo=getComboBySlug(slug);
  const reviewFeed=useProductReviews(combo?.options.map(option=>option.id)??[]);
  const {addComboToCart,toggleWishlist,isWishlisted,hydrated,sessionReady,isLoggedIn,customerDataStatus,loadCustomerResource}=useStore();
  const purchaseReadiness=customerPurchaseReadiness(sessionReady,isLoggedIn,customerDataStatus);
  const purchaseRetry=purchaseReadiness==="inventory-error"||purchaseReadiness==="cart-error";
  const purchaseDisabled=purchaseReadiness!=="ready"&&!purchaseRetry;
  const [selectedOptionId,setSelectedOptionId]=useState(() => combo?.options.find(option => option.id === initialOption)?.id ?? combo?.options[0]?.id ?? "");
  const selectedOption=useMemo(()=>combo?.options.find(opt=>opt.id===selectedOptionId)??combo?.options[0],[combo,selectedOptionId]);
  const [upgradeSelected,setUpgradeSelected]=useState(() => Boolean(initialUpgrade && combo?.options.find(option => option.id === initialOption)?.upgradeOption));
  const [quantityInput,setQuantityInput]=useState("1");
  const [photoMap,setPhotoMap]=useState<Record<string,UploadedCustomerPhoto[]>>({});
  const [driveLinkMap,setDriveLinkMap]=useState<Record<string,string>>({});
  const [fieldError,setFieldError]=useState<{id:string;message:string}|null>(null);
  const [formError,setFormError]=useState("");
  const [justAdded,setJustAdded]=useState(false);
  const [stockMap,setStockMap]=useState<Record<string,number>>({});
  const [,setPausedVersion]=useState(0);
  const [mediaRows,setMediaRows]=useState<ProductVariantMediaRow[]>([]);
  const [selectedSrc,setSelectedSrc]=useState<string|null>(null);
  const [viewerOpen,setViewerOpen]=useState(false);
  const [descriptionExpanded,setDescriptionExpanded]=useState(false);
  const [orderOpen,setOrderOpen]=useState(false);
  const [isDesktop,setIsDesktop]=useState(false);
  const layoutRef=useRef<HTMLDivElement>(null),mediaRef=useRef<HTMLDivElement>(null),shellRef=useRef<HTMLDivElement>(null),scrollRef=useRef<HTMLDivElement>(null);
  const touchStart=useRef<number|null>(null);
  const selectedStockKey=combo&&selectedOption?comboOptionStockKey(combo.slug,selectedOption.id,Boolean(upgradeSelected&&selectedOption.upgradeOption)):"";
  const selectedStock=stockMap[selectedStockKey]??0;
  const qty=Math.max(1,Math.trunc(Number(quantityInput)||1));
  const clampQuantity=(n:number)=>Math.min(Math.max(1,selectedStock),Math.max(1,Math.trunc(n)||1));
  const media=useMemo(()=>selectedOption?comboVariantMedia(selectedOption,selectedStockKey,mediaRows):[],[selectedOption,selectedStockKey,mediaRows]);
  const mediaIndex=selectedProductMediaIndex(media,selectedSrc);
  const currentMedia=media[mediaIndex];
  const poster=media.find(item=>item.kind==="image")?.src;
  const stepMedia=(direction:-1|1)=>setSelectedSrc(current=>stepProductMedia(media,current,direction));

  useEffect(()=>{
    const match=window.matchMedia("(min-width: 1024px)");
    const sync=()=>{setIsDesktop(match.matches);if(match.matches)setOrderOpen(false);};
    sync();match.addEventListener("change",sync);return()=>match.removeEventListener("change",sync);
  },[]);
  useEffect(()=>{
    const refresh=()=>{setStockMap(readProductStock());setPausedVersion(v=>v+1);};
    refresh();window.addEventListener("mp-portal-data-updated",refresh);window.addEventListener("storage",refresh);
    return()=>{window.removeEventListener("mp-portal-data-updated",refresh);window.removeEventListener("storage",refresh);};
  },[]);
  useEffect(()=>{
    if(!selectedOption?.id)return;
    const controller=new AbortController();
    fetchBackendProductVariantMedia(selectedOption.id,controller.signal).then(rows=>{if(!controller.signal.aborted)setMediaRows(rows)}).catch(()=>{});
    return()=>controller.abort();
  },[selectedOption?.id]);
  useLayoutEffect(()=>{
    const layout=layoutRef.current,frame=mediaRef.current;
    if(!layout||!frame)return;
    const sync=()=>layout.style.setProperty("--purchase-height",frame.getBoundingClientRect().height+"px");
    sync();const observer=new ResizeObserver(sync);observer.observe(frame);return()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const shell=shellRef.current,content=scrollRef.current;if(!shell||!content)return;
    let timer:number|undefined;
    const reveal=()=>{content.dataset.scrolling="true";window.clearTimeout(timer);timer=window.setTimeout(()=>delete content.dataset.scrolling,750);};
    const wheel=(event:WheelEvent)=>{
      if(!window.matchMedia("(min-width: 1024px)").matches||event.ctrlKey||event.shiftKey||!event.deltaY||!event.cancelable)return;
      const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?content.clientHeight:1);
      const max=Math.max(0,content.scrollHeight-content.clientHeight);
      if(delta>0?content.scrollTop>=max-1:content.scrollTop<=1){event.preventDefault();window.scrollBy({top:delta,behavior:"instant"});}
      else if(!(event.target instanceof Node)||!content.contains(event.target)){event.preventDefault();content.scrollTop+=delta;}
    };
    shell.addEventListener("wheel",wheel,{passive:false});content.addEventListener("scroll",reveal,{passive:true});
    return()=>{shell.removeEventListener("wheel",wheel);content.removeEventListener("scroll",reveal);window.clearTimeout(timer);delete content.dataset.scrolling;};
  },[]);
  useEffect(()=>{
    if(!fieldError)return;
    const field=document.getElementById("combo-requirement-"+fieldError.id);
    const area=window.matchMedia("(min-width: 1024px)").matches?scrollRef.current:shellRef.current;
    const alert=field?.querySelector<HTMLElement>('[role="alert"]');
    if(!field||!alert||!area)return;
    const input=field.querySelector<HTMLInputElement>('input[type="url"],input[type="file"]');
    input?.focus({preventScroll:true});
    const bounds=area.getBoundingClientRect(),fieldBounds=field.getBoundingClientRect();
    const target=fieldBounds.height<=area.clientHeight?fieldBounds:alert.getBoundingClientRect();
    if(target.bottom>bounds.bottom-4)area.scrollBy({top:target.bottom-bounds.bottom+4,behavior:"instant"});
    else if(target.top<bounds.top+4)area.scrollBy({top:target.top-bounds.top-4,behavior:"instant"});
  },[fieldError]);
  useEffect(()=>{
    if(!(viewerOpen||(orderOpen&&!isDesktop)))return;
    const previous=document.body.style.overflow;document.body.style.overflow="hidden";
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){setViewerOpen(false);setOrderOpen(false);}
      if(viewerOpen&&e.key==="ArrowLeft")setSelectedSrc(current=>stepProductMedia(media,current,-1));
      if(viewerOpen&&e.key==="ArrowRight")setSelectedSrc(current=>stepProductMedia(media,current,1));
    };
    window.addEventListener("keydown",key);
    return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",key);};
  },[viewerOpen,orderOpen,isDesktop,media]);
  if(!combo||!selectedOption||!currentMedia)return <main className="flex-1 max-w-3xl mx-auto p-12 text-center"><h1>Combo Collection Not Found</h1><Link href="/products">Back to Products &amp; Combos</Link></main>;

  const requirements=resolveComboSubmissionRequirements(combo,selectedOption,Boolean(upgradeSelected&&selectedOption.upgradeOption));
  const readyCount=requirements.filter(r=>comboRequirementUsesDriveLink(r)?validateGoogleDriveLink(driveLinkMap[r.id]||"").ok:(photoMap[r.id]?.length??0)>=(r.minRequiredCount??r.requiredCount)&&(photoMap[r.id]?.length??0)<=r.requiredCount).length;
  const selectedPaused=isProductPaused(selectedStockKey);
  const selectedAvailable=customerDataStatus.inventory==="ready"&&selectedStock>0&&!selectedPaused&&requirements.length>0;
  const unitPrice=selectedOption.price+(upgradeSelected&&selectedOption.upgradeOption?selectedOption.upgradeOption.extraPrice:0);
  const displayOptionTitle=selectedOption.comboTitle&&selectedOption.comboTitle!==selectedOption.tierLabel?selectedOption.tierLabel+" - "+selectedOption.comboTitle:selectedOption.tierLabel;
  const wishlistKey=comboWishlistKey(combo, selectedOption.id, upgradeSelected);
  const saved=hydrated&&isWishlisted(wishlistKey);
  const clearField=()=>{setFieldError(null);setFormError("");setJustAdded(false);};
  function selectOption(id:string){
    if(id===selectedOptionId)return;
    setSelectedOptionId(id);setSelectedSrc(null);setViewerOpen(false);setQuantityInput("1");setUpgradeSelected(false);setPhotoMap({});setDriveLinkMap({});clearField();
    if(scrollRef.current)scrollRef.current.scrollTop=0;
  }
  function purchase(buyNow=false){
    if(purchaseRetry){void loadCustomerResource(purchaseReadiness==="inventory-error"?"inventory":"cart").catch(()=>{});return;}
    if(purchaseReadiness!=="ready")return;
    setFormError("");
    if(!selectedAvailable||qty>selectedStock){setFormError(selectedPaused?"This combo variant is temporarily paused.":"Only "+selectedStock+" bundle(s) are available.");return;}
    if(selectedOption!.priceOnRequest){router.push("/profile?tab=support");return;}
    const groups:UploadedPhotoGroup[]=[];
    for(const req of requirements){
      if(comboRequirementUsesDriveLink(req)){
        const validation=validateGoogleDriveLink(driveLinkMap[req.id]||"");
        if(!validation.ok){setFieldError({id:req.id,message:validation.error});return;}
        groups.push({groupId:req.id,groupLabel:req.label,requiredCount:0,photos:[],submissionType:"drive",googleDriveLink:validation.url});
      }else{
        const photos=photoMap[req.id]??[],min=req.minRequiredCount??req.requiredCount;
        if(photos.length<min||photos.length>req.requiredCount){setFieldError({id:req.id,message:"Please upload "+(min===req.requiredCount?String(min):"at least "+min)+" required photo"+(min===1?"":"s")+" ("+photos.length+"/"+min+" uploaded)."});return;}
        groups.push({groupId:req.id,groupLabel:req.label,requiredCount:req.requiredCount,minRequiredCount:req.minRequiredCount,photos,submissionType:"upload"});
      }
    }
    const res=addComboToCart({combo:combo!,option:selectedOption!,upgradeSelected,uploadedPhotos:groups,qty,buyNow});
    if(!res.ok){setFormError(res.error||"Unable to continue. Please retry.");return;}
    setFieldError(null);
    if(buyNow){setOrderOpen(false);router.push(isLoggedIn ? "/checkout?mode=buy-now" : "/customer/auth");return;}
    setJustAdded(true);window.setTimeout(()=>setJustAdded(false),1800);
    if(!isDesktop)setOrderOpen(false);
  }
  const options=<div className="flex flex-col gap-3">
    <p className="font-label text-xs font-semibold text-primary">Choose your combo</p>
    <div className="grid grid-cols-2 gap-2">
      {combo.options.map(opt=><button key={opt.id} type="button" data-combo-option={opt.id} aria-pressed={selectedOption.id===opt.id} onClick={()=>selectOption(opt.id)}
        className={"min-w-0 flex flex-col gap-1 rounded-lg border px-2.5 py-2.5 text-left transition-colors "+(selectedOption.id===opt.id?"border-primary bg-primary/5 ring-1 ring-primary/25":"border-outline-variant bg-surface-container-lowest hover:border-primary/50")}>
        <span className="text-xs font-semibold text-primary break-words">{opt.comboTitle||opt.tierLabel}</span>
        <span className="text-sm font-bold tabular-nums">{opt.priceOnRequest?"Contact for price":formatINR(opt.price)}</span>
      </button>)}
    </div>
    {selectedOption.upgradeOption&&<label className={"rounded-lg border px-3 py-2.5 flex justify-between items-center gap-2 text-left cursor-pointer "+(upgradeSelected?"border-primary bg-primary/5 ring-1 ring-primary/25":"border-outline-variant bg-surface-container-lowest")}>
      <span className="flex min-w-0 items-center gap-2.5">
        <input type="checkbox" data-combo-upgrade aria-label={selectedOption.upgradeOption.label} checked={upgradeSelected} onChange={e=>{setUpgradeSelected(e.target.checked);setSelectedSrc(null);setViewerOpen(false);setQuantityInput("1");clearField();if(scrollRef.current)scrollRef.current.scrollTop=0;}} className="h-4 w-4 shrink-0 accent-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"/>
        <span className="min-w-0 text-xs font-semibold text-primary">{selectedOption.upgradeOption.label}<span className="block text-[11px] font-normal text-on-surface-variant">Optional album upgrade</span></span>
      </span>
      <span className="text-xs font-bold text-secondary shrink-0">+{formatINR(selectedOption.upgradeOption.extraPrice)}</span>
    </label>}
  </div>;
  const includedDetails=<section data-combo-included-details aria-label="Product details" className="min-w-0 space-y-1.5">
    <div data-combo-detail-divider aria-hidden="true" className="flex items-center gap-2 pb-2"><span className="h-px flex-1 bg-tertiary/70"/><span className="h-1.5 w-1.5 rotate-45 bg-tertiary"/><span className="h-px flex-1 bg-tertiary/70"/></div>
    <h2 className="text-xs font-semibold text-primary">Product Details</h2>
    <ul className="space-y-1 text-xs lg:text-sm text-on-surface-variant leading-relaxed">
      {selectedOption.includedItems.map((item,idx)=><li key={idx} className="break-words"><span className="font-semibold text-primary">{item.qty}</span>{" · "}{item.name}{item.size&&<span>{" ("+item.size+")"}</span>}</li>)}
    </ul>
  </section>;
  return <main className="flex-1 w-full max-w-[1800px] mx-auto px-3 sm:px-5 lg:px-6 xl:px-8 py-6 sm:py-8">
    <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-xs font-semibold text-on-surface-variant mb-6"><Link href="/">Home</Link><span>/</span><Link href="/#combo-collection">Combo Collection</Link><span>/</span><span className="text-primary">{combo.name}</span></nav>
    <div ref={layoutRef} data-product-layout data-combo-layout className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,0.82fr)_minmax(0,0.91fr)] gap-6 lg:gap-4 xl:gap-6 2xl:gap-8 items-start">
      <div data-product-gallery className="min-w-0 flex flex-col gap-4 w-full">
        <h1 className="lg:hidden font-headline text-lg sm:text-3xl font-semibold text-primary">{combo.name}</h1>
        <div className="w-full max-w-[560px] lg:max-w-none lg:grid lg:grid-cols-[54px_minmax(0,1fr)] xl:grid-cols-[66px_minmax(0,1fr)] lg:gap-3">
          <div data-gallery-thumbnails className="hidden lg:flex min-w-0 flex-col gap-2 overflow-y-auto max-h-[65vh] py-0.5" aria-label="Select combo media">
            {media.map((item,idx)=><button key={item.src} type="button" onClick={()=>setSelectedSrc(item.src)} aria-label={"Select combo "+item.kind+" "+(idx+1)} aria-current={mediaIndex===idx?"true":undefined}
              className={"relative aspect-square shrink-0 overflow-hidden rounded-lg border-2 bg-surface-container-lowest p-0.5 "+(mediaIndex===idx?"border-primary ring-1 ring-primary/20":"border-outline-variant hover:border-primary")}>
              {item.kind==="video"?<span className="relative flex h-full w-full items-center justify-center bg-primary/10">{poster&&<Image unoptimized src={poster} alt="" width={80} height={80} className="absolute inset-0 w-full h-full object-contain opacity-60"/>}<span className="z-10 rounded-full bg-primary text-white p-2"><Play className="h-4 w-4 fill-current"/></span></span>:<Image unoptimized src={item.src} alt="" width={80} height={80} className="w-full h-full object-contain"/>}
            </button>)}
          </div>
          <div ref={mediaRef} data-product-media-frame className="relative min-w-0 w-full rounded-xl overflow-hidden border border-outline-variant bg-[#FAF6EE] shadow-sm">
            <div className="w-full h-72 sm:h-80 md:h-[420px] lg:h-auto lg:aspect-square overflow-hidden">
              {currentMedia.kind==="video"?<video key={currentMedia.src} data-variant-video src={currentMedia.src} poster={poster} aria-label={currentMedia.alt} controls playsInline preload="metadata" className="w-full h-full object-contain"/>:
              <button type="button" aria-label="Open combo image in full screen" onClick={()=>setViewerOpen(true)} className="w-full h-full cursor-zoom-in"><Image unoptimized width={800} height={800} src={currentMedia.src} alt={currentMedia.alt} className="w-full h-full object-contain"/></button>}
            </div>
            {media.length>1&&<><button type="button" aria-label="Previous combo media" onClick={()=>stepMedia(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-primary shadow grid place-items-center"><ChevronLeft className="h-5 w-5"/></button><button type="button" aria-label="Next combo media" onClick={()=>stepMedia(1)} className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 text-primary shadow grid place-items-center"><ChevronRight className="h-5 w-5"/></button></>}
            <button type="button" onClick={()=>toggleWishlist(wishlistKey)} disabled={!hydrated||!sessionReady} aria-label={saved?"Remove combo from favourites":"Add combo to favourites"} aria-pressed={saved} className={"absolute top-3 right-3 w-11 h-11 rounded-full bg-white/95 shadow grid place-items-center "+(saved?"text-rose-600":"text-primary")}><Heart className={"h-5 w-5 "+(saved?"fill-current":"")}/></button>
          </div>
        </div>
        {media.length>1&&<div className="lg:hidden flex flex-wrap items-center justify-center gap-2" aria-label="Combo media slides">{media.map((item,idx)=><button key={item.src} type="button" aria-label={"Go to combo "+item.kind+" "+(idx+1)} aria-current={idx===mediaIndex?"true":undefined} onClick={()=>setSelectedSrc(item.src)} className={"rounded-full grid place-items-center "+(item.kind==="video"?"h-6 w-6":"h-2.5 "+(idx===mediaIndex?"w-7":"w-2.5"))+" "+(idx===mediaIndex?"bg-primary text-white":"bg-outline-variant text-primary")}>{item.kind==="video"&&<Play className="h-3 w-3 fill-current"/>}</button>)}</div>}
        <div className="lg:hidden flex flex-col gap-3 max-w-[560px]">
          <div className="flex items-start gap-1"><p className={"min-w-0 flex-1 text-xs text-on-surface-variant "+(descriptionExpanded?"whitespace-pre-line break-words":"line-clamp-2 whitespace-pre-line")}>{selectedOption.description || combo.tagline}</p><button type="button" onClick={()=>setDescriptionExpanded(v=>!v)} className="shrink-0 text-xs font-semibold text-primary">{descriptionExpanded?"...less":"...more"}</button></div>
          {includedDetails}
          {options}
          <p className="font-headline text-2xl font-bold text-black">{selectedOption.priceOnRequest?"Contact for Price":formatINR(unitPrice)}</p>
          {selectedOption.priceOnRequest?<Link href="/profile?tab=support" className="rounded-full bg-primary px-5 py-3 text-center text-sm text-white">Contact Studio for Price</Link>:<button type="button" onClick={()=>setOrderOpen(true)} aria-expanded={orderOpen} className="rounded-full bg-gold-shimmer px-5 py-3 text-sm font-semibold text-on-tertiary">Continue to Order</button>}
        </div>
      </div>
      <section data-product-details className="hidden lg:flex min-w-0 flex-col gap-4 pt-1">
        <p className="text-xs font-label font-semibold uppercase tracking-wider text-secondary">Combo Collection</p>
        <h1 className="font-headline text-2xl xl:text-3xl font-semibold leading-tight text-primary">{combo.name}</h1>
        <p className="text-sm text-on-surface-variant leading-relaxed whitespace-pre-line">{selectedOption.description || combo.tagline}</p>
        {includedDetails}
        <div className="border-t border-outline-variant pt-3">{options}</div>
        {selectedOption.extraNote&&<p className="text-xs text-on-surface-variant">{selectedOption.extraNote}</p>}
      </section>
      <div data-product-purchase className={(orderOpen?"fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4":"hidden")+" lg:!static lg:!z-auto lg:!flex lg:!items-start lg:!justify-start lg:!bg-transparent lg:!p-0 lg:self-start w-full min-w-0"} onClick={()=>setOrderOpen(false)}>
        <div ref={shellRef} data-purchase-shell role={isDesktop?"region":"dialog"} aria-modal={isDesktop?undefined:true} aria-label="Combo order details" onClick={e=>e.stopPropagation()} className="group/purchase relative w-full max-w-xl max-h-[92dvh] overflow-y-auto overscroll-contain bg-surface-container-lowest rounded-t-2xl sm:rounded-2xl border border-outline-variant p-4 sm:p-6 lg:p-4 xl:p-5 2xl:p-6 flex flex-col gap-4 shadow-2xl lg:max-w-none lg:h-[var(--purchase-height,auto)] lg:max-h-[var(--purchase-height,none)] lg:min-h-0 lg:overflow-clip lg:!overscroll-y-auto lg:rounded-xl lg:shadow-sm">
          <div ref={scrollRef} data-purchase-scroll className="contents lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-3 lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-y-auto lg:[scrollbar-width:thin] lg:[scrollbar-color:transparent_transparent] lg:group-hover/purchase:[scrollbar-color:#bda67b_transparent] lg:data-[scrolling=true]:[scrollbar-color:#bda67b_transparent]">
            <div className="flex justify-between items-start gap-2">
              <div><h2 className="font-headline text-base font-semibold text-primary">Order summary</h2><p data-purchase-price className="font-headline text-3xl font-bold text-black tabular-nums leading-none">{selectedOption.priceOnRequest?"Contact for Price":formatINR(unitPrice)}</p><p className="text-xs text-on-surface-variant">{displayOptionTitle}{upgradeSelected?" + Album upgrade":""}</p></div>
              <button type="button" aria-label="Close photo upload" onClick={()=>setOrderOpen(false)} className="lg:hidden rounded-full border border-outline-variant p-2"><X className="h-5 w-5"/></button>
            </div>
            {!selectedOption.priceOnRequest&&<div className="border-t border-outline-variant pt-2 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-xs font-semibold text-primary">Your photo submissions</span><span className="text-[11px] font-semibold rounded-full px-2 py-1 bg-primary-container text-primary">{readyCount}/{requirements.length} Products Ready</span></div>
              {requirements.map(req=>{
                const drive=comboRequirementUsesDriveLink(req),error=fieldError?.id===req.id?fieldError.message:undefined;
                return <div key={selectedOption.id+"-"+req.id} id={"combo-requirement-"+req.id} data-combo-requirement={req.id} data-product-submission className="min-w-0">
                  {drive?<div className={"rounded-lg border p-2.5 flex flex-col gap-2 "+(error?"border-error bg-error/5":"border-outline-variant bg-surface")}><div><span className="text-xs font-semibold text-primary">{req.label} <span className="text-error">*</span></span><p className="text-xs text-on-surface-variant">{req.hint}</p></div><GoogleDriveLinkInput value={driveLinkMap[req.id]||""} onChange={value=>{setDriveLinkMap(prev=>({...prev,[req.id]:value}));clearField();}} validationError={error} onClearError={clearField} inputId={"combo-"+selectedOption.id+"-"+req.id+"-drive"}/></div>:
                  <MultiPhotoUploadField requirement={req} photos={photoMap[req.id]??[]} externalError={error} onChange={photos=>{setPhotoMap(prev=>({...prev,[req.id]:photos}));clearField();}}/>}
                </div>;
              })}
              {selectedOption.albumNote&&<p className="rounded-lg bg-surface-container-low px-2 py-1.5 text-xs">{selectedOption.albumNote}</p>}
            </div>}
          </div>
          <div data-purchase-footer className="flex flex-wrap items-center gap-2 pt-2 lg:gap-1.5 lg:pt-1.5 lg:shrink-0 lg:border-t lg:border-outline-variant">
            {formError&&<p role="alert" className="basis-full text-xs font-semibold text-error">{formError}</p>}
            {selectedOption.priceOnRequest?<Link href="/profile?tab=support" className="w-full rounded-full bg-gold-shimmer py-2.5 px-3 text-center text-xs font-semibold">Contact Studio for Price</Link>:<>
              <div className="inline-flex items-center border border-outline-variant rounded-full bg-surface px-1.5 py-0.5 shrink-0">
                <button type="button" aria-label="Decrease combo quantity" disabled={qty<=1} onClick={()=>setQuantityInput(String(clampQuantity(qty-1)))} className="w-8 h-8 lg:w-6 lg:h-6 rounded-full text-primary hover:bg-primary-container grid place-items-center disabled:opacity-45"><Minus className="w-3.5 h-3.5"/></button>
                <input name="product-quantity" type="number" min={1} max={Math.max(1,selectedStock)} step={1} inputMode="numeric" aria-label="Quantity" value={quantityInput} onChange={e=>{if(/^\d*$/.test(e.target.value))setQuantityInput(e.target.value)}} onFocus={e=>e.currentTarget.select()} onBlur={()=>setQuantityInput(String(clampQuantity(qty)))} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur()}}} className="w-10 lg:w-8 text-center bg-transparent border-0 font-label text-xs font-semibold rounded focus:ring-1 focus:ring-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"/>
                <button type="button" aria-label="Increase combo quantity" disabled={!selectedAvailable||qty>=selectedStock} onClick={()=>setQuantityInput(String(clampQuantity(qty+1)))} className="w-8 h-8 lg:w-6 lg:h-6 rounded-full text-primary hover:bg-primary-container grid place-items-center disabled:opacity-45"><Plus className="w-3.5 h-3.5"/></button>
              </div>
              <p className="text-[11px] text-on-surface-variant min-w-0">{customerDataStatus.inventory!=="ready"?"Checking availability...":selectedPaused?"Variant paused":selectedStock+" bundle(s) available"}</p>
              {qty>1&&<p className="basis-full text-xs font-semibold">Total: {formatINR(unitPrice*qty)}</p>}
              <div data-purchase-actions className="grid w-full grid-cols-2 gap-1.5">
                <button type="button" onClick={()=>purchase()} disabled={purchaseDisabled||(!purchaseRetry&&!selectedAvailable)} className="min-w-0 inline-flex justify-center items-center gap-1 py-2.5 px-2 lg:py-2 lg:px-1 rounded-full border border-tertiary text-primary font-label text-[12px] font-semibold hover:bg-primary-container whitespace-nowrap disabled:opacity-55">{purchaseReadiness!=="ready"?customerPurchaseLabel(purchaseReadiness):justAdded?<><Check className="h-4 w-4 shrink-0"/>Added to Cart</>:<><ShoppingBag className="h-4 w-4 shrink-0"/>Add to Cart</>}</button>
                <button type="button" onClick={()=>purchase(true)} disabled={purchaseDisabled||(!purchaseRetry&&!selectedAvailable)} className="min-w-0 inline-flex justify-center items-center gap-1 py-2.5 px-2 lg:py-2 lg:px-1 rounded-full bg-gold-shimmer text-on-tertiary font-label text-[12px] font-semibold shadow-sm disabled:opacity-55">Buy Now</button>
              </div>
            </>}
          </div>
        </div>
      </div>
    </div>
    <ProductReviews feed={reviewFeed} title={combo.name}/>
    {viewerOpen&&<div role="dialog" aria-modal="true" aria-label="Full-screen combo media" onClick={()=>setViewerOpen(false)} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4"
      onTouchStart={e=>{touchStart.current=e.touches[0]?.clientX??null}} onTouchEnd={e=>{if(touchStart.current===null)return;const diff=e.changedTouches[0].clientX-touchStart.current;if(Math.abs(diff)>45)stepMedia(diff<0?1:-1);touchStart.current=null;}}>
      <button type="button" aria-label="Close full-screen image viewer" className="absolute top-4 right-4 rounded-full bg-white/15 text-white p-3" onClick={()=>setViewerOpen(false)}><X className="h-6 w-6"/></button>
      {media.length>1&&<button type="button" aria-label="Previous full-screen combo media" className="absolute left-4 rounded-full bg-white/15 text-white p-3" onClick={e=>{e.stopPropagation();stepMedia(-1)}}><ChevronLeft/></button>}
      {currentMedia.kind==="video"?<video key={currentMedia.src} src={currentMedia.src} poster={poster} controls playsInline className="max-w-full max-h-[88vh]" onClick={e=>e.stopPropagation()}/>:<NativeMediaImage src={currentMedia.src} alt={currentMedia.alt} draggable={false} className="max-w-full max-h-[88vh] object-contain" onClick={e=>e.stopPropagation()}/>}
      {media.length>1&&<button type="button" aria-label="Next full-screen combo media" className="absolute right-4 rounded-full bg-white/15 text-white p-3" onClick={e=>{e.stopPropagation();stepMedia(1)}}><ChevronRight/></button>}
      <span className="absolute bottom-4 rounded-full bg-white/15 text-white px-3 py-1 text-xs">{mediaIndex+1}/{media.length}</span>
    </div>}
  </main>;
}
