"use client";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Send, Search, X, Plus } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import type { SupportTicket } from "@/types/store";
import { matchesHistoryPeriod,type HistoryPeriod } from "@/lib/customer-history-period";
import { HistoryPeriodSelect } from "@/components/customer/HistoryPeriodSelect";
import { formatStageTimestamp } from "@/lib/order-stage-progress";

const FAQS = [
  {
    q: "What photo resolution do you recommend for archival prints and albums?",
    a: "We recommend 300 DPI JPEG or PNG files in sRGB color profile for crisp detail across all cotton rag prints and layflat album spreads.",
  },
  {
    q: "How long does production take at your Bengaluru studio?",
    a: "Archival cotton prints ship within 48 hours. Solid walnut frames take 3–4 business days, and hand-bound mulberry silk wedding albums take 5–7 business days.",
  },
  {
    q: "Can I add custom foil monogramming to wedding albums?",
    a: "Yes! Both the Royal Ivory Silk Wedding Album and Velvet Burgundy Bridal Keepsake include optional champagne gold-foil couple monogramming on the product details page.",
  },
  {
    q: "What happens if my frame or album is damaged during transit?",
    a: "All orders ship with insured archival packaging. If anything arrives damaged, our Bengaluru studio provides a complimentary reprint or frame replacement within 7 days of delivery.",
  },
  {
    q: "How do I track my order through production and dispatch?",
    a: "Visit My Orders and open an order to view its studio production and delivery progress.",
  },
];


const STATUSES = ["Received", "In Review", "Resolved"] as const;
const field = "w-full rounded-lg border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface";
const filterField = "w-full min-w-0 rounded-md border border-outline-variant bg-surface px-2 py-1.5 text-xs text-on-surface";
const statusStyles: Record<SupportTicket["status"], string> = { Received: "bg-amber-100 text-amber-900", "In Review": "bg-blue-100 text-blue-900", Resolved: "bg-emerald-100 text-emerald-900" };

export function CustomerSupportPanel() {
  const { sessionReady, isLoggedIn, customerDataStatus, loadCustomerResource, profile, tickets, addSupportTicket } = useStore();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<SupportTicket["status"]|"all">("all");
  const [period,setPeriod]=useState<HistoryPeriod>("all");
  const [sort, setSort] = useState("newest");
  const [queryOpen, setQueryOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),60000);return()=>window.clearInterval(id);},[]);
  const filtered=tickets.filter(ticket=>{
    const text=[ticket.id,ticket.subject,ticket.message,ticket.orderId||""].join(" ").toLowerCase();
    return (status==="all"||ticket.status===status)&&text.includes(search.trim().toLowerCase())&&matchesHistoryPeriod(ticket.createdAt,period,now);
  }).sort((a,b)=>(sort==="oldest"?1:-1)*(Date.parse(a.createdAt)-Date.parse(b.createdAt)));
  const emptyHistory=customerDataStatus.tickets==="ready"&&tickets.length===0;
  function openQuery(){setNotice("");setQueryOpen(true);}
  function reset(){setSearch("");setStatus("all");setPeriod("all");setSort("newest");}
  return <div data-profile-support className="min-w-0 max-w-3xl @container">
    <section id="support" aria-labelledby="supportHeading" className="scroll-mt-24">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h2 id="supportHeading" className="font-headline text-2xl font-semibold text-primary mb-2">Customer Support</h2><p className="text-sm text-on-surface-variant">View previous queries, track their status or submit a new request.</p></div>
        {sessionReady&&(isLoggedIn?(!emptyHistory&&<button data-submit-query="header" type="button" onClick={openQuery} className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary text-on-primary font-semibold text-sm"><Plus className="w-4 h-4"/>Submit Query</button>):<Link href="/customer/auth" className="px-5 py-3 rounded-full bg-primary text-on-primary font-semibold text-sm">Sign in to submit a query</Link>)}
      </header>
        <section aria-labelledby="support-history" className="min-w-0">
          <h2 id="support-history" className="font-headline text-lg font-semibold text-primary mb-4">Previous Queries</h2>
          {!sessionReady?<p role="status" className="text-sm">Checking your session...</p>:!isLoggedIn?<div className="py-8 text-center text-sm text-on-surface-variant">Sign in to see your previous support queries.</div>:<>
            {!emptyHistory&&<div data-support-filters className="rounded-lg bg-surface border border-outline-variant p-2.5 sm:p-3 space-y-2">
              <div className="grid grid-cols-2 @min-[560px]:grid-cols-[minmax(0,1.65fr)_repeat(3,minmax(0,1fr))] gap-2 items-end">
              <label className="block min-w-0 col-span-2 @min-[560px]:col-span-1 text-xs font-semibold text-primary">Search queries<div className="relative mt-1"><Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-on-surface-variant"/><input aria-label="Search queries" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Subject, order or ticket ID" className={filterField+" pl-8"}/></div></label>
                <label className="block text-xs font-semibold text-primary">Status<select aria-label="Query status" value={status} onChange={e=>setStatus(e.target.value as typeof status)} className={filterField+" mt-1"}><option value="all">All statuses</option>{STATUSES.map(s=><option key={s}>{s}</option>)}</select></label>
                <label className="block text-xs font-semibold text-primary">Sort by<select value={sort} onChange={e=>setSort(e.target.value)} className={filterField+" mt-1"}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label>
                <HistoryPeriodSelect value={period} onChange={value=>{setNow(Date.now());setPeriod(value);}} className={filterField}/>
              </div>
              <div className="flex justify-between gap-2 text-xs"><span className="text-on-surface-variant">{customerDataStatus.tickets==="ready"?filtered.length+" of "+tickets.length+" queries":""}</span><button type="button" onClick={reset} className="font-semibold text-secondary hover:underline">Clear filters</button></div>
            </div>}
            {notice&&<p role="status" className="mt-4 rounded-lg bg-primary-container p-3 text-sm text-primary flex gap-2"><CheckCircle2 className="w-4 h-4 shrink-0"/>{notice}</p>}
            {customerDataStatus.tickets==="error"?<p role="alert" className="p-4 text-sm">Could not load support queries. <button type="button" className="underline font-semibold" onClick={()=>void loadCustomerResource("tickets").catch(()=>{})}>Retry</button></p>:customerDataStatus.tickets!=="ready"?<p role="status" className="p-4 text-sm">Loading support queries...</p>:filtered.length===0?<div data-support-empty className="py-8 text-center"><p className="font-semibold text-primary">{tickets.length?"No matching queries":"No previous queries"}</p><p className="text-sm text-on-surface-variant mt-1">{tickets.length?"Try changing the filters.":"Submit a query if you need help with an order or product."}</p>{emptyHistory&&<button data-submit-query="empty" type="button" onClick={openQuery} className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-on-primary font-semibold text-sm"><Plus className="w-4 h-4"/>Submit Query</button>}</div>:<div className="mt-4 space-y-3">{filtered.map(ticket=><details key={ticket.id} className="rounded-lg border border-outline-variant bg-surface p-3 sm:p-4 group">
              <summary className="list-none cursor-pointer flex items-start justify-between gap-2 [&::-webkit-details-marker]:hidden"><div className="min-w-0"><h3 className="font-semibold text-sm text-primary break-words">{ticket.subject}</h3><p className="mt-1 text-xs text-on-surface-variant break-all">#{ticket.id}</p><p className="mt-1 text-xs text-on-surface-variant">{formatStageTimestamp(ticket.createdAt)}</p></div><span className="flex items-center gap-2 shrink-0"><span className={"rounded-full px-2 py-1 text-[11px] font-semibold "+statusStyles[ticket.status]}>{ticket.status}</span><ChevronDown className="w-4 h-4 group-open:rotate-180"/></span></summary>
              <div className="mt-3 pt-3 border-t border-outline-variant space-y-2 text-sm"><p className="whitespace-pre-wrap break-words">{ticket.message}</p>{ticket.orderId&&<Link href={"/orders/"+encodeURIComponent(ticket.orderId)} className="block text-xs font-semibold text-secondary underline">View related order</Link>}</div>
            </details>)}</div>}
          </>}
        </section>
        <section data-support-faq className="mt-8 pt-5 border-t border-outline-variant">
          <h3 className="font-headline font-semibold text-primary mb-3">FAQs</h3>
          <div className="divide-y divide-outline-variant">
            {FAQS.map(faq=><details key={faq.q} className="group py-3">
              <summary className="list-none flex items-center justify-between gap-3 cursor-pointer text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">{faq.q}<ChevronDown className="w-4 h-4 shrink-0 group-open:rotate-180 transition-transform" aria-hidden="true"/></summary>
              <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">{faq.a}</p>
            </details>)}
          </div>
        </section>
    </section>
    {queryOpen&&isLoggedIn&&<SupportQueryDialog key={profile.id} name={profile.name} email={profile.email} onClose={()=>setQueryOpen(false)} onSubmit={async(subject,orderId,message)=>{const ticket=await addSupportTicket({name:profile.name,email:profile.email,subject,orderId,message});reset();setQueryOpen(false);setNotice("Query #"+ticket.id+" submitted. Track its status below.");void loadCustomerResource("tickets").catch(()=>{});}}/>}
  </div>;
}

function SupportQueryDialog({name,email,onClose,onSubmit}:{name:string;email:string;onClose:()=>void;onSubmit:(subject:string,orderId:string,message:string)=>Promise<void>}){
  const dialog=useRef<HTMLDialogElement>(null), submitting=useRef(false);
  const [subject,setSubject]=useState(""),[orderId,setOrderId]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  useEffect(()=>{const el=dialog.current;el?.showModal();const prev=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{if(el?.open)el.close();document.body.style.overflow=prev;};},[]);
  function close(){if(!submitting.current)onClose();}
  async function save(e:React.FormEvent){e.preventDefault();if(submitting.current)return;setError("");
    if(subject.trim().length<3||message.trim().length<8){setError("Enter a subject and describe your query in at least eight characters.");return;}
    submitting.current=true;setBusy(true);try{await onSubmit(subject.trim(),orderId.trim(),message.trim());}catch(e){setError(e instanceof Error?e.message:"Unable to submit your query.");}finally{submitting.current=false;setBusy(false);}
  }
  return <dialog ref={dialog} aria-labelledby="query-heading" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}} className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] rounded-2xl bg-surface text-on-surface shadow-xl backdrop:bg-black/55 overflow-y-auto">
    <form onSubmit={save} className="p-5 sm:p-6 space-y-4">
      <header className="flex justify-between gap-2 items-start"><div><h2 id="query-heading" className="font-headline text-2xl font-semibold text-primary">Submit a Query</h2><p className="text-sm text-on-surface-variant mt-1">Tell the studio how we can help.</p></div><button type="button" aria-label="Close" disabled={busy} onClick={close} className="p-1.5 rounded-full hover:bg-surface-container"><X className="w-5 h-5"/></button></header>
      <div className="grid sm:grid-cols-2 gap-3 rounded-lg border border-outline-variant p-3"><p className="text-xs break-words"><span className="block font-semibold text-primary mb-1">Name</span>{name}</p><p className="text-xs break-all"><span className="block font-semibold text-primary mb-1">Email</span>{email}</p></div>
      <label className="block text-sm font-semibold text-primary">Subject<input required autoFocus maxLength={200} value={subject} onChange={e=>setSubject(e.target.value)} className={field+" mt-1"} placeholder="What do you need help with?" /></label>
      <label className="block text-sm font-semibold text-primary">Order ID (optional)<input value={orderId} onChange={e=>setOrderId(e.target.value)} maxLength={100} className={field+" mt-1"} placeholder="Your order ID or order number"/></label>
      <label className="block text-sm font-semibold text-primary">Message<textarea required rows={4} maxLength={4000} value={message} onChange={e=>setMessage(e.target.value)} className={field+" mt-1"} placeholder="Describe your query"/></label>
      {error&&<p role="alert" className="text-sm text-error">{error}</p>}
      <div className="flex justify-end gap-3"><button type="button" disabled={busy} onClick={close} className="px-4 py-2.5 rounded-full border border-outline-variant text-sm font-semibold">Cancel</button><button type="submit" disabled={busy} className="flex items-center gap-2 rounded-full bg-primary text-on-primary px-4 py-2.5 font-semibold text-sm disabled:opacity-50"><Send className="w-4 h-4"/>{busy?"Submitting...":"Submit Query"}</button></div>
    </form>
  </dialog>;
}
